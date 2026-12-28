import { describe, expect, it } from 'vitest'

import { keepHerOnScreen, resizeOnFeet } from './companion-bounds'

/** The display on the right of the laptop, in DIP. */
const workArea = { x: 1536, y: 0, width: 1920, height: 1032 }

describe('resizeOnFeet', () => {
  it('keeps the middle of the bottom edge', () => {
    expect(resizeOnFeet({ x: 1600, y: 300, width: 450, height: 600 }, { width: 478, height: 391 }))
      .toEqual({ x: 1586, y: 509, width: 478, height: 391 })
  })
})

describe('keepHerOnScreen', () => {
  it('stands her on the floor when the window of AIRI hung below the screen', () => {
    const below = resizeOnFeet({ x: 1406, y: 712, width: 914, height: 647 }, { width: 478, height: 391 })
    expect(below.y).toBe(968)
    expect(keepHerOnScreen(below, workArea)).toEqual({ x: 1624, y: 641, width: 478, height: 391 })
  })

  it('leaves her where she stands, with her soles a little below the floor', () => {
    const standing = { x: 1700, y: 661, width: 478, height: 391 }
    expect(keepHerOnScreen(standing, workArea)).toBe(standing)
  })

  it('leaves her in the air and at the side of the screen, where the window hangs over the edge', () => {
    const inTheAir = { x: 1536 - 180, y: 200, width: 478, height: 391 }
    expect(keepHerOnScreen(inTheAir, workArea)).toBe(inTheAir)
  })

  it('brings her back from beyond the sides and the top', () => {
    expect(keepHerOnScreen({ x: 3300, y: -300, width: 480, height: 400 }, workArea)).toEqual({ x: 3168, y: 0, width: 480, height: 400 })
  })
})
