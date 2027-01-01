/**
 * Eventa contracts of the lunari core.
 *
 * Lunari is the set of custom features this fork adds on top of upstream AIRI. Its code lives in `lunari/` folders, so
 * a rebase on upstream touches as little as possible. Each module keeps its own contracts in `shared/lunari/<module>.ts`.
 */

import type { ShortcutAccelerator, ShortcutFailureReason } from '@proj-airi/stage-shared/global-shortcut'

import { defineInvokeEventa } from '@moeru/eventa'

/** What the main process reports about lunari to its settings page. */
export interface LunariCoreInfo {
  /** The folder of lunari's own files, such as reaction sounds. It lives in the app's user data. */
  dataDir: string
}

/** The option to draw with the discrete GPU of a computer that has two. */
export interface LunariDiscreteGpu {
  enabled: boolean
  /** The option changed since the app started, and the GPU is picked only then. */
  needsRestart: boolean
}

/** The global shortcut that opens the full chat window. */
export interface LunariChatShortcut {
  enabled: boolean
  accelerator: ShortcutAccelerator
  /** It is on, but another app or another shortcut of AIRI holds the keys, so pressing them does nothing here. */
  taken: boolean
}

/** What to change about the chat shortcut. What is absent stays. */
export interface LunariChatShortcutChange {
  enabled?: boolean
  /** `null` goes back to the default keys. */
  accelerator?: ShortcutAccelerator | null
}

export const lunariCoreGetInfo = defineInvokeEventa<LunariCoreInfo>('eventa:invoke:lunari:core:get-info')

/** Creates the lunari data folder when it is missing, then opens it in the file manager. */
export const lunariCoreOpenDataDir = defineInvokeEventa<void>('eventa:invoke:lunari:core:open-data-dir')

/** Whether the app was started to stay under the other windows, see `start-below.ts`. True until its window is down. */
export const lunariCoreStartsBelow = defineInvokeEventa<boolean>('eventa:invoke:lunari:core:starts-below')
/** Puts the window that asks under all others. */
export const lunariCoreLowerWindow = defineInvokeEventa<void>('eventa:invoke:lunari:core:lower-window')

export const lunariCoreGetDiscreteGpu = defineInvokeEventa<LunariDiscreteGpu>('eventa:invoke:lunari:core:get-discrete-gpu')
export const lunariCoreSetDiscreteGpu = defineInvokeEventa<LunariDiscreteGpu, { enabled: boolean }>('eventa:invoke:lunari:core:set-discrete-gpu')

export const lunariCoreGetChatShortcut = defineInvokeEventa<LunariChatShortcut>('eventa:invoke:lunari:core:get-chat-shortcut')
/** Answers with the shortcut as it is then. With `failure`, the new keys were refused and nothing changed. */
export const lunariCoreSetChatShortcut = defineInvokeEventa<LunariChatShortcut & { failure?: ShortcutFailureReason }, LunariChatShortcutChange>('eventa:invoke:lunari:core:set-chat-shortcut')
