/**
 * Lays her on the floor in the poses of a fall. The poses are drawn as angles, and no two models are as thick at the
 * same places: here each part that rests on the floor turns about its joint until it touches it, and her hands go where
 * they belong, on the floor, on her head, on where she fell, or on a knee.
 */
import type { Camera, Object3D } from 'three'

import type { SideMix, SidePose } from './carry-pose'
import type { PetFloor } from './floor'
import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Matrix4, Quaternion, Vector3 } from 'three'

import { findRoom, restHands } from './body-clearance'
import { HANDS } from './floor'
import { legsTop, skirtTop } from './skirt-cloth'
import { measureArm, trunkOf } from './trunk-surface'

type HandGoal = 'floor' | 'head' | 'seat' | 'knee' | 'lap' | 'edge'
const HAND_GOALS = ['floor', 'head', 'seat', 'knee', 'lap', 'edge'] as const satisfies readonly HandGoal[]
/** For the near side and the far one. */
type Sides<T> = readonly [near: T, far: T]

interface Rest {
  /** Her back and her head lie on the floor. */
  trunk?: boolean
  head?: boolean
  /** She sits on it, whatever her shoes would have it. */
  seat?: boolean
  /** The thigh lies on it; the whole leg comes down to it, bent as it is; the lower leg does, from the knee. */
  thigh?: Sides<boolean>
  leg?: Sides<boolean>
  shin?: Sides<boolean>
  hands?: Sides<HandGoal | undefined>
  /** She sits on an edge, and her legs hang over it: they never move the rest of her. */
  hangs?: boolean
  /** She props herself up on her hands: her elbows bend back along her sides, not out before her. */
  props?: boolean
}

const BOTH = [true, true] as const
const RESTS: Partial<Record<SidePose, Rest>> = {
  perched: { hangs: true, hands: ['lap', 'lap'] },
  leansBack: { hangs: true, hands: ['edge', 'edge'] },
  prone: { trunk: true, head: true, thigh: BOTH, shin: BOTH, hands: ['floor', 'floor'] },
  onHands: { shin: BOTH, hands: ['floor', 'floor'], props: true },
  braces: { shin: BOTH, hands: ['floor', 'floor'], props: true },
  holdsHead: { shin: BOTH, hands: ['head', 'head'] },
  halfKneels: { leg: [true, false], shin: [false, true], hands: ['knee', undefined] },
  supine: { trunk: true, head: true, leg: BOTH, hands: ['floor', 'floor'] },
  sits: { seat: true, leg: BOTH, hands: ['floor', 'floor'] },
  folds: { seat: true, thigh: BOTH, hands: ['floor', undefined] },
  flops: { shin: BOTH, hands: ['floor', 'floor'] },
  sore: { shin: BOTH, hands: ['seat', 'head'] },
  stands: {},
}

const DEG = Math.PI / 180
/** The farthest a joint turns to put a part down. */
const MOST = { trunk: 26 * DEG, head: 40 * DEG, thigh: 32 * DEG, leg: 30 * DEG, shin: 40 * DEG } as const
/** How fast a turn follows the floor, in seconds. */
const SETTLE = 0.04
/** And how fast at most, in radians a second: as a foot passes under her, the turn that puts it down changes sides. */
const FASTEST = 150 * DEG
/** The skin of the palm is this far from its bones, and hair or a skirt lies between it and her, in meters. */
const PALM = 0.018
const MOST_UNDER_HAND = 0.06
const OVER_CLOTHES = 0.022
/** A hand on the floor comes up at most this far for its fingers or its sleeve, which reach lower than the palm. */
const MOST_RAISED = 0.12
/** And so fast, in seconds. */
const RAISE = 0.02
/** The knee is about so thick. */
const KNEE = 0.06
/**
 * The hands on her lap: how far to the knee, over the bone of the thigh, to the middle, how much turned that way,
 * and how far the joints of the hand are over a skirt.
 * Where her skirt is cloth they lie on it, see `feelLap`. Elsewhere they lie higher by a part of how far her thigh and
 * what she wears on it reach forward: a long skirt folds there.
 */
export const ON_LAP = { along: 0.6, over: 0.07, onClothes: 0.29, inward: 0.03, turned: 0.8, onSkirt: 0.002 } as const
/** The least and the most that counts for that, in meters. */
const LAP_DEPTH = [0.05, 0.16] as const
/** A joint of a hand feels for her skirt so near to it, in meters. */
const FEELS_WITHIN = 0.018
/**
 * Where the hem of a short skirt ends under her hand, the hand lies from the cloth down to her bare legs. It does so once
 * the skirt is under less than `covered` of it. A joint farther over her lap than `farthest` counts as just so far, for
 * it may be between her legs, in meters. Her thumb does not carry the hand there, it turns up so far at most, in degrees.
 */
export const OVER_HEM = { covered: 0.4, farthest: 0.03, thumbUp: 70 }
/** A thumb has two joints and its tip, the last of the places on a hand. */
const THUMB_PLACES = 3
/** Half as thick as the hand is from the wrist to the knuckles, and as a finger is, in meters: one hand lies on the other. */
export const THICK = { palm: 0.012, finger: 0.009 }
/** How steep a hand lies there at most, along the fingers and across them. */
const STEEPEST = [0.6, 0.4] as const
/**
 * Her hands on her lap are a pair: the near one lies on the other, always in the same way, so they move as one.
 *
 * How much the fingers of the two cross, in radians; where the palm of the upper hand is over that of the lower one, in
 * meters along the fingers of the lower one, away from her, and back along its own fingers; how much a wide cuff between them gives. The upper hand comes down
 * later and goes up sooner, by `waits` of the way, and from above, by `lift` in meters.
 */
export const PAIR = { crossed: 1.15, along: -0.01, ahead: 0, back: -0.02, cuffGives: 0.032, waits: 0.3, lift: 0.14 }
/** How much each joint of the fingers bends there, in degrees from the knuckle to the tip, for the lower and the upper hand. */
export const FINGERS_BEND = { lower: [10, 16, 10], upper: [16, 24, 14] }
/** How much its thumb turns to the fingers and then under the palm, in degrees. */
export const THUMB = { inward: [10, 20], under: [50, 0] }
/** The steepest that the upper hand lies on the lower one, along its fingers and across them. */
const PAIR_STEEPEST = [0.8, 0.5] as const
/** Both lie so far ahead that her sleeves have room before her belly: at most, and how fast they go there, in meters and seconds. */
const MOST_AHEAD = 0.08
const GOES_AHEAD = 0.15
/** How fast it follows the cloth, in seconds. Where the cloth comes up, it gives way under the hand until then. */
const FOLLOWS = 0.3
/** They come down only once her skirt has fallen on her thighs, or it would lie over them: after this long, and so slowly, in seconds. */
const LAP_AFTER = 0.45
const LAP_EASE = 0.5
/**
 * The hands on the edge she sits on, as she leans back: how far under her hip joints it is, as a part of their height as
 * she stands, how far to her side and behind her, and where the fingers point: to her side and back, in meters.
 */
export const UNDER_HIPS = 0.09
export const ON_EDGE = { out: 0.25, back: 0.19, fingers: [0.8, -0.35], bulge: 0.08 }
/** The hand that lies on her head or where she fell rubs it: so far, and so many times a second. */
const RUB = 0.02
const RUB_RATE = 1.5
/** The farthest the wrist bends. */
const WRIST = 85 * DEG
/** The arm never stretches or folds all the way. */
const STRETCHED = 0.995
const FOLDED = 0.25
/** And this much less when it props her up, so the elbow is a little bent. */
const PROPPED = 0.05

/**
 * Where a hand lies on her head and on her seat, on the ball around the part, and where its fingers point: to her
 * side, up and to her front. Then where the elbow points.
 */
const ON_HER = {
  head: { at: [0.68, 0.66, 0.12], fingers: [-0.5, 0.75, -0.25], elbow: [0.9, -0.3, 0.45] },
  seat: { at: [0.72, -0.1, -0.7], fingers: [-0.25, -0.9, 0], elbow: [0.6, 0, -0.9] },
} as const

/** Where the elbow of an arm that props her up points: a little to her side, a little up, and back. */
const ELBOW_BACK = [0.35, 0.25, -1] as const

const UP = new Vector3(0, 1, 0)

/** Undoes the ease of a pose that comes and goes, 0 to 1: with another ease on top of it a hand would dart. */
function evenly(eased: number) {
  return 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, eased))) / 3)
}

/** The plane nearest to points: how much its third number rises with each of the first two. */
function slopeOf(points: [number, number, number][]): [number, number] {
  const middle = [0, 1, 2].map(i => points.reduce((sum, point) => sum + point[i], 0) / points.length)
  let [aa, ab, bb, ah, bh] = [0, 0, 0, 0, 0]
  for (const point of points) {
    const [a, b, h] = point.map((value, i) => value - middle[i])
    aa += a * a
    ab += a * b
    bb += b * b
    ah += a * h
    bh += b * h
  }
  const by = aa * bb - ab * ab
  return by < 1e-10 ? [0, 0] : [(ah * bb - bh * ab) / by, (bh * aa - ah * ab) / by]
}

/**
 * The slopes along and across at which a hand comes nearest to what is under it, without going in: it lies on the highest
 * places. A place farther under it than `farthest` counts as just so far. The points are as those of `slopeOf`.
 */
function layOver(points: [number, number, number][], farthest: number): [number, number] {
  let best: [number, number] = [0, 0]
  let least = Infinity
  for (let i = -8; i <= 8; i++) {
    for (let j = -8; j <= 8; j++) {
      const [along, across] = [i / 8 * STEEPEST[0], j / 8 * STEEPEST[1]]
      const heights = points.map(([a, b, h]) => h - along * a - across * b)
      const top = Math.max(...heights)
      const gap = heights.reduce((sum, height) => sum + Math.min(farthest, top - height), 0) / points.length
      // Of two that are as near the more level one.
      const worth = gap + 0.002 * (Math.abs(along) + Math.abs(across))
      if (worth < least) {
        least = worth
        best = [along, across]
      }
    }
  }
  return best
}

/** All of her but her arms: the hands come down to the floor, she does not come up to them. */
const BODY = ['hips', 'spine', 'chest', 'upperChest', 'head', ...(['left', 'right'] as const).flatMap(side => (['UpperLeg', 'LowerLeg', 'Foot', 'Toes'] as const).map(part => `${side}${part}` as const))] as const satisfies readonly StageVrmBoneName[]

function restOf(pose: SidePose): Rest {
  return RESTS[pose] ?? {}
}

export function createFloorContact(vrm: VRM, floor: PetFloor) {
  const node = (name: StageVrmBoneName) => vrm.humanoid?.getNormalizedBoneNode(name) ?? undefined
  const hips = node('hips')
  const [leftLeg, rightLeg] = [node('leftUpperLeg'), node('rightUpperLeg')]
  const flip = leftLeg && rightLeg && leftLeg.position.x < rightLeg.position.x ? -1 : 1
  const sizes = { head: floor.sizeOf('head'), seat: floor.sizeOf('hips') }
  /** How far a hand and what hangs over it reach under its bones. */
  const underHand = (side: 'left' | 'right') => {
    const hand = floor.sizeOf(`${side}Hand`)
    return hand ? Math.min(MOST_UNDER_HAND, Math.max(PALM, hand.half.y - hand.middle.y)) : PALM
  }
  const palms = { left: underHand('left'), right: underHand('right') }
  const overLap = (side: 'left' | 'right') => {
    const leg = floor.sizeOf(`${side}UpperLeg`)
    const depth = leg ? leg.half.z + leg.middle.z * flip : 0
    return ON_LAP.over + ON_LAP.onClothes * Math.min(LAP_DEPTH[1], Math.max(LAP_DEPTH[0], depth))
  }
  const laps = { left: overLap('left'), right: overLap('right') }
  const turned = new Map<Object3D, { base: Quaternion, written: Quaternion }>()
  const settled = new Map<string, number>()
  /** How far each hand is raised off the floor now, in meters of the stage. */
  const raised = { left: 0, right: 0 }
  let time = 0
  /** How long she has sat with her hands bound for her lap, in seconds. */
  let seated = 0
  /** How high her hips are as she sits, from the first time: `measureSeat` puts her in the pose as she comes on stage. */
  let perched: number | undefined
  const edge = UNDER_HIPS * (vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] ?? 0.9)

  const axis = new Vector3()
  const joint = new Vector3()
  const parent = new Quaternion()
  const by = new Quaternion()
  const scale = new Vector3()

  /** Turns a bone by a rotation of the world, and remembers how the pose had it. */
  function turnBone(bone: Object3D, turn: Quaternion) {
    const kept = turned.get(bone) ?? { base: bone.quaternion.clone(), written: new Quaternion() }
    turned.set(bone, kept)
    bone.parent!.getWorldQuaternion(parent)
    bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert())
    kept.written.copy(bone.quaternion)
    bone.updateWorldMatrix(false, true)
  }

  /** Turns a joint, by a share of the way, until its parts touch the floor. */
  function putDown(name: StageVrmBoneName, parts: readonly StageVrmBoneName[], most: number, share: number, dt: number) {
    const bone = node(name)
    const key = `${name} ${parts.length}`
    if (!bone || !hips || share <= 0) {
      settled.delete(key)
      return
    }
    axis.setFromMatrixColumn(hips.matrixWorld, 0).normalize()
    joint.setFromMatrixPosition(bone.matrixWorld)
    const wanted = floor.turnToGround(parts, joint, axis, most)
    const last = settled.get(key) ?? wanted
    const step = (wanted - last) * (1 - Math.exp(-dt / SETTLE))
    const angle = last + Math.max(-FASTEST * dt, Math.min(FASTEST * dt, step))
    settled.set(key, angle)
    turnBone(bone, by.setFromAxisAngle(axis, angle * share))
  }

  // Scratch of the arms
  const shoulder = new Vector3()
  const elbow = new Vector3()
  const wrist = new Vector3()
  const palm = new Vector3()
  const goal = new Vector3()
  const pole = new Vector3()
  const normal = new Vector3()
  const fingers = new Vector3()
  const across = new Vector3()
  const to = new Vector3()
  const from = new Vector3()
  const before = new Vector3()
  const after = new Vector3()
  const handTurn = new Quaternion()
  const goalTurn = new Quaternion()
  const bodyTurn = new Quaternion()
  const matrix = new Matrix4()
  const none = new Quaternion()
  const underPalm = new Quaternion()
  const along = new Vector3()
  const flat = new Vector3()
  const feels = new Vector3()
  /** How much her elbows bend back now, 0 to 1. */
  let props = 0
  /** The length of this frame, in seconds. */
  let lastStep = 0

  /** How a hand lies on her skirt: how much higher than on her bare lap, and how steep along the fingers and across them. */
  interface OnCloth { higher: number, along: number, across: number }
  const onCloth: Record<'left' | 'right', OnCloth | undefined> = { left: undefined, right: undefined }
  /** How far her thumb turns up from under the palm where it would carry the hand, in degrees. */
  const thumbUp = { left: 0, right: 0 }
  /** A part of a hand between two joints, and half its thickness. */
  interface HandPart { from: Vector3, to: Vector3, thick: number }
  /** How the upper hand lies on the lower one, in the space of the lower one: its palm, its fingers and its back. */
  interface Pair { palm: Vector3, fingers: Vector3, back: Vector3 }
  const pairs: { left?: Pair, right?: Pair } = {}
  /** The lower hand of this frame, once it lies on her lap, and how the upper one lies on it. */
  let liesOn: { hand: Object3D, pair: Pair } | undefined
  /** How far ahead both hands are for the room of her sleeves, and how much is missing in this frame, in meters of the stage. */
  let movedAhead = 0
  /** Whether the hands on her lap keep their place, for she moves about: then her skirt gives way under them. */
  let still = false
  /** How far the upper hand is up on its way over the other one, 0 to 1. */
  let passes = 0
  let tooClose = 0
  const fingerBones = (side: 'left' | 'right') => [
    ...(['Index', 'Middle', 'Ring', 'Little'] as const).map(finger => (['Proximal', 'Intermediate', 'Distal'] as const).map(part => node(`${side}${finger}${part}`))),
    // A thumb has no middle joint.
    (['Proximal', 'Distal'] as const).map(part => node(`${side}Thumb${part}`)),
  ].map(bones => bones.filter(bone => bone !== undefined))

  /** The parts of a hand in its own space: from the wrist to each finger, and along it to its tip. */
  function partsOf(side: 'left' | 'right'): HandPart[] {
    const hand = node(`${side}Hand`)!
    return fingerBones(side).flatMap((bones) => {
      const places = bones.map(bone => hand.worldToLocal(bone.getWorldPosition(new Vector3())))
      if (places.length > 1)
        places.push(places.at(-1)!.clone().multiplyScalar(1.8).addScaledVector(places.at(-2)!, -0.8))
      return places.map((to, i) => ({ from: places[i - 1] ?? new Vector3(), to, thick: i ? THICK.finger : THICK.palm }))
    })
  }

  /** How high a part of the upper hand has to be at a place not to go into the lower one. */
  function overHand(beneath: HandPart[], at: Vector3, thick: number) {
    let top = -Infinity
    for (const part of beneath) {
      along.subVectors(part.to, part.from)
      const level = along.x * along.x + along.z * along.z
      const way = level > 0 ? Math.min(1, Math.max(0, ((at.x - part.from.x) * along.x + (at.z - part.from.z) * along.z) / level)) : 0
      const beside = (at.x - part.from.x - along.x * way) ** 2 + (at.z - part.from.z - along.z * way) ** 2
      const room = thick + part.thick
      if (beside < room * room)
        // Over a finger that points down it has to be higher than over a level one for the same room.
        top = Math.max(top, part.from.y + along.y * way + Math.sqrt((room * room - beside) * Math.min(3, 1 + along.y * along.y / Math.max(level, 1e-9))))
    }
    return top
  }

  /** Bends the fingers of a hand as they lie on her lap, by a share of the way from the pose. The thumb lies beside them. */
  function bendFingers(side: 'left' | 'right', bend: readonly number[], share: number) {
    const mirror = (side === 'left' ? 1 : -1) * flip
    for (const [finger, bones] of fingerBones(side).entries()) {
      for (const [i, bone] of bones.entries()) {
        const kept = turned.get(bone) ?? { base: bone.quaternion.clone(), written: new Quaternion() }
        turned.set(bone, kept)
        // The last one is the thumb.
        if (finger === 4)
          by.setFromAxisAngle(UP, THUMB.inward[i] * (side === 'left' ? 1 : -1) * DEG).premultiply(underPalm.setFromAxisAngle(axis.set(flip, 0, 0), (THUMB.under[i] - (i === 0 ? thumbUp[side] : 0)) * DEG))
        else
          by.setFromAxisAngle(axis.set(0, 0, -mirror), bend[i] * DEG)
        bone.quaternion.slerp(by, share)
        kept.written.copy(bone.quaternion)
      }
      bones[0]?.updateWorldMatrix(false, true)
    }
  }

  /**
   * Finds how the upper hand lies on the lower one: it turns until its palm and its fingers are as near to it as they
   * get without going in. Their fingers are bent already. It is done once, for the lap is the same in every frame.
   */
  function pairOf(side: 'left' | 'right', palmLength: number): Pair {
    const other = side === 'left' ? 'right' : 'left'
    const mirror = (other === 'left' ? 1 : -1) * flip
    const beneath = partsOf(other)
    const points = partsOf(side).flatMap(({ from, to, thick }) =>
      [0.25, 0.5, 0.75, 1].map(way => ({ place: from.clone().lerp(to, way).sub(before.set(-mirror * palmLength, 0, 0)), thick, cuff: false })))
    // A wide cuff hangs over the hand as far as its palm, and lies on the lower hand first.
    const cuff = palms[side] - PAIR.cuffGives
    if (cuff > THICK.palm) {
      for (const way of [0, 0.35, 0.7]) {
        for (const beside of [-0.02, 0, 0.02])
          points.push({ place: new Vector3(mirror * palmLength * (1 - way), 0, beside), thick: cuff, cuff: true })
      }
    }
    // In the space of the lower hand: its x runs along the fingers, the thumb is toward her, its little finger away from her.
    const level = new Vector3(mirror * Math.cos(PAIR.crossed), 0, -flip * Math.sin(PAIR.crossed))
    const beside = new Vector3().crossVectors(level, UP)
    const palmAt = new Vector3(mirror * (palmLength + PAIR.along), 0, -flip * PAIR.ahead).addScaledVector(level, -PAIR.back)
    let best: Pair & { gap: number } | undefined
    const at = new Vector3()
    let nearest: [number, number] = [0, 0]
    const tries = (middle: readonly [number, number], step: number) => {
      for (let i = -4; i <= 4; i++) {
        for (let j = -4; j <= 4; j++) {
          const steep = Math.max(-PAIR_STEEPEST[0], Math.min(PAIR_STEEPEST[0], middle[0] + i * step))
          const slant = Math.max(-PAIR_STEEPEST[1], Math.min(PAIR_STEEPEST[1], middle[1] + j * step))
          const fingersTo = level.clone().setY(steep).normalize()
          const back = level.clone().multiplyScalar(-steep).addScaledVector(beside, -slant).setY(1).normalize()
          const x = fingersTo.clone().multiplyScalar(-mirror)
          by.setFromRotationMatrix(matrix.makeBasis(x, back, new Vector3().crossVectors(x, back)))
          const over = points.flatMap(({ place, thick, cuff }) => {
            at.copy(place).applyQuaternion(by)
            const top = overHand(beneath, feels.copy(palmAt).add(at), thick) - at.y
            return top > -Infinity ? [{ top, cuff }] : []
          })
          const height = Math.max(...over.map(({ top }) => top))
          const bare = over.filter(({ cuff }) => !cuff)
          const gap = bare.reduce((sum, { top }) => sum + height - top, 0) / bare.length
          if (bare.length > 0 && (!best || gap < best.gap)) {
            best = { gap, palm: palmAt.clone().setY(height), fingers: fingersTo, back }
            nearest = [steep, slant]
          }
        }
      }
    }
    tries(nearest, 0.2)
    tries(nearest, 0.05)
    return best ?? { palm: palmAt, fingers: level, back: UP.clone() }
  }

  const trunk = trunkOf(vrm)
  const arms = trunk && { left: measureArm(vrm, 'left'), right: measureArm(vrm, 'right') }

  /**
   * Lays the hand on her lap on the cloth that is really under it: as steep as the cloth is, along and across, and so high
   * that no joint of it is in the cloth. Past the hem of a short skirt it lies on her legs, see `OVER_HEM`. Works on `goal`, `normal` and `fingers`.
   */
  function feelLap(side: 'left' | 'right', size: number, mirror: number, palmLength: number) {
    // Places on the hand against the palm, in the space of the hand, whose x runs along the fingers.
    const palmAt = new Vector3(palmLength * mirror / size, 0, 0)
    const joints = [palmAt.clone().negate(), new Vector3(), ...partsOf(side).map(({ to }) => to.sub(palmAt))]
    flat.copy(fingers).setY(0).normalize()
    const beside = new Vector3().crossVectors(flat, UP)
    const turnTo = (along: number, across: number) => {
      fingers.copy(flat).setY(along).normalize()
      normal.copy(flat).multiplyScalar(-along).addScaledVector(beside, -across).setY(1).normalize()
      const x = fingers.clone().multiplyScalar(mirror)
      return new Quaternion().setFromRotationMatrix(matrix.makeBasis(x, normal, new Vector3().crossVectors(x, normal)))
    }
    // The palm, the wrist and the fingers; the thumb comes last.
    const carrying = joints.length - THUMB_PLACES
    const feel = (turn: Quaternion) => joints.map((place, i) => {
      const at = place.clone().multiplyScalar(size).applyQuaternion(turn)
      return { at, skirt: skirtTop(vrm, feels.copy(goal).add(at), FEELS_WITHIN * size), thumb: i >= carrying, thick: i < 2 ? THICK.palm : THICK.finger }
    })
    type Felt = ReturnType<typeof feel>
    const onSkirt = (felt: Felt) => felt.flatMap(({ at, skirt, thumb }) => skirt === undefined ? [] : [{ at, top: skirt, thumb }])
    /** The skirt gives way under a hand, her legs do not. */
    const onLap = (felt: Felt) => felt.flatMap(({ at, skirt = -Infinity, thumb, thick }) => {
      const top = Math.max(skirt, (legsTop(vrm, feels.copy(goal).add(at)) ?? -Infinity) + thick * size)
      return top === -Infinity ? [] : [{ at, top, thumb }]
    })
    const over = ({ at, top }: { at: Vector3, top: number }) => top - goal.y - at.y
    const fit = ({ at, top }: { at: Vector3, top: number }): [number, number, number] => [at.dot(flat), at.dot(beside), top - at.y]

    const was = onCloth[side]
    const keep = was ? Math.exp(-lastStep / FOLLOWS) : 0
    const lie = ([along, across]: [number, number], highest: (felt: Felt) => number) => {
      const now = { higher: 0, along: along + ((was?.along ?? 0) - along) * keep, across: across + ((was?.across ?? 0) - across) * keep }
      const felt = feel(turnTo(now.along, now.across))
      const higher = highest(felt) + ON_LAP.onSkirt * size
      now.higher = higher + ((was?.higher ?? higher) - higher) * keep
      onCloth[side] = now
      return { felt, higher: now.higher }
    }
    // Her fingers bend a little, so it is the joints that come to lie along the cloth, not the back of the hand.
    const level = still && was ? [] : feel(turnTo(0, 0))
    const found = onSkirt(level)
    const covered = found.filter(({ thumb }) => !thumb).length
    const lap = level.length > 0 && covered < OVER_HEM.covered * carrying ? onLap(level).filter(({ thumb }) => !thumb) : []
    if (lap.length > 3) {
      const { felt, higher } = lie(layOver(lap.map(fit), OVER_HEM.farthest * size), felt => Math.max(...onLap(felt).filter(({ thumb }) => !thumb).map(over)))
      // The thumb turns until it lies there as well. It is about as long as the palm.
      const sunk = Math.max(-palmLength, ...onLap(felt).filter(({ thumb }) => thumb).map(over)) - higher
      const up = Math.min(OVER_HEM.thumbUp, Math.max(0, thumbUp[side] + sunk / palmLength / DEG))
      thumbUp[side] += (up - thumbUp[side]) * (1 - keep)
    }
    else if (found.length > 3) {
      const slope = slopeOf(found.map(fit)).map((by, i) => Math.min(STEEPEST[i], Math.max(-STEEPEST[i], by))) as [number, number]
      lie(slope, (felt) => {
        const under = onSkirt(felt)
        return Math.max(...(under.length > 0 ? under : found).map(over))
      })
    }
    const now = onCloth[side]
    if (!now)
      return
    turnTo(now.along, now.across)
    goal.y += now.higher
  }

  /** Measures how much farther ahead the hand on its way to `goal` has to be for its sleeve to have room before her belly. */
  function feelBelly(side: 'left' | 'right', size: number, palmLength: number) {
    if (!trunk || !arms)
      return
    trunk.update()
    const first = elbow.distanceTo(shoulder)
    const second = wrist.distanceTo(elbow)
    const was = goal.clone().addScaledVector(fingers, -palmLength)
    const wristTo = was.clone()
    const elbowTo = pole.clone().normalize().multiplyScalar(first).add(shoulder)
    findRoom({ trunk, shape: arms[side], more: 0, scale: size, shoulder, elbowTo, wristTo, elbow, first, second })
    tooClose = Math.max(tooClose, wristTo.sub(was).dot(before.set(0, 0, flip).applyQuaternion(bodyTurn).setY(0).normalize()))
  }

  /** Where the palm goes for a goal, into `goal`, `goalTurn` and `pole`, all in the world. */
  function aimFor(kind: HandGoal, side: 'left' | 'right', size: number, length: number, palmLength: number) {
    const mirror = (side === 'left' ? 1 : -1) * flip
    if (kind === 'floor') {
      // The arm is only so long: the higher her shoulder, the nearer to her the hand comes down.
      goal.copy(palm)
      goal.y = floor.heightAt(goal.x, goal.z) + palms[side] * size
      const high = shoulder.y - goal.y
      const farthest = Math.sqrt(Math.max(0, (length * (STRETCHED - PROPPED * props)) ** 2 - high * high)) + palmLength
      across.subVectors(goal, shoulder).setY(0).clampLength(0, farthest)
      goal.x = shoulder.x + across.x
      goal.z = shoulder.z + across.z
      goal.y = floor.heightAt(goal.x, goal.z) + palms[side] * size + raised[side]
      normal.copy(floor.plane.normal)
      // The fingers point away from her.
      fingers.subVectors(palm, shoulder).setY(0)
      if (fingers.lengthSq() < 1e-4)
        fingers.set(0, 0, flip).applyQuaternion(bodyTurn)
      pole.subVectors(elbow, shoulder)
      // Lying, her elbow bends away from the floor.
      pole.y = Math.max(0, pole.y)
      if (props > 0) {
        const [x, y, z] = ELBOW_BACK
        before.set(x * mirror, 0, z * flip).applyQuaternion(bodyTurn).setY(0).normalize().setY(y)
        pole.normalize().lerp(before, props)
      }
    }
    else if (kind === 'knee') {
      const [thigh, shin] = [node(`${side}UpperLeg`), node(`${side}LowerLeg`)]
      if (!thigh || !shin)
        return false
      goal.setFromMatrixPosition(shin.matrixWorld)
      fingers.setFromMatrixPosition(thigh.matrixWorld).sub(goal).negate().normalize()
      normal.set(0, 1, 0).projectOnPlane(fingers)
      if (normal.lengthSq() < 0.05)
        normal.set(0, 0, flip).applyQuaternion(bodyTurn).projectOnPlane(fingers)
      normal.normalize()
      goal.addScaledVector(fingers, -0.05 * size).addScaledVector(normal, (KNEE + PALM) * size)
      pole.set(0.7 * mirror, -0.5, -0.4 * flip).applyQuaternion(bodyTurn)
    }
    else if (kind === 'lap' && liesOn) {
      const { hand, pair } = liesOn
      hand.updateWorldMatrix(true, false)
      hand.getWorldQuaternion(by)
      goal.copy(pair.palm).applyMatrix4(hand.matrixWorld)
      fingers.copy(pair.fingers).applyQuaternion(by)
      normal.copy(pair.back).applyQuaternion(by)
      pole.set(0.8 * mirror, -0.2, -0.7 * flip).applyQuaternion(bodyTurn)
      feelBelly(side, size, palmLength)
    }
    else if (kind === 'lap') {
      const [thigh, shin] = [node(`${side}UpperLeg`), node(`${side}LowerLeg`)]
      if (!thigh || !shin)
        return false
      joint.setFromMatrixPosition(thigh.matrixWorld)
      goal.setFromMatrixPosition(shin.matrixWorld)
      fingers.subVectors(goal, joint).normalize()
      normal.set(0, 1, 0).projectOnPlane(fingers).normalize()
      goal.sub(joint).multiplyScalar(ON_LAP.along).add(joint).addScaledVector(normal, (laps[side] + PALM) * size)
      // The hands lie toward each other over the hem of her skirt.
      across.set(-mirror, 0, 0).applyQuaternion(bodyTurn)
      goal.addScaledVector(across, ON_LAP.inward * size).addScaledVector(before.set(0, 0, flip).applyQuaternion(bodyTurn).setY(0).normalize(), movedAhead)
      fingers.addScaledVector(across, ON_LAP.turned).normalize()
      pole.set(0.8 * mirror, -0.2, -0.7 * flip).applyQuaternion(bodyTurn)
      feelLap(side, size, mirror, palmLength)
      feelBelly(side, size, palmLength)
    }
    else if (kind === 'edge') {
      if (!hips)
        return false
      const ahead = to.set(0, 0, flip).applyQuaternion(bodyTurn).setY(0).normalize()
      across.set(mirror, 0, 0).applyQuaternion(bodyTurn).setY(0).normalize()
      goal.setFromMatrixPosition(hips.matrixWorld).addScaledVector(across, ON_EDGE.out * size).addScaledVector(ahead, -ON_EDGE.back * size)
      goal.y += (PALM - edge) * size
      normal.set(0, 1, 0)
      fingers.copy(across).multiplyScalar(ON_EDGE.fingers[0]).addScaledVector(ahead, ON_EDGE.fingers[1])
      pole.copy(across).multiplyScalar(0.3).addScaledVector(ahead, -1)
    }
    else {
      const part = node(kind === 'head' ? 'head' : 'hips')
      const ball = sizes[kind]
      if (!part || !ball)
        return false
      const { at, fingers: point, elbow: out } = ON_HER[kind]
      part.getWorldQuaternion(by)
      // The normal of a ball that is not as deep as it is high.
      normal.set(at[0] * mirror / ball.half.x, at[1] / ball.half.y, at[2] * flip / ball.half.z).normalize()
      goal.set(at[0] * mirror, at[1], at[2] * flip).multiply(ball.half).add(ball.middle).addScaledVector(normal, PALM + OVER_CLOTHES).applyMatrix4(part.matrixWorld)
      normal.applyQuaternion(by)
      fingers.set(point[0] * mirror, point[1], point[2] * flip).applyQuaternion(by)
      pole.set(out[0] * mirror, out[1], out[2] * flip).applyQuaternion(bodyTurn)
      fingers.projectOnPlane(normal).normalize()
      goal.addScaledVector(fingers, Math.sin(time * RUB_RATE * 2 * Math.PI + (side === 'left' ? 0 : 0.9)) * RUB * size)
    }
    // At rest the fingers of the left hand point to +x and the palm looks down.
    fingers.projectOnPlane(normal).normalize().multiplyScalar(mirror)
    across.crossVectors(fingers, normal)
    goalTurn.setFromRotationMatrix(matrix.makeBasis(fingers, normal, across))
    return true
  }

  /** Brings a hand to its goals, each by its share; what is left of 1 stays with the pose. */
  function reach(side: 'left' | 'right', shares: Record<HandGoal, number>, size: number) {
    const [upper, lower, hand] = [node(`${side}UpperArm`), node(`${side}LowerArm`), node(`${side}Hand`)]
    if (!upper || !lower || !hand)
      return
    const middle = node(`${side}MiddleProximal`)
    const palmLength = (middle ? middle.position.length() * 0.8 : 0.06) * size
    const out = (side === 'left' ? 1 : -1) * flip
    shoulder.setFromMatrixPosition(upper.matrixWorld)
    elbow.setFromMatrixPosition(lower.matrixWorld)
    wrist.setFromMatrixPosition(hand.matrixWorld)
    hand.getWorldQuaternion(handTurn)
    palm.set(out, 0, 0).applyQuaternion(handTurn).multiplyScalar(palmLength).add(wrist)
    const wantedPalm = palm.clone()
    const wantedPole = elbow.clone().sub(shoulder).projectOnPlane(before.subVectors(wrist, shoulder).normalize()).normalize()
    let done = 0
    for (const kind of HAND_GOALS) {
      const share = shares[kind]
      if (share <= 0 || !aimFor(kind, side, size, elbow.distanceTo(shoulder) + wrist.distanceTo(elbow), palmLength))
        continue
      done += share
      wantedPalm.addScaledVector(goal, share).addScaledVector(palm, -share)
      wantedPole.lerp(pole.normalize(), share / done * Math.min(1, done))
      handTurn.slerp(goalTurn, share / Math.max(done, 1e-6) * Math.min(1, done))
    }
    if (done <= 0)
      return
    // Between her lap and the edge the hand goes round her hip, not through it.
    wantedPalm.addScaledVector(before.set(out, 0, 0).applyQuaternion(bodyTurn), 4 * shares.lap * shares.edge * ON_EDGE.bulge * size)
    // And it comes down on the other hand from above.
    if (liesOn)
      wantedPalm.y += passes * PAIR.lift * size
    to.copy(wantedPalm).addScaledVector(before.set(out, 0, 0).applyQuaternion(handTurn), -palmLength).sub(shoulder)
    const first = elbow.distanceTo(shoulder)
    const second = wrist.distanceTo(elbow)
    const length = Math.min((first + second) * STRETCHED, Math.max((first + second) * FOLDED, to.length()))
    to.normalize()
    const wristTo = to.clone().multiplyScalar(length).add(shoulder)
    const along = (first * first - second * second + length * length) / (2 * length)
    wantedPole.projectOnPlane(to)
    if (wantedPole.lengthSq() < 1e-6)
      wantedPole.set(0, -1, 0).projectOnPlane(to)
    const elbowTo = wantedPole.setLength(Math.sqrt(Math.max(0, first * first - along * along))).addScaledVector(to, along).add(shoulder)

    // The upper arm goes the shortest way there, then turns about itself so that the elbow still bends as a hinge.
    from.subVectors(elbow, shoulder).normalize()
    to.subVectors(elbowTo, shoulder).normalize()
    const upperTurn = new Quaternion().setFromUnitVectors(from, to)
    before.subVectors(wrist, elbow).applyQuaternion(upperTurn).cross(to)
    after.subVectors(wristTo, elbowTo).cross(to)
    if (Math.min(before.length(), after.length()) > 0.03 * second)
      upperTurn.premultiply(by.setFromAxisAngle(to, Math.atan2(from.crossVectors(before, after).dot(to), before.dot(after))))
    turnBone(upper, upperTurn)
    from.setFromMatrixPosition(hand.matrixWorld).sub(joint.setFromMatrixPosition(lower.matrixWorld)).normalize()
    turnBone(lower, by.setFromUnitVectors(from, to.subVectors(wristTo, elbowTo).normalize()))

    // Half of what the hand turns about the lower arm is done by the lower arm itself, as in a real one.
    lower.getWorldQuaternion(goalTurn)
    const local = goalTurn.clone().invert().multiply(handTurn)
    const about = 2 * Math.atan2(local.x, local.w)
    const roll = Math.max(-80 * DEG, Math.min(80 * DEG, Math.atan2(Math.sin(about), Math.cos(about)) / 2))
    turnBone(lower, by.setFromAxisAngle(axis.set(1, 0, 0).applyQuaternion(goalTurn), roll))
    lower.getWorldQuaternion(goalTurn)
    local.copy(goalTurn).invert().multiply(handTurn)
    const bend = none.identity().angleTo(local)
    if (bend > WRIST)
      local.slerp(none, 1 - WRIST / bend)
    hand.getWorldQuaternion(by).invert().premultiply(goalTurn.multiply(local))
    turnBone(hand, by)
  }

  return {
    /** The ground she lies on, in the world, as of the last frame. */
    ground: floor.plane,
    /** Puts the bones back as the pose left them, where nothing wrote them since. */
    restore() {
      for (const [bone, { base, written }] of turned) {
        if (bone.quaternion.equals(written))
          bone.quaternion.copy(base)
      }
      turned.clear()
    },
    /**
     * Lays her down for one frame. Her hips stand where the pose has them, with the matrices of the frame.
     *
     * @param mix - The pose.
     * @param laid - How far she is on the floor at all, 0 to 1.
     * @param dt - The time since the last frame, in seconds.
     * @param camera - What she is seen from, see `seenFrom` of the floor.
     */
    apply(mix: SideMix, laid: number, dt: number, camera?: Camera) {
      if (!hips?.parent)
        return
      time += dt
      floor.seenFrom(camera)
      const [here, there] = [restOf(mix.from), restOf(mix.to)]
      const size = hips.parent.getWorldScale(scale).y || 1
      const share = (of: (rest: Rest) => boolean | undefined) => laid * ((of(here) ? 1 - mix.way : 0) + (of(there) ? mix.way : 0))
      const lift = (by: number) => {
        hips.position.y -= by / size
        hips.updateWorldMatrix(false, true)
      }

      const lies = share(rest => rest.trunk)
      // What carries her goes down first: her seat, or the knees she is on. Her shoes come after, however thick they are.
      const sits = share(rest => rest.trunk || rest.seat)
      const kneels = share(rest => rest.shin === BOTH && !rest.trunk)
      const hangs = share(rest => rest.hangs)
      lift(floor.lowest() * (laid - sits - kneels - hangs) + floor.lowest(['hips']) * sits + floor.lowest(['leftUpperLeg', 'rightUpperLeg']) * kneels)
      if (hangs > 0) {
        if (perched === undefined) {
          lift(floor.lowest() * hangs)
          perched = hips.position.y
        }
        else {
          hips.position.y += (perched - hips.position.y) * hangs
          hips.updateWorldMatrix(false, true)
        }
      }
      putDown('spine', ['chest', 'upperChest'], MOST.trunk, lies, dt)
      putDown('neck', ['head'], MOST.head, share(rest => rest.head), dt)
      for (const side of ['left', 'right'] as const) {
        const i = (side === 'left') === !mix.mirrored ? 0 : 1
        const shin = [`${side}LowerLeg`, `${side}Foot`, `${side}Toes`] as const
        putDown(`${side}UpperLeg`, [`${side}UpperLeg`], MOST.thigh, share(rest => rest.thigh?.[i]), dt)
        putDown(`${side}UpperLeg`, [`${side}UpperLeg`, ...shin], MOST.leg, share(rest => rest.leg?.[i]), dt)
        // The knee lies on the floor already, so only the foot says how far the lower leg turns.
        putDown(`${side}LowerLeg`, [`${side}Foot`, `${side}Toes`], MOST.shin, share(rest => rest.shin?.[i]), dt)
      }
      lift(floor.lowest(BODY) * (laid - hangs))

      hips.getWorldQuaternion(bodyTurn)
      props = laid > 0 ? share(rest => rest.props) / laid : 0
      seated = hangs > 0 ? seated + dt : 0
      lastStep = dt
      const down = Math.min(1, Math.max(0, (seated - LAP_AFTER) / LAP_EASE))
      const near = mix.mirrored ? 'right' : 'left'
      const rests = { left: 0, right: 0 }
      liesOn = undefined
      still = mix.move !== undefined
      tooClose = 0
      if (hangs <= 0)
        movedAhead = 0
      // The far hand first: the near one lies on it.
      for (const side of [near === 'left' ? 'right' : 'left', near] as const) {
        const i = side === near ? 0 : 1
        const shares = Object.fromEntries(HAND_GOALS.map(kind => [kind, share(rest => rest.hands?.[i] === kind)])) as Record<HandGoal, number>
        shares.lap *= down * down * (3 - 2 * down)
        passes = 0
        if (shares.lap > 0 && shares.edge > 0) {
          // One after the other: the lower hand is the first to come to her lap and the last to leave it.
          const both = shares.lap + shares.edge
          const way = Math.min(1, Math.max(0, (evenly(shares.lap / both) - (side === near ? PAIR.waits : 0)) / (1 - PAIR.waits)))
          shares.lap = both * way ** 3 * (way * (6 * way - 15) + 10)
          passes = both * 16 * (way * (1 - way)) ** 2
          shares.edge = both - shares.lap
        }
        if (shares.lap <= 0) {
          onCloth[side] = undefined
          thumbUp[side] = 0
        }
        if (shares.lap > 0) {
          const bend = side === near ? FINGERS_BEND.upper : FINGERS_BEND.lower
          bendFingers(side, bend, Math.min(1, shares.lap))
          rests[side] = Math.min(1, 2 * shares.lap)
        }
        reach(side, shares, size)
        if (side !== near && shares.lap > 0) {
          if (!pairs[near]) {
            const knuckle = node(`${near}MiddleProximal`)
            bendFingers(near, FINGERS_BEND.upper, 1)
            bendFingers(side, FINGERS_BEND.lower, 1)
            pairs[near] = pairOf(near, knuckle ? knuckle.position.length() * 0.8 : 0.06)
          }
          liesOn = { hand: node(`${side}Hand`)!, pair: pairs[near]! }
        }
        // The wrist bends only so far, so the fingers of a steep arm point into the floor; a wide sleeve hangs into it.
        const under = shares.floor > 0 ? raised[side] - floor.lowest([`${side}LowerArm`, ...HANDS[side]]) : 0
        raised[side] += (Math.min(MOST_RAISED * size, Math.max(0, under)) - raised[side]) * (1 - Math.exp(-dt / RAISE))
      }
      // They keep their place while she moves about: then her elbows give way, see `body-clearance`.
      if (!still)
        movedAhead = Math.min(MOST_AHEAD * size, movedAhead + tooClose * (1 - Math.exp(-dt / GOES_AHEAD)))
      restHands(vrm, rests)
    },
  }
}

export type FloorContact = ReturnType<typeof createFloorContact>
