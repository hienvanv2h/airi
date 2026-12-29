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

import { HANDS } from './floor'

type HandGoal = 'floor' | 'head' | 'seat' | 'knee' | 'lap'
const HAND_GOALS = ['floor', 'head', 'seat', 'knee', 'lap'] as const satisfies readonly HandGoal[]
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
  /** She props herself up on her hands: her elbows bend back along her sides, not out before her. */
  props?: boolean
}

const BOTH = [true, true] as const
const RESTS: Partial<Record<SidePose, Rest>> = {
  perched: { hands: ['lap', 'lap'] },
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
 * The hands on her lap: how far to the knee, over the bone of the thigh, to the middle, and how much turned that way.
 * They lie higher by a part of how far her thigh and what she wears on it reach forward: a long skirt folds there.
 */
export const ON_LAP = { along: 0.6, over: 0.07, onClothes: 0.29, inward: 0.03, turned: 0.8 } as const
/** The least and the most that counts for that, in meters. */
const LAP_DEPTH = [0.05, 0.16] as const
/** They come down only once her skirt has fallen on her thighs, or it would lie over them: after this long, and so slowly, in seconds. */
const LAP_AFTER = 0.45
const LAP_EASE = 0.5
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
  /** How much her elbows bend back now, 0 to 1. */
  let props = 0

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
      goal.addScaledVector(across, ON_LAP.inward * size)
      fingers.addScaledVector(across, ON_LAP.turned).normalize()
      pole.set(0.8 * mirror, -0.2, -0.7 * flip).applyQuaternion(bodyTurn)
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
      lift(floor.lowest() * (laid - sits - kneels) + floor.lowest(['hips']) * sits + floor.lowest(['leftUpperLeg', 'rightUpperLeg']) * kneels)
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
      lift(floor.lowest(BODY) * laid)

      hips.getWorldQuaternion(bodyTurn)
      props = laid > 0 ? share(rest => rest.props) / laid : 0
      seated = share(rest => rest.hands?.includes('lap')) > 0 ? seated + dt : 0
      const down = Math.min(1, Math.max(0, (seated - LAP_AFTER) / LAP_EASE))
      const near = mix.mirrored ? 'right' : 'left'
      for (const side of ['left', 'right'] as const) {
        const i = side === near ? 0 : 1
        const shares = Object.fromEntries(HAND_GOALS.map(kind => [kind, share(rest => rest.hands?.[i] === kind)])) as Record<HandGoal, number>
        shares.lap *= down * down * (3 - 2 * down)
        reach(side, shares, size)
        // The wrist bends only so far, so the fingers of a steep arm point into the floor; a wide sleeve hangs into it.
        const under = shares.floor > 0 ? raised[side] - floor.lowest([`${side}LowerArm`, ...HANDS[side]]) : 0
        raised[side] += (Math.min(MOST_RAISED * size, Math.max(0, under)) - raised[side]) * (1 - Math.exp(-dt / RAISE))
      }
    },
  }
}

export type FloorContact = ReturnType<typeof createFloorContact>
