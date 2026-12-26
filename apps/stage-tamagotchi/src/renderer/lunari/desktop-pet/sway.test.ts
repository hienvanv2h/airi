import { describe, expect, it } from 'vitest'

import { createDragTurn, createPendulum, SWAY_RULES, TURN_RULES } from './sway'

const FRAME = 1 / 60

/** Runs a pendulum with the pivot at x(t), and returns the angles. */
function run(x: (t: number) => number, seconds: number, length = 0.8) {
  const pendulum = createPendulum()
  pendulum.start(x(0), 0, length)
  const angles: number[] = []
  for (let t = FRAME; t <= seconds + 1e-9; t += FRAME)
    angles.push(pendulum.step(x(t), 0, FRAME))
  return angles
}

describe('createPendulum', () => {
  it('hangs still under a still pivot', () => {
    expect(Math.max(...run(() => 0, 2).map(Math.abs))).toBeLessThan(1e-9)
  })

  it('lags behind a pivot that starts to move, then settles under it', () => {
    // The pivot speeds up to 1 m/s over 0.2 s, then keeps going.
    const x = (t: number) => (t < 0.2 ? 2.5 * t * t : 0.1 + (t - 0.2))
    const angles = run(x, 4)
    expect(angles[10]).toBeLessThan(-0.05)
    expect(Math.abs(angles.at(-1)!)).toBeLessThan(0.02)
  })

  it('swings past a pivot that stops', () => {
    // Steady at 1 m/s, then a stop.
    const angles = run(t => Math.min(t, 0.6), 1.2)
    const afterStop = angles.slice(Math.round(0.6 / FRAME))
    expect(Math.max(...afterStop)).toBeGreaterThan(0.05)
  })

  it('never swings wider than its limit', () => {
    const angles = run(t => 3 * Math.sin(t * 12), 3)
    expect(Math.max(...angles.map(Math.abs))).toBeLessThanOrEqual(SWAY_RULES.maxAngle + 1e-9)
  })

  it('dies down once the pivot is still', () => {
    const angles = run(t => Math.min(t, 0.5) * 2, 6)
    expect(Math.abs(angles.at(-1)!)).toBeLessThan(0.01)
  })

  it('takes a stalled frame as a short one', () => {
    const pendulum = createPendulum()
    pendulum.start(0, 0, 0.8)
    expect(Number.isFinite(pendulum.step(0.5, 0, 2))).toBe(true)
  })
})

describe('createDragTurn', () => {
  /** Runs a turn with the pivot at x(t), and returns the angles. */
  function turned(x: (t: number) => number, seconds: number) {
    const turn = createDragTurn()
    turn.start(x(0))
    const angles: number[] = []
    for (let t = FRAME; t <= seconds + 1e-9; t += FRAME)
      angles.push(turn.step(x(t), FRAME))
    return angles
  }

  it('faces the way she is dragged, the same to both sides', () => {
    const right = turned(t => 3 * t, 1.5)
    const left = turned(t => -3 * t, 1.5)
    expect(right.at(-1)).toBeGreaterThan(0.4)
    expect(left.at(-1)).toBeCloseTo(-right.at(-1)!, 9)
  })

  it('swings past the front as the drag stops, then faces the user', () => {
    const angles = turned(t => 3 * Math.min(t, 1), 4).slice(60)
    expect(Math.min(...angles)).toBeLessThan(-0.05)
    expect(Math.abs(angles.at(-1)!)).toBeLessThan(0.01)
  })

  it('hardly turns on a slow move, and never past its limit', () => {
    expect(Math.max(...turned(t => 0.1 * t, 2))).toBeLessThan(0.05)
    expect(Math.max(...turned(t => 4 * Math.sin(t * 9), 4).map(Math.abs))).toBeLessThanOrEqual(TURN_RULES.maxAngle)
  })
})
