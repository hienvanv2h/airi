/**
 * How she is carried by the body or by the hips: turned to a side and bent over the place she is held at, with her
 * arms and legs hanging down by their own weight.
 *
 * The pose is drawn from the side: every part of her has the angle it leans at in the world, not against the part
 * before it. So the limbs hang straight down however far she is bent, and the turns of the bones follow from there.
 */
import type { BoxGeometry, Mesh, Object3D } from 'three'

import type { PetGrabPoint } from './colliders'
import type { SeatMove } from './seat-moves'
import type { StageVrmBoneName } from './vrm-types'

import { Euler, Quaternion, Vector3 } from 'three'

/** The zones she is carried by in this pose. By the head and by an arm she hangs upright. */
export type CarryZone = 'body' | 'hips'

/** When she turns round as she is dragged back: never, by the body, or by the hips too. */
export type TurnBackSetting = 'never' | 'body' | 'both'

/** Whether she turns round when she is dragged back; else she keeps the side she was picked up with. */
export function turnsBackBy(zone: CarryZone, setting: TurnBackSetting) {
  return setting === 'both' || setting === zone
}

export function carryZoneOf(zone: PetGrabPoint['zone'] | undefined): CarryZone | undefined {
  return zone === 'body' || zone === 'hips' ? zone : undefined
}

/**
 * The poses drawn from the side: carried by a zone, in flight after a throw, curled up as she hits an edge, and those of
 * a fall that hurts, from lying on her front or her back until she stands again.
 */
export type SidePose = CarryZone | 'flight' | 'curled' | 'perched' | 'leansBack' | FallPose
export type FallPose = 'prone' | 'onHands' | 'braces' | 'holdsHead' | 'halfKneels' | 'supine' | 'sits' | 'folds' | 'flops' | 'sore' | 'stands'

const DEG = Math.PI / 180

/** Degrees from upright, forward: 90 lies on her front. A leg or an arm with a positive angle trails behind her. */
interface CarryShape {
  trunk: Partial<Record<StageVrmBoneName, number>>
  /** The upper and the lower legs, left then right: one trails more, so she does not hang like a doll. */
  upperLeg: readonly [number, number]
  lowerLeg: readonly [number, number]
  /** How far both legs roll over to her far side, so that bent ones lie on the floor. */
  legsRoll?: number
  /** How far each leg is out to its side; below 0 the knees come together. */
  legsApart?: number
  /** How far the toes point down, against the lower leg. */
  foot: readonly [number, number]
  upperArm: readonly [number, number]
  /** How far the arms are from straight out to her sides, both or each; straight down is 90. */
  armDown?: number | readonly [number, number]
  /** How far the elbows bend, and how far the shoulders come forward for arms that hang before her. */
  elbow: readonly [number, number]
  shoulder: number
}

export const SHAPES: Record<SidePose, CarryShape> = {
  body: {
    trunk: { hips: 14, spine: 22, chest: 31, upperChest: 36, neck: 42, head: 34 },
    upperLeg: [-6, 6],
    lowerLeg: [8, 24],
    foot: [28, 32],
    upperArm: [-3, 7],
    elbow: [16, 22],
    shoulder: 8,
  },
  hips: {
    trunk: { hips: 54, spine: 73, chest: 89, upperChest: 93, neck: 66, head: 32 },
    upperLeg: [0, 12],
    lowerLeg: [14, 34],
    foot: [28, 32],
    upperArm: [-5, 12],
    elbow: [14, 20],
    shoulder: 18,
  },
  // Here upright is the way she flies: her back is a little hollow, she looks ahead, and her limbs trail.
  flight: {
    trunk: { hips: 2, spine: -4, chest: -10, upperChest: -14, neck: -26, head: -38 },
    upperLeg: [5, 13],
    lowerLeg: [14, 32],
    foot: [34, 40],
    upperArm: [8, 15],
    armDown: 72,
    elbow: [12, 18],
    shoulder: -4,
  },
  curled: {
    trunk: { hips: 6, spine: 14, chest: 24, upperChest: 30, neck: 34, head: 30 },
    upperLeg: [-34, -20],
    lowerLeg: [34, 46],
    foot: [24, 28],
    upperArm: [-26, -16],
    armDown: 66,
    elbow: [62, 70],
    shoulder: 14,
  },
  // Sitting on the edge of a window, her legs over it: upright, her knees together and her feet a little to one side.
  perched: {
    trunk: { hips: -4, spine: 0, chest: 4, upperChest: 5, neck: 6, head: 5 },
    upperLeg: [-84, -84],
    lowerLeg: [6, 14],
    legsApart: -7,
    legsRoll: 10,
    foot: [22, 26],
    // Over her lap, for as long as the skirt still falls on it; see `ON_LAP` in `floor-contact.ts`.
    upperArm: [-26, -26],
    armDown: 74,
    elbow: [84, 84],
    shoulder: 6,
  },
  // Sitting there she leans back on her hands, her legs as they were. Only a little: farther back pulls up the hem of her skirt.
  leansBack: {
    trunk: { hips: -7, spine: -9, chest: -10, upperChest: -10, neck: -3, head: -1 },
    upperLeg: [-84, -84],
    lowerLeg: [2, 10],
    legsApart: -7,
    legsRoll: 10,
    foot: [24, 28],
    upperArm: [22, 22],
    armDown: 70,
    elbow: [8, 8],
    shoulder: -4,
  },
  // The poses of a fall, for one that faces the left of the screen: her left side is the near one. `floor-contact.ts`
  // then puts what lies on the floor down on it, and her hands where they belong. Lying and on her hands these are
  // the angles against the lean of her whole body, see `TUMBLES` in `flight.ts`; the others stand as they are.
  prone: {
    trunk: { hips: 0, spine: -2, chest: -3, upperChest: -3, neck: -6, head: -8 },
    upperLeg: [0, 1],
    lowerLeg: [2, 6],
    foot: [62, 58],
    // The near arm lies along her body, so her face shows; the far one is stretched out over her head.
    upperArm: [4, 8],
    armDown: [68, -58],
    elbow: [12, 20],
    shoulder: 0,
  },
  onHands: {
    trunk: { hips: 0, spine: 3, chest: 6, upperChest: 6, neck: -10, head: -20 },
    upperLeg: [-76, -66],
    lowerLeg: [18, 18],
    foot: [48, 48],
    upperArm: [-74, -66],
    armDown: 84,
    elbow: [24, 28],
    shoulder: 10,
  },
  // Down on her knees as if pushed from behind, she catches herself with her hands.
  braces: {
    trunk: { hips: 56, spine: 65, chest: 72, upperChest: 75, neck: 48, head: 28 },
    upperLeg: [-44, -38],
    lowerLeg: [90, 90],
    foot: [48, 48],
    upperArm: [-34, -26],
    armDown: 72,
    elbow: [10, 12],
    shoulder: 10,
  },
  // She sits on her heels and holds her head.
  holdsHead: {
    trunk: { hips: 10, spine: 18, chest: 25, upperChest: 28, neck: 36, head: 38 },
    upperLeg: [-70, -67],
    lowerLeg: [91, 91],
    foot: [48, 48],
    upperArm: [-44, -44],
    armDown: 40,
    elbow: [110, 110],
    shoulder: 8,
  },
  halfKneels: {
    trunk: { hips: 18, spine: 24, chest: 28, upperChest: 30, neck: 22, head: 14 },
    upperLeg: [-84, 10],
    lowerLeg: [-2, 88],
    foot: [2, 20],
    upperArm: [-30, 6],
    armDown: 80,
    elbow: [40, 26],
    shoulder: 8,
  },
  supine: {
    trunk: { hips: 0, spine: 1, chest: 2, upperChest: 2, neck: 6, head: 8 },
    upperLeg: [-6, -2],
    lowerLeg: [2, 1],
    foot: [18, 24],
    upperArm: [2, 2],
    armDown: 25,
    elbow: [10, 14],
    shoulder: 0,
  },
  sits: {
    trunk: { hips: -14, spine: -3, chest: 8, upperChest: 12, neck: 20, head: 24 },
    upperLeg: [-88, -86],
    lowerLeg: [-80, -82],
    foot: [10, 16],
    upperArm: [36, 32],
    armDown: 72,
    elbow: [6, 8],
    shoulder: -6,
  },
  // On the way from there to her heels she draws her feet in along the floor, on the side away from the viewer.
  folds: {
    trunk: { hips: -6, spine: 4, chest: 13, upperChest: 17, neck: 26, head: 28 },
    upperLeg: [-86, -86],
    lowerLeg: [44, 44],
    legsRoll: 84,
    foot: [40, 40],
    upperArm: [34, 10],
    armDown: 72,
    elbow: [12, 40],
    shoulder: -4,
  },
  // She fell on her seat, over her heels: only so her skirt covers her from every side. First she leans back on her
  // hands, then one hand is on her head and one on where she fell.
  flops: {
    trunk: { hips: -34, spine: -30, chest: -24, upperChest: -20, neck: 0, head: 12 },
    upperLeg: [-72, -69],
    lowerLeg: [91, 91],
    foot: [48, 48],
    upperArm: [34, 30],
    armDown: 66,
    elbow: [8, 10],
    shoulder: -6,
  },
  sore: {
    trunk: { hips: -6, spine: 8, chest: 18, upperChest: 22, neck: 30, head: 32 },
    upperLeg: [-72, -69],
    lowerLeg: [91, 91],
    foot: [48, 48],
    upperArm: [30, -40],
    armDown: 70,
    elbow: [30, 110],
    shoulder: 0,
  },
  stands: {
    trunk: { hips: 0, spine: 1, chest: 2, upperChest: 2, neck: 4, head: 4 },
    upperLeg: [-2, 2],
    lowerLeg: [2, 5],
    foot: [0, 0],
    upperArm: [0, 2],
    armDown: 77,
    elbow: [12, 14],
    shoulder: 0,
  },
}

/** An arm hangs this far from straight out to its side, in degrees, and turns so much of the hand to the front. */
const ARM_DOWN = 80
const ARM_TURN = 8
const LEG_APART = 2

/** Turned to a side, she turns her neck and then her head back to the viewer by so much of it, so her face shows. */
export const HEAD_BACK: Partial<Record<SidePose, Partial<Record<StageVrmBoneName, number>>>> = {
  body: { neck: 0.12, head: 0.23 },
  hips: { neck: 0.25, head: 0.4 },
  flight: { neck: 0.15, head: 0.3 },
  curled: { neck: 0.15, head: 0.3 },
  perched: { neck: 0.25, head: 0.4 },
  leansBack: { neck: 0.25, head: 0.4 },
  prone: { neck: 0.3, head: 0.42 },
  onHands: { neck: 0.25, head: 0.35 },
  braces: { neck: 0.2, head: 0.3 },
  holdsHead: { neck: 0.15, head: 0.25 },
  halfKneels: { neck: 0.2, head: 0.35 },
  supine: { neck: 0.25, head: 0.4 },
  sits: { neck: 0.22, head: 0.34 },
  folds: { neck: 0.22, head: 0.34 },
  flops: { neck: 0.22, head: 0.34 },
  sore: { neck: 0.22, head: 0.34 },
}

/** A pose from the side, on the way to another. */
export interface SideMix {
  from: SidePose
  to: SidePose
  /** How far it is to the other one, 0 to 1. */
  way: number
  /** She faces the right of the screen: the poses of a fall change sides, so that the same one is near. */
  mirrored?: boolean
  /** What she does while she sits, over the pose. */
  move?: SeatMove
}

/** How much of a turn to a side a bone of her neck takes back, between two poses. */
export function headBack({ from, to, way }: SideMix, name: StageVrmBoneName) {
  const [here, there] = [HEAD_BACK[from]?.[name] ?? 0, HEAD_BACK[to]?.[name] ?? 0]
  return here + (there - here) * way
}

/** The bones that only this pose moves, not that of a hang by an arm. */
export const CARRY_ONLY: readonly StageVrmBoneName[] = ['upperChest']

/** How much of what the limbs trail her body each part takes. */
const DANGLE = [['UpperLeg', 1], ['LowerLeg', 0.6], ['UpperArm', 1], ['LowerArm', 0.5]] as const

export function carryDangle(name: StageVrmBoneName) {
  return DANGLE.find(([part]) => name.endsWith(part))?.[1] ?? 0
}

/** A bone in the pose: its turn against the bone before it, and how that one stands against the model. */
export interface CarriedBone {
  turn: Quaternion
  before: Quaternion
}

/** She sits for long: she breathes, looks about a little, and swings her feet. In degrees, and seconds for a round. */
const SEATED_LIFE: Partial<Record<StageVrmBoneName, { nods?: readonly [by: number, every: number], tilts?: readonly [by: number, every: number], from?: number }>> = {
  // Her weight goes slowly from one side to the other, and each thigh gives a little with its lower leg.
  hips: { tilts: [-0.6, 7.3] },
  spine: { tilts: [0.9, 7.3] },
  leftUpperLeg: { nods: [0.7, 2.9] },
  rightUpperLeg: { nods: [0.7, 2.9], from: 0.5 },
  chest: { nods: [0.9, 3.6] },
  neck: { nods: [-0.5, 3.6], tilts: [1.2, 9.1] },
  head: { nods: [1.2, 6.7], tilts: [2.2, 11.3] },
  leftLowerLeg: { nods: [5, 2.9] },
  rightLowerLeg: { nods: [5, 2.9], from: 0.5 },
  leftFoot: { nods: [4, 2.9], from: 0.15 },
  rightFoot: { nods: [4, 2.9], from: 0.65 },
}

/**
 * How far a bone moves by itself while she sits, forward and to her side, in radians.
 *
 * @param name - The bone.
 * @param time - How long she has sat, in seconds.
 */
export function seatedLife(name: StageVrmBoneName, time: number): { nod: number, tilt: number } | undefined {
  const life = SEATED_LIFE[name]
  if (!life)
    return undefined
  const at = ([by, every]: readonly [number, number]) => by * DEG * Math.sin((time / every + (life.from ?? 0)) * 2 * Math.PI)
  return { nod: life.nods ? at(life.nods) : 0, tilt: life.tilts ? at(life.tilts) : 0 }
}

/**
 * The turns of all bones of the pose.
 *
 * @param kind - What she is carried by, or how she flies.
 * @param node - The normalized bone of a name, if the model has it.
 * @param flip - 1 for a model that faces +z, -1 for one that faces -z.
 * @param mirrored - Whether a pose of a fall changes sides, see `SideMix`.
 */
export function carryTurns(kind: SidePose, node: (name: StageVrmBoneName) => Object3D | undefined, flip: 1 | -1, mirrored = false) {
  const shape = SHAPES[kind]
  /** How each bone stands against the model. */
  const stands = new Map<Object3D, Quaternion>()
  const turns = new Map<StageVrmBoneName, CarriedBone>()
  const turned = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x * DEG * flip, y * DEG, z * DEG * flip))

  /** The pose of the nearest bone over this one, as a model may lack some between. */
  function before(bone: Object3D) {
    for (let at = bone.parent; at; at = at.parent) {
      const pose = stands.get(at)
      if (pose)
        return pose
    }
    return new Quaternion()
  }
  function put(name: StageVrmBoneName, stand: (before: Quaternion) => Quaternion) {
    const bone = node(name)
    if (!bone)
      return
    const parent = before(bone)
    const pose = stand(parent)
    stands.set(bone, pose)
    turns.set(name, { turn: parent.clone().invert().multiply(pose), before: parent.clone() })
  }
  const against = (x: number, y: number, z: number) => (parent: Quaternion) => parent.clone().multiply(turned(x, y, z))

  for (const [name, angle] of Object.entries(shape.trunk))
    put(name as StageVrmBoneName, () => turned(angle, 0, 0))
  ;(['left', 'right'] as const).forEach((side, at) => {
    const i = mirrored && kind !== 'flight' && kind !== 'curled' ? 1 - at : at
    const mirror = side === 'left' ? 1 : -1
    const roll = turned(0, 0, (shape.legsRoll ?? 0) * (mirrored ? 1 : -1))
    // A thigh that points forward opens to its side by a turn about the upright, a hanging one about the way she faces.
    const apart = (shape.legsApart ?? 0) * mirror
    const open = shape.legsApart === undefined ? LEG_APART * mirror : 0
    put(`${side}UpperLeg`, () => roll.clone().multiply(turned(0, apart, 0)).multiply(turned(shape.upperLeg[i], 0, open)))
    put(`${side}LowerLeg`, () => roll.clone().multiply(turned(0, apart, 0)).multiply(turned(shape.lowerLeg[i], 0, open)))
    put(`${side}Foot`, against(shape.foot[i], 0, 0))
    put(`${side}Shoulder`, against(0, -shape.shoulder * mirror, -2 * mirror))
    const armDown = typeof shape.armDown === 'object' ? shape.armDown[i] : shape.armDown ?? ARM_DOWN
    put(`${side}UpperArm`, () => turned(shape.upperArm[i], 0, 0).multiply(turned(0, 0, -armDown * mirror)).multiply(turned(-ARM_TURN, 0, 0)))
    put(`${side}LowerArm`, against(0, -shape.elbow[i] * mirror, 0))
    put(`${side}Hand`, against(0, 0, -8 * mirror))
  })
  return turns
}

/** Where a hold takes her, as parts of the box that was hit: how far to her back, and for the hips up to the waist. */
const HOLD_BACK = { body: 0.3, hips: 0.35 } as const
const HOLD_WAIST = 0.35

/**
 * The point she hangs from, in the space of the box that was hit. The press lands on her front, which looks down once
 * she is bent over: from there she would seem pushed up. So the hold moves to her back, over the same place.
 */
export function carryPoint(zone: CarryZone, { box, local }: PetGrabPoint, flip: 1 | -1) {
  const { height, depth } = (box as Mesh<BoxGeometry>).geometry.parameters
  return new Vector3(0, zone === 'hips' ? height * HOLD_WAIST : local.y, -depth * HOLD_BACK[zone] * flip)
}
