import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { describe, expect, it } from 'vitest'

import { MAX_LINE_LENGTH, parseScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import { BUILT_IN_LOOKS, defaultPack } from './default-pack'
import { cleanLook, emptyScenario, faceWarning, lineWarning, lookOf, savableScenario, setLook, triggerOf } from './pack-editor'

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
