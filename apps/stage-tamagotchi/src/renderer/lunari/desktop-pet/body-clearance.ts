/**
 * Keeps her arms out of her chest, belly and head, in any motion: a clip, the hanging pose, or an arm led by the hand.
 *
 * Clips are made for other bodies, and an arm that eases from one pose to the next takes the straight way through her.
 * Each frame the elbow swings round the line from the shoulder to the wrist, just far enough for the sleeve to lie on
 * her, and comes back once there is room. The hand stays where the pose has it, unless the hand or the lower arm itself
 * is inside her: arms crossed before her chest stay crossed. An arm that touches nothing keeps its pose to the last
 * degree. Hands on the skirt are left to `skirt-cloth`.
 */
import type { Object3D } from 'three'

import type { ArmShape, TrunkSurface } from './trunk-surface'
import type { StageVrm } from './vrm-types'

import { Quaternion, Vector3 } from 'three'

import { measureArm, thickness, trunkOf } from './trunk-surface'

/** Distances are in meters of the model, times in seconds. */
export const BODY_CLEARANCE = {
  /**
   * Sleeve and body give this much where they touch: arms folded before the chest sink in by half a sleeve and look
   * right so, and with less room they would come apart.
   */
  upperGive: 0.042,
  lowerGive: 0.038,
  /**
   * A clip was posed by someone who saw where the arms lie, on clothes that may be looser: it keeps this much more, so
   * only an arm that is truly buried moves.
   */
  clipGive: 0.045,
  clipHandGive: 0.02,
  /**
   * The elbow of a straight arm has no room to swing, so an arm that is led swings at the shoulder as a whole instead: all
   * of it when straight, less the more it bends, up to an elbow this far off the line to the wrist as a part of the upper arm.
   */
  ledStraight: 0.5,
  /** An arm that is led lies so near to where it just touches her, in meters. */
  settled: 0.0005,
  /** Half of a hand and of a finger, less what they give: a clip may lay a hand on her cheek or her heart. */
  hand: 0.006,
  /** How fast an arm comes back. It gives way at once, or it would show inside her. */
  comeBack: 0.18,
  /** The fastest that an elbow or a wrist is moved, in meters a second: past a narrow place the way out may change sides. */
  fastest: 1.1,
  passes: 10,
  /** The farthest an elbow or a wrist moves. */
  farthest: 0.22,
  /** The wrist stays between these distances from the shoulder, as parts of the whole arm. */
  folded: 0.2,
  stretched: 0.998,
} as const

/** Where the arm is checked, as shares of the upper arm and of the lower arm. Higher up it grows out of her. */
const UPPER = [0.5, 0.65, 0.8, 1] as const
const LOWER = [0.25, 0.5, 0.75, 1] as const
/** On the hand: the knuckles and the middle of the fingers. */
const HAND = ['MiddleProximal', 'MiddleIntermediate'] as const

interface Arm {
  side: 'left' | 'right'
  upper: Object3D
  lower: Object3D
  hand: Object3D
  fingers: Object3D[]
  shape: ArmShape
  /** 1 while the arm is led by the hand, 0 for the pose of a clip. */
  led: () => number
  /** How far the elbow and the wrist are moved now. */
  elbowBy: Vector3
  wristBy: Vector3
}

/** An arm on its way out of her: all in the world, `elbowTo` and `wristTo` are moved. `elbow` is where it bends to by default. */
export interface ArmRoom {
  trunk: Pick<TrunkSurface, 'gap' | 'outward'>
  shape: ArmShape
  /** How much more than usual it may sink in, in meters of the model. */
  more: number
  scale: number
  shoulder: Vector3
  elbowTo: Vector3
  wristTo: Vector3
  elbow: Vector3
  /** The lengths of the upper and of the lower arm. */
  first: number
  second: number
  /** How far the hand rests on something, 0 to 1: then the wrist stays, and the elbow alone makes room. */
  rests?: number
  /** How far the arm is led by the hand, 0 to 1: then it swings as a whole where its elbow has no room. */
  led?: number
}

const toward = new Vector3()
const checked = new Vector3()
const wayOut = new Vector3()

/** Moves the elbow to the nearest place that both halves of the arm reach; the wrist stays, unless it is too far off. */
function reachWith(shoulder: Vector3, elbowTo: Vector3, wristTo: Vector3, elbow: Vector3, first: number, second: number) {
  const options = BODY_CLEARANCE
  toward.copy(wristTo).sub(shoulder)
  const length = Math.min((first + second) * options.stretched, Math.max((first + second) * options.folded, Math.abs(first - second) * 1.01, toward.length()))
  toward.normalize()
  wristTo.copy(shoulder).addScaledVector(toward, length)
  const along = (first * first - second * second + length * length) / (2 * length)
  elbowTo.sub(shoulder)
  elbowTo.addScaledVector(toward, -elbowTo.dot(toward))
  if (elbowTo.lengthSq() < 1e-10)
    elbowTo.copy(elbow).sub(shoulder).projectOnPlane(toward)
  elbowTo.setLength(Math.sqrt(Math.max(0, first * first - along * along))).addScaledVector(toward, along).add(shoulder)
}

/** Moves the elbow and the wrist until the sleeve lies on her. `hand` does the same for the hand and tells whether it touched. */
export function findRoom(arm: ArmRoom, hand?: () => boolean) {
  const options = BODY_CLEARANCE
  const { trunk, shape, more, scale, shoulder, elbowTo, wristTo, rests = 0, led = 0 } = arm
  const depth = (room: number) => {
    const missing = room - trunk.gap(checked, false)
    if (missing > 0)
      trunk.outward(checked, wayOut, false)
    return missing
  }
  reachWith(shoulder, elbowTo, wristTo, arm.elbow, arm.first, arm.second)
  for (let pass = 0; pass < options.passes; pass++) {
    let touched = false
    const long = toward.subVectors(wristTo, shoulder).length()
    const aside = checked.subVectors(elbowTo, shoulder).addScaledVector(toward, -checked.dot(toward) / (long * long)).length()
    const whole = led * (1 - rests) * Math.max(0, 1 - aside / (arm.first * options.ledStraight)) * long / arm.first
    for (const way of UPPER) {
      checked.lerpVectors(shoulder, elbowTo, way)
      const missing = depth(thickness(shape.upper, way) - options.upperGive - more)
      if (missing > 0) {
        elbowTo.addScaledVector(wayOut, missing * scale / way)
        wristTo.addScaledVector(wayOut, missing * scale / way * whole)
        touched = true
      }
    }
    for (const way of LOWER) {
      checked.lerpVectors(elbowTo, wristTo, way)
      const missing = depth(thickness(shape.lower, way) - options.lowerGive - more)
      if (missing > 0) {
        const share = missing * scale / ((1 - way) ** 2 + way ** 2)
        elbowTo.addScaledVector(wayOut, share * (1 - way))
        wristTo.addScaledVector(wayOut, share * way * (1 - rests))
        touched = true
      }
    }
    if (hand?.())
      touched = true
    if (!touched)
      break
    reachWith(shoulder, elbowTo, wristTo, arm.elbow, arm.first, arm.second)
  }
}

const resting = new WeakMap<StageVrm, Record<'left' | 'right', number>>()

/** Says how far each hand rests on something in this frame, 0 to 1. */
export function restHands(vrm: StageVrm, rests: Record<'left' | 'right', number>) {
  resting.set(vrm, rests)
}

export function createBodyClearance(vrm: StageVrm, trunk: Pick<TrunkSurface, 'gap' | 'outward' | 'update'>, ledOf: (side: 'left' | 'right') => number = () => 0) {
  const options = BODY_CLEARANCE
  const arms = (['left', 'right'] as const).flatMap((side): Arm[] => {
    const bone = (name: 'UpperArm' | 'LowerArm' | 'Hand' | typeof HAND[number]) => vrm.humanoid.getRawBoneNode(`${side}${name}`)
    const [upper, lower, hand] = [bone('UpperArm'), bone('LowerArm'), bone('Hand')]
    if (!upper || !lower || !hand)
      return []
    const fingers = HAND.map(bone).filter(node => !!node)
    return [{ side, upper, lower, hand, fingers, shape: measureArm(vrm, side), led: () => ledOf(side), elbowBy: new Vector3(), wristBy: new Vector3() }]
  })

  const shoulder = new Vector3()
  const elbow = new Vector3()
  const wrist = new Vector3()
  const elbowTo = new Vector3()
  const wristTo = new Vector3()
  const fingerAt = HAND.map(() => new Vector3())
  const point = new Vector3()
  const push = new Vector3()
  const from = new Vector3()
  const to = new Vector3()
  const before = new Vector3()
  const after = new Vector3()
  const upperTurn = new Quaternion()
  const lowerTurn = new Quaternion()
  const twist = new Quaternion()
  const parent = new Quaternion()
  const handTurn = new Quaternion()

  /** How deep `point` lies, with its way out in `push`; 0 when it is clear. */
  function depth(room: number) {
    const missing = room - trunk.gap(point, false)
    if (missing <= 0)
      return 0
    trunk.outward(point, push, false)
    return missing
  }

  // Of an arm that is led: how far it is moved as the pose of a clip, and the two ends between which its place is.
  const elbowPosed = new Vector3()
  const wristPosed = new Vector3()
  const elbowNear = new Vector3()
  const wristNear = new Vector3()
  const elbowFar = new Vector3()
  const wristFar = new Vector3()

  /** Where the fingers are with the arm moved, into `point`. */
  function fingerTo(i: number, second: number) {
    from.copy(wrist).sub(elbow).divideScalar(second)
    to.copy(wristTo).sub(elbowTo).normalize()
    return point.copy(fingerAt[i]).applyQuaternion(lowerTurn.setFromUnitVectors(from, to)).add(wristTo)
  }

  /** Turns a bone by a rotation of the world. */
  function turnBone(bone: Object3D, by: Quaternion) {
    bone.parent!.getWorldQuaternion(parent)
    bone.quaternion.premultiply(parent).premultiply(by).premultiply(parent.invert())
  }

  function clear(arm: Arm, dt: number, scale: number) {
    arm.fingers.at(-1)?.updateWorldMatrix(true, false)
    arm.hand.updateWorldMatrix(true, false)
    shoulder.setFromMatrixPosition(arm.upper.matrixWorld)
    elbow.setFromMatrixPosition(arm.lower.matrixWorld)
    wrist.setFromMatrixPosition(arm.hand.matrixWorld)
    arm.fingers.forEach((finger, i) => fingerAt[i].setFromMatrixPosition(finger.matrixWorld).sub(wrist))
    const first = elbow.distanceTo(shoulder)
    const second = wrist.distanceTo(elbow)
    if (first < 1e-4 || second < 1e-4)
      return

    const posed = 1 - Math.min(1, Math.max(0, arm.led()))
    const more = options.clipGive * posed
    // It starts from where it had to go in the last frame, so an arm deep inside her stays on the side it came from.
    const keep = Math.exp(-dt / options.comeBack)
    elbowTo.copy(elbow).addScaledVector(arm.elbowBy, keep)
    wristTo.copy(wrist).addScaledVector(arm.wristBy, keep)
    const straighten = () => reachWith(shoulder, elbowTo, wristTo, elbow, first, second)
    const rests = resting.get(vrm)?.[arm.side] ?? 0
    const room = () => findRoom({ trunk, shape: arm.shape, more, scale, shoulder, elbowTo, wristTo, elbow, first, second, rests, led: 1 - posed }, () => {
      let touched = false
      from.copy(wrist).sub(elbow).divideScalar(second)
      to.copy(wristTo).sub(elbowTo).normalize()
      lowerTurn.setFromUnitVectors(from, to)
      for (let i = 0; i < arm.fingers.length; i++) {
        point.copy(fingerAt[i]).applyQuaternion(lowerTurn).add(wristTo)
        const missing = depth(options.hand - options.clipHandGive * posed)
        if (missing > 0) {
          wristTo.addScaledVector(push, missing * scale * (1 - rests))
          touched = true
        }
      }
      return touched
    })
    // An arm that is led all the way does not need this way.
    if (posed > 0)
      room()
    if (posed < 1) {
      // That ends anywhere outside her, a little elsewhere in each frame, and an arm that is held still would shake. So one
      // that is led goes on from where it is: only as far out as it takes to just touch her, or back to there.
      elbowPosed.copy(elbowTo).sub(elbow)
      wristPosed.copy(wristTo).sub(wrist)
      const deepest = () => {
        let most = 0
        for (const [list, ways, give, start, end] of [[arm.shape.upper, UPPER, options.upperGive, shoulder, elbowTo], [arm.shape.lower, LOWER, options.lowerGive, elbowTo, wristTo]] as const) {
          for (const way of ways)
            most = Math.max(most, thickness(list, way) - give - more - trunk.gap(point.lerpVectors(start, end, way), false))
        }
        for (let i = 0; i < arm.fingers.length; i++)
          most = Math.max(most, options.hand - options.clipHandGive * posed - trunk.gap(fingerTo(i, second), false))
        return most
      }
      // From the pose, or from where the arm is when that is inside her, to a place outside.
      elbowNear.set(0, 0, 0)
      wristNear.set(0, 0, 0)
      elbowFar.copy(arm.elbowBy)
      wristFar.copy(arm.wristBy)
      const moveBy = (share: number) => {
        elbowTo.lerpVectors(elbowNear, elbowFar, share).add(elbow)
        wristTo.lerpVectors(wristNear, wristFar, share).add(wrist)
        straighten()
        return deepest()
      }
      let least = moveBy(1)
      const touched = least > options.settled
      if (touched) {
        room()
        least = deepest()
        elbowNear.copy(elbowFar)
        wristNear.copy(wristFar)
        elbowFar.copy(elbowTo).sub(elbow)
        wristFar.copy(wristTo).sub(wrist)
      }
      const enough = Math.max(least, options.settled)
      let [near, far] = [0, 1]
      if (moveBy(0) <= enough)
        far = 0
      for (let i = 0; i < 10 && far > 0; i++) {
        const middle = (near + far) / 2
        moveBy(middle) <= enough ? far = middle : near = middle
      }
      moveBy(touched ? far : Math.max(far, keep))
      elbowTo.sub(elbow).lerp(elbowPosed, posed).add(elbow)
      wristTo.sub(wrist).lerp(wristPosed, posed).add(wrist)
    }
    const farthest = options.farthest * scale
    const step = options.fastest * scale * dt
    for (const [by, now, next] of [[arm.elbowBy, elbow, elbowTo], [arm.wristBy, wrist, wristTo]] as const) {
      point.subVectors(next, now).clampLength(0, farthest).sub(by).clampLength(0, step)
      by.add(point)
    }
    if (Math.max(arm.elbowBy.lengthSq(), arm.wristBy.lengthSq()) < (1e-4 * scale) ** 2)
      return
    elbowTo.copy(elbow).add(arm.elbowBy)
    wristTo.copy(wrist).add(arm.wristBy)
    straighten()

    // The upper arm goes the shortest way there, then turns about itself so that the elbow still bends as a hinge.
    from.copy(elbow).sub(shoulder).normalize()
    to.copy(elbowTo).sub(shoulder).normalize()
    upperTurn.setFromUnitVectors(from, to)
    before.copy(wrist).sub(elbow).applyQuaternion(upperTurn).cross(to)
    after.copy(wristTo).sub(elbowTo).cross(to)
    const bend = Math.min(before.length(), after.length()) / second
    if (bend > 0.05) {
      const angle = Math.atan2(from.crossVectors(before, after).dot(to), before.dot(after))
      upperTurn.premultiply(twist.setFromAxisAngle(to, angle * Math.min(1, (bend - 0.05) / 0.2)))
    }
    from.copy(wrist).sub(elbow).applyQuaternion(upperTurn).normalize()
    to.copy(wristTo).sub(elbowTo).normalize()
    lowerTurn.setFromUnitVectors(from, to)
    arm.hand.getWorldQuaternion(handTurn)
    turnBone(arm.upper, upperTurn)
    arm.upper.updateWorldMatrix(false, false)
    turnBone(arm.lower, lowerTurn)
    if (rests > 0) {
      // The hand lies as it did, however the lower arm turns.
      arm.lower.updateWorldMatrix(false, false)
      arm.lower.getWorldQuaternion(parent)
      arm.hand.quaternion.slerp(parent.invert().multiply(handTurn), rests)
    }
  }

  /** Moves the arms for a frame. The pose is on the raw bones already, and the next frame overwrites it. */
  function update(dt: number) {
    trunk.update()
    const scale = vrm.scene.getWorldScale(point).y || 1
    for (const arm of arms)
      clear(arm, dt, scale)
  }

  return { update }
}

const known = new WeakSet<StageVrm>()

/**
 * Gives a model the collision of its arms, once.
 *
 * NOTICE: it must run after everything that poses the body, and the stage has no hook there. The spring bones are the
 * last step of its frame, so it goes right before them, on the manager of this one model. Attach it after the cloth
 * skirt, which then moves with the arms where they end up.
 *
 * @param vrm - The model.
 * @param ledOf - How far an arm is led by the hand now, from 0 to 1.
 */
export function attachBodyClearance(vrm: StageVrm, ledOf?: (side: 'left' | 'right') => number): boolean {
  if (known.has(vrm))
    return false
  known.add(vrm)
  const manager = vrm.springBoneManager
  const trunk = manager && trunkOf(vrm)
  if (!manager || !trunk)
    return false
  const clearance = createBodyClearance(vrm, trunk, ledOf)
  const update = manager.update.bind(manager)
  manager.update = (delta) => {
    clearance.update(delta)
    update(delta)
  }
  return true
}
