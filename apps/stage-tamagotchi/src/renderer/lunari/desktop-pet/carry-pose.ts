/**
 * How she is carried by the body or by the hips: turned to a side and bent over the place she is held at, with her
 * arms and legs hanging down by their own weight.
 *
 * The pose is drawn from the side: every part of her has the angle it leans at in the world, not against the part
 * before it. So the limbs hang straight down however far she is bent, and the turns of the bones follow from there.
 */
import type { BoxGeometry, Mesh, Object3D } from 'three'

import type { PetGrabPoint } from './colliders'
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

/** The poses drawn from the side: carried by a zone, in flight after a throw, and curled up as she hits an edge. */
export type SidePose = CarryZone | 'flight' | 'curled'

const DEG = Math.PI / 180

/** Degrees from upright, forward: 90 lies on her front. A leg or an arm with a positive angle trails behind her. */
interface CarryShape {
  trunk: Partial<Record<StageVrmBoneName, number>>
  /** The upper and the lower legs, left then right: one trails more, so she does not hang like a doll. */
  upperLeg: readonly [number, number]
  lowerLeg: readonly [number, number]
  /** How far the toes point down, against the lower leg. */
  foot: readonly [number, number]
  upperArm: readonly [number, number]
  /** How far the arms are from straight out to her sides; straight down is 90. */
  armDown?: number
  /** How far the elbows bend, and how far the shoulders come forward for arms that hang before her. */
  elbow: readonly [number, number]
  shoulder: number
}

const SHAPES: Record<SidePose, CarryShape> = {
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
}

/** An arm hangs this far from straight out to its side, in degrees, and turns so much of the hand to the front. */
const ARM_DOWN = 80
const ARM_TURN = 8
const LEG_APART = 2

/** Turned to a side, she turns her neck and then her head back to the viewer by so much of it, so her face shows. */
export const HEAD_BACK: Record<Exclude<SidePose, 'curled'>, Partial<Record<StageVrmBoneName, number>>> = {
  body: { neck: 0.12, head: 0.23 },
  hips: { neck: 0.25, head: 0.4 },
  flight: { neck: 0.15, head: 0.3 },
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

/**
 * The turns of all bones of the pose.
 *
 * @param kind - What she is carried by, or how she flies.
 * @param node - The normalized bone of a name, if the model has it.
 * @param flip - 1 for a model that faces +z, -1 for one that faces -z.
 */
export function carryTurns(kind: SidePose, node: (name: StageVrmBoneName) => Object3D | undefined, flip: 1 | -1) {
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
  ;(['left', 'right'] as const).forEach((side, i) => {
    const mirror = side === 'left' ? 1 : -1
    put(`${side}UpperLeg`, () => turned(shape.upperLeg[i], 0, LEG_APART * mirror))
    put(`${side}LowerLeg`, () => turned(shape.lowerLeg[i], 0, LEG_APART * mirror))
    put(`${side}Foot`, against(shape.foot[i], 0, 0))
    put(`${side}Shoulder`, against(0, -shape.shoulder * mirror, -2 * mirror))
    put(`${side}UpperArm`, () => turned(shape.upperArm[i], 0, 0).multiply(turned(0, 0, -(shape.armDown ?? ARM_DOWN) * mirror)).multiply(turned(-ARM_TURN, 0, 0)))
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
