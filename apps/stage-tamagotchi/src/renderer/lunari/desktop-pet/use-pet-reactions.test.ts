import type { Reaction } from './reactions'

import { describe, expect, it, vi } from 'vitest'

import { usePetReactions } from './use-pet-reactions'

function reactions() {
  const said: Reaction['trigger'][] = []
  const motions = { hang: vi.fn(), fall: vi.fn(), land: vi.fn(() => false), rest: vi.fn() }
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
})
