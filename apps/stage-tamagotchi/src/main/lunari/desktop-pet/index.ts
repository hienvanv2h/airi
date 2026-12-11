import type { createContext, ElectronMainEmitOptions } from '@moeru/eventa/adapters/electron/main'

import type { PetMotion } from './motion'

import { useLogg } from '@guiiai/logg'
import { defineInvokeHandler } from '@moeru/eventa'
import { BrowserWindow } from 'electron'

import { desktopPetGrabEnd, desktopPetGrabStart, desktopPetSetFeet, desktopPetStateChanged } from '../../../shared/lunari/desktop-pet'
import { createWindowContext, requireMainFrameSender } from '../../libs/electron/window-context'
import { createPetMotion } from './motion'

/**
 * Serves the desktop companion: the main process moves the window of the stage that the user drags.
 *
 * The renderer asks through `context`, which hears every window. Each window that asks gets its own motion and its own
 * context for the state events, both dropped when the window closes.
 */
export function setupDesktopPet(context: ReturnType<typeof createContext>['context']) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const motions = new Map<number, PetMotion>()

  function motionOf(options?: Partial<ElectronMainEmitOptions>): PetMotion | undefined {
    const sender = requireMainFrameSender(options)
    const existing = motions.get(sender.id)
    if (existing)
      return existing
    const window = BrowserWindow.fromWebContents(sender)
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

  defineInvokeHandler(context, desktopPetSetFeet, (feet, options) => {
    motionOf(options)?.setFeet(feet)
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
