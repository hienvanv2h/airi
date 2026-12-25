import type { Display, Rectangle } from 'electron'

/**
 * The part of `bounds` that the taskbar of `display` leaves, in the coordinates of the window.
 *
 * It clips only the edges where the work area stops short of the display, the edges with a taskbar. The other edges
 * stay open, so a window across two displays keeps its part on the other one.
 */
export function clipToWorkArea(bounds: Rectangle, display: Pick<Display, 'bounds' | 'workArea'>): Rectangle {
  const { bounds: full, workArea: area } = display
  const left = area.x > full.x ? Math.max(bounds.x, area.x) : bounds.x
  const top = area.y > full.y ? Math.max(bounds.y, area.y) : bounds.y
  const right = area.x + area.width < full.x + full.width ? Math.min(bounds.x + bounds.width, area.x + area.width) : bounds.x + bounds.width
  const bottom = area.y + area.height < full.y + full.height ? Math.min(bounds.y + bounds.height, area.y + area.height) : bounds.y + bounds.height
  return {
    x: left - bounds.x,
    y: top - bounds.y,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  }
}
