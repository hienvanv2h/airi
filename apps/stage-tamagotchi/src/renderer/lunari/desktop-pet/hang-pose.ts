/**
 * How she hangs from the pointer: limp, legs dangling, and with an arm stretched up when she is held by it. While she
 * still stands, only the arm she is held by moves, and the hand stays under the pointer.
 *
 * The pose is made of turns of the humanoid bones, which stand alike in every VRM model at rest, so one pose fits all
 * of them and each arm. It lies over whatever clip plays, and a pack with a `hang` motion of its own goes before it.
 */
import type { Camera, Object3D } from 'three'

import type { CarriedBone, CarryZone, SideMix, SidePose } from './carry-pose'
import type { PetGrabPoint } from './colliders'
import type { ArmShape, TrunkSurface } from './trunk-surface'
import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Euler, Line3, Quaternion, Vector2, Vector3 } from 'three'

import { upperArmOut } from '../../../shared/lunari/desktop-pet'
import { CARRY_ONLY, carryDangle, carryPoint, carryTurns, headBack, seatedLife } from './carry-pose'
import { seatMoveOf } from './seat-moves'
import { createSpring } from './sway'
import { measureArm, thickness, trunkOf } from './trunk-surface'

/** The arm she is held by, or none: held by the body, the head or the hips, both arms hang. */
export type HeldArm = 'left' | 'right' | undefined

/** Where she is held: a box of an arm, and the point on it. */
export interface ArmHold {
  box: Object3D
  local: Vector3
}

/** She stands and is led by an arm: the point she is held by goes where the pointer is. */
export interface ArmLead extends ArmHold {
  /** The pointer in the view of the camera, from -1 to 1. */
  pointer: { x: number, y: number }
  camera: Camera
}

type Turn = readonly [x: number, y: number, z: number]

const DEG = Math.PI / 180
/** How long the pose takes to come in, and to leave once she is let go, in seconds. */
const EASE_IN = 0.45
const EASE_OUT = 0.16
/** Thrown, she is only so long in the air. */
const EASE_FLIGHT_IN = 0.2
/** An arm that was only led sinks back to her side at its own pace. */
const EASE_LED_OUT = 0.6
/** Bent over she has farther to go to stand upright again. */
const EASE_CARRY_OUT = 0.28
/** How fast the pose changes when she is caught again by another part before it has left. */
const CHANGE = 0.08
/** The same as she sits down, without haste. */
const CHANGE_TO_SEAT = 0.13
/** The same for an arm that starts to follow the pointer, and how closely it follows. */
const EASE_LEAD = 0.12
const LEAD_FOLLOW = 0.025
/** Set down on her feet, the arm follows this much later at first, and as closely as ever after so long, in seconds. */
const LAND_FOLLOW = 0.12
const LAND_SETTLE = 0.3
/** The led hand moves this far before the shoulder, and over her body up to so far, looked for in such steps, in meters. */
const LEAD_AHEAD = 0.05
const LEAD_FARTHEST = 0.42
const LEAD_STEP = 0.015
/**
 * The lower arm has to pass before her too when the hand is beyond her other side: places on the way from the shoulder
 * to the pointer, and how much of the way forward that her body takes there the hand takes on.
 */
const LEAD_WAY = [[1, 1], [0.8, 1], [0.6, 0.9], [0.4, 0.7]] as const
/** Held by the forearm, her hand reaches this far past the pointer and has to clear her as well. */
const LEAD_BEYOND = [1.45, 1] as const
/** From the middle of a hand to her body under it. */
const HAND_ROOM = 0.045
/** The same from the middle of the lower arm. */
const SLEEVE_ROOM = 0.06
/** How fast the hand comes forward and the elbow gives way, in seconds. */
const LEAD_SETTLE = 0.05
/** The fastest the elbow swings out of her way, in radians a second. */
const ELBOW_FASTEST = 8
/** How far out the elbow points with the hand straight before her, against 1 down. */
const ELBOW_OUT = 0.6
/** The elbow swings up to this far out of her way, in radians, tried in so many steps to each side. */
const ELBOW_FARTHEST = 1.3
const ELBOW_SWINGS = 7
/** What a swing costs, what an arm inside her costs, and how sharply the cheaper one wins. */
const ELBOW_KEEP = 0.12
const ELBOW_DEPTH = 400
const ELBOW_BLEND = 0.012
/** Where the arm is checked: on the upper arm from the elbow up, then on the lower arm, then the hand past it. */
const ARM_SAMPLES = [-0.5, -0.25, 0, 0.35, 0.7, 1, 1.35] as const
const PALM_ROOM = 0.035
/** The elbow stays out from this far to the inside of the shoulder, in meters, at this cost beyond. */
const ELBOW_INSIDE = 0.06
const ELBOW_ACROSS = 60
/**
 * Led across her, the arm goes round the front of her: so far before her at the height of a hanging hand, but no
 * more than this part of the reach, and less so from this part of the reach under her shoulder upward. The hand also
 * stops this much sooner there, so the elbow has room beside her chest. All of it counts in full this far from the
 * shoulder. In meters.
 */
const ACROSS_DEPTH = 0.36
const ACROSS_DEEPEST = 0.85
const ACROSS_BELOW = 0.3
const ACROSS_BESIDE = 0.054
const ACROSS_FROM = 0.06
/** An upper arm begins to go round her front just before it hangs straight down, over this part of its length across. */
const UPPER_ROUND = 0.2
/** To clear her front it comes forward by this part of its length at most, 30°: more only where the pointer needs it. */
const UPPER_FORWARD = 0.5
/**
 * She turns after a pulled upper arm before it gets to her front, as it can hardly go past her shoulder: from this far
 * out on, as a part of its length, hanging down and more at the height of the shoulder, in full so much farther in.
 */
const UPPER_TURN_FROM = 0.18
const UPPER_TURN_LEVEL = 0.45
const UPPER_TURN_OVER = 0.25
/** How much of the turn for an arm that is led all the way across she takes then. */
const UPPER_TURN = 0.65
/** How often the hand stops shorter, when the way round her front makes the pointer too far. */
const LEAD_ATTEMPTS = 4
/** Sleeve and chest give this much where they touch, in meters. */
const ARM_GIVE = 0.01
/** The shoulder rises with a raised arm, and she leans after an arm that is pulled out straight, in degrees. */
const LEAD_SHOULDER = 16
/** The shoulder comes forward for an arm that is led across her, in degrees. */
const LEAD_FORWARD = 28
/** And she turns her chest after it, or the arm would have to go through her. */
const LEAD_TWIST = 38
const LEAD_LEAN = 7
/** While she stands and is pulled by the upper arm, the elbow stays bent this little, in radians. */
const PULLED_BEND = 0.3
/**
 * Off the floor by the upper arm, she keeps the rest of it at ease: the elbow turns so that the lower arm folds over
 * towards her head, a little to the front, and the loose fist sinks from the wrist.
 */
const EASY_BEND = 78 * DEG
const EASY_FORWARD = 0.35
const EASY_DROOP = 65 * DEG
const DROOP_FORWARD = 0.2
/** How fast the lower arm folds and unfolds, in seconds: slower than the rest of the pose, as the way is long. */
const EASY_CHANGE = 0.16
/**
 * The lower arm is loose in the elbow while she is carried about: it swings by this much of what her legs trail her
 * body, on a slower spring of its own, up to so far, in radians. The hand trails the lower arm by its own spring.
 */
const ELBOW_SWAY = 0.6
const ELBOW_SWAY_MOST = 12 * DEG
const ELBOW_FREQUENCY = 6
const ELBOW_DAMPING = 0.3
const WRIST_FREQUENCY = 11
const WRIST_DAMPING = 0.35
const WRIST_SWAY_MOST = 10 * DEG
/** The most the lower arm and the wrist turn about themselves for the hand to droop over the palm, together. */
const DROOP_TURN = 80 * DEG
/** The farthest an elbow bends, in radians: 145°. */
const MAX_BEND = 145 * DEG
/** Her weight, as a height over the hips in parts of the way from the hips to the neck. */
const WEIGHT_HEIGHT = 0.15
/** Held by the upper arm the hold is wide and stiff, and takes a part of the lean. */
const UPPER_ARM_LEAN = 0.7
/** The part of the lean that the legs take back, so they hang down rather than out. */
const LEGS_HANG = 0.8

/**
 * Degrees around her own axes, from the T-pose: x leans forward, y turns to her left, z rolls her head to her right.
 * She faces +z with her left at +x. The arms are those of her left side; the right side mirrors them.
 */
const BODY: Partial<Record<StageVrmBoneName, Turn>> = {
  spine: [3, 0, 0],
  chest: [2, 0, 0],
  neck: [4, 0, 0],
  head: [4, 0, 0],
  leftUpperLeg: [-15, 0, 2],
  leftLowerLeg: [30, 0, 0],
  leftFoot: [28, 0, 0],
  rightUpperLeg: [-6, 0, -2],
  rightLowerLeg: [17, 0, 0],
  rightFoot: [32, 0, 0],
}
const FREE_ARM = {
  Shoulder: [0, 0, -2],
  UpperArm: [0, -8, -68],
  LowerArm: [0, -22, 0],
  Hand: [0, 0, -8],
} as const satisfies Record<string, Turn>
const HELD_ARM = {
  Shoulder: [0, 0, 18],
  UpperArm: [0, -6, 58],
  LowerArm: [0, -8, 4],
  Hand: [0, 0, 0],
} as const satisfies Record<string, Turn>
/** Held by the upper arm. The lower arm and the hand are at ease, see `easeArm`. */
const HELD_UPPER_ARM = {
  Shoulder: [0, 0, 16],
  UpperArm: [0, -6, 14],
  LowerArm: [0, 0, 0],
  Hand: [0, 0, -8],
} as const satisfies Record<string, Turn>

/** The loose fist: how far each finger curls over the palm at its three joints, in degrees. */
const FIST = {
  Index: [68, 92, 50],
  Middle: [74, 96, 52],
  Ring: [78, 98, 52],
  Little: [80, 96, 50],
} as const
const FINGER_JOINTS = ['Proximal', 'Intermediate', 'Distal'] as const
/** The thumb lies straight along the index finger: where its bones point, along the hand, up and to the front. */
const FIST_THUMB = { Metacarpal: [1, -0.32, 0.34], Proximal: [1, -0.08, 0], Distal: [1, 0, -0.06] } as const
const THUMB_JOINTS = ['Metacarpal', 'Proximal', 'Distal'] as const

const ARM_PARTS = ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'] as const
const LEG_PARTS = [['UpperLeg', 1], ['LowerLeg', 0.6]] as const

interface Layered {
  bone: Object3D
  /** Where the bone hangs in the hold now. */
  target: Quaternion
  /** Where the bone should be this frame: hanging, or following the pointer. */
  goal: Quaternion
  /** The goal it eases through, so a new hold never jumps. */
  current: Quaternion
  base: Quaternion
  written: Quaternion
  /** How much of the lag of the legs it takes. */
  dangle: number
  /** While she is carried: how the bone before this one stands against the model, to swing across the view. */
  before?: Quaternion
  /** The same, and the turn of this bone, in the pose she is on the way to. */
  beforeNext?: Quaternion
  next?: Quaternion
  /** How far the pose has come in on this bone, 0 to 1. */
  shown: number
  /** How long it takes to leave, in seconds: slower for an arm that was led than for one that hung. */
  leave: number
}

/** Whether a model faces -z at rest, as VRM 0 does: its axes are then half a turn from those of the pose. */
function facesBackward(vrm: VRM) {
  const left = vrm.humanoid?.getNormalizedBoneNode('leftUpperLeg')
  const right = vrm.humanoid?.getNormalizedBoneNode('rightUpperLeg')
  return !!left && !!right && left.position.x < right.position.x
}

export function createHangPose(vrm: VRM) {
  const flip = facesBackward(vrm) ? -1 : 1
  const node = (name: StageVrmBoneName) => vrm.humanoid?.getNormalizedBoneNode(name) ?? undefined
  const euler = new Euler()
  const layers = new Map<StageVrmBoneName, Layered>()
  const hips = node('hips')
  const restHips = vrm.humanoid?.normalizedRestPose.hips?.position
  const hipsBase = new Vector3()
  const hipsWritten = new Vector3()
  const hipsRest = restHips ? new Vector3(restHips[0], restHips[1], restHips[2]) : undefined
  const point = new Vector3()
  const turn = new Quaternion()
  const axis = new Vector3()

  for (const name of ['hips', ...Object.keys(BODY), ...CARRY_ONLY, ...(['left', 'right'] as const).flatMap(side => ARM_PARTS.map(part => `${side}${part}`))] as StageVrmBoneName[]) {
    const bone = node(name)
    if (!bone)
      continue
    const dangle = LEG_PARTS.find(([part]) => name.endsWith(part))?.[1] ?? 0
    layers.set(name, { bone, target: new Quaternion(), goal: new Quaternion(), current: new Quaternion(), base: new Quaternion(), written: new Quaternion(), dangle, shown: 0, leave: EASE_OUT })
  }

  /** The fingers of a side, which only close while she hangs by that upper arm. */
  const fingers = { left: new Set<StageVrmBoneName>(), right: new Set<StageVrmBoneName>() }
  function addFinger(side: 'left' | 'right', part: string) {
    const name = `${side}${part}` as StageVrmBoneName
    const bone = node(name)
    if (!bone)
      return undefined
    const layer: Layered = { bone, target: new Quaternion(), goal: new Quaternion(), current: new Quaternion(), base: new Quaternion(), written: new Quaternion(), dangle: 0, shown: 0, leave: EASE_OUT }
    layers.set(name, layer)
    fingers[side].add(name)
    return layer
  }
  for (const side of ['left', 'right'] as const) {
    const out = (side === 'left' ? 1 : -1) * flip
    for (const [finger, curls] of Object.entries(FIST)) {
      FINGER_JOINTS.forEach((joint, i) => addFinger(side, `${finger}${joint}`)?.target.setFromAxisAngle(axis.set(0, 0, 1), -out * curls[i] * DEG))
    }
    /** How the bones of the thumb before this one are turned already. */
    const before = new Quaternion()
    THUMB_JOINTS.forEach((joint, i) => {
      const layer = addFinger(side, `Thumb${joint}`)
      // The last bone has no other after it: it points on as the one before.
      const next = node(`${side}Thumb${THUMB_JOINTS[Math.min(i + 1, THUMB_JOINTS.length - 1)]}`)
      if (!layer || !next || next.position.lengthSq() < 1e-10)
        return
      const [along, up, front] = FIST_THUMB[joint]
      const want = new Vector3(along * out, up, front * flip).normalize().applyQuaternion(turn.copy(before).invert())
      layer.target.setFromUnitVectors(point.copy(next.position).normalize(), want)
      before.multiply(layer.target)
    })
  }

  function setTurn(name: StageVrmBoneName, [x, y, z]: Turn) {
    layers.get(name)?.target.setFromEuler(euler.set(x * DEG * flip, y * DEG, z * DEG * flip))
  }

  /** Whether a bone is one that lies at ease while she hangs by an upper arm. */
  function easesUp(name: StageVrmBoneName) {
    return isFinger(name) || name.endsWith('LowerArm') || name.endsWith('Hand')
  }

  function isFinger(name: StageVrmBoneName) {
    return fingers.left.has(name) || fingers.right.has(name)
  }

  /** How far she leans so that her weight hangs under the hand or the upper arm she is held by, in degrees, from her own proportions. */
  function leanUnder(side: 'left' | 'right', grip?: ArmHold) {
    const hand = node(`${side}Hand`)
    const neck = node('neck')
    if (!hips || !hand || !neck)
      return 0
    const inHips = (bone: Object3D, from?: Vector3) => {
      from ? point.copy(from) : point.set(0, 0, 0)
      for (let at: Object3D | null = bone; at && at !== hips; at = at.parent) {
        const posed = [...layers.values()].find(layer => layer.bone === at)
        point.applyQuaternion(posed?.target ?? turn.identity()).add(at.position)
      }
      return point
    }
    const weight = inHips(neck).y * WEIGHT_HEIGHT
    const upper = node(`${side}UpperArm`)
    const { x, y } = grip && upper ? inHips(upper, pointOnArm(side, grip, point).clone()) : inHips(hand)
    return y > weight ? Math.atan2(x * flip, y - weight) / DEG : 0
  }

  /** `grip` is where she is held when that is the upper arm. */
  function setTargets(held: HeldArm, grip?: ArmHold) {
    for (const [name, value] of Object.entries(BODY))
      setTurn(name as StageVrmBoneName, value)
    for (const side of ['left', 'right'] as const) {
      const mirror = side === 'left' ? 1 : -1
      for (const part of ARM_PARTS) {
        const [x, y, z] = (side !== held ? FREE_ARM : grip ? HELD_UPPER_ARM : HELD_ARM)[part]
        setTurn(`${side}${part}`, [x, y * mirror, z * mirror])
      }
    }
    // Held by an arm she dangles the other way round: the leg on that side hangs straighter.
    if (held === 'left') {
      for (const part of ['UpperLeg', 'LowerLeg', 'Foot'] as const) {
        setTurn(`left${part}`, mirrored(BODY[`right${part}`]!))
        setTurn(`right${part}`, mirrored(BODY[`left${part}`]!))
      }
    }
    const lean = held ? leanUnder(held, grip) * (grip ? UPPER_ARM_LEAN : 1) : 0
    setTurn('hips', [0, 0, lean])
    turn.setFromAxisAngle(axis.set(0, 0, flip), -lean * LEGS_HANG * DEG)
    layers.get('leftUpperLeg')?.target.premultiply(turn)
    layers.get('rightUpperLeg')?.target.premultiply(turn)
  }

  const sideTurns = new Map<string, Map<StageVrmBoneName, CarriedBone>>()
  function turnsOf(pose: SidePose, mirrored: boolean) {
    const key = `${pose} ${mirrored}`
    const turns = sideTurns.get(key) ?? carryTurns(pose, node, flip, mirrored)
    sideTurns.set(key, turns)
    return turns
  }

  /** Takes a pose from the side, on the way to another one, or gives the way she swings back to the hang. */
  function setCarry(zone: SidePose | undefined, to?: SidePose, mirrored = false) {
    const turns = zone && turnsOf(zone, mirrored)
    const next = to && turnsOf(to, mirrored)
    for (const [name, layer] of layers) {
      const carried = turns?.get(name)
      layer.before = carried?.before.clone().invert()
      layer.next = next?.get(name)?.turn
      layer.beforeNext = next?.get(name)?.before.clone().invert()
      layer.dangle = zone ? carryDangle(name) : LEG_PARTS.find(([part]) => name.endsWith(part))?.[1] ?? 0
      if (carried)
        layer.target.copy(carried.turn)
    }
  }

  /** The lower arm that hangs loose, how loose it is by now, and how far it and the hand swing. */
  let looseArm: 'left' | 'right' | undefined
  let loose = 0
  let elbowSway = 0
  let wristSway = 0
  const elbowSpring = createSpring(ELBOW_FREQUENCY, ELBOW_DAMPING)
  const wristSpring = createSpring(WRIST_FREQUENCY, WRIST_DAMPING)

  /** Runs the swing of the lower arm one frame. Its springs go on after the hold, so that it dies down rather than stops. */
  function swingLowerArm(side: 'left' | 'right' | undefined, legLag: number, dt: number) {
    if (side && side !== looseArm) {
      looseArm = side
      loose = 0
      elbowSpring.reset()
      wristSpring.reset()
    }
    loose += ((side ? 1 : 0) - loose) * (1 - Math.exp(-dt / EASY_CHANGE))
    const elbow = elbowSpring.step(side ? legLag * ELBOW_SWAY : 0, dt)
    const wrist = wristSpring.step(elbow, dt) - elbow
    elbowSway = loose * ELBOW_SWAY_MOST * Math.tanh(elbow / ELBOW_SWAY_MOST)
    wristSway = loose * WRIST_SWAY_MOST * Math.tanh(wrist / WRIST_SWAY_MOST)
  }

  const trunk = trunkOf(vrm)
  /** Turned at the chest: at the waist her skin would come through the belt. */
  const twistBone = 'chest'
  const armShapes = { left: measureArm(vrm, 'left'), right: measureArm(vrm, 'right') }
  let written = false
  let wanted: HeldArm
  let wantedUpper = false
  let wantedCarry: SidePose | undefined
  let wantedNext: SidePose | undefined
  let wantedMirrored = false
  /** How far she is on the way to the next pose. */
  let wayNext = 0
  /** How long she has sat, in seconds. */
  let satFor = 0
  const stand = new Quaternion()
  /** How the bone before this one stands against the model, undone. */
  function standsBefore({ before, beforeNext }: Layered) {
    stand.copy(before!)
    return beforeNext ? stand.slerp(beforeNext, wayNext) : stand
  }
  /** How far the arm has settled since she was set down on her feet, 0 to 1. */
  let landed = 1
  setTargets(undefined)

  /**
   * Puts the bones back as the clip left them, where no clip wrote them since. Call it before anything reads the pose
   * of the clip, or starts another clip, which may keep the pose it finds as the one to return to.
   */
  function restore() {
    if (!written)
      return
    written = false
    for (const layer of layers.values()) {
      if (layer.shown > 0 && layer.bone.quaternion.equals(layer.written))
        layer.bone.quaternion.copy(layer.base)
    }
    if (hips && (layers.get('hips')?.shown ?? 0) > 0 && hips.position.equals(hipsWritten))
      hips.position.copy(hipsBase)
  }

  /** The point she is held by in the space of the lower arm, the hand held straight, or of the upper arm. */
  function pointOnArm(side: 'left' | 'right', { box, local }: ArmHold, out: Vector3) {
    out.copy(local).applyQuaternion(box.quaternion).add(box.position)
    const hand = node(`${side}Hand`)
    return box.parent === hand && hand ? out.add(hand.position) : out
  }

  function holdsUpperArm(side: 'left' | 'right', { box }: ArmHold) {
    return box.parent === node(`${side}UpperArm`)
  }

  /** How far the point she is held by gets from her shoulder with the arm stretched, in meters of the model. */
  function reachOf(side: 'left' | 'right', hold: ArmHold) {
    const elbow = node(`${side}LowerArm`)
    if (!elbow)
      return 0
    const length = pointOnArm(side, hold, point).length()
    return holdsUpperArm(side, hold) ? length : length + elbow.position.length()
  }

  // Scratch of `aimArm`
  const shoulderAt = new Vector3()
  const aim = new Vector3()
  const toViewer = new Vector3()
  const eye = new Vector3()
  const ray = new Vector3()
  const probe = new Vector3()
  const shoulderSeen = new Vector3()
  /** The other shoulder, elbow and wrist. */
  const otherArm = [new Vector3(), new Vector3(), new Vector3()]
  const nearestOnArm = new Vector3()
  const armLine = new Line3()

  /** How far a point is from the skin of the other arm, in the world. */
  function gapToArm(joints: readonly Vector3[], at: Vector3) {
    const upper = armLine.set(joints[0], joints[1]).closestPointToPoint(at, true, nearestOnArm).distanceTo(at)
    const lower = armLine.set(joints[1], joints[2]).closestPointToPoint(at, true, nearestOnArm).distanceTo(at)
    return Math.min(upper, lower) - 0.03
  }

  /**
   * How much farther than the arm is long a hand would have to reach, in meters, with what the way round her front takes.
   *
   * @param across - How far the hand is from her shoulder towards her other side.
   * @param up - How far over her shoulder it is.
   * @param reach - The length of the arm up to the point she is held by.
   */
  function beyondReach(across: number, up: number, reach: number) {
    const over = Math.min(1, Math.max(0, across / ACROSS_FROM))
    const low = Math.min(1, Math.max(0, (1 - up / reach) / (1 + ACROSS_BELOW))) * over * over * (3 - 2 * over)
    return Math.hypot(across + ACROSS_BESIDE * low * low, up, Math.min(ACROSS_DEPTH, ACROSS_DEEPEST * reach) * low) - reach
  }

  /** Moves a point across the view, from her shoulder, to about the nearest one the arm reaches. */
  function bringWithinReach(at: Vector2, reach: number) {
    at.clampLength(0, reach)
    for (let step = 0; step < 8; step++) {
      const beyond = beyondReach(at.x, at.y, reach)
      if (beyond <= 1e-4)
        return
      const slopeX = (beyondReach(at.x + 1e-3, at.y, reach) - beyond) / 1e-3
      const slopeY = (beyondReach(at.x, at.y + 1e-3, reach) - beyond) / 1e-3
      const slope = Math.max(0.25, slopeX ** 2 + slopeY ** 2)
      at.x -= beyond * slopeX / slope
      at.y -= beyond * slopeY / slope
    }
  }

  /** Where the hand goes, from her shoulder: in meters across the view, then in the view of the camera. */
  const goalSeen = new Vector2()
  const elbowAt = new Vector3()
  const handAt = new Vector3()
  const swung = new Quaternion()
  const held = new Vector3()
  const bent = new Vector3()
  const bulge = new Vector3()
  const pole = new Vector3()
  const elbowTurn = new Quaternion()
  /** Which way the arm points, from the shoulder: 1 is straight up, and straight to its own side. */
  let armUp = 0
  let armOut = 0
  /** How far she turns after the arm, 1 for one that is led all the way across her. */
  let across = 0
  /** How much of her reach it takes, 1 stretched. */
  let stretch = 0
  /** How far before her shoulder the hand is, and how far the elbow swings out of her way. */
  let handAhead = 0
  let elbowSwing = 0
  const down = new Vector3()
  const flexed = new Vector3()
  const bendTo = new Vector3()
  const alongLower = new Vector3()
  const chain = new Quaternion()

  /** The angle about `along` that turns `from` towards `to`, both seen along it; 0 when either points that way. */
  function angleAbout(along: Vector3, from: Vector3, to: Vector3) {
    from.projectOnPlane(along)
    to.projectOnPlane(along)
    if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8)
      return 0
    return Math.atan2(axis.crossVectors(from, to).dot(along), from.dot(to))
  }

  /**
   * Lays the lower arm and the hand at ease on an upper arm that is held along `along`, with `down` given in the space
   * of the shoulder: the upper arm turns about itself until the elbow bends up, which is towards her head, and to the front.
   */
  function easeArm(side: 'left' | 'right', upper: Layered, lower: Layered, along: Vector3) {
    const out = (side === 'left' ? 1 : -1) * flip
    const hinge = side === 'left' ? -1 : 1
    bendTo.copy(down).negate()
    bendTo.z += EASY_FORWARD * flip
    flexed.set(0, 0, flip).applyQuaternion(upper.goal)
    const angle = angleAbout(along, flexed, bendTo)
    upper.goal.premultiply(turn.setFromAxisAngle(along, angle))
    lower.goal.setFromAxisAngle(axis.set(0, 1, 0), hinge * EASY_BEND)

    const hand = layers.get(`${side}Hand`)
    if (!hand)
      return
    // The hand droops over the palm, which faces down at rest. The lower arm and the wrist share the turn to there.
    chain.copy(upper.goal).multiply(lower.goal)
    alongLower.set(out, 0, 0).applyQuaternion(chain)
    bendTo.copy(down)
    bendTo.z += DROOP_FORWARD * flip
    const droop = Math.min(EASY_DROOP, alongLower.angleTo(down))
    const about = angleAbout(alongLower, flexed.set(0, -1, 0).applyQuaternion(chain), bendTo) * out
    const half = Math.min(DROOP_TURN, Math.max(-DROOP_TURN, about)) / 2
    lower.goal.multiply(turn.setFromAxisAngle(axis.set(1, 0, 0), half))
    hand.goal.setFromAxisAngle(axis, half).multiply(turn.setFromAxisAngle(axis.set(0, 0, 1), -out * droop))
  }

  /** The same while she hangs by the upper arm: down is for a body that leans as the pose has it. */
  function hangByUpperArm(side: 'left' | 'right') {
    const upper = layers.get(`${side}UpperArm`)
    const lower = layers.get(`${side}LowerArm`)
    if (!upper || !lower)
      return
    chain.identity()
    for (let at = upper.bone.parent; at; at = at === hips ? null : at.parent) {
      const posed = [...layers.values()].find(layer => layer.bone === at)
      if (posed)
        chain.premultiply(posed.target)
    }
    down.set(0, -1, 0).applyQuaternion(chain.invert())
    upper.goal.copy(upper.target)
    easeArm(side, upper, lower, aim.copy(lower.bone.position).applyQuaternion(upper.goal).normalize())
  }

  /**
   * How far the elbow swings about the line from her shoulder to her hand to keep the arm out of her, in radians. It
   * weighs every swing by how deep the arm would lie and how far it goes, and takes their mean: a smooth pose, where
   * picking the best one would jump.
   */
  function elbowAway(upper: Layered, shoulder: Object3D, elbow: Vector3, out: number, shape: ArmShape) {
    if (!trunk)
      return 0
    const lowerLength = node(out * flip > 0 ? 'leftHand' : 'rightHand')?.position.length() ?? held.length()
    let sum = 0
    let total = 0
    for (let k = -ELBOW_SWINGS; k <= ELBOW_SWINGS; k++) {
      const swing = k / ELBOW_SWINGS * ELBOW_FARTHEST
      swung.setFromAxisAngle(aim, swing).multiply(upper.goal)
      elbowAt.copy(elbow).applyQuaternion(swung)
      handAt.copy(held).applyQuaternion(elbowTurn).add(elbow).applyQuaternion(swung)
      let cost = ELBOW_KEEP * swing * swing + ELBOW_ACROSS * Math.max(0, -elbowAt.x * out - ELBOW_INSIDE) ** 2
      for (const part of ARM_SAMPLES) {
        const room = part > 1 ? PALM_ROOM : (part < 0 ? thickness(shape.upper, 1 + part) : thickness(shape.lower, part)) - ARM_GIVE
        if (part < 0)
          probe.copy(elbowAt).multiplyScalar(1 + part)
        else
          probe.lerpVectors(elbowAt, handAt, part * lowerLength / Math.max(1e-4, held.length()))
        const missing = room - trunk.gap(shoulder.localToWorld(probe.add(upper.bone.position)))
        if (missing > 0)
          cost += ELBOW_DEPTH * missing * missing
      }
      const weight = Math.exp(-cost / ELBOW_BLEND)
      sum += weight * swing
      total += weight
    }
    return total > 1e-12 ? sum / total : Math.sign(out) * ELBOW_FARTHEST
  }

  /**
   * Turns the arm so that the point she is held by lies under the pointer: the elbow bends as the pointer comes nearer,
   * so the pointer may go straight up past her and the hand stays with it all the way.
   */
  function aimArm(side: 'left' | 'right', lead: ArmLead, fresh: boolean, dt: number) {
    const upper = layers.get(`${side}UpperArm`)
    const lower = layers.get(`${side}LowerArm`)
    const shoulder = upper?.bone.parent
    if (!upper || !lower || !shoulder)
      return
    const out = (side === 'left' ? 1 : -1) * flip
    const upperOnly = holdsUpperArm(side, lead)
    pointOnArm(side, lead, held)
    const reach = reachOf(side, lead)
    pointOnArm(side, lead, held)

    // The hand moves in a plane across the view, a little before her shoulder. Over her body it comes forward to stay
    // before it, and near the shoulder, where the elbow cannot bend any farther, as far as the arm is long then.
    shoulder.updateWorldMatrix(true, false)
    const scale = shoulder.getWorldScale(aim).y || 1
    shoulderAt.copy(upper.bone.position).applyMatrix4(shoulder.matrixWorld)
    lead.camera.getWorldDirection(toViewer).negate()
    lead.camera.getWorldPosition(eye)
    const aimRay = (x: number, y: number) => ray.set(x, y, 0.5).unproject(lead.camera).sub(eye).normalize()
    aimRay(lead.pointer.x, lead.pointer.y)
    const eyeAhead = eye.dot(toViewer) - shoulderAt.dot(toViewer)
    /** The point under the pointer that lies this far before her shoulder, in meters of the model. */
    const under = (ahead: number, into: Vector3) => into.copy(ray).multiplyScalar((eyeAhead - ahead * scale) / -ray.dot(toViewer)).add(eye)
    /** How far before her shoulder a hand has to be on the ray to stay before her body, coming from the viewer. */
    const frontOf = (body: TrunkSurface, room: number) => {
      const gapAt = (ahead: number) => Math.min(body.gap(under(ahead, probe)), gapToArm(otherArm, probe) / scale) - room
      let clear = gapAt(LEAD_FARTHEST)
      if (clear <= 0)
        return LEAD_FARTHEST
      for (let next = LEAD_FARTHEST - LEAD_STEP; next > LEAD_AHEAD; next -= LEAD_STEP) {
        const gap = gapAt(next)
        if (gap <= 0)
          return next + LEAD_STEP * -gap / (clear - gap)
        clear = gap
      }
      return 0
    }

    const elbow = lower.bone.position
    const hinge = side === 'left' ? -1 : 1
    const place = (angle: number) => {
      elbowTurn.setFromAxisAngle(axis.set(0, 1, 0), hinge * angle)
      return bent.copy(held).applyQuaternion(elbowTurn).add(elbow)
    }

    trunk?.update()
    ARM_PARTS.slice(1).forEach((part, i) => node(`${side === 'left' ? 'right' : 'left'}${part}`)?.getWorldPosition(otherArm[i]))
    const nearest = upperOnly ? 0 : place(MAX_BEND).length()
    const longest = reach * 0.99
    const beside = under(LEAD_AHEAD, probe).distanceTo(shoulderAt) / scale
    let ahead = Math.max(LEAD_AHEAD, Math.sqrt(Math.max(0, nearest ** 2 - Math.max(0, beside ** 2 - LEAD_AHEAD ** 2))))
    if (trunk) {
      shoulderSeen.copy(shoulderAt).project(lead.camera)
      /** Aims at a part of the way from her shoulder to where the hand goes. */
      const aimAt = (way: number) => aimRay(shoulderSeen.x + goalSeen.x * way, shoulderSeen.y + goalSeen.y * way)
      const toElbow = elbow.length() / Math.max(1e-4, reach)
      const ways = upperOnly
        ? [[1, 1], [toElbow, 1 / toElbow]]
        : lead.box.parent === node(`${side}Hand`) ? LEAD_WAY : [LEAD_BEYOND, ...LEAD_WAY]
      // Past her reach the hand stops where it is nearest to the pointer. Led across her it stops sooner, as the arm
      // spends a part of its length on going round the front of her.
      const { elements } = lead.camera.projectionMatrix
      const right = (lead.pointer.x - shoulderSeen.x) / elements[0]
      const above = (lead.pointer.y - shoulderSeen.y) / elements[5]
      const inMeters = beside / Math.max(1e-6, Math.hypot(right, above))
      // She faces the viewer, so her left arm is on the right of the view.
      const inward = side === 'left' ? -1 : 1
      goalSeen.set(right * inward, above).multiplyScalar(inMeters)
      if (upperOnly)
        goalSeen.x = Math.min(goalSeen.x, -upperArmOut(goalSeen.y, reach))
      bringWithinReach(goalSeen, longest)
      if (upperOnly) {
        const up = goalSeen.y / reach
        const from = UPPER_TURN_FROM + UPPER_TURN_LEVEL * Math.max(0, 1 - up ** 2)
        const pulled = Math.min(1, Math.max(0, (goalSeen.x / reach + from) / UPPER_TURN_OVER))
        across = UPPER_TURN * pulled * pulled * (3 - 2 * pulled) * Math.min(1, Math.max(0, 1 - up))
      }
      // The upper arm grows out of her side: it only has to come forward as far as it is pulled across her.
      const inFront = upperOnly ? Math.min(1, Math.max(0, goalSeen.x / reach / UPPER_ROUND + 0.5)) : 1
      const goalBeside = goalSeen.length()
      goalSeen.set(goalSeen.x * inward * elements[0], goalSeen.y * elements[5]).divideScalar(Math.max(1e-6, inMeters))
      let share = 1
      for (let attempt = 0; attempt < LEAD_ATTEMPTS; attempt++) {
        let front = ahead
        for (const [way, part] of ways) {
          aimAt(way * share)
          front = Math.max(front, frontOf(trunk, way < 1 || upperOnly ? SLEEVE_ROOM : HAND_ROOM) * part * inFront)
        }
        if (upperOnly)
          front = Math.min(front, Math.max(ahead, UPPER_FORWARD * reach))
        const length = Math.hypot(goalBeside * share, front)
        if (length <= longest || attempt === LEAD_ATTEMPTS - 1) {
          // No farther than the arm is long.
          ahead = Math.min(front, Math.max(LEAD_AHEAD, Math.sqrt(Math.max(0, longest ** 2 - (goalBeside * share) ** 2))))
          break
        }
        share *= longest / length
      }
      aimAt(share)
    }
    handAhead = fresh ? ahead : handAhead + (ahead - handAhead) * (1 - Math.exp(-dt / LEAD_SETTLE))
    shoulder.worldToLocal(under(handAhead, aim)).sub(upper.bone.position)

    const far = Math.max(1e-4, aim.length())
    let bend = 0
    if (upperOnly) {
      place(PULLED_BEND)
      bent.copy(held)
    }
    else {
      // The farther the elbow bends, the nearer the hand: halve the range until it is as far as the pointer.
      let least = 0
      let most = MAX_BEND
      for (let step = 0; step < 14; step++) {
        bend = (least + most) / 2
        if (place(bend).length() > far)
          least = bend
        else
          most = bend
      }
      place(bend)
    }
    aim.divideScalar(far)
    bent.normalize()
    upper.goal.setFromUnitVectors(bent, aim)
    armUp = aim.y
    armOut = aim.x * out
    if (!upperOnly)
      across = Math.max(0, -armOut)
    // The upper arm is as long as it is: how far the pointer pulls past it says how much she leans after it.
    stretch = Math.min(1, upperOnly ? 0.85 + 0.15 * Math.max(0, beside / reach - 1) : far / reach)
    lower.goal.copy(elbowTurn)
    bulge.copy(elbow).projectOnPlane(bent)
    if (upperOnly || bulge.lengthSq() < 1e-6)
      bulge.set(0, 0, -flip)
    bulge.applyQuaternion(upper.goal).projectOnPlane(aim)
    // With the hand straight before her the elbow points down and out. Every other way the arm can point takes that
    // direction along by the shortest turn, which only fails for an arm straight behind her, where no hand is led. A
    // fixed direction would fail in the middle of her reach, and the elbow would flip over there.
    turn.setFromUnitVectors(axis.set(0, 0, flip), aim)
    pole.set(ELBOW_OUT * out, -1, 0).applyQuaternion(turn)
    if (bulge.lengthSq() > 1e-8) {
      const angle = Math.atan2(axis.crossVectors(bulge, pole).dot(aim), bulge.dot(pole))
      upper.goal.premultiply(turn.setFromAxisAngle(aim, angle))
    }
    if (upperOnly)
      return
    const away = trunk ? elbowAway(upper, shoulder, elbow, out, armShapes[side]) : 0
    elbowSwing = fresh ? away : elbowSwing + Math.max(-ELBOW_FASTEST * dt, Math.min(ELBOW_FASTEST * dt, (away - elbowSwing) * (1 - Math.exp(-dt / LEAD_SETTLE))))
    upper.goal.premultiply(turn.setFromAxisAngle(aim, elbowSwing))
  }

  /** Whether a bone follows the pointer while she is led by an arm: the arm, and the spine that leans after it. */
  function leads(name: StageVrmBoneName, side: 'left' | 'right', lead: ArmLead) {
    if (name === `${side}Hand`)
      return lead.box.parent === node(name)
    return name === 'spine' || name === twistBone || name === `${side}Shoulder` || name === `${side}UpperArm` || name === `${side}LowerArm`
  }

  /**
   * Lays the pose over the clip for one frame.
   *
   * @param hold - What holds her: `hangs` when she is off the floor, `lead` while she stands and her arm follows the
   * pointer. Neither, and the pose leaves. `grip` is where on that arm she is held. `carry` bends her over the zone she
   * is held by; `side` is a pose of a flight or a fall instead.
   * @param dt - The time since the last frame, in seconds.
   * @param legLag - How far the legs trail the swing of her body, in radians.
   * @param facing - How far she is turned from the camera, in radians: her legs trail across the view, not her body.
   */
  function apply(hold: { hangs: boolean, arm: HeldArm, grip?: ArmHold, lead?: ArmLead, carry?: CarryZone, side?: SideMix }, dt: number, legLag = 0, facing = 0) {
    restore()
    const { hangs, arm } = hold
    const lead = !hangs && arm ? hold.lead : undefined
    const grip = arm && hold.grip && holdsUpperArm(arm, hold.grip) ? hold.grip : undefined
    const side = hangs && !arm ? hold.side : undefined
    const carry = side?.from ?? (hangs && !arm ? hold.carry : undefined)
    if (hangs && (wanted !== arm || wantedUpper !== !!grip || wantedCarry !== carry || wantedNext !== side?.to || wantedMirrored !== !!side?.mirrored)) {
      wanted = arm
      wantedUpper = !!grip
      wantedCarry = carry
      wantedNext = side?.to
      wantedMirrored = !!side?.mirrored
      setTargets(arm, grip)
      setCarry(carry, side?.to, side?.mirrored)
    }
    wayNext = side ? side.way : hangs ? 0 : wayNext
    const sits = side?.from === 'perched'
    satFor = sits ? satFor + dt : 0
    swingLowerArm(hangs && grip ? arm : undefined, legLag, dt)
    landed = hangs ? 0 : lead ? Math.min(1, landed + dt / LAND_SETTLE) : 1
    for (const [name, layer] of layers) {
      const led = !!lead && !!arm && leads(name, arm, lead)
      const hanging = hangs && (!isFinger(name) || (!!grip && !!arm && fingers[arm].has(name))) && (!!carry || !CARRY_ONLY.includes(name))
      const fresh = layer.shown === 0
      const ease = hanging ? dt / (side && !sits ? EASE_FLIGHT_IN : EASE_IN) : led ? dt / EASE_LEAD : -dt / layer.leave
      if (hanging || led)
        layer.leave = carry ? EASE_CARRY_OUT : hanging ? EASE_OUT : EASE_LED_OUT
      layer.shown = Math.min(1, Math.max(0, layer.shown + ease))
      if (fresh && led && arm && name === `${arm}Shoulder`)
        armUp = armOut = stretch = across = 0
      if (layer.shown === 0)
        continue
      layer.base.copy(layer.bone.quaternion)
      if (hanging) {
        if (grip && name === `${arm}UpperArm`)
          hangByUpperArm(arm!)
        else if (!grip || (name !== `${arm}LowerArm` && name !== `${arm}Hand`))
          layer.goal.copy(layer.target)
        if (layer.next && side)
          layer.goal.slerp(layer.next, side.way)
      }
      else if (led && arm) {
        const mirror = arm === 'left' ? 1 : -1
        if (name === 'spine')
          layer.goal.copy(layer.base).multiply(turn.setFromEuler(euler.set(0, 0, -LEAD_LEAN * Math.max(0, stretch - 0.85) / 0.15 * armOut * mirror * flip * DEG)))
        else if (name === twistBone)
          layer.goal.copy(layer.base).multiply(turn.setFromEuler(euler.set(0, -LEAD_TWIST * across * mirror * DEG, 0)))
        else if (name === `${arm}Shoulder`)
          layer.goal.setFromEuler(euler.set(0, -LEAD_FORWARD * across * mirror * DEG, LEAD_SHOULDER * Math.max(0, armUp) * mirror * flip * DEG))
        else if (name === `${arm}UpperArm`)
          aimArm(arm, lead, fresh, dt)
        else if (name === `${arm}Hand`)
          layer.goal.identity()
      }
      const follow = fresh ? 1 : 1 - Math.exp(-dt / (led ? LEAD_FOLLOW + LAND_FOLLOW * (1 - landed) ** 2 : grip && easesUp(name) ? EASY_CHANGE : sits ? CHANGE_TO_SEAT : CHANGE))
      layer.current.slerp(layer.goal, follow)
      layer.written.copy(layer.current)
      const life = sits ? seatedLife(name, satFor) : undefined
      if (life)
        layer.written.multiply(turn.setFromEuler(euler.set(life.nod * flip, 0, life.tilt * flip)))
      const move = sits && side?.move ? seatMoveOf(side.move, name, side.mirrored ? 1 : -1) : undefined
      if (move)
        layer.written.multiply(turn.setFromEuler(euler.set(move.nod * flip, move.turn, move.tilt * flip)))
      if (layer.dangle && legLag) {
        axis.set(-Math.sin(facing), 0, Math.cos(facing)).multiplyScalar(flip)
        if (layer.before)
          axis.applyQuaternion(standsBefore(layer))
        layer.written.premultiply(turn.setFromAxisAngle(axis, legLag * layer.dangle))
      }
      const back = wantedCarry ? headBack({ from: wantedCarry, to: wantedNext ?? wantedCarry, way: wayNext }, name) : 0
      if (back && layer.before)
        layer.written.premultiply(turn.setFromAxisAngle(axis.set(0, 1, 0).applyQuaternion(standsBefore(layer)), -facing * back))
      // Across the view the folded elbow bends and opens, and the hand swings on about the wrist. Turned to the left
      // of the screen is more of a bend for her left arm.
      if (looseArm && name === `${looseArm}LowerArm`)
        layer.written.premultiply(turn.setFromAxisAngle(axis.set(0, 1, 0), -elbowSway))
      else if (looseArm && name === `${looseArm}Hand`)
        layer.written.multiply(turn.setFromAxisAngle(axis.set(0, 0, 1), wristSway * flip))
      const weight = layer.shown * layer.shown * (3 - 2 * layer.shown)
      layer.bone.quaternion.slerp(layer.written, weight)
      layer.written.copy(layer.bone.quaternion)
      if (name === 'hips' && hipsRest) {
        hipsBase.copy(layer.bone.position)
        layer.bone.position.lerp(hipsRest, weight)
        hipsWritten.copy(layer.bone.position)
      }
      written = true
    }
  }

  /** The arm a grabbed box hangs on, if any. */
  function armOf(box: Object3D): HeldArm {
    for (const side of ['left', 'right'] as const) {
      const arm = node(`${side}UpperArm`)
      let at: Object3D | null = box
      while (at && at !== arm)
        at = at.parent
      if (at)
        return side
    }
    return undefined
  }

  /** How far the pose shows on an arm, 0 to 1. */
  function shownOn(side: 'left' | 'right') {
    return layers.get(`${side}UpperArm`)?.shown ?? 0
  }

  /** How far she is bent over, 0 to 1, on the way out as well. */
  function carried() {
    return wantedCarry && wantedCarry !== 'perched' ? layers.get('hips')?.shown ?? 0 : 0
  }

  /** The point she hangs from when she is carried, in the space of the box that was hit. */
  function carriedBy(zone: CarryZone, grab: PetGrabPoint) {
    return carryPoint(zone, grab, flip)
  }

  return { apply, restore, armOf, holdsUpperArm, reachOf, shownOn, carriedBy, carried }
}

function mirrored([x, y, z]: Turn): Turn {
  return [x, -y, -z]
}

export type HangPose = ReturnType<typeof createHangPose>
