/**
 * Makes a slow, feminine walk for any model, on the spot: the window carries her along as fast as the foot on the
 * floor goes back under her.
 *
 * Her hips shift over the leg that carries her, tilt and turn; the chest turns against them and the head keeps still;
 * the feet land near one line; the arms swing close to her with soft wrists. Only the way of an ankle and the roll of a
 * foot come from a recorded walk, and the legs are solved to the feet, so these stay on the floor whatever her hips do.
 */
import type { KeyframeTrack, Object3D, SkinnedMesh } from 'three'

import type { StageVrm, StageVrmBoneName } from './vrm-types'

import { AnimationClip, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'

const DEG = Math.PI / 180
const SIDES = ['left', 'right'] as const
type Side = typeof SIDES[number]

/** Angles in degrees; lengths as a part of her leg, from the hip joint to the ankle. */
const WALK = {
  /** One cycle, two steps, in seconds, and how much of the stride of the recorded walk she makes. */
  seconds: 1.45,
  stride: 0.7,
  /** Hips: aside, the free side down, forward with the leg, and leaning forward. */
  sway: 0.034,
  tilt: 6,
  turn: 8,
  lean: 2,
  /** Feet: off the line she walks on, apart as they pass each other, and turned out. */
  line: 0.02,
  pass: 0.155,
  toeOut: 5,
  /** How much of the height and of the roll of the recorded foot stays, and how far the knees point inwards. */
  lift: 0.6,
  pitch: 0.75,
  knees: 4,
  /** The chest against the hips, the line of her shoulders, and the head up. */
  chest: 5,
  chestTilt: 1,
  chin: 2,
  /** Arms: the swing, more of it to the back, and closer to her than she stands. */
  arm: 14,
  armBack: 6,
  armIn: 5,
  /** Elbows: bent, and more as the arm comes forward. Wrists: bent up, and trailing. */
  elbow: 14,
  elbowSwing: 9,
  wrist: 22,
  wristSwing: 8,
} as const

/**
 * A foot of the recorded walk over one cycle, from where it is farthest before her and lands: the ankle along her way
 * and its height over the one at rest, in thousandths of her leg; how far the foot points up and how far its toes bend
 * up, in degrees. Taken from `Walk_Loop`, see `motions/README.md`; both feet as one.
 */
const FOOT = {
  along: [415, 379, 344, 311, 279, 247, 216, 186, 157, 127, 98, 69, 40, 12, -16, -45, -75, -104, -134, -164, -194, -224, -255, -286, -315, -319, -325, -334, -345, -357, -364, -355, -329, -288, -237, -179, -114, -47, 19, 84, 148, 206, 258, 302, 340, 370, 393, 409],
  height: [9, 4, 2, 1, 0, -1, -2, -3, -3, -4, -4, -4, -2, -1, 1, 2, 4, 7, 10, 13, 16, 18, 18, 18, 17, 19, 27, 40, 60, 88, 121, 155, 187, 215, 236, 252, 260, 255, 242, 224, 201, 174, 145, 112, 81, 53, 31, 16],
  pitch: [29.9, 27.6, 22.5, 16.4, 10.1, 4.9, 2.3, 2, 1.6, 1.2, 0.6, -0.2, -1.3, -2.7, -4.2, -5.8, -7.5, -9.3, -11.1, -12.7, -14.2, -15.4, -16.3, -17, -17.2, -18.6, -21.9, -26.9, -33.5, -41.4, -50, -58.4, -65.7, -71.7, -76.1, -78.9, -79.9, -76.2, -67.7, -55.5, -41.1, -26, -11.3, 1.2, 11.3, 19.2, 25, 28.5],
  toes: [0, 0, 0.2, 0.4, 0.6, 0.9, 1.3, 1.7, 2.2, 2.6, 3.2, 4, 5.1, 6.5, 8, 9.7, 11.4, 13.2, 14.9, 16.5, 17.9, 19.1, 20.1, 20.7, 21, 19.5, 16.3, 12.2, 7.9, 4.1, 1.7, 0.7, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
} as const
const KEYS = FOOT.along.length

/** Her foot is off the floor from this part of its cycle on. */
const LIFTS_OFF = 0.62
/** The part of the cycle in which a foot may lie flat and carry her, and how flat it has to be, in radians. */
const CARRIES = [0.1, 0.5] as const
const FLAT = 0.09
/** How far a leg stretches at most, as a part of its length: a straight knee looks stiff. */
const REACH = 0.992
/** Her height follows her legs over so many keys to each side. */
const SMOOTH_KEYS = 5
/** A vertex counts for a foot that moves it by more than this. */
const MOSTLY = 0.5
/** The sole is as thick as this, in meters. */
const SOLE = 0.012

export interface WalkGait {
  clip: AnimationClip
  /** How fast the foot that carries her goes back under her, in meters of the model per second. */
  speed: number
}

/** The sole of a foot from its ankle, at rest: how far below it lies, and where along it the heel and the ball are. */
interface Sole {
  y: number
  heel: number
  ball: number
}

/** The place of each humanoid bone at rest, in the space the hips move in. */
function restPlaces(vrm: StageVrm) {
  const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
  const start = vrm.humanoid?.normalizedRestPose.hips?.position
  return (name: StageVrmBoneName) => {
    if (!hips)
      return undefined
    const place = start ? new Vector3().fromArray(start) : hips.position.clone()
    for (let at = vrm.humanoid?.getNormalizedBoneNode(name) ?? null; at; at = at.parent) {
      if (at === hips)
        return place
      place.add(at.position)
    }
    return undefined
  }
}

/** Measures a shoe where the model is bound to its bones; the normalized bones have no turn of their own there. */
function measureSole(vrm: StageVrm, side: Side, front: number, ankle: Vector3, toes: Vector3 | undefined): Sole {
  const foot = vrm.humanoid?.getRawBoneNode(`${side}Foot`)
  const mine = new Set<Object3D | null | undefined>([foot, vrm.humanoid?.getRawBoneNode(`${side}Toes`)])
  const points: { y: number, z: number }[] = []
  const point = new Vector3()
  const home = new Vector3()
  const bind = new Matrix4()
  vrm.scene.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh || !mesh.visible)
      return
    const { bones, boneInverses } = mesh.skeleton
    const main = bones.findIndex(bone => bone === foot)
    if (main < 0)
      return
    home.setFromMatrixPosition(bind.copy(boneInverses[main]).invert())
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    // Meshes can share the vertices of the whole model, so only those drawn here count.
    const drawn = new Set(mesh.geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i))
    for (const i of drawn) {
      let weight = 0
      for (let k = 0; k < 4; k++)
        weight += mine.has(bones[skinIndex.getComponent(i, k)]) ? skinWeight.getComponent(i, k) : 0
      if (weight <= MOSTLY)
        continue
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).sub(home)
      points.push({ y: point.y, z: point.z * front })
    }
  })
  const ball = toes ? (toes.z - ankle.z) * front : undefined
  // Without a shoe the model stands on its origin.
  if (!points.length)
    return { y: -ankle.y, heel: -0.04, ball: ball ?? 0.1 }
  const y = points.reduce((low, at) => Math.min(low, at.y), Infinity)
  const sole = points.filter(at => at.y < y + SOLE).map(at => at.z)
  return { y, heel: Math.min(...sole), ball: ball ?? Math.max(...sole) * 0.6 }
}

function median(values: number[]) {
  return values.sort((a, b) => a - b)[values.length >> 1]
}

/**
 * Makes the walk of a model.
 *
 * @param vrm - The model.
 * @param stance - How she stands: the turn of each normalized bone. The walk keeps her fingers and the set of her
 * shoulders and arms from it.
 * @returns The clip, one cycle to loop, or undefined for a model without the bones for it.
 */
export function createWalkGait(vrm: StageVrm, stance: ReadonlyMap<StageVrmBoneName, Quaternion>): WalkGait | undefined {
  const node = (name: StageVrmBoneName) => vrm.humanoid?.getNormalizedBoneNode(name) ?? undefined
  const place = restPlaces(vrm)
  const restHips = place('hips')
  const [leftHip, rightHip] = [place('leftUpperLeg'), place('rightUpperLeg')]
  if (!restHips || !leftHip || !rightHip)
    return undefined

  const up = new Vector3(0, 1, 0)
  const left = leftHip.clone().sub(rightHip).setY(0).normalize()
  const ahead = left.clone().cross(up).normalize()
  const front = Math.sign(ahead.z) || 1
  const about = (axis: Vector3, degrees: number) => new Quaternion().setFromAxisAngle(axis, degrees * DEG)
  const stands = (name: StageVrmBoneName) => stance.get(name)?.clone() ?? new Quaternion()

  function measureLeg(side: Side) {
    const [hip, knee, ankle] = (['UpperLeg', 'LowerLeg', 'Foot'] as const).map(part => place(`${side}${part}`))
    if (!hip || !knee || !ankle)
      return undefined
    const thigh = knee.clone().sub(hip)
    const shin = ankle.clone().sub(knee)
    return { hip: hip.clone().sub(restHips!), thigh, shin, ankle: ankle.y, sole: measureSole(vrm, side, front, ankle, place(`${side}Toes`)) }
  }
  const [leftLeg, rightLeg] = SIDES.map(measureLeg)
  if (!leftLeg || !rightLeg)
    return undefined
  const legs = { left: leftLeg, right: rightLeg }
  const length = leftLeg.thigh.length() + leftLeg.shin.length()

  // === The feet ===

  /** Where the ball of the recorded foot is along her way, and how high the lowest point of its sole. */
  const recorded = Object.fromEntries(SIDES.map((side) => {
    const { sole, ankle } = legs[side]
    const keys = FOOT.along.map((along, key) => {
      const pitch = FOOT.pitch[key] * DEG
      const height = ankle + FOOT.height[key] / 1000 * length + sole.y * Math.cos(pitch)
      return {
        ball: along / 1000 * length + sole.ball * Math.cos(pitch) - sole.y * Math.sin(pitch),
        low: height + Math.min(sole.heel * Math.sin(pitch), sole.ball * Math.sin(pitch)),
        pitch,
        toes: FOOT.toes[key],
      }
    })
    const middle = keys.reduce((sum, key) => sum + key.ball, 0) / KEYS
    const floor = Math.min(...keys.map(key => key.low))
    return [side, keys.map(key => ({ ...key, ball: (key.ball - middle) * WALK.stride, low: key.low - floor }))]
  })) as Record<Side, { ball: number, low: number, pitch: number, toes: number }[]>
  /** The right foot is half a cycle behind the left one. */
  const ownKey = (side: Side, key: number) => (key + (side === 'left' ? 0 : KEYS / 2) + KEYS) % KEYS

  /** The ankle and the turn of a foot at a key, on the floor. */
  function footAt(side: Side, key: number) {
    const way = side === 'left' ? 1 : -1
    const { sole } = legs[side]
    const own = ownKey(side, key)
    const { ball, low, pitch, toes } = recorded[side][own]
    const phase = own / KEYS
    const air = phase > LIFTS_OFF ? Math.sin((phase - LIFTS_OFF) / (1 - LIFTS_OFF) * Math.PI) ** 2 : 0
    const turn = about(up, way * WALK.toeOut).multiply(about(left, -pitch / DEG * WALK.pitch))
    const fromAnkle = (along: number) => up.clone().multiplyScalar(sole.y).addScaledVector(ahead, along).applyQuaternion(turn)
    const atBall = fromAnkle(sole.ball)
    const lowest = Math.min(atBall.y, fromAnkle(sole.heel).y)
    const aside = way * (WALK.line + air * (WALK.pass - 2 * WALK.line)) * length
    const ankle = left.clone().multiplyScalar(aside).addScaledVector(ahead, ball - atBall.dot(ahead)).setY(low * WALK.lift - lowest)
    return { ankle, turn, toes: about(left, -toes * WALK.pitch) }
  }

  // === The hips ===

  /** 1 at the phase `peak` of the cycle, -1 half a cycle later. Phase 0 is where her left foot lands. */
  const wave = (phase: number, peak: number) => Math.cos(2 * Math.PI * (phase - peak))
  const keys = Array.from({ length: KEYS }, (_, key) => {
    const phase = key / KEYS
    return {
      phase,
      feet: { left: footAt('left', key), right: footAt('right', key) },
      hipsTurn: about(up, -WALK.turn * wave(phase, 0)).multiply(about(ahead, WALK.tilt * wave(phase, 0.2))).multiply(about(left, WALK.lean)),
      hips: left.clone().multiplyScalar(WALK.sway * length * wave(phase, 0.3)),
    }
  })
  /** How high her hips may be for a leg to reach its foot. */
  function reachOf({ feet, hips, hipsTurn }: typeof keys[number], side: Side) {
    const joint = legs[side].hip.clone().applyQuaternion(hipsTurn).add(hips)
    const { ankle } = feet[side]
    const flat = Math.hypot(ankle.dot(left) - joint.dot(left), ankle.dot(ahead) - joint.dot(ahead))
    return ankle.y + Math.sqrt(Math.max(0, (REACH * length) ** 2 - flat ** 2)) - joint.y
  }
  // As high as her legs reach at each moment, made smooth, so she walks tall and no leg is too short.
  const around = (values: number[], key: number) => Array.from({ length: 2 * SMOOTH_KEYS + 1 }, (_, i) => values[(key + i - SMOOTH_KEYS + KEYS) % KEYS])
  const highest = keys.map(key => Math.min(...SIDES.map(side => reachOf(key, side))))
  const lowered = highest.map((_, key) => Math.min(...around(highest, key)))
  const heights = lowered.map((_, key) => around(lowered, key).reduce((sum, y) => sum + y, 0) / (2 * SMOOTH_KEYS + 1))

  // === The whole body ===

  const turns = new Map<StageVrmBoneName, Quaternion[]>()
  function put(name: StageVrmBoneName, turn: Quaternion) {
    if (node(name))
      turns.set(name, [...turns.get(name) ?? [], turn.clone().normalize()])
  }

  function putLeg(side: Side, hips: Vector3, hipsTurn: Quaternion, foot: ReturnType<typeof footAt>) {
    const way = side === 'left' ? 1 : -1
    const { hip, thigh, shin } = legs[side]
    const [a, b] = [thigh.length(), shin.length()]
    const toFoot = foot.ankle.clone().sub(hip.clone().applyQuaternion(hipsTurn).add(hips))
    const far = Math.min(toFoot.length(), a + b - 1e-4)
    const down = toFoot.normalize()
    // The knee points ahead and a little inwards.
    const knees = ahead.clone().applyQuaternion(about(up, -way * WALK.knees))
    knees.addScaledVector(down, -down.dot(knees)).normalize()
    const bend = (a * a + far * far - b * b) / (2 * a * far)
    const toKnee = down.clone().multiplyScalar(a * bend).addScaledVector(knees, a * Math.sqrt(Math.max(0, 1 - bend * bend)))
    const toAnkle = down.clone().multiplyScalar(far).sub(toKnee)
    const basis = (y: Vector3, z: Vector3) => {
      const along = y.clone().normalize()
      const side = along.clone().cross(z).normalize()
      return new Matrix4().makeBasis(side, along, side.clone().cross(along))
    }
    const turnTo = (rest: Vector3, now: Vector3) => new Quaternion().setFromRotationMatrix(basis(now, knees).multiply(basis(rest, ahead).transpose()))
    const upper = turnTo(thigh, toKnee)
    const lower = turnTo(shin, toAnkle)
    put(`${side}UpperLeg`, hipsTurn.clone().invert().multiply(upper))
    put(`${side}LowerLeg`, upper.clone().invert().multiply(lower))
    put(`${side}Foot`, lower.clone().invert().multiply(foot.turn))
    put(`${side}Toes`, foot.toes)
  }

  function putArm(side: Side, phase: number) {
    const way = side === 'left' ? 1 : -1
    const own = (phase + (side === 'left' ? 0 : 0.5)) % 1
    const back = WALK.arm * wave(own, 0.02) + WALK.armBack
    const upper = stands(`${side}UpperArm`)
    const lower = stands(`${side}LowerArm`)
    put(`${side}Shoulder`, stands(`${side}Shoulder`))
    put(`${side}UpperArm`, about(left, back).multiply(about(ahead, -way * WALK.armIn)).multiply(upper))
    // Below the elbow the turns are in the axes of the arm as it hangs.
    const elbow = about(left, -(WALK.elbow - WALK.elbowSwing * wave(own, 0.08)))
    put(`${side}LowerArm`, upper.clone().invert().multiply(elbow).multiply(upper).multiply(lower))
    const hangs = upper.clone().multiply(lower)
    const wrist = about(ahead, way * WALK.wrist).multiply(about(left, WALK.wristSwing * wave(own, 0.2)))
    put(`${side}Hand`, hangs.clone().invert().multiply(wrist).multiply(hangs).multiply(stands(`${side}Hand`)))
  }

  const spine = (['spine', 'chest', 'upperChest'] as const).filter(name => node(name))
  for (const [key, { phase, feet, hips, hipsTurn }] of keys.entries()) {
    hips.y += heights[key]
    put('hips', hipsTurn)
    for (const side of SIDES) {
      putLeg(side, hips, hipsTurn, feet[side])
      putArm(side, phase)
    }
    // The chest turns against the hips and stays nearly level; the head makes up for what is left.
    const chest = about(up, WALK.chest * wave(phase, 0.04)).multiply(about(ahead, -WALK.chestTilt * wave(phase, 0.2)))
    const part = new Quaternion().slerp(hipsTurn.clone().invert().multiply(chest), 1 / Math.max(1, spine.length))
    for (const name of spine)
      put(name, part.clone().multiply(stands(name)))
    const still = new Quaternion().slerp(chest.invert(), 0.45)
    put('neck', still.clone().multiply(stands('neck')))
    put('head', still.multiply(about(left, -WALK.chin)).multiply(stands('head')))
  }

  // === The clip ===

  const times = Array.from({ length: KEYS + 1 }, (_, key) => key / KEYS * WALK.seconds)
  const tracks: KeyframeTrack[] = [...turns].map(([name, list]) => {
    const values: number[] = []
    let last: Quaternion | undefined
    for (let key = 0; key <= KEYS; key++) {
      const turn = list[key % KEYS].clone()
      // The short way from key to key.
      if (last && turn.dot(last) < 0)
        turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
      values.push(...turn.toArray())
      last = turn
    }
    return new QuaternionKeyframeTrack(`${node(name)!.name}.quaternion`, times, values)
  })
  tracks.push(new VectorKeyframeTrack(`${node('hips')!.name}.position`, times, times.flatMap((_, key) => {
    const { x, y, z } = keys[key % KEYS].hips
    return [x + restHips.x, y, z + restHips.z]
  })))
  for (const [name, turn] of stance) {
    if (node(name) && !turns.has(name))
      tracks.push(new QuaternionKeyframeTrack(`${node(name)!.name}.quaternion`, [0, WALK.seconds], [...turn.toArray(), ...turn.toArray()]))
  }

  // The middle of its speeds while a foot lies flat, so its landing and the rise of the heel count for nothing.
  const step = WALK.seconds / KEYS
  const speeds = SIDES.flatMap(side => recorded[side].flatMap(({ pitch }, key) => {
    const [from, to] = CARRIES
    if (key <= KEYS * from || key >= KEYS * to || Math.abs(pitch) >= FLAT)
      return []
    return [(recorded[side][key - 1].ball - recorded[side][key + 1].ball) / (2 * step)]
  }))
  return { clip: new AnimationClip('lunari-walk', WALK.seconds, tracks), speed: median(speeds) }
}
