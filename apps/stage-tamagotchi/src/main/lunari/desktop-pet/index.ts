import type { createContext, ElectronMainEmitOptions } from '@moeru/eventa/adapters/electron/main'

import type { PetMotion } from './motion'

import { join } from 'node:path'

import { useLogg } from '@guiiai/logg'
import { defineInvokeHandler } from '@moeru/eventa'
import { BrowserWindow } from 'electron'

import { desktopPetEnterCompanion, desktopPetExitCompanion, desktopPetGrabEnd, desktopPetGrabStart, desktopPetSetBodyBounds, desktopPetStateChanged } from '../../../shared/lunari/desktop-pet'
import { createWindowContext, requireMainFrameSender } from '../../libs/electron/window-context'
import { createCompanionWindow } from './companion-window'
import { createPetMotion } from './motion'

/**
 * Serves the desktop companion: the main process moves the window of the stage that the user drags.
 *
 * The renderer asks through `context`, which hears every window. Each window that asks gets its own motion and its own
 * context for the state events, both dropped when the window closes.
 */
export function setupDesktopPet(context: ReturnType<typeof createContext>['context'], dataDir: string) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const motions = new Map<number, PetMotion>()
  const companion = createCompanionWindow(join(dataDir, 'desktop-pet', 'window-before-companion.json'))

  function windowOf(options?: Partial<ElectronMainEmitOptions>) {
    return BrowserWindow.fromWebContents(requireMainFrameSender(options)) ?? undefined
  }

  function motionOf(options?: Partial<ElectronMainEmitOptions>): PetMotion | undefined {
    const sender = requireMainFrameSender(options)
    const existing = motions.get(sender.id)
    if (existing)
      return existing
    const window = windowOf(options)
    if (!window)
      return undefined

    const { context: windowContext } = createWindowContext(window)
    const motion = createPetMotion(window, (change) => {
      void windowContext.emit(desktopPetStateChanged, change)
    })
    motions.set(sender.id, motion)
    window.once('closed', () => {
      motion.dispose()
      motions.delete(sender.id)
    })
    return motion
  }

  defineInvokeHandler(context, desktopPetSetBodyBounds, (bounds, options) => {
    motionOf(options)?.setBodyBounds(bounds)
  })
  defineInvokeHandler(context, desktopPetEnterCompanion, async (size, options) => {
    const window = windowOf(options)
    if (window)
      await companion.enter(window, size)
  })
  defineInvokeHandler(context, desktopPetExitCompanion, async (_, options) => {
    const window = windowOf(options)
    if (window)
      await companion.exit(window)
  })
  defineInvokeHandler(context, desktopPetGrabStart, ({ zone }, options) => {
    const started = motionOf(options)?.grabStart() ?? false
    log.debug(`grab ${zone}: ${started ? 'started' : 'refused'}`)
  })
  defineInvokeHandler(context, desktopPetGrabEnd, (release, options) => {
    motionOf(options)?.grabEnd(release)
  })

  return {
    dispose() {
      for (const motion of motions.values())
        motion.dispose()
      motions.clear()
    },
  }
}
