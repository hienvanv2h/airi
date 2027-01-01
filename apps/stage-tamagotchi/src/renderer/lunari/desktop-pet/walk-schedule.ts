/** When she goes for a walk, or moves a little where she sits on a window: at a random moment within a range, and never right after something else. */

import type { DesktopPetMotionState } from '../../../shared/lunari/desktop-pet'

export type WalkFrequency = 'never' | 'rare' | 'normal' | 'often'

type Waits = Record<Exclude<WalkFrequency, 'never'>, readonly [shortest: number, longest: number]>

/** From one walk to the next, in seconds. */
const WAITS: Waits = {
  rare: [300, 600],
  normal: [120, 240],
  often: [30, 90],
}
/** She stands at least this long after a grab, a reply or anything else that kept her, in seconds. */
const QUIET = 20
/** The same for what she does on her seat, from the end of one to the next: these are small, so they come more often. */
export const SEAT_WAITS: Waits = {
  rare: [60, 120],
  normal: [20, 50],
  often: [6, 18],
}
export const SEAT_QUIET = 4
/** A frame after a longer gap, as when a window covered her, counts as this much, in seconds. */
const LONGEST_FRAME = 1

/** Whether she stands or sits at rest, so she may act by herself. */
export function isAtRest(state: DesktopPetMotionState) {
  return state === 'idle' || state === 'seated'
}

export function createWalkSchedule(random = Math.random, waits = WAITS, quiet = QUIET) {
  let range: readonly [number, number] | undefined
  let left = Infinity

  /** Picks the moment of the next walk. */
  function next() {
    left = range ? range[0] + random() * (range[1] - range[0]) : Infinity
  }

  return {
    next,
    setFrequency(frequency: WalkFrequency) {
      range = frequency === 'never' ? undefined : waits[frequency]
      next()
    },
    /**
     * Counts down, only while she is drawn.
     *
     * @param dt - Since the last frame, in seconds.
     * @param busy - Whether something keeps her now.
     * @returns Whether she may go. It stays so until `next` is called.
     */
    update(dt: number, busy: boolean) {
      left -= Math.min(dt, LONGEST_FRAME)
      if (busy)
        left = Math.max(left, quiet)
      return left <= 0
    },
  }
}
