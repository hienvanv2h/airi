import type { BrowserWindow, Rectangle } from 'electron'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createPetMotion } from './motion'

const cursor = { x: 200, y: 500 }
const workArea = { x: 0, y: 0, width: 1536, height: 816 }

// NOTICE: Vitest runs outside Electron, whose module has no `screen` there.
vi.mock('electron', () => ({
  screen: {
    getCursorScreenPoint: vi.fn(() => cursor),
    getDisplayMatching: vi.fn(() => ({ bounds: { ...workArea, height: 864 }, workArea })),
    getDisplayNearestPoint: vi.fn(() => ({ workArea })),
    off: vi.fn(),
    on: vi.fn(),
  },
}))

describe('createPetMotion', () => {
  let bounds: Rectangle
  /** Her feet are 15 above the bottom edge of the window. */
  const body = { left: 100, top: 40, right: 260, bottom: 464, ground: 464 }

  function motion(emit = vi.fn()) {
    return createPetMotion({
      getBounds: () => bounds,
      isDestroyed: () => false,
      setBounds: (next: Rectangle) => { bounds = next },
    } as unknown as BrowserWindow, emit)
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

  it('falls from the air when told to come down, and stays when she stands on the floor', () => {
    vi.useFakeTimers()
    const emit = vi.fn()
    const pet = motion(emit)
    bounds = { x: 600, y: 100, width: 360, height: 479 }
    // Where she stands is not known yet.
    expect(pet.comeDown()).toBe(false)
    pet.setBodyBounds(body)
    expect(pet.comeDown()).toBe(true)
    expect(pet.comeDown()).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(pet.state).toBe('idle')
    expect(bounds).toEqual({ x: 600, y: 352, width: 360, height: 479 })
    emit.mockClear()
    expect(pet.comeDown()).toBe(false)
    expect(emit).not.toHaveBeenCalled()
    pet.dispose()
    vi.useRealTimers()
  })

  it('keeps the point she is held by under the cursor as her pose moves it', () => {
    const pet = motion()
    pet.moveGrab({ x: 210, y: 13 })
    expect(bounds).toEqual({ x: 0, y: 337, width: 360, height: 479 })
    pet.grabStart()
    pet.moveGrab({ x: 210, y: 13 })
    expect(bounds).toEqual({ x: -10, y: 487, width: 360, height: 479 })
    pet.moveGrab({ x: Number.NaN, y: 0 })
    expect(bounds.y).toBe(487)
    pet.dispose()
  })

  describe('walking', () => {
    /** Her middle is 180 from the left of the window, and she takes 80 to each side of it. */
    const wish = { speed: 100, shortest: 190, longest: 700, eases: 0.8 }
    const emit = vi.fn()
    let pet: ReturnType<typeof createPetMotion>

    beforeEach(() => {
      vi.useFakeTimers()
      vi.spyOn(Math, 'random').mockReturnValue(0.4)
      emit.mockClear()
      bounds = { x: 0, y: 352, width: 360, height: 479 }
      pet = motion(emit)
      pet.setBodyBounds(body)
    })

    afterEach(() => {
      pet.dispose()
      vi.restoreAllMocks()
      vi.useRealTimers()
    })

    it('goes along the floor to the side with room, slows down and stands', () => {
      expect(pet.walk(wish)).toBe(true)
      expect(emit).toHaveBeenLastCalledWith({ state: 'walking', walk: { way: 1, stops: false } })
      vi.advanceTimersByTime(2000)
      expect(bounds.x).toBeGreaterThan(150)
      expect(bounds.x).toBeLessThan(162)
      expect(bounds.y).toBe(352)
      vi.advanceTimersByTime(8000)
      expect(emit.mock.calls.slice(-2)).toEqual([[{ state: 'walking', walk: { way: 1, stops: true } }], [{ state: 'idle' }]])
      expect(Math.abs(bounds.x - 394)).toBeLessThan(4)
      expect(bounds).toMatchObject({ y: 352, width: 360, height: 479 })
    })

    it('goes all the way to the edge of the screen, and not past it', () => {
      const random = vi.spyOn(Math, 'random')
      random.mockReturnValueOnce(0.999).mockReturnValueOnce(0.9)
      bounds.x = 950
      pet.walk(wish)
      vi.advanceTimersByTime(20000)
      expect(pet.state).toBe('idle')
      expect(bounds.x + body.left).toBeGreaterThanOrEqual(0)
      expect(bounds.x + body.left).toBeLessThan(5)

      random.mockReturnValueOnce(0).mockReturnValueOnce(0.9)
      pet.walk(wish)
      vi.advanceTimersByTime(30000)
      expect(pet.state).toBe('idle')
      expect(bounds.x + body.right).toBeLessThanOrEqual(workArea.width)
      expect(bounds.x + body.right).toBeGreaterThan(workArea.width - 5)
    })

    it('stays when she has no room, or stands on no floor', () => {
      expect(pet.walk({ ...wish, shortest: 1400, longest: 1500 })).toBe(false)
      expect(pet.walk({ ...wish, speed: Number.NaN })).toBe(false)
      bounds.y = 100
      expect(pet.walk(wish)).toBe(false)
      expect(emit).not.toHaveBeenCalled()
    })

    it('slows down at once when asked to stop', () => {
      pet.walk(wish)
      vi.advanceTimersByTime(1500)
      const { x } = bounds
      pet.stopWalk()
      vi.advanceTimersByTime(900)
      expect(pet.state).toBe('idle')
      expect(bounds.x - x).toBeGreaterThan(35)
      expect(bounds.x - x).toBeLessThan(48)
    })

    it('stops faster when another motion takes her legs, also while she slows down already', () => {
      for (const [before, stops] of [[1500, 1], [300, 1], [1500, 2]]) {
        pet.walk(wish)
        vi.advanceTimersByTime(before)
        if (stops === 2) {
          pet.stopWalk()
          vi.advanceTimersByTime(200)
        }
        const { x } = bounds
        emit.mockClear()
        pet.stopWalk({ within: 0.35 })
        vi.advanceTimersByTime(400)
        expect(pet.state).toBe('idle')
        expect(emit).toHaveBeenCalledTimes(stops === 2 ? 1 : 2)
        expect(bounds.x - x).toBeLessThan(20)
        expect(bounds.x).toBeGreaterThanOrEqual(x)
      }
    })

    it('ends with a grab', () => {
      pet.walk(wish)
      vi.advanceTimersByTime(1000)
      pet.grabStart()
      expect(emit.mock.calls.slice(-2)).toEqual([[{ state: 'idle' }], [{ state: 'grabbed' }]])
    })
  })

  describe('held by an arm', () => {
    /** Her shoulder stands at 210, 484 on the screen, and she reaches 100 far. */
    const arm = { x: 210, y: 132, reach: 100, across: -68, upper: false }
    const emit = vi.fn()
    let pet: ReturnType<typeof createPetMotion>

    function pointer(x: number, y: number) {
      Object.assign(cursor, { x, y })
      vi.advanceTimersByTime(32)
    }

    beforeEach(() => {
      vi.useFakeTimers()
      emit.mockClear()
      bounds = { x: 0, y: 352, width: 360, height: 479 }
      Object.assign(cursor, { x: 240, y: 570 })
      pet = motion(emit)
      pet.setBodyBounds(body)
      pet.grabStart(arm)
    })

    afterEach(() => {
      pet.dispose()
      vi.useRealTimers()
      Object.assign(cursor, { x: 200, y: 500 })
    })

    it('stands still while the pointer is within her reach', () => {
      for (const [x, y] of [[240, 560], [235, 484], [215, 400], [190, 392]])
        pointer(x, y)
      expect(bounds).toEqual({ x: 0, y: 352, width: 360, height: 479 })
      expect(emit).not.toHaveBeenCalled()
    })

    it('comes along on the floor when pulled sideways past it', () => {
      pointer(400, 484)
      expect(bounds).toEqual({ x: 90, y: 352, width: 360, height: 479 })
      expect(emit).not.toHaveBeenCalled()
      pet.grabEnd({ gravity: true, throwStrength: 1 })
      expect(pet.state).toBe('idle')
      expect(bounds.y).toBe(352)
    })

    it('comes along sooner when pulled across her body', () => {
      pointer(120, 484)
      expect(bounds.x).toBeLessThan(0)
      expect(bounds.x).toBeGreaterThan(-90)
      expect(bounds.y).toBe(352)
    })

    it('comes along soon when pulled across her by the upper arm', () => {
      pet.grabEnd({ gravity: true, throwStrength: 1 })
      Object.assign(cursor, { x: 240, y: 570 })
      pet.grabStart({ ...arm, upper: true })
      // Out from her shoulder, the arm alone follows.
      pointer(290, 500)
      expect(bounds.x).toBe(0)
      // Hanging, the arm swings a little to the inside first.
      pointer(206, 570)
      expect(bounds.x).toBe(0)
      pointer(200, 570)
      expect(bounds.x).toBe(-5)
      // At the height of her shoulder it has to stay 25 out.
      pointer(210, 484)
      expect(bounds).toEqual({ x: -25, y: 352, width: 360, height: 479 })
      pointer(110, 484)
      expect(bounds.x).toBe(-125)
    })

    it('is lifted once the pointer goes higher than she reaches, and set down on her feet again', () => {
      pointer(210, 380)
      expect(emit).toHaveBeenLastCalledWith({ state: 'grabbed' })
      pet.moveGrab({ x: 210, y: 28 })
      pointer(210, 300)
      expect(bounds.y).toBe(272)
      // Never through the floor on the way down.
      pointer(210, 391)
      expect(bounds.y).toBe(352)
      expect(pet.state).toBe('grabbed')
      pointer(210, 420)
      expect(bounds.y).toBe(352)
      expect(emit).toHaveBeenLastCalledWith({ state: 'idle' })
    })
  })

  describe('put down on a window', () => {
    const emit = vi.fn()
    /** Sitting, she is 180 over her soles at most and needs 150 over the edge. */
    const seated = { ...body, seat: { x: 180, y: 340, headroom: 150, halfWidth: 45 } }
    let pet: ReturnType<typeof createPetMotion>
    let edge: { x: number, y: number, width: number, maximized: boolean } | undefined
    let front: { id: number, bounds: Rectangle, maximized: boolean, fullscreen?: boolean }[]
    let pinned: boolean
    const keepBehind = vi.fn(() => true)
    let onMove: () => void
    let onCheck: () => void
    const unfollow = vi.fn()
    const edges = {
      list: () => [...front, ...(edge ? [{ id: 7, bounds: { x: edge.x, y: edge.y, width: edge.width, height: 300 }, maximized: edge.maximized }] : [])],
      pointOn: (_: number, offset: number) => edge && { ...edge, x: edge.x + offset },
      follow: (_: number, move: () => void, check: () => void) => {
        onMove = move
        onCheck = check
        return unfollow
      },
      keepInFront: vi.fn(),
      keepBehind,
      isOnDesktop: () => true,
    }

    /** Holds her at a place, still, and lets go. */
    function putDown(x: number, y: number, release = {}) {
      Object.assign(cursor, { x: 500, y: 300 })
      bounds = { x: 400, y: 200, width: 360, height: 479 }
      pet.grabStart()
      Object.assign(cursor, { x, y })
      vi.advanceTimersByTime(400)
      pet.grabEnd({ gravity: true, throwStrength: 1, hips: { x: 180, y: 250 }, ...release })
    }

    beforeEach(() => {
      vi.useFakeTimers()
      emit.mockClear()
      unfollow.mockClear()
      front = []
      pinned = true
      edge = { x: 300, y: 400, width: 700, maximized: false }
      pet = createPetMotion({
        getBounds: () => bounds,
        isAlwaysOnTop: () => pinned,
        isDestroyed: () => false,
        setBounds: (next: Rectangle) => { bounds = next },
      } as unknown as BrowserWindow, emit, undefined, () => edges)
      pet.setBodyBounds(seated)
    })

    afterEach(() => {
      pet.dispose()
      vi.useRealTimers()
      Object.assign(cursor, { x: 200, y: 500 })
    })

    it('sits on its edge and moves along with it', () => {
      putDown(500, 200)
      expect(pet.state).toBe('seated')
      vi.advanceTimersByTime(500)
      // Her middle stays where she was put down, her seat is on the edge.
      expect(bounds).toMatchObject({ x: 400, y: 60 })
      edge = { ...edge!, x: 350, y: 500 }
      onMove()
      expect(bounds).toMatchObject({ x: 450, y: 160 })
    })

    it('falls when the window goes, or is dragged too high for her', () => {
      for (const next of [undefined, { x: 300, y: 140, width: 700, maximized: false }, { x: 300, y: 400, width: 700, maximized: true }, { x: 300, y: 400, width: 60, maximized: false }]) {
        edge = { x: 300, y: 400, width: 700, maximized: false }
        putDown(500, 200)
        expect(pet.state).toBe('seated')
        edge = next
        onMove()
        expect(pet.state).toBe('falling')
        expect(unfollow).toHaveBeenCalled()
        vi.advanceTimersByTime(3000)
        expect(pet.state).toBe('idle')
        expect(bounds.y + body.ground).toBe(workArea.height)
      }
      expect(emit).not.toHaveBeenCalledWith(expect.objectContaining({ thrown: true }))
    })

    it('waits behind another window when she is not pinned, but not behind an app in full screen', () => {
      putDown(500, 200)
      pinned = false
      front = [{ id: 8, bounds: { x: 0, y: 0, width: 1536, height: 864 }, maximized: true }]
      for (let i = 0; i < 9; i++)
        onCheck()
      expect(pet.state).toBe('seated')
      expect(keepBehind).toHaveBeenLastCalledWith(8, 7)
      front = [{ ...front[0], fullscreen: true }]
      for (let i = 0; i < 3; i++)
        onCheck()
      expect(pet.state).toBe('falling')
    })

    it('falls when she cannot go behind the window over her seat', () => {
      putDown(500, 200)
      pinned = false
      keepBehind.mockReturnValueOnce(false).mockReturnValueOnce(false).mockReturnValueOnce(false)
      front = [{ id: 8, bounds: { x: 0, y: 0, width: 1500, height: 800 }, maximized: false }]
      for (let i = 0; i < 3; i++)
        onCheck()
      expect(pet.state).toBe('falling')
    })

    it('falls when she is pinned and another window stays over her seat, not when one passes', () => {
      putDown(500, 200)
      front = [{ id: 8, bounds: { x: 0, y: 0, width: 1500, height: 800 }, maximized: false }]
      onCheck()
      front = []
      onCheck()
      expect(pet.state).toBe('seated')
      front = [{ id: 8, bounds: { x: 0, y: 0, width: 1500, height: 800 }, maximized: false }]
      for (let i = 0; i < 3; i++)
        onCheck()
      expect(pet.state).toBe('falling')
    })

    it('hangs from the hand that takes her off', () => {
      putDown(500, 200)
      vi.advanceTimersByTime(500)
      pet.grabStart({ x: 210, y: 132, reach: 100, across: -68, upper: false })
      expect(pet.state).toBe('grabbed')
      expect(unfollow).toHaveBeenCalledOnce()
    })

    it('does not sit when she is thrown, let go elsewhere, or the option is off', () => {
      putDown(500, 200, { hips: undefined })
      expect(pet.state).toBe('falling')
      pet.stop()
      pet.setBodyBounds(seated)
      putDown(500, 600)
      expect(pet.state).toBe('falling')
      pet.stop()
      pet.setBodyBounds(seated)
      pet.grabStart()
      for (let x = 500; x < 620; x += 15) {
        cursor.x = x
        vi.advanceTimersByTime(16)
      }
      pet.grabEnd({ gravity: true, throwStrength: 1, hips: { x: 180, y: 250 } })
      expect(pet.state).toBe('falling')
    })
  })
})
