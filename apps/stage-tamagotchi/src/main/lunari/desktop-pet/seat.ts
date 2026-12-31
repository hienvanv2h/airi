/**
 * Where she can sit: on the top edge of a window of another app, with room over it for her to sit upright.
 *
 * All in DIP on the screen. Nothing here reads a window, so tests can run it.
 */
import type { Rectangle } from 'electron'

/** A window of another app. */
export interface PerchWindow {
  id: number
  bounds: Rectangle
  maximized: boolean
  /** It fills its display without a frame, as Remote Desktop, a game or a video do. */
  fullscreen?: boolean
}

/** How much room she takes, sitting. */
export interface Sitter {
  /** From her seat to the top of her hair. */
  headroom: number
  /** From her middle to a side of her. */
  halfWidth: number
}

/** Put down past the end of the edge by no more than this part of her half width, she sits at the end of it. */
const PAST_END = 1
/** The part of the window under the edge that has to show for her to sit on it: about a title bar. */
const TITLE_BAR = 12

/** Whether there is room to sit upright over a height of the screen, and the edge is not at the bottom of it. */
export function hasRoomOver(y: number, sitter: Sitter, area: Rectangle) {
  return y - sitter.headroom >= area.y && y + TITLE_BAR <= area.y + area.height
}

/**
 * The windows that lie over the place she sits on, front to back.
 *
 * @param windows - Front to back.
 * @param id - The window she sits on.
 * @param x - Her middle.
 * @param y - The edge.
 * @param sitter - The room she takes.
 */
export function coversOf(windows: readonly PerchWindow[], id: number, x: number, y: number, sitter: Sitter) {
  const hers = windows.findIndex(window => window.id === id)
  return windows.slice(0, Math.max(0, hers)).filter(({ bounds }) => {
    const across = bounds.x < x + sitter.halfWidth && bounds.x + bounds.width > x - sitter.halfWidth
    return across && bounds.y < y + TITLE_BAR && bounds.y + bounds.height > y
  })
}

/** How far along the top edge of a window she sits, all of her on it, or undefined when it is too narrow for her. */
export function alongEdge(width: number, offset: number, sitter: Sitter) {
  return width < sitter.halfWidth * 2 ? undefined : Math.min(width - sitter.halfWidth, Math.max(sitter.halfWidth, offset))
}

/**
 * The window she sits down on when she is put down.
 *
 * @param windows - The windows of the other apps, front to back.
 * @param at - Her middle across the screen, and the part of her height that an edge has to cross.
 * @param at.x - Her middle.
 * @param at.top - The top of that part.
 * @param at.bottom - The bottom of it.
 * @param sitter - The room she takes.
 * @param area - The work area of the display she is on.
 */
export function findSeat(windows: readonly PerchWindow[], at: { x: number, top: number, bottom: number }, sitter: Sitter, area: Rectangle) {
  for (const { id, bounds, maximized } of windows) {
    if (maximized || bounds.y < at.top || bounds.y > at.bottom || !hasRoomOver(bounds.y, sitter, area))
      continue
    const offset = alongEdge(bounds.width, at.x - bounds.x, sitter)
    if (offset === undefined || Math.abs(bounds.x + offset - at.x) > sitter.halfWidth * (1 + PAST_END))
      continue
    if (coversOf(windows, id, bounds.x + offset, bounds.y, sitter).length === 0)
      return { id, offset }
  }
  return undefined
}
