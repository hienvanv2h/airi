import type { BrowserWindow, Rectangle } from 'electron'

import { screen } from 'electron'

import { clipToWorkArea } from './clip-shape'

/**
 * A shape larger than any window, which clips nothing. Electron has no call that removes a shape, and a shape of the
 * current size would clip the window once it grows.
 */
const NO_CLIP: Rectangle = { x: -100_000, y: -100_000, width: 200_000, height: 200_000 }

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

  function setShape(rect: Rectangle) {
    const key = `${rect.x},${rect.y},${rect.width},${rect.height}`
    if (key === applied || window.isDestroyed())
      return
    applied = key
    window.setShape([rect])
  }

  function update() {
    if (!enabled || window.isDestroyed())
      return
    const bounds = window.getBounds()
    setShape(clipToWorkArea(bounds, screen.getDisplayMatching(bounds)))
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
      setShape(NO_CLIP)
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
