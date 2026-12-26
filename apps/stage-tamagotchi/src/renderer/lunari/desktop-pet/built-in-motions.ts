/**
 * The motions of a fall and a landing for every pack that has none of its own. A hold needs none: she hangs in the pose
 * of `hang-pose.ts`. Where they come from: `motions/README.md`.
 */
export const BUILT_IN_MOTIONS = {
  fall: new URL('./motions/fall.vrma', import.meta.url).href,
  land: new URL('./motions/land.vrma', import.meta.url).href,
} as const

export type BuiltInMotion = keyof typeof BUILT_IN_MOTIONS
