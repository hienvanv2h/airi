/** A walk along the floor: where to, and how she speeds up and slows down on it. */
import type { DesktopPetWalk } from '../../../shared/lunari/desktop-pet'

export interface WalkPlan {
  /** 1 is to the right. */
  way: 1 | -1
  /** In DIP. */
  distance: number
}

/** How often she only takes a few steps, and how often she goes all the way to the edge. Else she stops anywhere. */
const SHORT = 0.5
const TO_THE_EDGE = 0.25

/**
 * Picks a side and a distance at random. A side with more room is taken more often, one without enough room never.
 *
 * @param room - How far she can go to each side, in DIP.
 * @param room.left - To the left.
 * @param room.right - To the right.
 * @param walk - What she asked for.
 * @returns Undefined when neither side has room for the shortest walk.
 */
export function planWalk(room: { left: number, right: number }, walk: DesktopPetWalk, random = Math.random): WalkPlan | undefined {
  const [left, right] = [room.left, room.right].map(far => far >= walk.shortest ? far : 0)
  if (left + right <= 0)
    return undefined
  const way = random() * (left + right) < right ? 1 : -1
  const edge = way === 1 ? right : left
  const kind = random()
  if (kind >= 1 - TO_THE_EDGE)
    return { way, distance: edge }
  const farthest = kind < SHORT ? Math.min(edge, walk.longest) : edge
  return { way, distance: walk.shortest + random() * (farthest - walk.shortest) }
}

/** How far she is on a walk, and how fast she goes now. */
export interface WalkStride {
  /** In DIP. */
  gone: number
  /** The share of her full speed, 0 to 1. */
  pace: number
}

/**
 * Takes her on by one step. Her speed grows and goes down evenly, as the motion of her legs fades in and out.
 *
 * @param at - Where she is and how fast she goes.
 * @param dt - The time of the step, in seconds.
 * @param speed - Her full speed, in DIP per second.
 * @param ramp - How long she takes from standing to full speed, in seconds, or from there to standing when negative.
 */
export function stride(at: WalkStride, dt: number, speed: number, ramp: number): WalkStride {
  const pace = Math.min(1, Math.max(0, at.pace + dt / ramp))
  return { pace, gone: at.gone + speed * dt * (at.pace + pace) / 2 }
}
