import type { BrowserWindow, Rectangle } from 'electron'

import type { DesktopPetFeet, DesktopPetRelease, DesktopPetStateChange } from '../../../shared/lunari/desktop-pet'
import type { PetArena, PetBody } from './physics'

import { screen } from 'electron'

import { createVelocityTracker, isThrow, releaseBody, stepBody } from './physics'

/** How close her feet may come to a side of the screen, so most of her stays visible. */
const SIDE_MARGIN = 40
const TICK_MS = 16

/**
 * Moves one window while the user drags the character in it, and while she falls after the release.
 *
 * The main process owns the position of the window here. It reads the cursor on each tick, so the renderer sends no
 * IPC per frame, and a hand that leaves the window fast still drags her. The loop runs only while she moves.
 */
export function createPetMotion(window: BrowserWindow, emit: (change: DesktopPetStateChange) => void) {
  let feet: DesktopPetFeet | undefined
  let state: DesktopPetStateChange['state'] = 'idle'
  let timer: ReturnType<typeof setInterval> | undefined
  let lastTick = 0
  /** The size that every move passes, see `moveTo`. */
  let size = { width: 0, height: 0 }
  /** What the window reports after a move with `size`. While it still reports that, the user has not resized it. */
  let movedSize: { width: number, height: number } | undefined
  /** The cursor relative to the window corner when the drag began. */
  let grabOffset = { x: 0, y: 0 }
  let body: PetBody | undefined
  let arena: PetArena | undefined
  const hand = createVelocityTracker()

  /** The point under her feet in the window. Before the renderer reports it, the bottom middle of the window. */
  function feetInWindow(): DesktopPetFeet {
    if (feet)
      return feet
    const bounds = window.getBounds()
    return { x: bounds.width / 2, y: bounds.height }
  }

  // NOTICE:
  // With display scaling, a size in DIP rounds to device pixels, so setting the size the window reports can grow it by
  // a pixel (seen at 125%: 558 → 559). Every move passes one remembered size, so drags never add up to a bigger window.
  function moveTo(x: number, y: number) {
    if (window.isDestroyed())
      return
    window.setBounds({ x: Math.round(x), y: Math.round(y), width: size.width, height: size.height })
    if (!movedSize) {
      const { width, height } = window.getBounds()
      movedSize = { width, height }
    }
  }

  /** Keeps the remembered size unless the user resized the window since the last drag. */
  function rememberSize(bounds: Rectangle) {
    const unchanged = movedSize
      && Math.abs(bounds.width - movedSize.width) <= 1
      && Math.abs(bounds.height - movedSize.height) <= 1
    if (unchanged)
      return
    size = { width: bounds.width, height: bounds.height }
    movedSize = undefined
  }

  function setState(change: DesktopPetStateChange) {
    state = change.state
    emit(change)
  }

  function stopLoop() {
    if (timer)
      clearInterval(timer)
    timer = undefined
  }

  function startLoop() {
    if (timer)
      return
    lastTick = performance.now()
    timer = setInterval(tick, TICK_MS)
  }

  function tick() {
    if (window.isDestroyed()) {
      stopLoop()
      return
    }
    const now = performance.now()
    const dt = (now - lastTick) / 1000
    lastTick = now

    if (state === 'grabbed') {
      const cursor = screen.getCursorScreenPoint()
      hand.add(now, cursor.x, cursor.y)
      moveTo(cursor.x - grabOffset.x, cursor.y - grabOffset.y)
      return
    }

    if (state === 'falling' && body && arena) {
      const result = stepBody(body, dt, arena)
      body = result.body
      const local = feetInWindow()
      moveTo(body.x - local.x, body.y - local.y)
      if (result.landed)
        emit({ state: 'falling', landing: result.landed })
      if (result.settled) {
        stopLoop()
        body = undefined
        setState({ state: 'idle' })
      }
    }
  }

  /** The work area of the display under her feet: the floor is the top of the taskbar. */
  function arenaAt(point: { x: number, y: number }): PetArena {
    const workArea = screen.getDisplayNearestPoint({ x: Math.round(point.x), y: Math.round(point.y) }).workArea
    const left = workArea.x + SIDE_MARGIN
    const right = Math.max(left, workArea.x + workArea.width - SIDE_MARGIN)
    return { left, right, floor: workArea.y + workArea.height }
  }

  /** A window that fills its display is in AIRI's fullscreen mode. Dragging it would break that mode. */
  function fillsItsDisplay(bounds: Rectangle) {
    const display = screen.getDisplayMatching(bounds).bounds
    return bounds.width >= display.width && bounds.height >= display.height
  }

  return {
    get state() {
      return state
    },

    setFeet(next: DesktopPetFeet) {
      feet = next
    },

    grabStart(): boolean {
      if (window.isDestroyed())
        return false
      const bounds = window.getBounds()
      if (fillsItsDisplay(bounds))
        return false
      // A grab can catch her in the air. The fall stops, and the hand takes over from where she is.
      body = undefined
      rememberSize(bounds)
      const cursor = screen.getCursorScreenPoint()
      grabOffset = { x: cursor.x - bounds.x, y: cursor.y - bounds.y }
      hand.clear()
      hand.add(performance.now(), cursor.x, cursor.y)
      setState({ state: 'grabbed' })
      startLoop()
      return true
    },

    grabEnd(release: DesktopPetRelease) {
      if (state !== 'grabbed')
        return
      const velocity = hand.velocity()
      hand.clear()
      if (!release.gravity || window.isDestroyed()) {
        stopLoop()
        setState({ state: 'idle' })
        return
      }
      const bounds = window.getBounds()
      const local = feetInWindow()
      const start = { x: bounds.x + local.x, y: bounds.y + local.y }
      // One display for now: the one under her feet at the release. She does not fly over to another.
      arena = arenaAt(start)
      body = releaseBody(start.x, start.y, velocity, release.throwStrength)
      setState({ state: 'falling', thrown: isThrow(velocity, release.throwStrength) })
      startLoop()
    },

    dispose() {
      stopLoop()
    },
  }
}

export type PetMotion = ReturnType<typeof createPetMotion>
