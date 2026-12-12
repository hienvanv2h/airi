import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { describe, expect, it } from 'vitest'

import { MAX_LINE_LENGTH, parseScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import { defaultPack } from './default-pack'
import { emptyScenario, lineWarning, savableScenario, triggerOf } from './pack-editor'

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
