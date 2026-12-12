import { describe, expect, it } from 'vitest'

import { createReactionChooser, pickLine, REACTION_RULES } from './reactions'

const SECOND = 1_000

describe('createReactionChooser', () => {
  it('reacts to each zone, with the body like the hand', () => {
    const chooser = createReactionChooser()
    expect(chooser.react({ kind: 'grab', zone: 'hand' }, 0)?.trigger).toBe('grab-hand')
    expect(chooser.react({ kind: 'grab', zone: 'body' }, 10 * SECOND)?.trigger).toBe('grab-hand')
    expect(chooser.react({ kind: 'grab', zone: 'head' }, 40 * SECOND)?.trigger).toBe('grab-head')
  })

  it('is shy at the first grab by the hips and angry from the fourth', () => {
    // A roll of 0.5: angry once the chance passes one half, at the third grab (0.6).
    const chooser = createReactionChooser(() => 0.5)
    const triggers = [0, 1, 2, 3].map(i => chooser.react({ kind: 'grab', zone: 'hips' }, i * 21 * SECOND)?.trigger)
    expect(triggers).toEqual(['grab-hips-shy', 'grab-hips-shy', 'grab-hips-angry', 'grab-hips-angry'])
  })

  it('forgets the grabs by the hips after a minute without one', () => {
    const chooser = createReactionChooser(() => 0.99)
    for (let i = 0; i < 4; i++)
      chooser.react({ kind: 'grab', zone: 'hips' }, i * 21 * SECOND)
    expect(chooser.react({ kind: 'grab', zone: 'hips' }, 4 * 21 * SECOND)?.trigger).toBe('grab-hips-angry')
    const later = 4 * 21 * SECOND + REACTION_RULES.hipsResetMs + 1
    expect(chooser.react({ kind: 'grab', zone: 'hips' }, later)?.trigger).toBe('grab-hips-shy')
  })

  it('gets angry at the fifth grab within 20 s, then only grunts for 5 s', () => {
    const chooser = createReactionChooser()
    const grab = (at: number) => chooser.react({ kind: 'grab', zone: 'hand' }, at)?.trigger
    expect([0, 2, 4, 6].map(s => grab(s * SECOND))).toEqual(['grab-hand', 'grab-hand', 'grab-hand', 'grab-hand'])
    expect(grab(8 * SECOND)).toBe('grab-spam')
    expect(grab(10 * SECOND)).toBe('grab-spam-short')
    // Still five grabs within the window once the anger is over: angry again.
    expect(grab(13.5 * SECOND)).toBe('grab-spam')
  })

  it('does not count the grabs that left the window', () => {
    const chooser = createReactionChooser()
    for (let i = 0; i < 4; i++)
      chooser.react({ kind: 'grab', zone: 'hand' }, i * SECOND)
    expect(chooser.react({ kind: 'grab', zone: 'hand' }, REACTION_RULES.spamWindowMs + 1 * SECOND)?.trigger).toBe('grab-hand')
  })

  it('speaks on a landing only after a throw', () => {
    const chooser = createReactionChooser()
    chooser.react({ kind: 'grab', zone: 'hand' }, 0)
    expect(chooser.react({ kind: 'release', thrown: false }, SECOND)).toBeUndefined()
    expect(chooser.react({ kind: 'landing', landing: 'hard' }, 2 * SECOND)).toBeUndefined()

    chooser.react({ kind: 'grab', zone: 'hand' }, 10 * SECOND)
    expect(chooser.react({ kind: 'release', thrown: true }, 11 * SECOND)?.trigger).toBe('throw')
    expect(chooser.react({ kind: 'landing', landing: 'hard' }, 12 * SECOND)?.trigger).toBe('land-hard')
    // One landing per throw.
    expect(chooser.react({ kind: 'landing', landing: 'soft' }, 13 * SECOND)).toBeUndefined()
  })

  it('keeps a trigger quiet while it cools down, but still reacts', () => {
    const chooser = createReactionChooser()
    expect(chooser.react({ kind: 'grab', zone: 'head' }, 0)).toEqual({ trigger: 'grab-head', speak: true })
    expect(chooser.react({ kind: 'grab', zone: 'head' }, 1 * SECOND)).toEqual({ trigger: 'grab-head', speak: false })
    expect(chooser.react({ kind: 'grab', zone: 'head' }, 2.6 * SECOND)).toEqual({ trigger: 'grab-head', speak: true })
  })
})

describe('pickLine', () => {
  const lines = [{ text: 'a' }, { text: 'b' }, { text: 'c', weight: 2 }]

  it('picks by weight', () => {
    expect(pickLine(lines, undefined, () => 0)).toBe(0)
    expect(pickLine(lines, undefined, () => 0.3)).toBe(1)
    expect(pickLine(lines, undefined, () => 0.6)).toBe(2)
  })

  it('never repeats the last line when there is another', () => {
    for (const roll of [0, 0.2, 0.4, 0.6, 0.8, 0.99])
      expect(pickLine(lines, 2, () => roll)).not.toBe(2)
    expect(pickLine([{ text: 'only' }], 0, () => 0.5)).toBe(0)
  })

  it('returns undefined without lines', () => {
    expect(pickLine([], undefined)).toBeUndefined()
    expect(pickLine([{ text: 'x', weight: 0 }], undefined)).toBeUndefined()
  })
})
