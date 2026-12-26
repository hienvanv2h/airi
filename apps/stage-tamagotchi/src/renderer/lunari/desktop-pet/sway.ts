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
  /** Changes the length while she swings, as when she is lifted from a low hand to hang under it. */
  setLength: (length: number) => void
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
    setLength(next) {
      length = Math.max(rules.minLength, next)
    },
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

export const TURN_RULES = {
  /** The farthest she turns to a side, in radians: 38°. */
  maxAngle: 38 * Math.PI / 180,
  /** The speed of the drag that turns her three quarters of that far, in meters of the model per second. */
  speed: 2.5,
  /** The speed is taken over this time, as pointer moves come unevenly. */
  speedSmoothing: 0.07,
  /** How quickly she turns, in radians per second, and how soon the turn dies: below 1 she swings past and back. */
  frequency: 7.5,
  damping: 0.38,
  maxStep: 1 / 30,
} as const

/** A spring that pulls a value to a target and swings past it, which a pose that hangs loose does. */
export function createSpring(frequency: number, damping: number, maxStep = 1 / 30) {
  let value = 0
  let speed = 0
  return {
    reset() {
      value = 0
      speed = 0
    },
    step(target: number, dt: number) {
      const time = Math.min(Math.max(dt, 0), maxStep)
      speed += ((target - value) * frequency * frequency - 2 * damping * frequency * speed) * time
      value += speed * time
      return value
    },
  }
}

/**
 * The turn of her body towards the way she is dragged: she faces where she goes, swings past the front as the drag
 * stops, and comes to rest facing the user.
 */
export function createDragTurn(rules: { readonly [K in keyof typeof TURN_RULES]: number } = TURN_RULES) {
  const spring = createSpring(rules.frequency, rules.damping, rules.maxStep)
  let lastX: number | undefined
  let speed = 0
  return {
    start(x: number) {
      lastX = x
      speed = 0
      spring.reset()
    },
    /**
     * Runs one frame with the pivot at `x`, in meters.
     *
     * @returns Her turn, in radians: positive when she faces +x.
     */
    step(x: number, dt: number) {
      if (dt > 0) {
        speed += ((x - (lastX ?? x)) / dt - speed) * (1 - Math.exp(-dt / rules.speedSmoothing))
        lastX = x
      }
      const turned = spring.step(rules.maxAngle * Math.tanh(speed / rules.speed), dt)
      return Math.min(rules.maxAngle, Math.max(-rules.maxAngle, turned))
    },
  }
}
