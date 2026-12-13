import type { createContext, ElectronMainEmitOptions } from '@moeru/eventa/adapters/electron/main'

import type { PetMotion } from './motion'

import { join } from 'node:path'

import { useLogg } from '@guiiai/logg'
import { defineInvokeHandler } from '@moeru/eventa'
import { BrowserWindow } from 'electron'

import { desktopPetEnterCompanion, desktopPetExitCompanion, desktopPetGrabEnd, desktopPetGrabStart, desktopPetSetBodyBounds, desktopPetStateChanged } from '../../../shared/lunari/desktop-pet'
import { desktopPetPacksCreate, desktopPetPacksDuplicate, desktopPetPacksList, desktopPetPacksRead, desktopPetPacksReadFile, desktopPetPacksRemove, desktopPetPacksRemoveFile, desktopPetPacksSave, desktopPetPacksWriteFile } from '../../../shared/lunari/desktop-pet-pack'
import { createWindowContext, requireMainFrameSender } from '../../libs/electron/window-context'
import { createCompanionWindow } from './companion-window'
import { createPetMotion } from './motion'
import { createPackStore } from './packs'
import { createWorkAreaClip } from './work-area-clip'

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
  const clips = new Map<number, ReturnType<typeof createWorkAreaClip>>()

  function clipOf(window: BrowserWindow) {
    const existing = clips.get(window.id)
    if (existing)
      return existing
    const id = window.id
    const clip = createWorkAreaClip(window)
    clips.set(id, clip)
    window.once('closed', () => {
      clip.dispose()
      clips.delete(id)
    })
    return clip
  }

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
    if (!window)
      return
    await companion.enter(window, size)
    clipOf(window).enable()
  })
  defineInvokeHandler(context, desktopPetExitCompanion, async (_, options) => {
    const window = windowOf(options)
    if (!window)
      return
    clipOf(window).disable()
    motions.get(requireMainFrameSender(options).id)?.stop()
    await companion.exit(window)
  })
  defineInvokeHandler(context, desktopPetGrabStart, ({ zone }, options) => {
    const started = motionOf(options)?.grabStart() ?? false
    log.debug(`grab ${zone}: ${started ? 'started' : 'refused'}`)
  })
  defineInvokeHandler(context, desktopPetGrabEnd, (release, options) => {
    motionOf(options)?.grabEnd(release)
  })

  // === Scenario packs ===

  const packs = createPackStore(join(dataDir, 'desktop-pet', 'packs'))
  defineInvokeHandler(context, desktopPetPacksList, () => packs.list())
  defineInvokeHandler(context, desktopPetPacksRead, ({ id }) => packs.read(id))
  defineInvokeHandler(context, desktopPetPacksSave, ({ scenario }) => packs.save(scenario))
  defineInvokeHandler(context, desktopPetPacksCreate, ({ idBase, scenario }) => packs.create(idBase, scenario))
  defineInvokeHandler(context, desktopPetPacksDuplicate, ({ id, name }) => packs.duplicate(id, name))
  defineInvokeHandler(context, desktopPetPacksRemove, ({ id }) => packs.remove(id))
  defineInvokeHandler(context, desktopPetPacksReadFile, ({ id, path }) => packs.readFile(id, path))
  defineInvokeHandler(context, desktopPetPacksWriteFile, ({ id, path, data }) => packs.writeFile(id, path, data))
  defineInvokeHandler(context, desktopPetPacksRemoveFile, ({ id, path }) => packs.removeFile(id, path))

  return {
    dispose() {
      for (const motion of motions.values())
        motion.dispose()
      motions.clear()
      for (const clip of clips.values())
        clip.dispose()
      clips.clear()
    },
  }
}
