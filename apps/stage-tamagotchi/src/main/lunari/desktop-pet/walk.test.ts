import { describe, expect, it } from 'vitest'

import { planWalk, stride } from './walk'

const wish = { speed: 100, shortest: 200, longest: 700, eases: 0.8 }

/** Hands out the given numbers in turn. */
function numbers(...values: number[]) {
  return () => values.shift() ?? 0
}

describe('planWalk', () => {
  it('never takes a side without room for the shortest walk', () => {
    for (const first of [0, 0.5, 0.99]) {
      expect(planWalk({ left: 199, right: 900 }, wish, numbers(first, 0))).toEqual({ way: 1, distance: 200 })
      expect(planWalk({ left: 900, right: 199 }, wish, numbers(first, 0, 1))).toEqual({ way: -1, distance: 700 })
    }
    expect(planWalk({ left: 100, right: 150 }, wish)).toBeUndefined()
  })

  it('takes the side with more room more often, and keeps within it', () => {
    expect(planWalk({ left: 300, right: 700 }, wish, numbers(0.65, 0, 1))).toEqual({ way: 1, distance: 700 })
    expect(planWalk({ left: 300, right: 700 }, wish, numbers(0.75, 0, 1))).toEqual({ way: -1, distance: 300 })
  })

  it('goes a short way, stops anywhere, or goes to the edge', () => {
    const room = { left: 0, right: 1700 }
    expect(planWalk(room, wish, numbers(0, 0.49, 1))).toEqual({ way: 1, distance: 700 })
    expect(planWalk(room, wish, numbers(0, 0.5, 0.5))).toEqual({ way: 1, distance: 950 })
    expect(planWalk(room, wish, numbers(0, 0.75))).toEqual({ way: 1, distance: 1700 })
  })
})

describe('stride', () => {
  it('speeds up and slows down evenly, and never past standing or full speed', () => {
    let at = { gone: 0, pace: 0 }
    const walkOn = (seconds: number, ramp: number) => {
      for (let i = 0; i < Math.round(seconds * 100); i++)
        at = stride(at, 0.01, 100, ramp)
    }
    walkOn(0.8, 0.8)
    expect(at.gone).toBeCloseTo(40)
    walkOn(1, 0.8)
    expect(at.pace).toBe(1)
    expect(at.gone).toBeCloseTo(140)
    walkOn(0.8, -0.8)
    expect(at.gone).toBeCloseTo(180)
    walkOn(5, -0.8)
    expect(at.pace).toBe(0)
    expect(at.gone).toBeCloseTo(180)
  })
})
