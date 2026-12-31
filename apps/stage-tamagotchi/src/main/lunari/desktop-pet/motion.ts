import type { BrowserWindow, Display, Rectangle } from 'electron'

import type { DesktopPetArm, DesktopPetBodyBounds, DesktopPetFlight, DesktopPetGrabPoint, DesktopPetRelease, DesktopPetStateChange, DesktopPetStopWalk, DesktopPetWalk } from '../../../shared/lunari/desktop-pet'
import type { PetArena, PetBody } from './physics'
import type { WalkPlan, WalkStride } from './walk'
import type { EdgePoint, WindowEdges } from './window-edges'

import { screen } from 'electron'

import { leadAlong, liftsHer } from './arm-lead'
import { createVelocityTracker, isThrow, releaseBody, stepBody, timeToFloor } from './physics'
import { alongEdge, coversOf, findSeat, hasRoomOver } from './seat'
import { planWalk, stride } from './walk'

const TICK_MS = 16
/**
 * How far, in DIP, her ground may move off the floor she landed on and still stand on it, as when the scale changes.
 * Farther than this, something else moved the window, and she no longer stands there.
 */
const STANDING_REACH = 48
/** How far the edge of a window placed on the floor may be off it: a new window opens up to 5 DIP too tall at 125 %. */
const EDGE_ON_FLOOR = 8
/** She sits down only when she is put down: a hand faster than this, in DIP/s, lets her fall. */
const PUT_DOWN_SPEED = 300
/** The edge she is put down on crosses her between so far over her hips and her soles, as a part of her height when she sits. */
const OVER_HIPS = 0.25
/** How long she takes from where she was let go to the edge, in seconds. */
const SIT_DOWN = 0.5
/** Another window over her seat for this many checks in a row, and she falls, see `checkSeat`. One that only passes by does nothing. */
const COVERED_CHECKS = 3

/**
 * Moves one window while the user drags the character in it, while she falls after the release, and while she walks.
 *
 * The main process owns the position of the window here. It reads the cursor on each tick, so the renderer sends no
 * IPC per frame while she only follows it, and a hand that leaves the window fast still drags her. The loop runs only while she moves.
 *
 * @param window - The window she is in.
 * @param emit - Hears what moves her now, and her landings.
 * @param emitFlight - Hears her speed on each step of a throw, for her pose.
 * @param edges - The windows she can sit on, once they can be read.
 */
export function createPetMotion(window: BrowserWindow, emit: (change: DesktopPetStateChange) => void, emitFlight?: (flight: DesktopPetFlight) => void, edges?: () => WindowEdges | undefined) {
  let bodyBounds: DesktopPetBodyBounds | undefined
  let state: DesktopPetStateChange['state'] = 'idle'
  let timer: ReturnType<typeof setInterval> | undefined
  let lastTick = 0
  /** The size that every move passes, see `moveTo`. */
  let size = { width: 0, height: 0 }
  /** What the window reports after a move with `size`. While it still reports that, the user has not resized it. */
  let movedSize: { width: number, height: number } | undefined
  /** The point she is held by, in the window. Until the renderer says where it is, the cursor as the drag began. */
  let grabPoint: DesktopPetGrabPoint = { x: 0, y: 0 }
  /** The arm she is held by, if she is held by one. */
  let arm: DesktopPetArm | undefined
  /** She is held by the arm and stands: the state stays `idle` until the pointer lifts her. */
  let led = false
  /** The screen y she stands on away from any floor, as where she was let go with gravity off, until she is lifted. */
  let ledge: number | undefined
  let body: PetBody | undefined
  /** The screen y of the floor she landed on, while she still stands there. */
  let standingOn: number | undefined
  /** The work area of the display she falls on, picked at the release. */
  let workArea: Rectangle | undefined
  const hand = createVelocityTracker()
  /** The window she sits on, and how far along its top edge. */
  let seat: { id: number, offset: number, gravity: boolean, windows: WindowEdges, unfollow: () => void } | undefined
  /** How far off her place she still is while she sits down, and how much of the way is left, 1 to 0. */
  let glide = { x: 0, y: 0, left: 0 }
  let coveredChecks = 0
  /**
   * The walk under way. `from` is where the window was. She was `asked` to stop, or stops already and takes `stopsIn`
   * seconds from full speed.
   */
  let walk: WalkPlan & WalkStride & { from: number, speed: number, eases: number, asked: boolean, stopsIn?: number } | undefined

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

  /** The top of the window when she stands on the floor under her, or on her ledge. */
  function standingTop(bounds: Rectangle) {
    const feet = feetInWindow()
    const { workArea: area } = screen.getDisplayNearestPoint({ x: Math.round(bounds.x + feet.x), y: Math.round(bounds.y + feet.y) })
    return (ledge ?? area.y + area.height) - feet.y
  }

  /** Moves her with the cursor: by the point she is held by, or, by an arm, along the floor until it lifts her. */
  function holdAt(cursor: { x: number, y: number }) {
    if (!arm) {
      moveTo(cursor.x - grabPoint.x, cursor.y - grabPoint.y)
      return
    }
    const bounds = window.getBounds()
    const top = standingTop(bounds)
    if (liftsHer(cursor.y, top, arm, !led)) {
      if (led) {
        led = false
        ledge = undefined
        grabPoint = { x: cursor.x - bounds.x, y: cursor.y - bounds.y }
        setState({ state: 'grabbed' })
      }
      // Her feet never go through the floor on the way up or down.
      moveTo(cursor.x - grabPoint.x, Math.min(top, cursor.y - grabPoint.y))
      return
    }
    if (!led) {
      led = true
      setState({ state: 'idle' })
    }
    const x = leadAlong(cursor, bounds.x, top, arm)
    // The window reports its place rounded to device pixels: moved only when it must, it never creeps.
    if (Math.abs(x - bounds.x) >= 1 || Math.abs(top - bounds.y) > 1)
      moveTo(x, top)
  }

  function tick() {
    if (window.isDestroyed()) {
      stopLoop()
      return
    }
    const now = performance.now()
    const dt = (now - lastTick) / 1000
    lastTick = now

    if (state === 'grabbed' || led) {
      const cursor = screen.getCursorScreenPoint()
      hand.add(now, cursor.x, cursor.y)
      holdAt(cursor)
      return
    }

    if (state === 'seated') {
      glide.left = Math.max(0, glide.left - dt / SIT_DOWN)
      if (glide.left === 0)
        stopLoop()
      stayOnSeat()
      return
    }

    if (state === 'walking' && walk) {
      stepWalk(dt)
      return
    }

    if (state === 'falling' && body && workArea) {
      const arena = arenaOf(workArea)
      const result = stepBody(body, dt, arena)
      body = result.body
      if (body.flies)
        emitFlight?.({ vx: body.vx, vy: body.vy, floorIn: timeToFloor(body, arena), hurt: body.hurt, hit: result.hit })
      const local = feetInWindow()
      moveTo(body.x - local.x, body.y - local.y)
      if (result.landed)
        emit({ state: 'falling', landing: result.landed, hurt: body.hurt })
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

  // === Sitting on a window ===

  function leaveSeat() {
    seat?.unfollow()
    seat = undefined
    glide.left = 0
    coveredChecks = 0
  }

  function workAreaAt(x: number, y: number) {
    return screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea
  }

  /**
   * Sits her on the window she was put down on.
   *
   * @returns Whether there is one.
   */
  function sitDown(release: DesktopPetRelease): boolean {
    const windows = edges?.()
    const place = bodyBounds?.seat
    if (!windows || !place || !release.hips || ![release.hips.x, release.hips.y].every(Number.isFinite))
      return false
    const bounds = window.getBounds()
    const hips = { x: bounds.x + release.hips.x, y: bounds.y + release.hips.y }
    const reach = { x: hips.x, top: hips.y - place.headroom * OVER_HIPS, bottom: bounds.y + bodyInWindow().bottom }
    const found = findSeat(windows.list(), reach, place, workAreaAt(hips.x, hips.y))
    const at = found && windows.pointOn(found.id, found.offset)
    if (!found || !at)
      return false
    seat = { ...found, gravity: release.gravity, windows, unfollow: windows.follow(found.id, stayOnSeat, checkSeat) }
    glide = { x: bounds.x + place.x - at.x, y: bounds.y + place.y - at.y, left: 1 }
    setState({ state: 'seated' })
    windows.keepInFront(found.id)
    startLoop()
    return true
  }

  /** Whether she can still sit at a point of the edge: the window shows, is wide enough, and has room over it. */
  function carriesHer(at: EdgePoint | undefined): at is EdgePoint {
    const place = bodyBounds?.seat
    return !!at && !!place && !at.maximized && at.width >= place.halfWidth * 2 && hasRoomOver(at.y, place, workAreaAt(at.x, at.y))
  }

  /** Keeps her on the edge as the window moves, or lets her fall when it cannot carry her any more. */
  function stayOnSeat() {
    const place = bodyBounds?.seat
    if (!seat || !place || window.isDestroyed())
      return
    let at = seat.windows.pointOn(seat.id, seat.offset)
    // The window became narrower: she moves along with its end.
    const offset = at && alongEdge(at.width, seat.offset, place)
    if (offset !== undefined && offset !== seat.offset) {
      seat.offset = offset
      at = seat.windows.pointOn(seat.id, offset)
    }
    if (!carriesHer(at)) {
      // On another virtual desktop both windows hide together.
      if (seat.windows.isOnDesktop())
        slipOff()
      return
    }
    const way = glide.left * glide.left * (3 - 2 * glide.left)
    moveTo(at.x - place.x + glide.x * way, at.y - place.y + glide.y * way)
  }

  /**
   * Looks for what no event of the window tells: whether another one lies over her seat, or the window over her.
   *
   * Another window hides her along with her seat, and she waits behind it. Where she would show over it, sitting on
   * nothing, she falls, as when she is pinned. She also falls behind an app in full screen, which may stay for long.
   */
  function checkSeat() {
    stayOnSeat()
    const place = bodyBounds?.seat
    const at = seat?.windows.pointOn(seat.id, seat.offset)
    if (!seat || !place || !at || !seat.windows.isOnDesktop())
      return
    seat.windows.keepInFront(seat.id)
    const covers = coversOf(seat.windows.list(), seat.id, at.x, at.y, place)
    const nearest = covers.at(-1)
    const waits = !nearest || (!window.isAlwaysOnTop() && !covers.some(({ fullscreen }) => fullscreen) && seat.windows.keepBehind(nearest.id, seat.id))
    coveredChecks = waits ? 0 : coveredChecks + 1
    if (coveredChecks >= COVERED_CHECKS)
      slipOff()
  }

  /** The window is gone from under her: she falls to the taskbar, or with gravity off stays in the air. */
  function slipOff() {
    const falls = seat?.gravity
    leaveSeat()
    if (falls) {
      fall({ x: 0, y: 0 }, 1)
      return
    }
    stopLoop()
    setState({ state: 'idle' })
  }

  // === Walking ===

  function stepWalk(dt: number) {
    if (!walk || standingOn === undefined)
      return
    // Her first steps she still makes when asked to stop: the motion of her legs comes in, and cannot go yet.
    if (walk.stopsIn === undefined && walk.pace === 1 && (walk.asked || walk.gone + walk.speed * dt > walk.distance - walk.speed * walk.eases / 2))
      slowDown(walk.eases)
    Object.assign(walk, stride(walk, dt, walk.speed, walk.stopsIn === undefined ? walk.eases : -walk.stopsIn))
    moveTo(walk.from + walk.way * walk.gone, standingOn - feetInWindow().y)
    if (walk.stopsIn !== undefined && walk.pace === 0)
      endWalk()
  }

  function slowDown(within: number) {
    if (!walk)
      return
    const stopsAlready = walk.stopsIn !== undefined
    walk.stopsIn = within
    if (!stopsAlready)
      emit({ state: 'walking', walk: { way: walk.way, stops: true } })
  }

  /** She stands where she is now, in the middle of a step or not. */
  function endWalk() {
    walk = undefined
    stopLoop()
    setState({ state: 'idle' })
  }

  /** Lets her fall from where she is, with the speed of the hand. */
  function fall(velocity: { x: number, y: number }, throwStrength: number) {
    const bounds = window.getBounds()
    const local = feetInWindow()
    const start = { x: bounds.x + local.x, y: bounds.y + local.y }
    // One display for now: the one under her feet at the release. She does not fly over to another.
    workArea = workAreaAt(start.x, start.y)
    body = releaseBody(start.x, start.y, velocity, throwStrength)
    setState({ state: 'falling', thrown: isThrow(velocity, throwStrength) })
    startLoop()
  }

  /**
   * Stands her again on the floor of a display whose work area changed while she stood on it: the taskbar hid itself,
   * came back, moved to another edge, or the resolution changed. She also stays between its new sides.
   */
  function onDisplayChanged(_event: unknown, display: Display, changed: string[]) {
    if (standingOn === undefined || (state !== 'idle' && state !== 'walking') || window.isDestroyed())
      return
    if (!changed.includes('workArea') && !changed.includes('bounds'))
      return
    const bounds = window.getBounds()
    if (screen.getDisplayMatching(bounds).id !== display.id)
      return
    // The room she walks in is no longer the one she set out in.
    if (state === 'walking')
      endWalk()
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
    if (state === 'seated' && !window.isDestroyed()) {
      rememberSize(window.getBounds())
      stayOnSeat()
      return
    }
    if (state !== 'idle' || led || !bodyBounds || window.isDestroyed())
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
      if (next.seat && ![next.seat.x, next.seat.y, next.seat.headroom, next.seat.halfWidth].every(Number.isFinite))
        next = { ...next, seat: undefined }
      bodyBounds = next
      keepStanding()
    },

    /**
     * Forgets her: the loop stops, and she no longer stands anywhere. Companion mode calls it when it ends, so the
     * window, back to its own size and place, never moves by itself again.
     */
    stop() {
      stopLoop()
      leaveSeat()
      walk = undefined
      led = false
      arm = undefined
      ledge = undefined
      body = undefined
      standingOn = undefined
      workArea = undefined
      bodyBounds = undefined
      movedSize = undefined
      hand.clear()
      if (state !== 'idle')
        setState({ state: 'idle' })
    },

    /**
     * Starts a drag.
     *
     * @param heldArm - The arm she is held by. If she stands, she stays on her feet until the pointer is out of its reach.
     * @returns Whether it started.
     */
    grabStart(heldArm?: DesktopPetArm): boolean {
      if (window.isDestroyed())
        return false
      const bounds = window.getBounds()
      if (fillsItsDisplay(bounds))
        return false
      // A walk ends with a grab: held by an arm she stands, else the hand lifts her.
      if (state === 'walking')
        endWalk()
      // A grab can catch her in the air. The fall stops, and the hand takes over from where she is.
      body = undefined
      standingOn = undefined
      leaveSeat()
      rememberSize(bounds)
      const cursor = screen.getCursorScreenPoint()
      grabPoint = { x: cursor.x - bounds.x, y: cursor.y - bounds.y }
      const usable = heldArm && [heldArm.x, heldArm.y, heldArm.reach, heldArm.across].every(Number.isFinite) && heldArm.reach > 0
      arm = usable ? heldArm : undefined
      led = arm !== undefined && state === 'idle'
      const ground = bounds.y + feetInWindow().y
      ledge = undefined
      ledge = led && Math.abs(standingTop(bounds) - bounds.y) > STANDING_REACH ? ground : undefined
      hand.clear()
      hand.add(performance.now(), cursor.x, cursor.y)
      if (!led)
        setState({ state: 'grabbed' })
      startLoop()
      return true
    },

    /**
     * Lets her fall to the floor if she stands in the air, as when the app opens where she sat on a window before.
     *
     * @returns Whether she falls.
     */
    comeDown(): boolean {
      if (state !== 'idle' || led || !bodyBounds || window.isDestroyed())
        return false
      const bounds = window.getBounds()
      const feet = feetInWindow()
      const at = { x: bounds.x + feet.x, y: bounds.y + feet.y }
      const area = workAreaAt(at.x, at.y)
      if (fillsItsDisplay(bounds) || area.y + area.height - at.y <= EDGE_ON_FLOOR)
        return false
      rememberSize(bounds)
      fall({ x: 0, y: 0 }, 1)
      return true
    },

    /**
     * Sends her for a walk along the floor she stands on, to a side with room, and stops her before the edge of the screen.
     *
     * @returns Whether she goes.
     */
    walk(wish: DesktopPetWalk): boolean {
      const { speed, shortest, longest, eases } = wish
      if (![speed, shortest, longest, eases].every(value => Number.isFinite(value) && value > 0) || longest < shortest)
        return false
      if (state !== 'idle' || led || window.isDestroyed())
        return false
      const bounds = window.getBounds()
      const feet = feetInWindow()
      const at = { x: bounds.x + feet.x, y: bounds.y + feet.y }
      const area = workAreaAt(at.x, at.y)
      // Moved by something else, she may stand on no floor.
      if (fillsItsDisplay(bounds) || Math.abs(area.y + area.height - at.y) > EDGE_ON_FLOOR)
        return false
      const arena = arenaOf(area)
      // Any shorter, and she would stop before she is under way.
      const plan = planWalk({ left: at.x - arena.left, right: arena.right - at.x }, { ...wish, shortest: Math.max(shortest, speed * eases) })
      if (!plan)
        return false
      rememberSize(bounds)
      standingOn = area.y + area.height
      walk = { ...plan, from: bounds.x, speed, eases, gone: 0, pace: 0, asked: false }
      setState({ state: 'walking', walk: { way: plan.way, stops: false } })
      startLoop()
      return true
    },

    /** She slows down now and stands; at once and faster than she would by herself when `within` says so. */
    stopWalk({ within }: DesktopPetStopWalk = {}) {
      if (!walk)
        return
      walk.asked = true
      if (within !== undefined && within > 0 && within < (walk.stopsIn ?? walk.eases))
        slowDown(within)
    },

    /** Her pose moved the point she is held by. The window makes up for it at once, as the frame that shows it is due. */
    moveGrab(point: DesktopPetGrabPoint) {
      if (state !== 'grabbed' || !Number.isFinite(point.x) || !Number.isFinite(point.y))
        return
      grabPoint = point
      holdAt(screen.getCursorScreenPoint())
    },

    grabEnd(release: DesktopPetRelease) {
      arm = undefined
      if (led) {
        // She stood all along: she keeps standing where she was led.
        led = false
        stopLoop()
        hand.clear()
        standingOn = ledge === undefined && !window.isDestroyed() ? window.getBounds().y + feetInWindow().y : undefined
        ledge = undefined
        return
      }
      if (state !== 'grabbed')
        return
      const velocity = hand.velocity()
      hand.clear()
      if (!window.isDestroyed() && Math.hypot(velocity.x, velocity.y) < PUT_DOWN_SPEED && sitDown(release))
        return
      if (!release.gravity || window.isDestroyed()) {
        stopLoop()
        setState({ state: 'idle' })
        return
      }
      fall(velocity, release.throwStrength)
    },

    dispose() {
      stopLoop()
      leaveSeat()
      screen.off('display-metrics-changed', onDisplayChanged)
    },
  }
}

export type PetMotion = ReturnType<typeof createPetMotion>
