import type { SeatMoveKind } from './seat-moves'

import { describe, expect, it } from 'vitest'

import { extraFor, leaning, lengthOf, nextSeatMove, SEAT_MOVES, SEAT_ROUNDS, seatMoveOf } from './seat-moves'

const KINDS = Object.keys(SEAT_MOVES) as SeatMoveKind[]
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperLeg', 'rightLowerLeg', 'leftFoot'] as const

describe('nextSeatMove', () => {
  it('picks any of them at first, and never the last one again', () => {
    expect(new Set([0, 0.4, 0.999].map(value => nextSeatMove(undefined, () => value)))).toEqual(new Set(KINDS))
    for (const last of KINDS)
      expect([0, 0.3, 0.6, 1].map(value => nextSeatMove(last, () => value))).not.toContain(last)
  })
})

describe('seatMoveOf', () => {
  it('starts and ends in the way she sits', () => {
    for (const kind of KINDS) {
      for (const time of [0, SEAT_MOVES[kind]]) {
        for (const name of BONES) {
          for (const by of Object.values(seatMoveOf({ kind, time }, name, 1) ?? {}))
            expect(Math.abs(by)).toBeLessThan(1e-6)
        }
      }
    }
  })
})

describe('a move that goes on for longer', () => {
  it('takes one to three times as long, in whole rounds', () => {
    for (const kind of ['swings', 'leans'] as const) {
      const longest = extraFor(kind, () => 0.999)
      expect(extraFor(kind, () => 0)).toBe(0)
      expect(longest).toBeCloseTo(SEAT_ROUNDS[kind].most * SEAT_ROUNDS[kind].lasts)
      expect(lengthOf({ kind, extra: longest }) / SEAT_MOVES[kind]).toBeGreaterThan(2.5)
      expect(lengthOf({ kind, extra: longest }) / SEAT_MOVES[kind]).toBeLessThanOrEqual(3)
    }
    expect(extraFor('looks', () => 0.999)).toBe(0)
  })

  it('moves as smoothly as the usual one, and ends in the way she sits', () => {
    const step = 1 / 60
    for (const kind of ['swings', 'leans'] as const) {
      const fastest = (extra: number, name: typeof BONES[number]) => {
        let most = 0
        for (let time = 0; time < lengthOf({ kind, extra }); time += step) {
          const [now, next] = [time, time + step].map(at => seatMoveOf({ kind, time: at, extra }, name, 1) ?? { nod: 0, tilt: 0, turn: 0 })
          most = Math.max(most, Math.abs(next.nod - now.nod), Math.abs(next.tilt - now.tilt), Math.abs(next.turn - now.turn))
        }
        return most
      }
      for (let round = 1; round <= SEAT_ROUNDS[kind].most; round++) {
        const extra = round * SEAT_ROUNDS[kind].lasts
        for (const name of BONES) {
          expect(fastest(extra, name)).toBeLessThanOrEqual(fastest(0, name) * 1.1 + 1e-9)
          for (const by of Object.values(seatMoveOf({ kind, time: lengthOf({ kind, extra }), extra }, name, 1) ?? {}))
            expect(Math.abs(by)).toBeLessThan(1e-6)
        }
      }
    }
    expect(leaning({ kind: 'leans', time: 20, extra: 17.4 })).toBe(1)
  })
})
