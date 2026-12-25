import { describe, expect, it } from 'vitest'

import { keepBoundsReachable } from './display'

/** The laptop, with a bigger display on its left at work and on its right at home. */
const laptop = { bounds: { x: 0, y: 0, width: 1536, height: 864 }, workArea: { x: 0, y: 0, width: 1536, height: 816 } }
const left = { bounds: { x: -1920, y: 7, width: 1920, height: 1080 }, workArea: { x: -1920, y: 7, width: 1920, height: 1032 } }
const right = { bounds: { x: 1536, y: 0, width: 1920, height: 1080 }, workArea: { x: 1536, y: 0, width: 1920, height: 1032 } }
const size = { width: 360, height: 479 }

describe('keepBoundsReachable', () => {
  it('keeps a window whose middle is on a display, even over an edge', () => {
    for (const bounds of [{ x: -346, y: 575, ...size }, { x: -1990, y: 100, ...size }, { x: 1400, y: 600, ...size }])
      expect(keepBoundsReachable(bounds, [laptop, left, right])).toBe(bounds)
  })

  it('moves a window from the display on the left at work to the laptop at home', () => {
    expect(keepBoundsReachable({ x: -346, y: 575, ...size }, [laptop, right])).toEqual({ x: 0, y: 337, ...size })
    expect(keepBoundsReachable({ x: -1700, y: 100, ...size }, [laptop, right])).toEqual({ x: 0, y: 100, ...size })
  })

  it('picks the nearest display, whatever their order', () => {
    const bounds = { x: 4000, y: 100, ...size }
    const moved = { x: 1536 + 1920 - 360, y: 100, ...size }
    expect(keepBoundsReachable(bounds, [laptop, right])).toEqual(moved)
    expect(keepBoundsReachable(bounds, [right, laptop])).toEqual(moved)
  })

  it('finds a window far below every display', () => {
    expect(keepBoundsReachable({ x: 700, y: 20971, ...size }, [laptop])).toEqual({ x: 700, y: 337, ...size })
  })

  it('leaves the bounds alone without a display', () => {
    const bounds = { x: -346, y: 575, ...size }
    expect(keepBoundsReachable(bounds, [])).toBe(bounds)
  })
})
