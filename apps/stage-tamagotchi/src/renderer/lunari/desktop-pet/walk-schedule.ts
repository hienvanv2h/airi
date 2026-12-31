/** When she goes for a walk by herself: at a random moment within a range, and never right after something else. */

export type WalkFrequency = 'never' | 'rare' | 'normal' | 'often'

/** From one walk to the next, in seconds. */
const WAITS: Record<Exclude<WalkFrequency, 'never'>, readonly [shortest: number, longest: number]> = {
  rare: [300, 600],
  normal: [120, 240],
  often: [30, 90],
}
/** She stands at least this long after a grab, a reply or anything else that kept her, in seconds. */
const QUIET = 20
/** A frame after a longer gap, as when a window covered her, counts as this much, in seconds. */
const LONGEST_FRAME = 1

export function createWalkSchedule(random = Math.random) {
  let range: readonly [number, number] | undefined
  let left = Infinity

  /** Picks the moment of the next walk. */
  function next() {
    left = range ? range[0] + random() * (range[1] - range[0]) : Infinity
  }

  return {
    next,
    setFrequency(frequency: WalkFrequency) {
      range = frequency === 'never' ? undefined : WAITS[frequency]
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
        left = Math.max(left, QUIET)
      return left <= 0
    },
  }
}
