import type { Reaction } from './reactions'

import { describe, expect, it, vi } from 'vitest'

import { usePetReactions } from './use-pet-reactions'

function reactions() {
  const said: Reaction['trigger'][] = []
  const motions = { hang: vi.fn(), fall: vi.fn(), landLine: vi.fn(() => false), land: vi.fn(() => 0), rest: vi.fn() }
  const pet = usePetReactions({
    stage: () => undefined,
    lookOf: () => ({}),
    motions,
    onReaction: (reaction) => {
      said.push(reaction.trigger)
    },
  })
  return { pet, said, motions }
}

describe('usePetReactions', () => {
  it('reacts once to a hold that sets her down and lifts her again', () => {
    const { pet, said, motions } = reactions()
    pet.onStateChanged({ state: 'grabbed' }, 'idle')
    pet.onGrab('hand')
    for (let i = 0; i < 6; i++) {
      pet.onStateChanged({ state: 'idle' }, 'grabbed')
      pet.onStateChanged({ state: 'grabbed' }, 'idle')
      pet.onGrab('hand', true)
    }
    expect(said).toEqual(['grab-hand'])
    expect(motions.hang).toHaveBeenCalledTimes(7)
  })

  it('still loses her patience with many holds', () => {
    const { pet, said } = reactions()
    for (let i = 0; i < 5; i++)
      pet.onGrab('hand')
    expect(said).toContain('grab-spam')
  })

  it('complains of the landing only when the throw slammed her', () => {
    for (const hurt of [false, true]) {
      const { pet, said } = reactions()
      pet.onGrab('hand')
      pet.onStateChanged({ state: 'falling', thrown: true }, 'grabbed')
      pet.onStateChanged({ state: 'falling', landing: 'hard', hurt }, 'falling')
      expect(said.at(-1)).toBe(hurt ? 'land-hard' : 'land-soft')
    }
  })

  /** A drop after a hold by the head, or a throw, with a look that has a clip of the model. */
  function drop(options: { lineMoves?: boolean, thrown?: boolean, hurt?: boolean, hasClip?: boolean, down?: number, lineMotion?: string } = {}) {
    const { lineMoves = false, thrown = false, hurt = false, hasClip = true, down = 0, lineMotion } = options
    const motions = { hang: vi.fn(), fall: vi.fn(), landLine: vi.fn(() => lineMoves), land: vi.fn(() => 1_000), getsUpIn: vi.fn(() => down), rest: vi.fn() }
    const stage = {
      expressionVariants: {},
      supportsExpression: () => true,
      holdExpression: vi.fn(),
      releaseExpression: vi.fn(),
      setExpression: vi.fn(),
      playEmotionMotion: vi.fn(() => hasClip ? { clip: 'sad', held: false } : null),
    }
    const pet = usePetReactions({
      stage: () => stage as unknown as ReturnType<Parameters<typeof usePetReactions>[0]['stage']>,
      lookOf: () => ({ after: { emotion: 'sad', motion: true } }),
      motions,
      onReaction: () => ({ motion: lineMotion }),
    })
    pet.onGrab('head')
    pet.onStateChanged({ state: 'falling', thrown }, 'grabbed')
    pet.onStateChanged({ state: 'falling', landing: 'soft', hurt }, 'falling')
    pet.onStateChanged({ state: 'idle' }, 'falling')
    return { pet, motions, stage }
  }

  it.each([false, true])('shows the face at once and the clip of the model after the landing (thrown: %s)', (thrown) => {
    vi.useFakeTimers()
    try {
      const { motions, stage } = drop({ thrown })
      expect(motions.land).toHaveBeenCalledTimes(1)
      expect(stage.setExpression).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(900)
      expect(stage.playEmotionMotion).not.toHaveBeenCalled()
      vi.advanceTimersByTime(200)
      expect(stage.playEmotionMotion).toHaveBeenCalledTimes(1)
      expect(stage.setExpression).toHaveBeenCalledTimes(2)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('goes straight to the clip of the model when the throw hurt, and lands without one', () => {
    const hurt = drop({ thrown: true, hurt: true })
    expect(hurt.stage.playEmotionMotion).toHaveBeenCalledTimes(1)
    expect(hurt.motions.land).not.toHaveBeenCalled()
    expect(hurt.stage.setExpression).toHaveBeenCalledTimes(1)
    expect(drop({ thrown: true, hurt: true, hasClip: false }).motions.land).toHaveBeenCalledTimes(1)
  })

  it.each([undefined, 'motions/up.vrma'])('waits with the clip until she has got up after a fall, the face shows at once (line motion: %s)', (lineMotion) => {
    vi.useFakeTimers()
    try {
      const { motions, stage } = drop({ thrown: true, hurt: true, down: 4_000, lineMotion, lineMoves: !!lineMotion })
      const moves = lineMotion ? motions.landLine : stage.playEmotionMotion
      expect(stage.setExpression).toHaveBeenCalledTimes(1)
      expect(motions.land).not.toHaveBeenCalled()
      vi.advanceTimersByTime(3_900)
      expect(moves).not.toHaveBeenCalled()
      vi.advanceTimersByTime(200)
      expect(moves).toHaveBeenCalledTimes(1)
      expect(stage.playEmotionMotion).toHaveBeenCalledTimes(lineMotion ? 0 : 1)
    }
    finally {
      vi.useRealTimers()
    }
  })

  it.each([false, true])('leaves the landing to the motion of the line (hurt: %s)', (hurt) => {
    vi.useFakeTimers()
    try {
      const { motions, stage } = drop({ lineMoves: true, thrown: true, hurt })
      vi.advanceTimersByTime(5_000)
      expect(motions.land).not.toHaveBeenCalled()
      expect(stage.playEmotionMotion).not.toHaveBeenCalled()
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('drops the clip that waits when she is grabbed again', () => {
    vi.useFakeTimers()
    try {
      const { pet, stage } = drop()
      pet.onGrab('hand')
      vi.advanceTimersByTime(5_000)
      expect(stage.playEmotionMotion).not.toHaveBeenCalled()
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('waits for the bounce of a hard landing before she lands', () => {
    const { pet, motions } = reactions()
    pet.onStateChanged({ state: 'falling', landing: 'hard' }, 'falling')
    expect(motions.land).not.toHaveBeenCalled()
    pet.onStateChanged({ state: 'falling', touchdown: true }, 'falling')
    pet.onStateChanged({ state: 'idle' }, 'falling')
    expect(motions.land).toHaveBeenCalledTimes(1)
  })
})
