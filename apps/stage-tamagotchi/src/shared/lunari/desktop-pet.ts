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

/** The point under the character's feet, in DIP from the top-left corner of the window. */
export interface DesktopPetFeet {
  x: number
  y: number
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
export const desktopPetSetFeet = defineInvokeEventa<void, DesktopPetFeet>('eventa:invoke:lunari:desktop-pet:feet')
export const desktopPetStateChanged = defineEventa<DesktopPetStateChange>('eventa:event:lunari:desktop-pet:state')
