import { describe, expect, it } from 'vitest'

import { planWalk, walked } from './walk'

const wish = { speed: 100, shortest: 200, longest: 700, eases: 0.8 }

/** Hands out the given numbers in turn. */
function numbers(...values: number[]) {
  return () => values.shift() ?? 0
}

describe('planWalk', () => {
  it('never takes a side without room for the shortest walk', () => {
    for (const first of [0, 0.5, 0.99]) {
      expect(planWalk({ left: 199, right: 900 }, wish, numbers(first, 0))).toEqual({ way: 1, distance: 200 })
      expect(planWalk({ left: 900, right: 199 }, wish, numbers(first, 1))).toEqual({ way: -1, distance: 700 })
    }
    expect(planWalk({ left: 100, right: 150 }, wish)).toBeUndefined()
  })

  it('takes the side with more room more often, and keeps within it', () => {
    expect(planWalk({ left: 300, right: 700 }, wish, numbers(0.65, 1))).toEqual({ way: 1, distance: 700 })
    expect(planWalk({ left: 300, right: 700 }, wish, numbers(0.75, 1))).toEqual({ way: -1, distance: 300 })
  })
})

describe('walked', () => {
  it('covers the distance planned, speeding up and slowing down', () => {
    expect(walked(0, 100, 0.8)).toBe(0)
    expect(walked(0.8, 100, 0.8)).toBeCloseTo(40)
    expect(walked(1.8, 100, 0.8)).toBeCloseTo(140)
    expect(walked(4.8, 100, 0.8, 4)).toBeCloseTo(400)
    expect(walked(60, 100, 0.8, 4)).toBeCloseTo(400)
  })
})
