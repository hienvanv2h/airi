/**
 * The swing of her body while she hangs from the pointer: a pendulum, pure, so it is testable.
 *
 * The bob is a point under the pivot, at the length of the pendulum. The pivot follows the pointer; the bob keeps its
 * speed and falls, then is pulled back to its length. That one rule gives the swing: she lags as the pointer starts,
 * swings past it as it stops, and settles under it. It answers to lifts as much as to side moves.
 * Units are meters and seconds, y up.
 */

export const SWAY_RULES = {
  gravity: 9.8,
  /** How fast the swing dies, per second. Critical damping of a 0.8 m pendulum is about 7. */
  damping: 2.2,
  /** The widest swing, either side, in radians: 35°. */
  maxAngle: 35 * Math.PI / 180,
  /** A pendulum never shorter than this, so a grab near the hips still swings slowly. */
  minLength: 0.35,
  /** The pivot is smoothed over this time, as pointer moves come unevenly. */
  pivotSmoothing: 0.03,
  /** A longer frame is taken as this long, so a stall does not throw her. */
  maxStep: 1 / 30,
} as const

export interface Pendulum {
  /** Hangs the bob still under a pivot, at a length. */
  start: (pivotX: number, pivotY: number, length: number) => void
  /**
   * Moves the pivot and runs the swing one frame.
   *
   * @returns The angle of the bob from straight down, in radians: positive when she swings to +x.
   */
  step: (pivotX: number, pivotY: number, dt: number) => number
}

export type SwayRules = { readonly [K in keyof typeof SWAY_RULES]: number }

export function createPendulum(rules: SwayRules = SWAY_RULES): Pendulum {
  let length: number = rules.minLength
  let px = 0
  let py = 0
  let bx = 0
  let by = 0
  let vx = 0
  let vy = 0

  return {
    start(pivotX, pivotY, nextLength) {
      length = Math.max(rules.minLength, nextLength)
      px = pivotX
      py = pivotY
      bx = pivotX
      by = pivotY - length
      vx = 0
      vy = 0
    },
    step(pivotX, pivotY, dt) {
      const time = Math.min(Math.max(dt, 0), rules.maxStep)
      if (time <= 0)
        return Math.atan2(bx - px, py - by)
      const follow = 1 - Math.exp(-time / rules.pivotSmoothing)
      const movedX = (pivotX - px) * follow
      const movedY = (pivotY - py) * follow
      px += movedX
      py += movedY

      // The swing dies against the pivot, not against the air: dragged at a steady speed, she hangs straight.
      const pivotVx = movedX / time
      const pivotVy = movedY / time
      const keep = Math.exp(-rules.damping * time)
      vx = pivotVx + (vx - pivotVx) * keep
      vy = pivotVy + (vy - pivotVy) * keep - rules.gravity * time
      let angle = Math.atan2(bx + vx * time - px, py - (by + vy * time))
      angle = Math.min(rules.maxAngle, Math.max(-rules.maxAngle, angle))
      const nextX = px + length * Math.sin(angle)
      const nextY = py - length * Math.cos(angle)
      vx = (nextX - bx) / time
      vy = (nextY - by) / time
      bx = nextX
      by = nextY
      return angle
    },
  }
}
