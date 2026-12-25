import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { describe, expect, it } from 'vitest'

import { isPackFilePath } from '../../../shared/lunari/desktop-pet-pack'
import { motionFilesOf, motionName, motionUses, newMotionPath } from './motion-file'

const pack: ScenarioPack = {
  version: 1,
  id: 'p',
  name: 'P',
  language: 'vi',
  states: { hang: 'motions/hang.vrma', fall: 'happy_bounce', land: 'motions/hang.vrma' },
  triggers: {
    'land-soft': { cooldownMs: 0, lines: [{ text: 'a', weight: 1, motion: 'motions/land.vrma' }, { text: 'b', weight: 1 }] },
    'land-hard': { cooldownMs: 0, lines: [{ text: 'c', weight: 1, motion: 'motions/hang.vrma' }] },
  },
}

describe('newMotionPath', () => {
  it('keeps the name of the file, made safe for a pack', () => {
    const none = () => false
    expect(newMotionPath('Idle.vrma', none)).toBe('motions/Idle.vrma')
    expect(newMotionPath('fidget_hand-hip.VRMA', none)).toBe('motions/fidget_hand-hip.vrma')
    expect(newMotionPath('Chống hông (1).vrma', none)).toBe('motions/Chong-hong-1.vrma')
    expect(newMotionPath('đứng.vrma', none)).toBe('motions/dung.vrma')
    expect(newMotionPath('...vrma', none)).toBe('motions/motion.vrma')
    for (const name of ['a/../b.vrma', '..vrma', `${'x'.repeat(200)}.vrma`, ' .hidden.vrma'])
      expect(isPackFilePath(newMotionPath(name, none))).toBe(true)
  })

  it('adds a suffix when the pack has the path', () => {
    const taken = new Set(['motions/Idle.vrma', 'motions/Idle-2.vrma'])
    expect(newMotionPath('Idle.vrma', path => taken.has(path))).toBe('motions/Idle-3.vrma')
  })
})

describe('motionUses', () => {
  it('counts the states and the lines', () => {
    expect(motionUses(pack, 'motions/hang.vrma')).toBe(3)
    expect(motionUses(pack, 'motions/land.vrma')).toBe(1)
    expect(motionUses(pack, 'happy_bounce')).toBe(1)
    expect(motionUses(pack, 'motions/gone.vrma')).toBe(0)
  })
})

describe('motionFilesOf', () => {
  it('lists the files once, without clips of the model', () => {
    expect(motionFilesOf(pack)).toEqual(['motions/hang.vrma', 'motions/land.vrma'])
  })
})

describe('motionName', () => {
  it('drops the folder', () => {
    expect(motionName('motions/hang.vrma')).toBe('hang.vrma')
    expect(motionName('happy_bounce')).toBe('happy_bounce')
  })
})
