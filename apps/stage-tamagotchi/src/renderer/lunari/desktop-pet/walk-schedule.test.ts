import { describe, expect, it } from 'vitest'

import { createWalkSchedule } from './walk-schedule'

/** Runs frames of a tenth of a second until she may go. @returns After how many seconds, or undefined within an hour. */
function waits(schedule: ReturnType<typeof createWalkSchedule>, busyFor = 0) {
  for (let frame = 1; frame <= 36_000; frame++) {
    if (schedule.update(0.1, frame / 10 <= busyFor))
      return frame / 10
  }
}

describe('createWalkSchedule', () => {
  it('waits for a random time within the range of the frequency', () => {
    for (const [frequency, shortest, longest] of [['rare', 300, 600], ['normal', 120, 240], ['often', 30, 90]] as const) {
      for (const [random, expected] of [[0, shortest], [0.5, (shortest + longest) / 2], [1, longest]]) {
        const schedule = createWalkSchedule(() => random)
        schedule.setFrequency(frequency)
        expect(waits(schedule)).toBeCloseTo(expected, 0)
        schedule.next()
        expect(waits(schedule)).toBeCloseTo(expected, 0)
      }
    }
  })

  it('never lets her go when it is off, and stops waiting once it is turned off', () => {
    const schedule = createWalkSchedule()
    expect(waits(schedule)).toBeUndefined()
    schedule.setFrequency('often')
    schedule.setFrequency('never')
    expect(waits(schedule)).toBeUndefined()
  })

  it('keeps her for a while after something held her, without a new wait', () => {
    const schedule = createWalkSchedule(() => 0)
    schedule.setFrequency('often')
    expect(waits(schedule, 5)).toBeCloseTo(30, 0)
    schedule.next()
    expect(waits(schedule, 60)).toBeCloseTo(80, 0)
  })

  it('does not send her at once when she shows again after a long time', () => {
    const schedule = createWalkSchedule(() => 0)
    schedule.setFrequency('often')
    expect(schedule.update(3600, false)).toBe(false)
  })
})
