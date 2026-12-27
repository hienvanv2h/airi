import { describe, expect, it } from 'vitest'

import { createFlight, FLIGHT_RULES, flightAim } from './flight'

const DEG = Math.PI / 180
const high = 1

describe('flightAim', () => {
  it('points her head the way she flies, and turns her to that side', () => {
    const right = flightAim({ vx: 2000, vy: -300, floorIn: high })
    expect(right.lean).toBeGreaterThan(70 * DEG)
    expect(right.lean).toBeLessThan(95 * DEG)
    expect(right.turn).toBeGreaterThan(45 * DEG)
    const left = flightAim({ vx: -2000, vy: -300, floorIn: high })
    expect(left.lean).toBeCloseTo(-right.lean)
    expect(left.turn).toBeCloseTo(-right.turn)
  })

  it('keeps her upright and facing the viewer when thrown straight up, at the top as well', () => {
    for (const vy of [-2500, -100, 0, 400]) {
      const { lean, turn } = flightAim({ vx: 0, vy, floorIn: high })
      expect(lean).toBeCloseTo(0)
      expect(turn).toBeCloseTo(0)
    }
    expect(flightAim({ vx: 60, vy: 0, floorIn: high }).lean).toBeLessThan(12 * DEG)
  })

  it('dips her head on the way down', () => {
    expect(flightAim({ vx: 1500, vy: 1300, floorIn: high }).lean).toBeGreaterThan(flightAim({ vx: 1500, vy: 0, floorIn: high }).lean + 10 * DEG)
  })

  it('has her upright before she reaches the floor', () => {
    expect(flightAim({ vx: 2000, vy: 900, floorIn: 0.1 })).toEqual({ share: 0, lean: 0, turn: 0 })
  })
})

describe('createFlight', () => {
  it('starts from how she leans and gets to the flight without a jump', () => {
    const flight = createFlight()
    flight.fly({ vx: 2000, vy: -300, floorIn: high })
    flight.start(-0.4, 0.3)
    let last = flight.lean
    expect(last).toBe(-0.4)
    for (let i = 0; i < 60; i++) {
      flight.step(1 / 60)
      expect(Math.abs(flight.lean - last)).toBeLessThan(15 * DEG)
      last = flight.lean
    }
    expect(last).toBeCloseTo(flightAim({ vx: 2000, vy: -300, floorIn: high }).lean, 1)
    expect(flight.poses).toBe(true)
  })

  it('curls her up at an edge, for a moment', () => {
    const flight = createFlight()
    flight.fly({ vx: -1500, vy: -300, floorIn: high, hit: 'side' })
    expect(flight.curl).toBe(1)
    flight.fly({ vx: -1500, vy: -280, floorIn: high })
    for (let i = 0; i < 40; i++)
      flight.step(1 / 60)
    expect(flight.curl).toBeLessThan(0.05)
  })

  it('blows her hair back the way she came', () => {
    const flight = createFlight()
    flight.fly({ vx: 2000, vy: 0, floorIn: high })
    expect(flight.wind.x).toBeCloseTo(-FLIGHT_RULES.wind)
    flight.fly({ vx: 0, vy: 2000, floorIn: high })
    expect(flight.wind.y).toBeCloseTo(FLIGHT_RULES.wind)
    flight.end()
    expect(flight.flies).toBe(false)
    expect(flight.wind).toEqual({ x: 0, y: 0 })
  })
})
