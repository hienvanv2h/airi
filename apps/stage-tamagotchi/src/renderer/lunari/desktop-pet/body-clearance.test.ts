import type { StageVrm } from './vrm-types'

import { Group, Object3D, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyClearance } from './body-clearance'

const DT = 1 / 60
/** Her chest: an upright pillar round the y axis. */
const PILLAR = 0.12

const pillar = {
  update: () => {},
  gap: (at: Vector3) => Math.hypot(at.x, at.z) - PILLAR,
  outward: (at: Vector3, out: Vector3) => out.set(at.x, 0, at.z).normalize(),
}

/** A left arm that points along +x at rest: 0.25 m to the elbow, 0.22 m to the wrist. */
function model() {
  const scene = new Group()
  const bones: Record<string, Object3D> = {}
  const add = (name: string, parent: Object3D, x: number, y = 0) => {
    const bone = bones[name] = new Object3D()
    bone.position.set(x, y, 0)
    parent.add(bone)
    return bone
  }
  const upper = add('leftUpperArm', scene, 0.12, 1.3)
  const lower = add('leftLowerArm', upper, 0.25)
  const hand = add('leftHand', lower, 0.22)
  add('leftMiddleIntermediate', add('leftMiddleProximal', hand, 0.07), 0.04)
  const vrm = { scene, humanoid: { getRawBoneNode: (name: string) => bones[name] ?? null } } as unknown as StageVrm
  const at = (name: string) => bones[name].getWorldPosition(new Vector3())
  return { upper, lower, at, clearance: createBodyClearance(vrm, pillar, () => 1) }
}

/** Poses the arm: the way of the upper arm, then of the lower arm. */
function point({ upper, lower }: ReturnType<typeof model>, first: Vector3, second: Vector3) {
  const x = new Vector3(1, 0, 0)
  upper.quaternion.setFromUnitVectors(x, first.normalize())
  lower.quaternion.setFromUnitVectors(x, second.normalize().applyQuaternion(upper.quaternion.clone().invert()))
}

describe('createBodyClearance', () => {
  it('leaves an arm alone that touches nothing', () => {
    const arm = model()
    point(arm, new Vector3(0.3, -1, 0), new Vector3(0, -1, 0.2))
    const before = [arm.upper.quaternion.clone(), arm.lower.quaternion.clone()]
    arm.clearance.update(DT)
    expect(arm.upper.quaternion.equals(before[0])).toBe(true)
    expect(arm.lower.quaternion.equals(before[1])).toBe(true)
  })

  it('takes an elbow out of her and leaves the hand where the pose has it', () => {
    const arm = model()
    const first = () => new Vector3(-0.45, -0.75, 0.4)
    const second = () => new Vector3(-0.1, 0.1, 1)
    point(arm, first(), second())
    const hand = arm.at('leftHand')
    const deep = pillar.gap(arm.at('leftLowerArm'))
    expect(deep).toBeLessThan(0)
    for (let i = 0; i < 60; i++) {
      point(arm, first(), second())
      arm.clearance.update(DT)
    }
    expect(pillar.gap(arm.at('leftLowerArm'))).toBeGreaterThan(deep + 0.02)
    expect(arm.at('leftHand').distanceTo(hand)).toBeLessThan(0.005)
    expect(arm.at('leftLowerArm').distanceTo(arm.at('leftUpperArm'))).toBeCloseTo(0.25)
  })

  it('swings a straight arm that is led out of her as a whole, for its elbow has no room', () => {
    const arm = model()
    const pose = () => point(arm, new Vector3(-0.7, -0.7, 0.15), new Vector3(-0.68, -0.7, 0.2))
    pose()
    const deep = pillar.gap(arm.at('leftLowerArm'))
    expect(deep).toBeLessThan(-0.03)
    for (let i = 0; i < 60; i++) {
      pose()
      arm.clearance.update(DT)
    }
    expect(pillar.gap(arm.at('leftLowerArm'))).toBeGreaterThan(-0.01)
    expect(arm.at('leftLowerArm').distanceTo(arm.at('leftUpperArm'))).toBeCloseTo(0.25)
  })

  it('holds an arm still that is led and held still, at any frame rate', () => {
    for (const rate of [60, 144]) {
      for (const [first, second] of [[[-1, -0.7, 0.6], [-1, -0.4, 0.2]], [[-0.8, -0.7, 0.6], [-0.1, -0.4, 1]], [[-1, -0.7, 0.4], [-0.4, 0, 0.2]]]) {
        const arm = model()
        let [elbow, wrist] = [new Vector3(), new Vector3()]
        let most = 0
        for (let i = 0; i < 2 * rate; i++) {
          point(arm, new Vector3(...first), new Vector3(...second))
          arm.clearance.update(1 / rate)
          const now = [arm.at('leftLowerArm'), arm.at('leftHand')]
          if (i > rate)
            most = Math.max(most, now[0].distanceTo(elbow), now[1].distanceTo(wrist))
          ;[elbow, wrist] = now
        }
        expect(most, `${first} at ${rate}`).toBeLessThan(0.0003)
      }
    }
  })

  it('takes a hand out of her that a pose puts inside', () => {
    const arm = model()
    const pose = () => point(arm, new Vector3(0, -0.6, 0.8), new Vector3(-0.8, 0.2, -0.9))
    pose()
    expect(pillar.gap(arm.at('leftHand'))).toBeLessThan(0)
    for (let i = 0; i < 60; i++) {
      pose()
      arm.clearance.update(DT)
    }
    expect(pillar.gap(arm.at('leftHand'))).toBeGreaterThan(-0.005)
  })

  it('moves no faster than its limit, and back to the pose once there is room', () => {
    const arm = model()
    let was: Vector3 | undefined
    for (let i = 0; i < 120; i++) {
      point(arm, new Vector3(-0.45, -0.75, 0.4), new Vector3(-0.1, 0.1, 1))
      arm.clearance.update(DT)
      const elbow = arm.at('leftLowerArm')
      if (was)
        expect(elbow.distanceTo(was)).toBeLessThan(0.03)
      was = elbow
    }
    const free = new Quaternion()
    for (let i = 0; i < 120; i++) {
      point(arm, new Vector3(0.6, -1, 0.2), new Vector3(0.2, -1, 0.4))
      free.copy(arm.upper.quaternion)
      arm.clearance.update(DT)
    }
    expect(arm.upper.quaternion.angleTo(free)).toBeLessThan(0.01)
  })
})
