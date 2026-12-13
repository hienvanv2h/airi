/**
 * The rules for a body motion of a pack, apart from the editor: where a new `.vrma` file goes, which places still use
 * a motion, and how one is named on screen. Pure, so they are testable.
 */
import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { isPackMotionFile } from '../../../shared/lunari/desktop-pet-pack'

/** The moments of a pack that hold a body motion of their own. */
export const MOTION_STATES = ['hang', 'fall', 'land'] as const
export type MotionState = typeof MOTION_STATES[number]

/** The longest name kept from a file the user adds, before a suffix and the extension. */
const MAX_BASE = 60

/**
 * The path for a `.vrma` file the user adds, from its own name: kept readable, made safe for a pack, and given a
 * suffix when the pack uses that path already.
 */
export function newMotionPath(fileName: string, taken: (path: string) => boolean): string {
  const base = fileName
    .replace(/\.vrma$/i, '')
    // Letters with marks keep their letter: "Chống hông" becomes "Chong-hong".
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\w-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .trim()
    .replace(/^[-. ]+|[-. ]+$/g, '')
    .slice(0, MAX_BASE) || 'motion'
  for (let n = 1; ; n++) {
    const path = `motions/${base}${n === 1 ? '' : `-${n}`}.vrma`
    if (!taken(path))
      return path
  }
}

/** How many places of a pack use a motion: its states and its lines. A file nothing uses can go. */
export function motionUses(pack: ScenarioPack, motion: string): number {
  const states = MOTION_STATES.filter(state => pack.states[state] === motion).length
  const lines = Object.values(pack.triggers)
    .reduce((count, trigger) => count + (trigger?.lines.filter(line => line.motion === motion).length ?? 0), 0)
  return states + lines
}

/** The `.vrma` files a pack uses, each once. */
export function motionFilesOf(pack: ScenarioPack): string[] {
  const motions = [
    ...MOTION_STATES.map(state => pack.states[state]),
    ...Object.values(pack.triggers).flatMap(trigger => trigger?.lines.map(line => line.motion) ?? []),
  ]
  return [...new Set(motions.filter((motion): motion is string => !!motion && isPackMotionFile(motion)))].sort()
}

/** A short name for a motion: a file without its folder, or the name of a clip of the model. */
export function motionName(motion: string) {
  return motion.slice(motion.lastIndexOf('/') + 1)
}
