import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { describe, expect, it } from 'vitest'

import { MAX_LINE_LENGTH, parseScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import { BUILT_IN_LOOKS, defaultPack } from './default-pack'
import { cleanLook, delayOf, emptyScenario, faceWarning, lineEmotion, lineWarning, lookOf, savableScenario, setLook, triggerOf, withLineFace } from './pack-editor'

function draft(): ScenarioPack {
  return {
    version: 1,
    id: 'mine',
    name: '  Mine ',
    language: 'vi',
    states: {},
    triggers: {
      'grab-hand': { cooldownMs: 800.4, lines: [{ text: ' Ơ! ', weight: 2 }, { text: '   ', weight: 1 }] },
      'throw': { cooldownMs: 1500, lines: [] },
    },
  }
}

describe('lineWarning', () => {
  it('warns about empty and long lines', () => {
    expect(lineWarning({ text: '  ' })).toBe('empty')
    expect(lineWarning({ text: 'x'.repeat(MAX_LINE_LENGTH + 1) })).toBe('too-long')
    expect(lineWarning({ text: 'Ơ!' })).toBeUndefined()
  })
})

describe('savableScenario', () => {
  it('leaves out lines being typed and keeps triggers without lines', () => {
    const saved = savableScenario(draft())
    expect(saved.name).toBe('Mine')
    expect(saved.triggers['grab-hand']).toEqual({ cooldownMs: 800, lines: [{ text: 'Ơ!', weight: 2 }] })
    expect(saved.triggers.throw).toEqual({ cooldownMs: 1500, lines: [] })
    expect('pack' in parseScenarioPack(saved)).toBe(true)
  })

  it('names a pack without a name by its id', () => {
    expect(savableScenario({ ...draft(), name: ' ' }).name).toBe('mine')
  })

  it('keeps the built-in pack valid once it has an id of its own', () => {
    const copy = { ...defaultPack('vi'), id: 'ban-sao' }
    expect('pack' in parseScenarioPack(savableScenario(copy))).toBe(true)
  })
})

describe('triggerOf', () => {
  it('makes a trigger once', () => {
    const pack = { ...emptyScenario('New', 'en'), id: 'new' } as ScenarioPack
    triggerOf(pack, 'grab-head').lines.push({ text: 'Hey', weight: 1 })
    expect(triggerOf(pack, 'grab-head').lines).toHaveLength(1)
  })
})

describe('looks', () => {
  it('plays the built-in look until a situation has its own', () => {
    const pack = draft()
    expect(lookOf(pack, 'grab-head')).toBe(BUILT_IN_LOOKS['grab-head'])
    setLook(pack, 'grab-head', { held: { emotion: 'sad' } })
    expect(lookOf(pack, 'grab-head')).toEqual({ held: { emotion: 'sad' } })
  })

  it('keeps each variant once, no empty list, and a startle in range', () => {
    expect(cleanLook({
      startle: { emotion: 'surprised', ms: 20_000 },
      held: { emotion: 'happy', variants: ['laugh', 'laugh'] },
      after: { emotion: 'angry', variants: [], motion: true },
    })).toEqual({
      startle: { emotion: 'surprised', ms: 5_000 },
      held: { emotion: 'happy', variants: ['laugh'] },
      after: { emotion: 'angry', motion: true },
    })
  })

  it('saves a look that the schema takes', () => {
    const pack = draft()
    setLook(pack, 'throw', { held: { emotion: 'surprised', variants: ['surprised_b'] } })
    const saved = savableScenario(pack)
    expect(saved.triggers.throw?.look).toEqual({ held: { emotion: 'surprised', variants: ['surprised_b'] } })
    expect('pack' in parseScenarioPack(saved)).toBe(true)
  })

  it('warns about a face the model lacks', () => {
    const faces = { happy: ['happy', 'laugh'], relaxed: [] }
    expect(faceWarning({ emotion: 'happy', variants: ['laugh'] }, faces)).toBeUndefined()
    expect(faceWarning({ emotion: 'happy', variants: ['wink'] }, faces)).toBe('no-variant')
    expect(faceWarning({ emotion: 'sad' }, faces)).toBe('no-emotion')
    expect(faceWarning({ emotion: 'sad' }, undefined)).toBeUndefined()
  })
})

describe('lineEmotion', () => {
  it('takes the face of the line, else the main face of the situation', () => {
    const draft = { ...emptyScenario('P', 'vi'), id: 'p' } as ScenarioPack
    const line = { text: 'a', weight: 1 }
    expect(lineEmotion(draft, 'grab-head', line)).toBe(BUILT_IN_LOOKS['grab-head'].held?.emotion)
    expect(lineEmotion(draft, 'land-hard', line)).toBe(BUILT_IN_LOOKS['land-hard'].after?.emotion)
    expect(lineEmotion(draft, 'grab-head', { ...line, expression: { emotion: 'sad' } })).toBe('sad')
    expect(lineEmotion(draft, 'land-hard', { ...line, expression: { emotion: 'happy' } })).toBe('happy')
  })
})

describe('delayOf', () => {
  it('waits as the pack says, else as the built-in one, and saves a wait in whole ms within bounds', () => {
    const draft = { ...emptyScenario('P', 'vi'), id: 'p' } as ScenarioPack
    expect([delayOf(draft, 'grab-hand'), delayOf(draft, 'land-hard')]).toEqual([0, 500])
    triggerOf(draft, 'land-hard').delayMs = 0
    triggerOf(draft, 'throw').delayMs = 99_999
    triggerOf(draft, 'grab-hand').delayMs = undefined
    expect(delayOf(draft, 'land-hard')).toBe(0)
    const { triggers } = savableScenario(draft)
    expect([triggers['land-hard']?.delayMs, triggers.throw?.delayMs]).toEqual([0, 10_000])
    expect(triggers['grab-hand']).not.toHaveProperty('delayMs')
  })
})

describe('the look of getting up', () => {
  it('goes on from the look the pack gives the fall', () => {
    const draft = { ...emptyScenario('P', 'vi'), id: 'p' } as ScenarioPack
    expect(lookOf(draft, 'get-up')).toBe(BUILT_IN_LOOKS['get-up'])
    setLook(draft, 'land-hard', { after: { emotion: 'angry' } })
    expect(lookOf(draft, 'get-up')).toEqual({ after: { emotion: 'angry' } })
    setLook(draft, 'get-up', { after: { emotion: 'think' } })
    expect(lookOf(draft, 'get-up')).toEqual({ after: { emotion: 'think' } })
  })
})

describe('faces of lines', () => {
  it('replaces the face while held, after a startle, for a grab', () => {
    const look = withLineFace(BUILT_IN_LOOKS['grab-hand'], 'grab-hand', { emotion: 'angry', variants: ['pout'] })
    expect(look.startle).toEqual(BUILT_IN_LOOKS['grab-hand'].startle)
    expect(look.held).toEqual({ emotion: 'angry', variants: ['pout'] })
    expect(look.after).toEqual(BUILT_IN_LOOKS['grab-hand'].after)
  })

  it('replaces the face once standing for a landing, keeping its motion', () => {
    const look = withLineFace(BUILT_IN_LOOKS['land-hard'], 'land-hard', { emotion: 'angry' })
    expect(look.after).toEqual({ emotion: 'angry', motion: true })
  })

  it('leaves the look alone for a line without a face', () => {
    expect(withLineFace(BUILT_IN_LOOKS.throw, 'throw', undefined)).toBe(BUILT_IN_LOOKS.throw)
  })

  it('saves the face of a line without an empty list of variants', () => {
    const pack = draft()
    pack.triggers['grab-hand']!.lines[0].expression = { emotion: 'happy', variants: [] }
    const saved = savableScenario(pack)
    expect(saved.triggers['grab-hand']?.lines[0].expression).toEqual({ emotion: 'happy' })
    expect('pack' in parseScenarioPack(saved)).toBe(true)
  })
})
