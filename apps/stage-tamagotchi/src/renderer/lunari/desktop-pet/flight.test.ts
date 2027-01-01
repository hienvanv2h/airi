import { describe, expect, it } from 'vitest'

import { createFlight, FLIGHT_RULES, flightAim, TUMBLES } from './flight'

const DEG = Math.PI / 180
const high = 1

describe('flightAim', () => {
  it('points her head the way she flies, and turns her to that side', () => {
    const right = flightAim({ vx: 2000, vy: -300, hurt: false, floorIn: high })
    expect(right.lean).toBeGreaterThan(70 * DEG)
    expect(right.lean).toBeLessThan(95 * DEG)
    expect(right.turn).toBeGreaterThan(45 * DEG)
    const left = flightAim({ vx: -2000, vy: -300, hurt: false, floorIn: high })
    expect(left.lean).toBeCloseTo(-right.lean)
    expect(left.turn).toBeCloseTo(-right.turn)
  })

  it('keeps her upright and facing the viewer when thrown straight up, at the top as well', () => {
    for (const vy of [-2500, -100, 0, 400]) {
      const { lean, turn } = flightAim({ vx: 0, vy, hurt: false, floorIn: high })
      expect(lean).toBeCloseTo(0)
      expect(turn).toBeCloseTo(0)
    }
    expect(flightAim({ vx: 60, vy: 0, hurt: false, floorIn: high }).lean).toBeLessThan(12 * DEG)
  })

  it('dips her head on the way down', () => {
    expect(flightAim({ vx: 1500, vy: 1300, hurt: false, floorIn: high }).lean).toBeGreaterThan(flightAim({ vx: 1500, vy: 0, hurt: false, floorIn: high }).lean + 10 * DEG)
  })

  it('has her upright before she reaches the floor', () => {
    expect(flightAim({ vx: 2000, vy: 900, hurt: false, floorIn: 0.1 })).toEqual({ share: 0, laid: 0, lean: 0, turn: 0 })
  })
})

describe('a throw that hurts', () => {
  const frame = 1 / 60
  /** Flies down to the floor after a hit, and falls on it. */
  function fall(vx: number, hit?: 'side' | 'top', floorAfterHit = 0.4) {
    const flight = createFlight()
    flight.fly({ vx, vy: 200, floorIn: floorAfterHit, hurt: true, hit })
    flight.start(0, 0)
    for (let left = floorAfterHit; left > 0; left -= frame) {
      flight.fly({ vx, vy: 800, floorIn: left, hurt: true })
      flight.step(frame)
    }
    return { flight, takes: flight.land() }
  }

  it.each([1500, -1500])('lies flat with her head to the way she flew, on her front or, knocked off a side, on her back (%i)', (vx) => {
    const side = Math.sign(vx)
    for (const [hit, pose, faces] of [[undefined, 'prone', side], ['side', 'supine', -side]] as const) {
      const { flight, takes } = fall(vx, hit)
      expect(takes).toBeGreaterThan(3000)
      for (let i = 0; i < 40; i++)
        flight.step(frame)
      expect(flight.isDown).toBe(true)
      expect(flight.laid).toBe(1)
      expect(flight.pose?.from).toBe(pose)
      expect(flight.lean * side).toBeCloseTo(Math.PI / 2, 1)
      expect(Math.sign(flight.turn)).toBe(faces)
    }
  })

  it('turns round in time to land on her front when the floor is far from the side', () => {
    const { flight } = fall(1500, 'side', 1)
    expect(flight.pose?.from).toBe('prone')
  })

  it('gets up without a jump, and stands upright facing the viewer in the time it said', () => {
    for (const hit of [undefined, 'side'] as const) {
      const { flight, takes } = fall(1500, hit)
      let [lean, turn] = [flight.lean, flight.turn]
      let time = 0
      while (flight.isDown && time < 10) {
        flight.step(frame)
        time += frame
        expect(Math.abs(flight.lean - lean)).toBeLessThan(12 * DEG)
        expect(Math.abs(flight.turn - turn)).toBeLessThan(12 * DEG)
        lean = flight.lean
        turn = flight.turn
      }
      expect(time * 1000).toBeCloseTo(takes, -2)
      expect(Math.abs(lean)).toBeLessThan(6 * DEG)
      expect(Math.abs(turn)).toBeLessThan(25 * DEG)
      expect(flight.pose).toBeUndefined()
    }
  })

  it('says how long is left when the bounce of the landing comes down', () => {
    const { flight, takes } = fall(1500)
    for (let i = 0; i < 12; i++)
      flight.step(frame)
    expect(flight.land()).toBeCloseTo(takes - 200, -1)
    flight.end()
    expect(flight.isDown).toBe(false)
  })

  it('comes down on her seat and on her knees in turns when she falls nearly straight, or hits a side just over the floor', () => {
    const flight = createFlight()
    const poses = [[200, 'top', 0.4], [-200, undefined, 0.4], [1500, 'side', 0.13]].map(([vx, hit, floorIn]) => {
      flight.fly({ vx: vx as number, vy: 900, floorIn: floorIn as number, hurt: true, hit: hit as 'side' | 'top' | undefined })
      flight.start(0, 0)
      flight.step(frame)
      expect(flight.land()).toBeGreaterThan(3000)
      const pose = flight.pose?.from
      flight.end()
      return pose
    })
    expect(poses).toEqual(['flops', 'braces', 'flops'])
  })

  it('has turned towards the viewer by the time she puts a foot on the floor', () => {
    for (const steps of Object.values(TUMBLES)) {
      const up = steps.find(({ pose }) => pose === 'halfKneels')
      expect(up?.turn).toBeLessThan(0.4)
      // Lean and turn are both across the screen: turned to the viewer she would lie on her side.
      for (const { lean, turn } of steps)
        expect(Math.abs(lean) < 1 || turn > 0.9).toBe(true)
    }
  })

  it('shows the near side of the poses whichever way she faces', () => {
    expect(fall(1500).flight.pose?.mirrored).toBe(true)
    expect(fall(-1500).flight.pose?.mirrored).toBe(false)
    expect(fall(1500, 'side').flight.pose?.mirrored).toBe(false)
  })
})

describe('createFlight', () => {
  it('starts from how she leans and gets to the flight without a jump', () => {
    const flight = createFlight()
    flight.fly({ vx: 2000, vy: -300, hurt: false, floorIn: high })
    flight.start(-0.4, 0.3)
    let last = flight.lean
    expect(last).toBe(-0.4)
    for (let i = 0; i < 60; i++) {
      flight.step(1 / 60)
      expect(Math.abs(flight.lean - last)).toBeLessThan(15 * DEG)
      last = flight.lean
    }
    expect(last).toBeCloseTo(flightAim({ vx: 2000, vy: -300, hurt: false, floorIn: high }).lean, 1)
    expect(flight.pose?.from).toBe('flight')
  })

  it('curls her up at an edge, for a moment', () => {
    const flight = createFlight()
    flight.fly({ vx: -1500, vy: -300, hurt: false, floorIn: high, hit: 'side' })
    flight.step(1 / 60)
    expect(flight.pose?.to).toBe('curled')
    expect(flight.pose?.way).toBeGreaterThan(0.8)
    flight.fly({ vx: -1500, vy: -280, hurt: false, floorIn: high })
    for (let i = 0; i < 40; i++)
      flight.step(1 / 60)
    expect(flight.pose?.way).toBeLessThan(0.05)
  })

  it('blows her hair back the way she came', () => {
    const flight = createFlight()
    flight.fly({ vx: 2000, vy: 0, hurt: false, floorIn: high })
    expect(flight.wind.x).toBeCloseTo(-FLIGHT_RULES.wind)
    flight.fly({ vx: 0, vy: 2000, hurt: false, floorIn: high })
    expect(flight.wind.y).toBeCloseTo(FLIGHT_RULES.wind)
    expect(flight.land()).toBe(0)
    expect(flight.flies).toBe(false)
    expect(flight.wind).toEqual({ x: 0, y: 0 })
  })
})

describe('sitting on a window', () => {
  it('turns her to a side and shows the pose, until she leaves', () => {
    const flight = createFlight()
    flight.start(0.4, 0)
    flight.sit(1)
    for (let i = 0; i < 120; i++)
      flight.step(1 / 60)
    expect(flight.isSeated).toBe(true)
    expect(flight.pose).toMatchObject({ from: 'perched', mirrored: true })
    expect(flight.seat.share).toBe(1)
    expect(flight.turn).toBeCloseTo(FLIGHT_RULES.seatTurn, 2)
    expect(flight.lean).toBeCloseTo(0, 2)
    // One move at a time, and each ends in the way she sits.
    expect(flight.moveOnSeat('leans')).toBe(true)
    expect(flight.moveOnSeat('looks')).toBe(false)
    for (let i = 0; i < 180; i++)
      flight.step(1 / 60)
    expect(flight.seat.pose).toMatchObject({ from: 'perched', to: 'leansBack', way: 1, mirrored: true })
    for (let i = 0; i < 60 * 8; i++)
      flight.step(1 / 60)
    expect(flight.seat.pose).toMatchObject({ to: 'perched', way: 0, move: undefined })
    // Taken off, she rises from her seat over a moment.
    flight.end()
    expect(flight.pose).toBeUndefined()
    flight.step(FLIGHT_RULES.leavesIn / 2)
    expect(flight.seat.share).toBeCloseTo(0.5)
    flight.step(FLIGHT_RULES.leavesIn)
    expect(flight.seat.share).toBe(0)
  })
})
