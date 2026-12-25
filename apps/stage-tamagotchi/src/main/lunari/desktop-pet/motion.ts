import type { BrowserWindow, Display, Rectangle } from 'electron'

import type { DesktopPetBodyBounds, DesktopPetRelease, DesktopPetStateChange } from '../../../shared/lunari/desktop-pet'
import type { PetArena, PetBody } from './physics'

import { screen } from 'electron'

import { createVelocityTracker, isThrow, releaseBody, stepBody } from './physics'

const TICK_MS = 16
/**
 * How far, in DIP, her ground may move off the floor she landed on and still stand on it, as when the scale changes.
 * Farther than this, something else moved the window, and she no longer stands there.
 */
const STANDING_REACH = 48
/** How far the edge of a window placed on the floor may be off it: a new window opens up to 5 DIP too tall at 125 %. */
const EDGE_ON_FLOOR = 8

/**
 * Moves one window while the user drags the character in it, and while she falls after the release.
 *
 * The main process owns the position of the window here. It reads the cursor on each tick, so the renderer sends no
 * IPC per frame, and a hand that leaves the window fast still drags her. The loop runs only while she moves.
 */
export function createPetMotion(window: BrowserWindow, emit: (change: DesktopPetStateChange) => void) {
  let bodyBounds: DesktopPetBodyBounds | undefined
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
  /** The screen y of the floor she landed on, while she still stands there. */
  let standingOn: number | undefined
  /** The work area of the display she falls on, picked at the release. */
  let workArea: Rectangle | undefined
  const hand = createVelocityTracker()

  /** The box of her body in the window. Before the renderer reports it, the whole window. */
  function bodyInWindow(): DesktopPetBodyBounds {
    if (bodyBounds)
      return bodyBounds
    const bounds = window.getBounds()
    return { left: 0, top: 0, right: bounds.width, bottom: bounds.height, ground: bounds.height }
  }

  /** The point under her feet, which the physics moves: the middle of her body, on her ground, in the window. */
  function feetInWindow() {
    const box = bodyInWindow()
    return { x: (box.left + box.right) / 2, y: box.ground }
  }

  /**
   * The arena of her feet on the display of the release. Her body sets the margins, so her head stops at the top of the
   * screen and her sides at its edges. It follows her pose, so a raised arm reaches the top first.
   */
  function arenaOf(area: Rectangle): PetArena {
    const box = bodyInWindow()
    const halfWidth = Math.max(0, (box.right - box.left) / 2)
    const height = Math.max(0, box.ground - box.top)
    const left = area.x + halfWidth
    const right = Math.max(left, area.x + area.width - halfWidth)
    const floor = area.y + area.height
    return { left, right, ceiling: Math.min(area.y + height, floor), floor }
  }

  // NOTICE:
  // With display scaling, a size in DIP rounds to device pixels, so setting the size the window reports can grow it by
  // a pixel (seen at 125%: 558 → 559). Every move passes one remembered size, so drags never add up to a bigger window.
  function moveTo(x: number, y: number) {
    // A bad box (a sole projected behind the camera) must never fling the window off every display.
    if (window.isDestroyed() || !Number.isFinite(x) || !Number.isFinite(y) || size.width <= 0 || size.height <= 0)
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

    if (state === 'falling' && body && workArea) {
      const result = stepBody(body, dt, arenaOf(workArea))
      body = result.body
      const local = feetInWindow()
      moveTo(body.x - local.x, body.y - local.y)
      if (result.landed)
        emit({ state: 'falling', landing: result.landed })
      else if (result.grounded)
        emit({ state: 'falling', touchdown: true })
      if (result.settled) {
        stopLoop()
        standingOn = body.grounded ? workArea.y + workArea.height : undefined
        body = undefined
        setState({ state: 'idle' })
      }
    }
  }

  /**
   * Stands her again on the floor of a display whose work area changed while she stood on it: the taskbar hid itself,
   * came back, moved to another edge, or the resolution changed. She also stays between its new sides.
   */
  function onDisplayChanged(_event: unknown, display: Display, changed: string[]) {
    if (standingOn === undefined || state !== 'idle' || window.isDestroyed())
      return
    if (!changed.includes('workArea') && !changed.includes('bounds'))
      return
    const bounds = window.getBounds()
    if (screen.getDisplayMatching(bounds).id !== display.id)
      return
    const area = display.workArea
    const arena = arenaOf(area)
    const feet = feetInWindow()
    const x = Math.min(arena.right, Math.max(arena.left, bounds.x + feet.x))
    standingOn = area.y + area.height
    rememberSize(bounds)
    moveTo(x - feet.x, standingOn - feet.y)
  }

  screen.on('display-metrics-changed', onDisplayChanged)

  /** Keeps her ground on the floor she landed on when it moves in the window, as a new scale does. */
  function keepStanding() {
    if (state !== 'idle' || !bodyBounds || window.isDestroyed())
      return
    const bounds = window.getBounds()
    if (standingOn === undefined) {
      // A window brought back from a display that is gone lies with its edge on the floor, so her feet hang above it.
      const { workArea: area } = screen.getDisplayMatching(bounds)
      const floor = area.y + area.height
      if (Math.abs(bounds.y + bounds.height - floor) > EDGE_ON_FLOOR)
        return
      standingOn = floor
    }
    const gap = standingOn - (bounds.y + bodyBounds.ground)
    if (Math.abs(gap) < 1)
      return
    if (Math.abs(gap) > STANDING_REACH) {
      standingOn = undefined
      return
    }
    rememberSize(bounds)
    moveTo(bounds.x, bounds.y + gap)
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

    setBodyBounds(next: DesktopPetBodyBounds) {
      if (![next.left, next.top, next.right, next.bottom, next.ground].every(Number.isFinite))
        return
      bodyBounds = next
      keepStanding()
    },

    /**
     * Forgets her: the loop stops, and she no longer stands anywhere. Companion mode calls it when it ends, so the
     * window, back to its own size and place, never moves by itself again.
     */
    stop() {
      stopLoop()
      body = undefined
      standingOn = undefined
      workArea = undefined
      bodyBounds = undefined
      movedSize = undefined
      hand.clear()
      if (state !== 'idle')
        setState({ state: 'idle' })
    },

    grabStart(): boolean {
      if (window.isDestroyed())
        return false
      const bounds = window.getBounds()
      if (fillsItsDisplay(bounds))
        return false
      // A grab can catch her in the air. The fall stops, and the hand takes over from where she is.
      body = undefined
      standingOn = undefined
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
      workArea = screen.getDisplayNearestPoint({ x: Math.round(start.x), y: Math.round(start.y) }).workArea
      body = releaseBody(start.x, start.y, velocity, release.throwStrength)
      setState({ state: 'falling', thrown: isThrow(velocity, release.throwStrength) })
      startLoop()
    },

    dispose() {
      stopLoop()
      screen.off('display-metrics-changed', onDisplayChanged)
    },
  }
}

export type PetMotion = ReturnType<typeof createPetMotion>
