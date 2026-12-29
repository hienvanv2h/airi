import type { BrowserWindow } from 'electron'

import { env } from 'node:process'

import { useLogg } from '@guiiai/logg'
import { app } from 'electron'

import { win32 } from './win32'

/** The title upstream gives the stage window. It is the first one with it; the spotlight has it too, but opens later. */
const STAGE_TITLE = 'AIRI'

/**
 * Lets the app open without getting in the way of what the user does, for trial runs beside other work: with
 * `LUNARI_START_BELOW` set, the stage window opens without focus and goes under all other windows.
 *
 * This is only how it starts. From then on the window acts as any other one: a click on it, or on its icon, brings it
 * up, and the pin in the menu keeps it on top.
 *
 * Call it before the app opens its first window.
 */
export function createStartBelow() {
  let pending = Boolean(env.LUNARI_START_BELOW) && env.LUNARI_START_BELOW !== '0'
  // Upstream's own switch for windows that must not take the focus. It would also hold for the windows the user opens
  // later, so it goes once the stage window is in place.
  const quiet = pending && env.APP_IGNORE_FOCUS === undefined
  if (quiet)
    env.APP_IGNORE_FOCUS = '1'

  async function sendDown(window: BrowserWindow) {
    const system = await win32()
    if (!window.isDestroyed())
      system?.sendToBottom(window)
  }

  // The page loads for a while, in dev for a minute, and upstream pins the window until then.
  function onCreated(_: unknown, window: BrowserWindow) {
    if (window.getTitle() !== STAGE_TITLE)
      return
    app.off('browser-window-created', onCreated)
    window.once('show', () => {
      window.setAlwaysOnTop(false)
      sendDown(window).catch(error => useLogg('lunari:start-below').useGlobalConfig().withError(error).warn('could not put the window under the others'))
    })
  }
  if (pending)
    app.on('browser-window-created', onCreated)

  return {
    /**
     * Whether the page has yet to drop the pin and lower its window. It stays true until the page did: in dev, Vite may
     * reload it halfway.
     */
    isPending: () => pending,
    /** Puts the stage window under the others. The page has to drop the pin first, or it comes up again. */
    async lower(window: BrowserWindow) {
      pending = false
      if (quiet)
        delete env.APP_IGNORE_FOCUS
      await sendDown(window)
    },
  }
}

export type LunariStartBelow = ReturnType<typeof createStartBelow>
