import { defineEventa, defineInvokeEventa } from '@moeru/eventa'

/**
 * The part of the character that the user grabs. Each part has its own reaction.
 *
 * `body` reacts like `hand`; only the point she hangs from differs. Legs cannot be grabbed.
 */
export type DesktopPetZone = 'hand' | 'body' | 'head' | 'hips'

/** What moves the window: the user's hand, gravity, the window of another app she sits on, her own feet, or nothing. */
export type DesktopPetMotionState = 'idle' | 'grabbed' | 'falling' | 'seated' | 'walking'

/** The arm she is held by, in DIP in the window, as she stands. */
export interface DesktopPetArm {
  /** Her shoulder. */
  x: number
  y: number
  /** From her shoulder to the point she is held by, with the arm stretched. */
  reach: number
  /** How far before her the arm passes when led across her; negative when the rest of her lies to the left of it. */
  across: number
  /** Held by the upper arm, which goes only a little across her: she comes along on the floor instead. */
  upper: boolean
}

/** Hanging down, the upper arm may swing this far to the inside of her shoulder, as a part of its length. */
const UPPER_ARM_INSIDE = 0.05
/**
 * At the height of the shoulder it stays out by this part less that one. Her shoulder comes along as she turns after the
 * arm, which then points about 57° to the front at most.
 */
const UPPER_ARM_SEEN = 0.3

/**
 * How far out from her shoulder the point on her upper arm stays that she is held by, below 0 to the inside of it. Any
 * farther in, and the arm would point at the viewer, or go through her chest.
 *
 * @param up - How far over her shoulder the point is.
 * @param reach - How far it is from her shoulder, in the same unit.
 */
export function upperArmOut(up: number, reach: number) {
  return Math.sqrt(Math.max(0, (UPPER_ARM_SEEN * reach) ** 2 - up ** 2)) - UPPER_ARM_INSIDE * reach
}

export interface DesktopPetGrabStart {
  zone: DesktopPetZone
  /** Set when she is held by an arm: while she stands, the pointer moves the arm first, and lifts her past its reach. */
  arm?: DesktopPetArm
}

/** Where in the window the point she is held by is, in DIP. */
export interface DesktopPetGrabPoint {
  x: number
  y: number
}

export interface DesktopPetRelease {
  /** Whether she falls when released. Without it, she stays where she was let go. */
  gravity: boolean
  /** Scales the speed of the hand at release. 0 drops her straight down. */
  throwStrength: number
  /** Where her hips are in the window now. Put down on the top edge of a window with them near it, she sits; left out, she never does. */
  hips?: DesktopPetGrabPoint
}

/** How she sits on an edge, in DIP in the window. It hangs on her size, not on her pose, so it is known before she sits. */
export interface DesktopPetSeat {
  /** The point of her that lies on the edge. */
  x: number
  y: number
  /** From there to the top of her hair. */
  headroom: number
  /** From her middle to a side of her. */
  halfWidth: number
}

/**
 * The box around her body as it stands now, in DIP from the top-left corner of the window.
 *
 * It bounds her hitboxes, legs included, so it follows her pose: a raised arm lifts `top`, the soles set `bottom`.
 */
export interface DesktopPetBodyBounds {
  left: number
  top: number
  right: number
  bottom: number
  /**
   * The line she stands on: her soles at rest in the frame of the window, raised by the foot sink. The camera of the
   * frame is fixed, so her pose never moves it; only Scale and the sink do. An idle pose that shifts her weight from
   * foot to foot would otherwise move the window each time.
   */
  ground: number
  seat?: DesktopPetSeat
}

/** How she walks along the floor by herself. The main process picks the side and the distance, as it knows the room. */
export interface DesktopPetWalk {
  /** How fast the foot that carries her goes back under her, in DIP per second. */
  speed: number
  /** The range of a short walk, in DIP. Now and then she goes farther, up to the edge of the screen. */
  shortest: number
  longest: number
  /** How long the motion of her legs takes to come in and to go, in seconds. */
  eases: number
}

export interface DesktopPetStopWalk {
  /** Another motion took her legs: she stops within so many seconds, not as slowly as by herself. */
  within?: number
}

/** The size of the window in companion mode, in DIP. */
export interface DesktopPetCompanionSize {
  width: number
  height: number
}

export interface DesktopPetStateChange {
  state: DesktopPetMotionState
  /** Set when a release threw her: the hand still moved fast when the button came up. */
  thrown?: boolean
  /** Set when she reaches the floor: how hard, by her speed downward. A hard landing bounces her up once. */
  landing?: 'soft' | 'hard'
  /** Set with `landing` when the throw slammed her into an edge of the screen or the floor. */
  hurt?: boolean
  /** Set while she walks: the side she goes to, 1 for right. It comes once more, with `stops`, as she slows down. */
  walk?: { way: 1 | -1, stops: boolean }
  /** Set when she comes down at the end of the bounce of a hard landing, and stays on the floor. */
  touchdown?: boolean
}

/** How she flies after a throw, on each step until she reaches the floor. */
export interface DesktopPetFlight {
  /** Her speed on the screen, in DIP per second. +y points down. */
  vx: number
  vy: number
  /** In how many seconds she reaches the floor. */
  floorIn: number
  /** The throw slammed her into an edge already, or slams her into the floor: she will not land on her feet. */
  hurt: boolean
  /** Set on the step in which an edge of the screen sent her back. */
  hit?: 'side' | 'top'
}

/** The languages of the user guide. */
export type DesktopPetGuideLanguage = 'en' | 'vi'

export const desktopPetGrabStart = defineInvokeEventa<void, DesktopPetGrabStart>('eventa:invoke:lunari:desktop-pet:grab-start')
/** Keeps the point she is held by under the pointer as her pose moves it in the window. */
export const desktopPetMoveGrab = defineInvokeEventa<void, DesktopPetGrabPoint>('eventa:invoke:lunari:desktop-pet:grab-move')
export const desktopPetGrabEnd = defineInvokeEventa<void, DesktopPetRelease>('eventa:invoke:lunari:desktop-pet:grab-end')
/** Sends her for a walk along the floor. False when she cannot: she does not stand on it, or has no room. */
export const desktopPetWalk = defineInvokeEventa<boolean, DesktopPetWalk>('eventa:invoke:lunari:desktop-pet:walk')
/** Has her stop where she is, if she walks. */
export const desktopPetStopWalk = defineInvokeEventa<void, DesktopPetStopWalk>('eventa:invoke:lunari:desktop-pet:walk-stop')
/** Lets her fall to the floor if she stands in the air. False when she stands on it, or something moves her already. */
export const desktopPetComeDown = defineInvokeEventa<boolean>('eventa:invoke:lunari:desktop-pet:come-down')
export const desktopPetSetBodyBounds = defineInvokeEventa<void, DesktopPetBodyBounds>('eventa:invoke:lunari:desktop-pet:body-bounds')
/** Resizes the window for companion mode, and remembers its size and place from before, once. */
export const desktopPetEnterCompanion = defineInvokeEventa<void, DesktopPetCompanionSize>('eventa:invoke:lunari:desktop-pet:companion-enter')
/** Gives the window back the size and place it had before companion mode. */
export const desktopPetExitCompanion = defineInvokeEventa<void>('eventa:invoke:lunari:desktop-pet:companion-exit')
export const desktopPetFlies = defineEventa<DesktopPetFlight>('eventa:event:lunari:desktop-pet:flight')
export const desktopPetStateChanged = defineEventa<DesktopPetStateChange>('eventa:event:lunari:desktop-pet:state')
/** Opens the user guide in the browser. */
export const desktopPetOpenGuide = defineInvokeEventa<void, { language: DesktopPetGuideLanguage }>('eventa:invoke:lunari:desktop-pet:open-guide')
