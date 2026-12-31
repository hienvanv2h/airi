/** A walk along the floor: where to, and where she is after so long. */
import type { DesktopPetWalk } from '../../../shared/lunari/desktop-pet'

export interface WalkPlan {
  /** 1 is to the right. */
  way: 1 | -1
  /** In DIP. */
  distance: number
}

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
  const [left, right] = [room.left, room.right].map(far => far >= walk.shortest ? Math.min(far, walk.longest) : 0)
  if (left + right <= 0)
    return undefined
  const way = random() * (left + right) < right ? 1 : -1
  const far = way === 1 ? right : left
  return { way, distance: walk.shortest + random() * (far - walk.shortest) }
}

/**
 * How far she is after a time. Her speed grows evenly over `eases` and goes down over `eases` after `slowsAt`, as the
 * motion of her legs fades in and out.
 *
 * @param seconds - Since she started.
 * @param speed - Her full speed, in DIP per second.
 * @param eases - In seconds.
 * @param slowsAt - When she begins to stop, in seconds, at the earliest at full speed.
 */
export function walked(seconds: number, speed: number, eases: number, slowsAt = Infinity) {
  const rampTo = (time: number) => {
    const share = Math.min(1, Math.max(0, time / eases))
    return share * share * eases / 2 + Math.max(0, time - eases)
  }
  return speed * (rampTo(seconds) - rampTo(seconds - slowsAt))
}
