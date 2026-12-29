import { app } from 'electron'
import { boolean, object, optional } from 'valibot'

import { createConfig } from '../libs/electron/persistence'
import { createStartBelow } from './start-below'

/** What Chromium reads to pick a GPU. It reads both once, as the GPU process starts. */
const HIGH_PERFORMANCE_SWITCH = 'force_high_performance_gpu'
const LOW_POWER_SWITCH = 'force_low_power_gpu'

/**
 * Whether to ask Chromium for the discrete GPU. A switch the app was started with wins over the option.
 *
 * @param option - The option of the user. Absent means on.
 * @param hasSwitch - Whether the app was started with a switch.
 */
export function asksForDiscreteGpu(option: boolean | undefined, hasSwitch: (name: string) => boolean): boolean {
  if (hasSwitch(LOW_POWER_SWITCH))
    return false
  return hasSwitch(HIGH_PERFORMANCE_SWITCH) || (option ?? true)
}

/**
 * The lunari options that must be known before the app is ready. They live in a file of the main process, because local
 * storage, where the other lunari settings are, opens only with the first page.
 *
 * Call it once, after the user data path is final and before the app is ready.
 */
export function createLunariStartupOptions() {
  const config = createConfig('lunari-core', 'options.json', object({ discreteGpu: optional(boolean()) }))
  config.setup()

  const atStart = config.get()?.discreteGpu ?? true
  if (asksForDiscreteGpu(atStart, name => app.commandLine.hasSwitch(name)))
    app.commandLine.appendSwitch(HIGH_PERFORMANCE_SWITCH)

  return {
    startBelow: createStartBelow(),
    getDiscreteGpu() {
      const enabled = config.get()?.discreteGpu ?? true
      return { enabled, needsRestart: enabled !== atStart }
    },
    setDiscreteGpu(enabled: boolean) {
      config.update({ ...config.get(), discreteGpu: enabled })
    },
  }
}

export type LunariStartupOptions = ReturnType<typeof createLunariStartupOptions>
