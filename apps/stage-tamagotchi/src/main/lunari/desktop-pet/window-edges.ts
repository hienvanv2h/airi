import type { BrowserWindow, Rectangle } from 'electron'

import type { SystemWindow, Win32 } from '../win32'
import type { PerchWindow } from './seat'

import { screen } from 'electron'

/** How often to look for what no event of the window tells: another window over her seat. */
const CHECK_MS = 400
/** How far, in DIP, a window may be off the edges of a display and still fill it: scales round. */
const FILLS = 2

/** A point on the top edge of a window, in DIP. */
export interface EdgePoint {
  x: number
  y: number
  /** How wide the window is now. */
  width: number
  maximized: boolean
}

/** The top edges of the windows of other apps, for the window of the companion. */
export interface WindowEdges {
  /** The windows that show, front to back. */
  list: () => PerchWindow[]
  /** The point so far along the top edge of a window, or undefined once it is closed, minimized or hidden. */
  pointOn: (id: number, offset: number) => EdgePoint | undefined
  /** Calls `onMove` as the window changes, and `onCheck` now and then and as any window comes to the front. */
  follow: (id: number, onMove: () => void, onCheck: () => void) => () => void
  /** Keeps the companion in front of the window she sits on, unless she is pinned over all of them. */
  keepInFront: (id: number) => void
  /**
   * Keeps the companion behind a window that lies over her seat, but in front of the one she sits on. After a click on
   * her she stays in front until the user goes to another window.
   *
   * @returns False when Windows refuses it, so she shows over that window.
   */
  keepBehind: (cover: number, id: number) => boolean
  /** Whether the user is on the desktop the companion is on. On another one, her window hides as she does. */
  isOnDesktop: () => boolean
}

function fillsDisplay({ x, y, width, height }: Rectangle) {
  return screen.getAllDisplays().some(({ bounds }) => x <= bounds.x + FILLS && y <= bounds.y + FILLS
    && x + width >= bounds.x + bounds.width - FILLS && y + height >= bounds.y + bounds.height - FILLS)
}

export function createWindowEdges(window: BrowserWindow, system: Win32): WindowEdges {
  const inDip = (frame: Rectangle) => screen.screenToDipRect(null, frame)
  const perch = ({ handle, frame, maximized, frameless }: SystemWindow): PerchWindow[] => {
    const bounds = inDip(frame)
    // An app in full screen, as Remote Desktop, covers what is behind it. Another window without a frame may be a popup.
    return frameless && !fillsDisplay(bounds) ? [] : [{ id: handle, bounds, maximized: maximized || frameless, fullscreen: frameless }]
  }

  return {
    list: () => system.appWindows().flatMap(perch),
    pointOn(id, offset) {
      const found = system.read(id)
      if (!found)
        return undefined
      // Between two displays of different scales a window has no one place in DIP: only the point she sits on counts.
      const { width } = inDip(found.frame)
      const scale = found.frame.width / Math.max(1, width)
      const point = screen.screenToDipPoint({ x: Math.round(found.frame.x + offset * scale), y: found.frame.y })
      return { x: point.x, y: point.y, width, maximized: found.maximized }
    },
    follow(id, onMove, onCheck) {
      const stop = system.watch(id, onMove, onCheck)
      const timer = setInterval(onCheck, CHECK_MS)
      return () => {
        clearInterval(timer)
        stop()
      }
    },
    keepInFront(id) {
      if (!window.isDestroyed() && !window.isAlwaysOnTop())
        system.keepInFrontOf(window, id)
    },
    keepBehind: (cover, id) => window.isDestroyed() || window.isFocused() || system.keepBehind(window, cover, id),
    isOnDesktop: () => !window.isDestroyed() && system.isOnDesktop(window),
  }
}
