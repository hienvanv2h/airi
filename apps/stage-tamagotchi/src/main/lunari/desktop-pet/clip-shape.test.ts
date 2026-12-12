import { describe, expect, it } from 'vitest'

import { clipToWorkArea } from './clip-shape'

const full = { x: 0, y: 0, width: 1920, height: 1080 }
const bottomTaskbar = { bounds: full, workArea: { x: 0, y: 0, width: 1920, height: 1032 } }

describe('clipToWorkArea', () => {
  it('cuts the part of the window over a bottom taskbar', () => {
    expect(clipToWorkArea({ x: 100, y: 700, width: 300, height: 400 }, bottomTaskbar))
      .toEqual({ x: 0, y: 0, width: 300, height: 332 })
  })

  it('leaves a window above the taskbar whole', () => {
    expect(clipToWorkArea({ x: 100, y: 300, width: 300, height: 400 }, bottomTaskbar))
      .toEqual({ x: 0, y: 0, width: 300, height: 400 })
  })

  it('leaves the edges without a taskbar open, so a window across two displays keeps its other part', () => {
    expect(clipToWorkArea({ x: 1800, y: 300, width: 300, height: 400 }, bottomTaskbar))
      .toEqual({ x: 0, y: 0, width: 300, height: 400 })
  })

  it('cuts a taskbar on the left edge', () => {
    const left = { bounds: full, workArea: { x: 60, y: 0, width: 1860, height: 1080 } }
    expect(clipToWorkArea({ x: 0, y: 300, width: 300, height: 400 }, left))
      .toEqual({ x: 60, y: 0, width: 240, height: 400 })
  })

  it('cuts nothing when the taskbar hides itself', () => {
    expect(clipToWorkArea({ x: 100, y: 700, width: 300, height: 400 }, { bounds: full, workArea: full }))
      .toEqual({ x: 0, y: 0, width: 300, height: 400 })
  })
})
