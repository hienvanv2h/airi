import type { Rectangle } from 'electron'

/**
 * How far the bottom edge of her window may lie below the floor, as a part of its height. Standing puts it there: the
 * room below her soles and Foot sink take up to about 7 %.
 */
const BELOW_FLOOR = 0.1
/** The room her body needs on each side of the middle of the window, as a part of its width. */
const BODY_SIDE = 0.1

/** Where the companion window of a new size goes: the middle of the bottom edge stays, so her feet stay where they stood. */
export function resizeOnFeet(current: Rectangle, size: { width: number, height: number }): Rectangle {
  return {
    x: Math.round(current.x + current.width / 2 - size.width / 2),
    y: current.y + current.height - size.height,
    width: size.width,
    height: size.height,
  }
}

/**
 * Brings the companion window to where she can be seen and grabbed.
 *
 * The window of AIRI may hang below the screen, and her feet would then stand there too. Her window goes onto the
 * floor if its bottom edge lies far below it, down from the top if it starts above the screen, and to the side if she
 * stands outside. A window at a place where she can stand stays as it is.
 */
export function keepHerOnScreen(bounds: Rectangle, workArea: Rectangle): Rectangle {
  const floor = workArea.y + workArea.height
  let y = bounds.y
  if (y + bounds.height > floor + bounds.height * BELOW_FLOOR)
    y = floor - bounds.height
  else if (y + bounds.height / 2 < workArea.y)
    y = workArea.y

  const half = bounds.width / 2
  const middle = bounds.x + half
  const inside = Math.min(Math.max(middle, workArea.x + bounds.width * BODY_SIDE), workArea.x + workArea.width - bounds.width * BODY_SIDE)
  const x = middle === inside ? bounds.x : Math.round(inside - half)
  return x === bounds.x && y === bounds.y ? bounds : { ...bounds, x, y }
}
