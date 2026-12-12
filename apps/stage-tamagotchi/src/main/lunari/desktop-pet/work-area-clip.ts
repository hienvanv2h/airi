import type { BrowserWindow, Rectangle } from 'electron'

import { screen } from 'electron'

import { clipToWorkArea } from './clip-shape'

/**
 * Hides the part of a window over the taskbar, as if the taskbar stood in front of it.
 *
 * An unpinned window already sits under the taskbar. A pinned one shares the top band with it, and Windows has no
 * place between the two, so the companion would draw over the taskbar and take its clicks. The shape of the window
 * cuts that part instead: nothing is drawn there, and clicks there reach the taskbar.
 */
export function createWorkAreaClip(window: BrowserWindow) {
  let enabled = false
  let applied = ''

  function setShape(rects: Rectangle[]) {
    const key = rects.map(rect => `${rect.x},${rect.y},${rect.width},${rect.height}`).join(';')
    if (key === applied || window.isDestroyed())
      return
    applied = key
    window.setShape(rects)
  }

  function update() {
    if (!enabled || window.isDestroyed())
      return
    const bounds = window.getBounds()
    setShape([clipToWorkArea(bounds, screen.getDisplayMatching(bounds))])
  }

  window.on('move', update)
  window.on('resize', update)
  screen.on('display-metrics-changed', update)

  return {
    enable() {
      enabled = true
      update()
    },
    disable() {
      enabled = false
      // NOTICE:
      // No shapes removes the region of the window (Chromium: `SetRegion(nullptr)` on Windows). A huge rectangle that
      // clips nothing, which this used before, broke native drags: at the end of a drag by the controls island, the
      // window jumped by the offset of that rectangle, 100000 DIP down, off every display (seen 2026-12-12).
      setShape([])
    },
    dispose() {
      screen.off('display-metrics-changed', update)
      if (!window.isDestroyed()) {
        window.off('move', update)
        window.off('resize', update)
      }
    },
  }
}
