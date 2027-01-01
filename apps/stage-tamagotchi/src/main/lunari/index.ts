import type { GlobalShortcutService } from '../services/electron/global-shortcut'
import type { ChatWindowManager } from '../windows/chat'
import type { LunariStartupOptions } from './startup-options'

import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { useLogg } from '@guiiai/logg'
import { defineInvokeHandler } from '@moeru/eventa'
import { createContext } from '@moeru/eventa/adapters/electron/main'
import { app, BrowserWindow, ipcMain, shell } from 'electron'

import { lunariCoreGetChatShortcut, lunariCoreGetDiscreteGpu, lunariCoreGetInfo, lunariCoreLowerWindow, lunariCoreOpenDataDir, lunariCoreSetChatShortcut, lunariCoreSetDiscreteGpu, lunariCoreStartsBelow } from '../../shared/lunari/core'
import { requireMainFrameSender } from '../libs/electron/window-context'
import { setupChatShortcut } from './chat-shortcut'
import { setupDesktopPet } from './desktop-pet'

/** The folder of lunari's own files, inside the app's user data. */
export function getLunariDataDir(): string {
  return join(app.getPath('userData'), 'lunari')
}

/**
 * Starts the main-process side of lunari, the custom features this fork keeps apart from upstream AIRI.
 *
 * Upstream code calls only this function, and `createLunariStartupOptions` before the app is ready. Each lunari module
 * registers its own services here.
 */
export function setupLunariModules(startupOptions: LunariStartupOptions, services: { chatWindow: ChatWindowManager, globalShortcut: GlobalShortcutService }) {
  const log = useLogg('lunari').useGlobalConfig()

  // A context without a window hears the IPC of every window and answers the sender, so both the settings window and
  // the stage window reach these handlers. Upstream already runs such contexts next to the per-window ones: a context
  // with no handler for an invoke ignores it.
  const { context, dispose } = createContext(ipcMain)

  defineInvokeHandler(context, lunariCoreGetInfo, () => ({ dataDir: getLunariDataDir() }))
  defineInvokeHandler(context, lunariCoreOpenDataDir, async () => {
    const dataDir = getLunariDataDir()
    await mkdir(dataDir, { recursive: true })
    // `shell.openPath` reports failure as a message instead of throwing.
    const failure = await shell.openPath(dataDir)
    if (failure)
      throw new Error(failure)
  })
  defineInvokeHandler(context, lunariCoreGetDiscreteGpu, () => startupOptions.getDiscreteGpu())
  defineInvokeHandler(context, lunariCoreSetDiscreteGpu, ({ enabled }) => {
    startupOptions.setDiscreteGpu(enabled)
    return startupOptions.getDiscreteGpu()
  })

  const chatShortcut = setupChatShortcut(services)
  defineInvokeHandler(context, lunariCoreGetChatShortcut, () => chatShortcut.get())
  defineInvokeHandler(context, lunariCoreSetChatShortcut, change => chatShortcut.set(change))

  defineInvokeHandler(context, lunariCoreStartsBelow, () => startupOptions.startBelow.isPending())
  defineInvokeHandler(context, lunariCoreLowerWindow, async (_, options) => {
    const window = BrowserWindow.fromWebContents(requireMainFrameSender(options))
    if (window)
      await startupOptions.startBelow.lower(window)
  })

  // Modules serve their IPC whether they are on or not. A module that is off in the renderer sends nothing, so it runs
  // nothing here either.
  const desktopPet = setupDesktopPet(context, getLunariDataDir())

  log.log('Lunari modules started')

  return {
    dispose() {
      desktopPet.dispose()
      dispose()
    },
  }
}
