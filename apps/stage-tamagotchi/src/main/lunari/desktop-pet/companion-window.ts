import type { BrowserWindow, Rectangle } from 'electron'

import type { DesktopPetCompanionSize } from '../../../shared/lunari/desktop-pet'

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { screen } from 'electron'
import { number as numberSchema, object, safeParse } from 'valibot'

import { clampBoundsWithinRect } from '../../../shared/utils/electron/display'
import { keepHerOnScreen, resizeOnFeet } from './companion-bounds'

const SavedBoundsSchema = object({
  x: numberSchema(),
  y: numberSchema(),
  width: numberSchema(),
  height: numberSchema(),
})

/** How far, in DIP, the size may be off after a move: display scaling rounds it to device pixels. */
const SIZE_ROUNDING = 2

/**
 * Sets the bounds of a window, also on a display with another scaling.
 *
 * NOTICE:
 * A move to a display with another scaling makes Windows resize the window for it: 450×600 sent from a display at
 * 100 % to one at 125 % came out at 564×751 (seen 2026-12-28, Electron 43). The second call finds the window on its new
 * display and gets the size right.
 */
function setBoundsAcrossDisplays(window: BrowserWindow, bounds: Rectangle) {
  window.setBounds(bounds)
  const { width, height } = window.getBounds()
  if (Math.abs(width - bounds.width) > SIZE_ROUNDING || Math.abs(height - bounds.height) > SIZE_ROUNDING)
    window.setBounds(bounds)
}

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
      const resized = width === current.width && height === current.height ? current : resizeOnFeet(current, { width, height })
      const bounds = keepHerOnScreen(resized, screen.getDisplayMatching(resized).workArea)
      if (bounds !== current)
        setBoundsAcrossDisplays(window, bounds)
    },

    async exit(window: BrowserWindow) {
      if (!window.isDestroyed())
        window.setResizable(true)
      const saved = await readSaved()
      if (!saved)
        return
      if (!window.isDestroyed())
        // The whole window comes back onto a display, the nearest if the old one is gone: the controls of AIRI sit in a
        // corner of it, and without them the user could not move it.
        setBoundsAcrossDisplays(window, clampBoundsWithinRect(saved, screen.getDisplayMatching(saved).workArea))
      await rm(savedBoundsFile, { force: true })
    },
  }
}
