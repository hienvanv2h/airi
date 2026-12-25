import type { BrowserWindow, Rectangle } from 'electron'

import type { DesktopPetCompanionSize } from '../../../shared/lunari/desktop-pet'

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { screen } from 'electron'
import { number as numberSchema, object, safeParse } from 'valibot'

import { keepBoundsReachable } from '../../../shared/utils/electron/display'

const SavedBoundsSchema = object({
  x: numberSchema(),
  y: numberSchema(),
  width: numberSchema(),
  height: numberSchema(),
})

/**
 * Resizes the stage window for companion mode and gives it back its old size and place afterwards.
 *
 * The old bounds go to a file, not to memory: the app may quit in companion mode, and the window then opens at the
 * companion size, so only the file still knows the size to give back. While the file exists, the window is in
 * companion mode, and a new size keeps the old bounds.
 *
 * Companion mode also locks the size against the edges of the window: Scale in the settings sizes her. Upstream never
 * locks the stage window, so leaving gives it back resizable.
 */
export function createCompanionWindow(savedBoundsFile: string) {
  async function readSaved(): Promise<Rectangle | undefined> {
    try {
      const parsed = safeParse(SavedBoundsSchema, JSON.parse(await readFile(savedBoundsFile, 'utf8')))
      return parsed.success ? parsed.output : undefined
    }
    catch {
      return undefined
    }
  }

  return {
    async enter(window: BrowserWindow, size: DesktopPetCompanionSize) {
      if (window.isDestroyed())
        return
      window.setResizable(false)
      const current = window.getBounds()
      if (!await readSaved()) {
        await mkdir(dirname(savedBoundsFile), { recursive: true })
        await writeFile(savedBoundsFile, JSON.stringify(current))
      }
      const width = Math.round(size.width)
      const height = Math.round(size.height)
      if (width === current.width && height === current.height)
        return
      // The middle of the bottom edge stays put, so her feet stay where they stood.
      window.setBounds({
        x: Math.round(current.x + current.width / 2 - width / 2),
        y: current.y + current.height - height,
        width,
        height,
      })
    },

    async exit(window: BrowserWindow) {
      if (!window.isDestroyed())
        window.setResizable(true)
      const saved = await readSaved()
      if (!saved)
        return
      if (!window.isDestroyed())
        // The display of the old place may be gone by now.
        window.setBounds(keepBoundsReachable(saved, screen.getAllDisplays()))
      await rm(savedBoundsFile, { force: true })
    },
  }
}
