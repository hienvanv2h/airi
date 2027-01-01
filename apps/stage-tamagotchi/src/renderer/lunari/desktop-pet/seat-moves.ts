/**
 * What she does now and then while she sits on the edge of a window: she looks around, swings her legs, or leans back on
 * her hands. Each goes over the way she sits and ends in it, so one can start at any time.
 */
import type { StageVrmBoneName } from './vrm-types'

export type SeatMoveKind = 'looks' | 'swings' | 'leans'

/** A move under way. */
export interface SeatMove {
  kind: SeatMoveKind
  /** Since it began, in seconds. */
  time: number
  /** How much longer than usual she goes on with it, in seconds: whole rounds of `SEAT_ROUNDS`. */
  extra?: number
}

const DEG = Math.PI / 180

/** How long each one takes, in seconds. */
export const SEAT_MOVES: Record<SeatMoveKind, number> = { looks: 6.4, swings: 5.2, leans: 10 }
/** What she may repeat in the middle of a move: how long a round is, in seconds, and how many more at most. So a move takes up to three times as long. */
export const SEAT_ROUNDS: Record<SeatMoveKind, { lasts: number, most: number }> = {
  looks: { lasts: 0, most: 0 },
  swings: { lasts: 1.25, most: 8 },
  leans: { lasts: 5.8, most: 3 },
}

/** Picks how much longer than usual she goes on with a move, in seconds. */
export function extraFor(kind: SeatMoveKind, random = Math.random) {
  const { lasts, most } = SEAT_ROUNDS[kind]
  return Math.min(most, Math.floor(random() * (most + 1))) * lasts
}

/** How long a move takes, in seconds. */
export function lengthOf({ kind, extra = 0 }: Omit<SeatMove, 'time'>) {
  return SEAT_MOVES[kind] + extra
}

/** The time on the curves of a move of the usual length: it stands still at `middle` for as long as she goes on. */
function within({ time, extra = 0 }: SeatMove, middle: number) {
  return time < middle ? time : Math.max(middle, time - extra)
}

/** Picks what she does next, never the same twice in a row. */
export function nextSeatMove(last: SeatMoveKind | undefined, random = Math.random): SeatMoveKind {
  const others = (Object.keys(SEAT_MOVES) as SeatMoveKind[]).filter(kind => kind !== last)
  return others[Math.min(others.length - 1, Math.floor(random() * others.length))]
}

type Keys = readonly (readonly [at: number, value: number])[]

/** The value of a curve through its keys, at rest at each of them. */
function along(keys: Keys, time: number) {
  const next = keys.findIndex(([at]) => at > time)
  if (next <= 0)
    return next === 0 ? keys[0][1] : keys.at(-1)![1]
  const [[from, start], [to, end]] = [keys[next - 1], keys[next]]
  const way = (time - from) / (to - from)
  return start + (end - start) * way * way * (3 - 2 * way)
}

// === She looks around ===

/** How far she looks to the side she is turned to, in degrees; below 0 past the viewer to the other one. */
const LOOKS_ASIDE: Keys = [[0, 0], [1, 36], [2.1, 34], [3.3, -34], [4.5, -32], [6.2, 0]]
/** How far she looks down: at what is under her, between the two sides. */
const LOOKS_DOWN: Keys = [[0, 0], [1, -3], [1.9, 0], [2.8, 19], [3.7, 6], [4.6, -4], [6.2, 0]]
/** How much of a look each part takes. */
const LOOK_SHARES: Partial<Record<StageVrmBoneName, number>> = { hips: 0.07, spine: 0.08, chest: 0.17, neck: 0.3, head: 0.38 }
/** Her weight goes over to the side she looks to, in degrees at the farthest; her spine keeps her head upright. */
const LOOK_LEANS: Partial<Record<StageVrmBoneName, number>> = { hips: 1.6, spine: -0.9 }
const FARTHEST_LOOK = 36

// === She swings her legs ===

const SWING_SHOWS: Keys = [[0, 0], [0.9, 1], [3.7, 1], [5.2, 0]]
const SWING_MIDDLE = 2
/** One leg forward and back again, in seconds, and how far each way, in degrees. */
const SWING_EVERY = SEAT_ROUNDS.swings.lasts
const SWING = 19
/** Both legs swing a little farther out than they hang. */
const SWING_OUT = -5
/** The feet come after, loosely. */
const SWING_FOOT = 9
const FOOT_LATE = 0.16
/**
 * She sits on her hips, and all the rest gives a little as a leg goes out: its thigh comes up off the edge, that side of
 * her hips bears less, so it goes up and back, and her trunk leans over to it to keep her balance. In degrees.
 */
export const SWING_SWAY = {
  thigh: 1.2,
  hips: { nod: -0.5, tilt: -2.2, turn: -2.8 },
  trunk: { nod: 1, tilt: 1.7, turn: 1.6 },
}

// === She leans back on her hands ===

/** It takes its time, for her hands go one after the other. */
const LEANS: Keys = [[0, 0], [2.4, 1], [7.4, 1], [10, 0]]
const LEANS_MIDDLE = 4

/** Her hips lean a little more on the near hand, in degrees. */
const LEANS_OVER = 1

/** She tilts her head as she rests there, to one side and then the other. */
const LEANS_HEAD: Keys = [[0, 0], [2.6, 1], [4.3, 1], [5.7, -0.7], [7, -0.7], [9.4, 0]]
/** From here on she goes from one side to the other and back, for each round more. */
const LEANS_ROUND_AT = 2.6
const LEANS_ROUND: Keys = [[0, 1], [1.7, 1], [3.1, -0.7], [4.4, -0.7], [5.8, 1]]

function headTilt({ time, extra = 0 }: SeatMove) {
  const since = time - LEANS_ROUND_AT
  return since > 0 && since < extra ? along(LEANS_ROUND, since % SEAT_ROUNDS.leans.lasts) : along(LEANS_HEAD, since > 0 ? time - extra : time)
}

/** How far she is in the pose in which she leans back, 0 to 1. */
export function leaning(move: SeatMove | undefined) {
  return move?.kind === 'leans' ? along(LEANS, within(move, LEANS_MIDDLE)) : 0
}

/**
 * How far a move turns a bone out of the way she sits, in radians: forward, to her side, and about the upright.
 *
 * @param move - The move.
 * @param name - The bone.
 * @param side - The side she is turned to: 1 for the right of the screen.
 */
export function seatMoveOf(move: SeatMove, name: StageVrmBoneName, side: 1 | -1): { nod: number, tilt: number, turn: number } | undefined {
  const { kind, time } = move
  if (kind === 'looks') {
    const share = LOOK_SHARES[name]
    const aside = along(LOOKS_ASIDE, time) * side * DEG
    return share ? { nod: name === 'hips' ? 0 : along(LOOKS_DOWN, time) * share * DEG, tilt: aside / FARTHEST_LOOK * (LOOK_LEANS[name] ?? 0), turn: aside * share } : undefined
  }
  if (kind === 'leans' && (name === 'hips' || name === 'spine'))
    return { nod: 0, tilt: leaning(move) * (name === 'hips' ? LEANS_OVER : -LEANS_OVER / 2) * side * DEG, turn: 0 }
  if (kind === 'leans')
    return name === 'head' || name === 'neck' ? { nod: headTilt(move) * -2 * DEG, tilt: headTilt(move) * 4 * side * DEG, turn: 0 } : undefined
  const shows = along(SWING_SHOWS, within(move, SWING_MIDDLE)) * DEG
  const round = (late = 0) => Math.sin((time / SWING_EVERY - late) * 2 * Math.PI)
  const way = name.startsWith('left') ? 1 : -1
  if (name.endsWith('LowerLeg'))
    return { nod: shows * (SWING_OUT + SWING * way * round()), tilt: 0, turn: 0 }
  if (name.endsWith('Foot'))
    return { nod: shows * SWING_FOOT * way * round(FOOT_LATE), tilt: 0, turn: 0 }
  // A lower leg goes out by a negative turn, so its thigh is up while the wave of its side is low. It never goes below the edge.
  if (name.endsWith('UpperLeg'))
    return { nod: shows * SWING_SWAY.thigh * (way * round(0.04) - 1) / 2, tilt: 0, turn: 0 }
  // Out with either leg, twice a round, and to its side, once.
  const out = (late: number) => (1 - Math.cos((time / SWING_EVERY - late) * 4 * Math.PI)) / 2
  if (name === 'hips')
    return { nod: shows * SWING_SWAY.hips.nod * out(0.04), tilt: shows * SWING_SWAY.hips.tilt * round(0.05), turn: shows * SWING_SWAY.hips.turn * round(0.05) }
  if (name === 'spine' || name === 'chest')
    return { nod: shows * SWING_SWAY.trunk.nod * out(0.1) / 2, tilt: shows * SWING_SWAY.trunk.tilt * round(0.1), turn: shows * SWING_SWAY.trunk.turn * round(0.1) }
  if (name === 'head')
    return { nod: shows * 2, tilt: shows * -1.8 * round(0.2), turn: 0 }
  return undefined
}
