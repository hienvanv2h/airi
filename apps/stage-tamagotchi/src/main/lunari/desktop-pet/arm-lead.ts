/**
 * Leading her by the hand: she keeps her feet on the floor while the pointer is within the reach of her arm, slides
 * along once it pulls her sideways past that, and leaves the floor only when it goes higher than her arm can stretch.
 * Pure, so it is testable. Units are DIP, y down.
 */
import type { DesktopPetArm } from '../../../shared/lunari/desktop-pet'

import { upperArmOut } from '../../../shared/lunari/desktop-pet'

/** Once lifted, the pointer comes down this far below the full stretch before her feet count as back on the floor. */
const LAND_MARGIN = 8
/** Pulled down, her hand cannot follow the pointer; she still lets it go this far to the side, as a part of the reach. */
const LEAST_SIDE_REACH = 0.45
/** Across her body the arm goes round the front of her, less so from this part of the reach under her shoulder upward. */
const ROUND_BELOW = 0.3
/** Hanging down it lies beside her chest, not before it: her shoulder stays this far to the inside, as a part of that way. */
const BESIDE = 0.15

/**
 * Whether the pointer lifts her off the floor.
 *
 * @param cursorY - The pointer on the screen.
 * @param standY - The top of the window when she stands.
 * @param arm - The arm she is held by.
 * @param lifted - Whether it lifts her already.
 */
export function liftsHer(cursorY: number, standY: number, arm: DesktopPetArm, lifted: boolean) {
  return standY + arm.y - cursorY > arm.reach - (lifted ? LAND_MARGIN : 0)
}

/** The left edge of the window while she stands: where it is, or just far enough along for her arm to reach. */
export function leadAlong(cursor: { x: number, y: number }, windowX: number, standY: number, arm: DesktopPetArm) {
  const up = standY + arm.y - cursor.y
  const low = Math.min(1, Math.max(0, (1 - up / arm.reach) / (1 + ROUND_BELOW)))
  const depth = Math.min(arm.reach, Math.abs(arm.across)) * low
  const straight = Math.sqrt(Math.max(0, arm.reach ** 2 - up ** 2))
  const round = Math.sqrt(Math.max(0, arm.reach ** 2 - up ** 2 - depth ** 2))
  const side = up < 0 ? Math.max(straight, arm.reach * LEAST_SIDE_REACH) : straight
  const across = arm.upper ? -upperArmOut(up, arm.reach) : round - BESIDE * Math.abs(arm.across) * low ** 2
  const shoulder = windowX + arm.x
  const toLeft = arm.across < 0 ? across : side
  const toRight = arm.across > 0 ? across : side
  return Math.min(cursor.x + toLeft, Math.max(cursor.x - toRight, shoulder)) - arm.x
}
