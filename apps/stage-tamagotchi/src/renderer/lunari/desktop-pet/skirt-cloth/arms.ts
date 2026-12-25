/**
 * Keeps her hands out of her thighs and hips, in any motion.
 *
 * Clips are made for another body, so a hand that hangs beside a leg there may go into hers, and leaves no room for the
 * skirt between them. When a hand comes too close, the whole arm turns at the shoulder, just far enough and only for as
 * long; an arm that touches nothing keeps the pose of its clip to the last degree.
 */
import type { StageVrm } from '../vrm-types'
import type { ArmBall, SkirtRig } from './rig'
import type { BodySurface } from './surface'

import { Matrix4, Quaternion, Vector3 } from 'three'

import { ballCenter, poseReader } from './rig'
import { placeLeg } from './surface'

/** Distances are in metres, times in seconds. */
export const ARM_CLEARANCE = {
  /** Room for the skirt between a hand and the skin under it, and where no skirt lies. */
  overSkirt: 0.026,
  /** On the hips a hand is meant to rest, and the balls are rounder than a flat hand: only one that sinks in is moved. */
  overHips: -0.012,
  overSkin: 0.002,
  /** The skirt reaches this far down a thigh for sure, and never farther than this, as shares of it. */
  skirtFrom: 0.5,
  skirtTo: 0.75,
  /** The arm starts to give this far before it must. */
  soft: 0.01,
  /** How fast it gives way and comes back. */
  giveWay: 0.03,
  comeBack: 0.15,
  passes: 4,
  /** The farthest an arm turns, in radians. A clip that puts a hand deeper means it, or is broken. */
  farthest: 0.26,
} as const

interface Arm {
  side: ArmBall['side']
  balls: ArmBall[]
  centers: Vector3[]
  /** How far the arm is turned now: an axis in the space of the hips, as long as the angle. */
  turned: Vector3
}

export function createArmClearance(vrm: StageVrm, rig: SkirtRig, body: BodySurface) {
  const options = ARM_CLEARANCE
  const { hips } = rig
  const arms = (['left', 'right'] as const).map((side): Arm => {
    // Only the hand: the balls on a collider are the sleeve, which may touch.
    const balls = rig.arms.filter(ball => ball.side === side && !ball.offset)
    return { side, balls, centers: balls.map(() => new Vector3()), turned: new Vector3() }
  })
  const readMatrices = poseReader([
    ...body.legs.map(leg => leg.bone),
    ...arms.flatMap(({ side, balls }) => [vrm.humanoid.getRawBoneNode(`${side}UpperArm`), ...balls.flatMap(({ from, to }) => [from, to])]),
  ])

  const toHips = new Matrix4()
  const hipsTurn = new Quaternion()
  const shoulder = new Vector3()
  const spoke = new Vector3()
  const out = new Vector3()
  const wanted = new Vector3()
  const v = new Vector3()
  const total = new Quaternion()
  const step = new Quaternion()
  const parent = new Quaternion()

  function placeLegs() {
    for (const leg of body.legs) {
      leg.bone.matrixWorld.decompose(v, step, spoke)
      placeLeg(leg, step.premultiply(hipsTurn), v.applyMatrix4(toHips))
    }
  }

  function room(part: number, center: Vector3) {
    if (part === body.legs.length)
      return options.overHips
    // The thighs come before the shins.
    if (part > 1)
      return options.overSkin
    const bare = Math.min(1, Math.max(0, (body.along(part, center) - options.skirtFrom) / (options.skirtTo - options.skirtFrom)))
    return options.overSkirt + (options.overSkin - options.overSkirt) * bare
  }

  /** The turn that takes the hand out, into `wanted`. */
  function findTurn({ balls, centers }: Arm) {
    total.identity()
    for (let pass = 0; pass < options.passes; pass++) {
      let deepest = 0
      for (let i = 0; i < balls.length; i++) {
        // Nothing to look for along a leg a hand's breadth away.
        if (body.measure(centers[i]) > 0.06)
          continue
        for (let part = 0; part < body.parts.length; part++) {
          const { gap, inward } = body.parts[part]
          const missing = room(part, centers[i]) + balls[i].radius - gap
          if (missing <= -options.soft)
            continue
          const need = missing >= options.soft ? missing : (missing + options.soft) ** 2 / (4 * options.soft)
          if (need > deepest) {
            deepest = need
            out.copy(inward).multiplyScalar(-need)
            spoke.copy(centers[i]).sub(shoulder)
          }
        }
      }
      if (deepest < 1e-4)
        break
      v.crossVectors(spoke, out).multiplyScalar(1 / spoke.lengthSq())
      const angle = v.length()
      if (angle < 1e-6)
        break
      step.setFromAxisAngle(v.multiplyScalar(1 / angle), angle)
      total.premultiply(step)
      for (const center of centers)
        center.sub(shoulder).applyQuaternion(step).add(shoulder)
      if (deepest < options.soft / 4)
        break
    }
    const sine = Math.hypot(total.x, total.y, total.z)
    const angle = 2 * Math.atan2(sine, total.w)
    wanted.set(total.x, total.y, total.z).multiplyScalar(sine > 1e-9 ? Math.min(angle, options.farthest) / sine : 0)
  }

  /**
   * Turns the arms for a frame. The pose of the frame is on the raw bones already, and the next one overwrites the turn.
   *
   * @returns How far each arm is turned, in radians.
   */
  function update(delta: number) {
    readMatrices()
    toHips.copy(hips.matrixWorld).invert()
    hips.matrixWorld.decompose(v, hipsTurn, spoke)
    hipsTurn.invert()
    placeLegs()
    return arms.map((arm) => {
      const upper = vrm.humanoid.getRawBoneNode(`${arm.side}UpperArm`)
      if (!upper?.parent || arm.balls.length === 0)
        return 0
      shoulder.setFromMatrixPosition(upper.matrixWorld).applyMatrix4(toHips)
      arm.balls.forEach((ball, i) => ballCenter(ball, toHips, arm.centers[i]))
      findTurn(arm)
      const time = wanted.lengthSq() > arm.turned.lengthSq() ? options.giveWay : options.comeBack
      arm.turned.lerp(wanted, 1 - Math.exp(-delta / time))
      const angle = arm.turned.length()
      if (angle < 1e-4)
        return 0
      total.setFromAxisAngle(v.copy(arm.turned).multiplyScalar(1 / angle), angle)
      // From the space of the hips into the one the bone turns in.
      upper.parent.matrixWorld.decompose(v, parent, spoke)
      parent.premultiply(hipsTurn)
      upper.quaternion.premultiply(parent).premultiply(total).premultiply(parent.invert())
      return angle
    })
  }

  return { update }
}
