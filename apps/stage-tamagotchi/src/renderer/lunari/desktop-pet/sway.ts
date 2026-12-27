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
    reset(to = 0) {
      value = to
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

export const CARRY_RULES = {
  /** How far she is turned to a side, in radians: 50°, so her face still shows. */
  angle: 50 * Math.PI / 180,
  /** She turns to the side of the pointer once it has moved this far, in meters of the model, */
  decide: 0.05,
  /** or after this long to the side given, as when she is lifted straight up. In seconds. */
  decideAfter: 0.18,
  /** Dragged back this far from the farthest point, she turns round, in meters: a shake does not flip her. */
  turnBack: 0.5,
  /** She turns round no sooner than this after the last time, in seconds. */
  turnEvery: 0.45,
  frequency: 6.5,
  damping: 0.72,
  maxStep: 1 / 30,
} as const

/** The turn of her body while she is carried by the body or the hips: her head to the side she is dragged to. */
export function createCarryTurn(rules: { readonly [K in keyof typeof CARRY_RULES]: number } = CARRY_RULES) {
  const spring = createSpring(rules.frequency, rules.damping, rules.maxStep)
  let side = 0
  let from = 0
  let farthest = 0
  let since = 0
  let otherwise = 1
  let turnsBack = true
  return {
    /**
     * @param x - Where the pivot is, in meters.
     * @param moved - How far it came since the press, in meters.
     * @param fallback - The side to turn to when she is not moved across, 1 for +x.
     * @param facing - How far she is turned already, in radians.
     * @param mayTurnBack - Whether she turns round when she is dragged back, or keeps the side of the start.
     */
    start(x: number, moved: number, fallback: number, facing = 0, mayTurnBack = true) {
      turnsBack = mayTurnBack
      side = 0
      from = x - moved
      farthest = x
      since = 0
      otherwise = fallback < 0 ? -1 : 1
      spring.reset(facing)
    },
    /** Runs one frame with the pivot at `x`. @returns Her turn, in radians: positive when she faces +x. */
    step(x: number, dt: number) {
      since += dt
      if (side === 0) {
        if (Math.abs(x - from) >= rules.decide)
          side = Math.sign(x - from)
        else if (since >= rules.decideAfter)
          side = otherwise
        farthest = x
      }
      else {
        farthest = side > 0 ? Math.max(farthest, x) : Math.min(farthest, x)
        if (turnsBack && (farthest - x) * side >= rules.turnBack && since >= rules.turnEvery) {
          side = -side
          farthest = x
          since = 0
        }
      }
      return spring.step(side * rules.angle, dt)
    },
  }
}
