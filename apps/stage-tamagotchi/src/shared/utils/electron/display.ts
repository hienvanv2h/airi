import type { Rectangle } from 'electron'

/** Display geometry that is safe to use in main and renderer processes. */
export interface DisplayArea {
  /** Full bounds used to decide which display owns a cross-screen window. */
  bounds: Rectangle
  /** Usable bounds that exclude the system menu bar, dock, or taskbar. */
  workArea: Rectangle
}

/**
 * Finds the display that owns the largest visible share of a window.
 */
export function findDominantDisplayArea<T extends DisplayArea>(bounds: Rectangle, displays: readonly T[]): T | undefined {
  let dominantDisplay: T | undefined
  let dominantArea = -1

  for (const display of displays) {
    // Full display bounds identify the physical display. System UI must not
    // change display ownership for a window that crosses the work-area edge.
    const area = intersectionArea(bounds, display.bounds)
    if (area > dominantArea) {
      dominantDisplay = display
      dominantArea = area
    }
  }

  return dominantDisplay
}

/**
 * Moves `bounds` into `rect`. Bounds larger than `rect` shrink to it first,
 * so the top-left corner never lands above or left of `rect`.
 *
 * @example
 * clampBoundsWithinRect({ x: 900, y: -40, width: 1200, height: 300 }, { x: 0, y: 25, width: 1000, height: 700 })
 * // => { x: 0, y: 25, width: 1000, height: 300 }
 */
export function clampBoundsWithinRect(bounds: Rectangle, rect: Rectangle): Rectangle {
  const width = Math.min(bounds.width, rect.width)
  const height = Math.min(bounds.height, rect.height)
  return {
    x: Math.min(Math.max(bounds.x, rect.x), rect.x + rect.width - width),
    y: Math.min(Math.max(bounds.y, rect.y), rect.y + rect.height - height),
    width,
    height,
  }
}

/**
 * Bounds that a window can be reached at with the displays connected now.
 *
 * A saved position may lie on a display that is gone, or that sits on the other side at another desk. A window there
 * is hidden, and a window without a title bar has no way back. When the middle of `bounds` is on no display, they move
 * into the work area of the nearest one. Otherwise they stay as they are, so a window may still hang over an edge.
 *
 * @example
 * keepBoundsReachable({ x: -340, y: 575, width: 360, height: 479 }, [{ bounds: { x: 0, y: 0, width: 1536, height: 864 }, workArea: { x: 0, y: 0, width: 1536, height: 816 } }])
 * // => { x: 0, y: 337, width: 360, height: 479 }
 */
export function keepBoundsReachable(bounds: Rectangle, displays: readonly DisplayArea[]): Rectangle {
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height / 2
  let nearest: DisplayArea | undefined
  let nearestDistance = Infinity
  for (const display of displays) {
    const { bounds: area } = display
    const distance = Math.hypot(
      Math.max(area.x - x, 0, x - (area.x + area.width)),
      Math.max(area.y - y, 0, y - (area.y + area.height)),
    )
    if (distance < nearestDistance) {
      nearest = display
      nearestDistance = distance
    }
  }
  return nearest && nearestDistance > 0 ? clampBoundsWithinRect(bounds, nearest.workArea) : bounds
}

function intersectionArea(a: Rectangle, b: Rectangle): number {
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)

  if (right <= left || bottom <= top) {
    return 0
  }

  return (right - left) * (bottom - top)
}
