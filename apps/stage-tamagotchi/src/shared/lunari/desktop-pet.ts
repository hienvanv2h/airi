import { defineEventa, defineInvokeEventa } from '@moeru/eventa'

/**
 * The part of the character that the user grabs. Each part has its own reaction.
 *
 * `body` reacts like `hand`; only the point she hangs from differs. Legs cannot be grabbed.
 */
export type DesktopPetZone = 'hand' | 'body' | 'head' | 'hips'

/** What moves the window: the user's hand, gravity, or nothing. */
export type DesktopPetMotionState = 'idle' | 'grabbed' | 'falling'

export interface DesktopPetGrabStart {
  zone: DesktopPetZone
}

export interface DesktopPetRelease {
  /** Whether she falls when released. Without it, she stays where she was let go. */
  gravity: boolean
  /** Scales the speed of the hand at release. 0 drops her straight down. */
  throwStrength: number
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
   * Where the floor meets her soles, the line she stands on. It comes from her soles at rest, placed by the model, not by
   * her feet: the animations stand her on that floor, so a foot they lift or a heel they raise does not move it.
   */
  ground: number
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
  /** Set when she reaches the floor: how hard, by her speed downward. */
  landing?: 'soft' | 'hard'
}

export const desktopPetGrabStart = defineInvokeEventa<void, DesktopPetGrabStart>('eventa:invoke:lunari:desktop-pet:grab-start')
export const desktopPetGrabEnd = defineInvokeEventa<void, DesktopPetRelease>('eventa:invoke:lunari:desktop-pet:grab-end')
export const desktopPetSetBodyBounds = defineInvokeEventa<void, DesktopPetBodyBounds>('eventa:invoke:lunari:desktop-pet:body-bounds')
/** Resizes the window for companion mode, and remembers its size and place from before, once. */
export const desktopPetEnterCompanion = defineInvokeEventa<void, DesktopPetCompanionSize>('eventa:invoke:lunari:desktop-pet:companion-enter')
/** Gives the window back the size and place it had before companion mode. */
export const desktopPetExitCompanion = defineInvokeEventa<void>('eventa:invoke:lunari:desktop-pet:companion-exit')
export const desktopPetStateChanged = defineEventa<DesktopPetStateChange>('eventa:event:lunari:desktop-pet:state')
