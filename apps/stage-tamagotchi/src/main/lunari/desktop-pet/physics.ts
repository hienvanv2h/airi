/**
 * The motion of the character after the user lets go: thrown, falling, bouncing off the sides, landing.
 *
 * Everything here is in DIP on the screen and tracks one point, the one under her feet. These functions keep no state
 * and touch no Electron API, so tests can run them.
 */

/** The point under her feet, with its speed in DIP per second. +y points down. */
export interface PetBody {
  x: number
  y: number
  vx: number
  vy: number
  /** She stands on the floor and only slides. */
  grounded: boolean
  /** She already bounced once since the release, so the next floor contact lands. */
  bounced: boolean
  /** She was slammed into a side, the ceiling or the floor by a throw, so the landing hurts. */
  hurt: boolean
  /** Thrown, she flies until she reaches the floor: lighter, and off the sides she keeps more of her speed. */
  flies: boolean
}

/**
 * Where her feet may go: the work area of one display, so the floor is the top of the taskbar.
 *
 * The sides and the ceiling already take her body into account: `ceiling` is the top of the screen plus her height, so
 * her head stops there while her feet stop at `ceiling`.
 */
export interface PetArena {
  left: number
  right: number
  ceiling: number
  floor: number
}

export interface PetStepResult {
  body: PetBody
  /** She touched the floor in this step for the first time since the release. A hard one bounces her up again. */
  landed?: 'soft' | 'hard'
  /** She hit an edge of the screen in the air in this step. */
  hit?: 'side' | 'top'
  /** She came down on the floor in this step and stays there: a soft landing, or the end of a bounce. */
  grounded?: boolean
  /** She stopped moving. The loop can end. */
  settled: boolean
}

export const PET_PHYSICS = {
  /** DIP/s². A fall across a 1080 px screen takes about 0.9 s. */
  gravity: 2600,
  maxFallSpeed: 2400,
  maxThrowSpeed: 3200,
  /** A release slower than this drops her straight down, so a slow hand does not nudge her aside. */
  minThrowSpeed: 150,
  /** A release faster than this counts as a throw, for her reaction. */
  throwReactionSpeed: 1400,
  /** A landing faster than this is hard, and she bounces once. A fall from half a screen is that fast. */
  hardLandingSpeed: 1500,
  /**
   * Flung into a side or the ceiling faster than this, or at the floor by the hand, she is hurt. The fall itself never
   * hurts: on a tall screen any quick tug upward ends in a hard landing.
   */
  hurtSpeed: 1200,
  bounceRestitution: 0.28,
  wallRestitution: 0.5,
  /**
   * The same for a throw. She has to stay in the air for long enough to get from one edge to the next: light, quick off
   * the sides, and slow off the ceiling, which would else send her straight to the floor.
   */
  flightGravity: 1400,
  flightSideRestitution: 0.8,
  flightCeilingRestitution: 0.35,
  /** Off a side she also goes up a little, by this part of her new speed across. */
  flightSideLift: 0.25,
  /** How fast a slide on the floor slows down, per second. */
  floorFriction: 7,
  /** A slide slower than this stops. */
  restSpeed: 25,
  /** The longest step. A stalled loop must not throw her through the floor. */
  maxStep: 1 / 30,
} as const

/** Starts the fall from the release point, with the speed of the hand scaled by `throwStrength`. */
export function releaseBody(x: number, y: number, handVelocity: { x: number, y: number }, throwStrength: number): PetBody {
  let vx = handVelocity.x * throwStrength
  let vy = handVelocity.y * throwStrength
  const speed = Math.hypot(vx, vy)
  if (speed < PET_PHYSICS.minThrowSpeed) {
    vx = 0
    vy = 0
  }
  else if (speed > PET_PHYSICS.maxThrowSpeed) {
    const scale = PET_PHYSICS.maxThrowSpeed / speed
    vx *= scale
    vy *= scale
  }
  return { x, y, vx, vy, grounded: false, bounced: false, hurt: vy >= PET_PHYSICS.hurtSpeed, flies: isThrow(handVelocity, throwStrength) }
}

/** Whether a release with this hand speed counts as a throw. */
export function isThrow(handVelocity: { x: number, y: number }, throwStrength: number): boolean {
  return throwStrength > 0 && Math.hypot(handVelocity.x, handVelocity.y) * throwStrength >= PET_PHYSICS.throwReactionSpeed
}

/** In how many seconds she reaches the floor, if she hits no ceiling before. */
export function timeToFloor(body: PetBody, arena: PetArena): number {
  const gravity = body.flies ? PET_PHYSICS.flightGravity : PET_PHYSICS.gravity
  return (Math.sqrt(body.vy ** 2 + 2 * gravity * Math.max(0, arena.floor - body.y)) - body.vy) / gravity
}

/**
 * Keeps her between the sides and under the ceiling. Each sends her back at a part of her speed.
 *
 * @returns The edge that sent her back, if one did.
 */
function clampToArena(body: PetBody, arena: PetArena): PetStepResult['hit'] {
  const side = body.flies ? PET_PHYSICS.flightSideRestitution : PET_PHYSICS.wallRestitution
  const top = body.flies ? PET_PHYSICS.flightCeilingRestitution : PET_PHYSICS.wallRestitution
  let hit: PetStepResult['hit']
  const speed = Math.max(body.y < arena.ceiling ? -body.vy : 0, body.x < arena.left ? -body.vx : 0, body.x > arena.right ? body.vx : 0)
  if (!body.grounded && speed >= PET_PHYSICS.hurtSpeed)
    body.hurt = true
  if (!body.grounded && body.y < arena.ceiling) {
    body.y = arena.ceiling
    if (body.vy < 0) {
      body.vy = -body.vy * top
      hit = 'top'
    }
  }
  if (body.x < arena.left) {
    body.x = arena.left
    if (body.vx < 0) {
      body.vx = -body.vx * side
      hit = 'side'
    }
  }
  else if (body.x > arena.right) {
    body.x = arena.right
    if (body.vx > 0) {
      body.vx = -body.vx * side
      hit = 'side'
    }
  }
  if (body.flies && hit === 'side')
    body.vy -= Math.abs(body.vx) * PET_PHYSICS.flightSideLift
  return hit
}

/** Moves her by `dt` seconds. */
export function stepBody(previous: PetBody, dt: number, arena: PetArena): PetStepResult {
  const step = Math.min(Math.max(dt, 0), PET_PHYSICS.maxStep)
  const body = { ...previous }

  if (body.grounded) {
    body.vx *= Math.exp(-PET_PHYSICS.floorFriction * step)
    body.x += body.vx * step
    clampToArena(body, arena)
    if (Math.abs(body.vx) < PET_PHYSICS.restSpeed)
      body.vx = 0
    return { body, settled: body.vx === 0 }
  }

  body.vy = Math.min(body.vy + (body.flies ? PET_PHYSICS.flightGravity : PET_PHYSICS.gravity) * step, PET_PHYSICS.maxFallSpeed)
  body.x += body.vx * step
  body.y += body.vy * step
  const hit = clampToArena(body, arena)

  if (body.y < arena.floor)
    return { body, hit, settled: false }

  // She reached the floor. A release below it, such as over the taskbar, lifts her onto it.
  body.y = arena.floor
  body.flies = false
  const impact = Math.max(body.vy, 0)
  const hard = impact >= PET_PHYSICS.hardLandingSpeed
  if (hard && !body.bounced) {
    body.vy = -impact * PET_PHYSICS.bounceRestitution
    body.bounced = true
    return { body, landed: 'hard', settled: false }
  }

  body.vy = 0
  body.grounded = true
  // The first contact after a bounce is the end of the same landing, so it reports nothing new.
  const landed = body.bounced ? undefined : (hard ? 'hard' : 'soft')
  return { body, landed, grounded: true, settled: Math.abs(body.vx) < PET_PHYSICS.restSpeed }
}

interface Sample {
  t: number
  x: number
  y: number
}

/**
 * Follows the speed of the hand over the last moments of a drag.
 *
 * The loop adds the cursor on every tick, also when it does not move. So a hand that stops before the release reads
 * as still, and she drops instead of flying off.
 */
export function createVelocityTracker(windowMs = 80) {
  const samples: Sample[] = []
  return {
    add(t: number, x: number, y: number) {
      samples.push({ t, x, y })
      while (samples.length > 2 && t - samples[0].t > windowMs)
        samples.shift()
    },
    /** DIP per second. */
    velocity(): { x: number, y: number } {
      if (samples.length < 2)
        return { x: 0, y: 0 }
      const first = samples[0]
      const last = samples[samples.length - 1]
      const seconds = (last.t - first.t) / 1000
      if (seconds <= 0.005)
        return { x: 0, y: 0 }
      return { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds }
    },
    clear() {
      samples.length = 0
    },
  }
}
