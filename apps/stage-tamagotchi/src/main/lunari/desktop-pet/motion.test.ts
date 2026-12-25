import type { BrowserWindow, Rectangle } from 'electron'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createPetMotion } from './motion'

const workArea = { x: 0, y: 0, width: 1536, height: 816 }

// NOTICE: Vitest runs outside Electron, whose module has no `screen` there.
vi.mock('electron', () => ({
  screen: { getDisplayMatching: vi.fn(() => ({ workArea })), off: vi.fn(), on: vi.fn() },
}))

describe('createPetMotion', () => {
  let bounds: Rectangle
  /** Her feet are 15 above the bottom edge of the window. */
  const body = { left: 100, top: 40, right: 260, bottom: 464, ground: 464 }

  function motion() {
    return createPetMotion({
      getBounds: () => bounds,
      isDestroyed: () => false,
      setBounds: (next: Rectangle) => { bounds = next },
    } as unknown as BrowserWindow, vi.fn())
  }

  beforeEach(() => {
    bounds = { x: 0, y: 337, width: 360, height: 479 }
  })

  it('stands her on the floor when the edge of the window lies on it', () => {
    motion().setBodyBounds(body)
    expect(bounds).toEqual({ x: 0, y: 352, width: 360, height: 479 })
  })

  it('still does when display scaling opened the window a little too tall', () => {
    bounds.height = 484
    motion().setBodyBounds({ ...body, bottom: 469, ground: 469 })
    expect(bounds).toEqual({ x: 0, y: 347, width: 360, height: 484 })
  })

  it('never moves a window that floats above the floor', () => {
    bounds.y = 300
    motion().setBodyBounds(body)
    expect(bounds.y).toBe(300)
  })
})
