/**
 * Eventa contracts of the lunari core.
 *
 * Lunari is the set of custom features this fork adds on top of upstream AIRI. Its code lives in `lunari/` folders, so
 * a rebase on upstream touches as little as possible. Each module keeps its own contracts in `shared/lunari/<module>.ts`.
 */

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

export const lunariCoreGetInfo = defineInvokeEventa<LunariCoreInfo>('eventa:invoke:lunari:core:get-info')

/** Creates the lunari data folder when it is missing, then opens it in the file manager. */
export const lunariCoreOpenDataDir = defineInvokeEventa<void>('eventa:invoke:lunari:core:open-data-dir')

export const lunariCoreGetDiscreteGpu = defineInvokeEventa<LunariDiscreteGpu>('eventa:invoke:lunari:core:get-discrete-gpu')
export const lunariCoreSetDiscreteGpu = defineInvokeEventa<LunariDiscreteGpu, { enabled: boolean }>('eventa:invoke:lunari:core:set-discrete-gpu')
