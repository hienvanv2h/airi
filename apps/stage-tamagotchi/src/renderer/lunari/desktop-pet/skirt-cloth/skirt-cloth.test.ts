import type { Object3D, Quaternion } from 'three'

import type { StageVrm, StageVrmBoneName } from '../vrm-types'

import { Bone, BufferGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, Plane, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { ARM_CLEARANCE, createArmClearance } from './arms'
import { attachSkirtCloth } from './index'
import { readSkirtRig } from './rig'
import { createSkirtCloth, SKIRT_CLOTH } from './solver'
import { measureBody, RadiusTable, turnOf } from './surface'

const CHAINS = 16
const JOINTS = 4
const THIGH = 0.07
const FRAME = 1 / 60

class FakeJoint {
  readonly colliderGroups = []
  readonly settings = { stiffness: 1, dragForce: 0.4, gravityPower: 0.1 }
  readonly rest: Quaternion
  constructor(readonly bone: Object3D, readonly child: Object3D) {
    this.rest = bone.quaternion.clone()
  }

  reset() {
    this.bone.quaternion.copy(this.rest)
  }
}

function bone(parent: Object3D, x: number, y: number, z: number) {
  const node = new Bone()
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

/** A tube of skin round each thigh and shin, so that the legs have a surface to measure. */
function legSkin(bones: Bone[], root: Object3D) {
  const position: number[] = []
  const index: number[] = []
  const weight: number[] = []
  const at = new Vector3()
  bones.forEach((from, i) => {
    from.getWorldPosition(at)
    for (let row = 0; row <= 20; row++) {
      for (let a = 0; a < 24; a++) {
        const angle = a / 24 * 2 * Math.PI
        position.push(at.x + Math.cos(angle) * THIGH, at.y - row / 20 * 0.35, at.z + Math.sin(angle) * THIGH)
        index.push(i, 0, 0, 0)
        weight.push(1, 0, 0, 0)
      }
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weight, 4))
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial({ name: 'Body_SKIN' }))
  root.add(mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new Skeleton(bones))
}

/** Hips with two legs, two hands, and a flared skirt of spring chains round them. */
function model(chains = CHAINS) {
  const scene = new Group()
  const hips = bone(scene, 0, 0.9, 0)
  const nodes: Partial<Record<StageVrmBoneName, Object3D>> = { hips }
  const legBones: Bone[] = []
  for (const [side, x] of [['left', 0.08], ['right', -0.08]] as const) {
    const upper = bone(hips, x, -0.04, 0)
    const lower = bone(upper, 0, -0.35, 0)
    nodes[`${side}UpperLeg`] = upper
    nodes[`${side}LowerLeg`] = lower
    nodes[`${side}Foot`] = bone(lower, 0, -0.35, 0)
    const arm = bone(hips, x * 3, 0.4, 0)
    nodes[`${side}UpperArm`] = arm
    const hand = bone(arm, x * 2, -0.1, 0)
    nodes[`${side}Hand`] = hand
    nodes[`${side}MiddleProximal`] = bone(hand, 0, -0.06, 0)
    legBones.push(upper, lower)
  }
  const joints = new Set<FakeJoint>()
  for (let c = 0; c < chains; c++) {
    const angle = c / chains * 2 * Math.PI
    const out = new Vector3(Math.sin(angle), 0, Math.cos(angle))
    const step = (parent: Object3D, reach: number, drop: number) => bone(parent, out.x * reach, drop, out.z * reach)
    let from = step(step(hips, 0.12, 0.1), 0.05, -0.06)
    for (let j = 0; j < JOINTS; j++) {
      const to = step(from, 0.02, -0.055)
      joints.add(new FakeJoint(from, to))
      from = to
    }
  }
  scene.updateMatrixWorld(true)
  legSkin(legBones, scene)

  const manager = { joints, update: vi.fn(), deleteJoint: (joint: FakeJoint) => joints.delete(joint) }
  const vrm = {
    scene,
    springBoneManager: manager,
    humanoid: {
      getRawBoneNode: (name: StageVrmBoneName) => nodes[name] ?? null,
      humanBones: Object.fromEntries(Object.entries(nodes).map(([name, node]) => [name, { node }])),
      getRawPose: () => ({}),
      resetRawPose: () => {},
      setRawPose: () => {},
    },
  } as unknown as StageVrm
  return { vrm, manager, nodes: nodes as Record<StageVrmBoneName, Object3D>, joints: [...joints] }
}

function clothOf(vrm: StageVrm) {
  const rig = readSkirtRig(vrm)
  const body = rig && measureBody(vrm, rig)
  if (!rig || !body)
    throw new Error('no skirt')
  const cloth = createSkirtCloth(rig, body)
  return { rig, cloth }
}

/** The skirt nodes in the world. */
function tails(joints: FakeJoint[]) {
  joints[0].bone.parent?.parent?.updateWorldMatrix(true, true)
  return joints.map(joint => joint.child.getWorldPosition(new Vector3()))
}

/** How deep the deepest node is inside a thigh. */
function depthInThigh(joints: FakeJoint[], upper: Object3D) {
  upper.updateWorldMatrix(true, true)
  return Math.max(...tails(joints).map((tail) => {
    const local = upper.worldToLocal(tail.clone())
    return local.y > 0 || local.y < -0.35 ? 0 : THIGH - Math.hypot(local.x, local.z)
  }))
}

describe('skirt cloth', () => {
  it('leaves the skirt as sewn while she stands', () => {
    const { vrm, joints } = model()
    const sewn = tails(joints)
    const { cloth } = clothOf(vrm)
    cloth.reset()
    for (let i = 0; i < 60; i++)
      cloth.update(FRAME)
    const farthest = Math.max(...tails(joints).map((tail, i) => tail.distanceTo(sewn[i])))
    expect(farthest).toBeLessThan(0.02)
  })

  it('lies on the floor while she is down on it', () => {
    const { vrm, joints } = model()
    const rig = readSkirtRig(vrm)!
    const lowest = Math.min(...tails(joints).map(tail => tail.y))
    const height = lowest + 0.05
    let ground: Plane | undefined
    const cloth = createSkirtCloth(rig, measureBody(vrm, rig)!, () => ground)
    cloth.reset()
    ground = new Plane(new Vector3(0, 1, 0), -height)
    for (let i = 0; i < 60; i++)
      cloth.update(FRAME)
    expect(Math.min(...tails(joints).map(tail => tail.y))).toBeGreaterThan(height - 0.01)
    ground = undefined
    for (let i = 0; i < 120; i++)
      cloth.update(FRAME)
    expect(Math.min(...tails(joints).map(tail => tail.y))).toBeLessThan(lowest + 0.015)
  })

  it('rests on a raised thigh in front, and falls back when the leg goes down', () => {
    const { vrm, joints, nodes } = model()
    const { cloth } = clothOf(vrm)
    cloth.reset()
    const front = joints[JOINTS - 1]
    const stands = tails([front])[0]
    for (let i = 1; i <= 90; i++) {
      nodes.leftUpperLeg.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -Math.min(1, i / 30) * Math.PI / 2)
      cloth.update(FRAME)
    }
    expect(depthInThigh(joints, nodes.leftUpperLeg)).toBeLessThan(0.005)
    expect(tails([front])[0].y).toBeGreaterThan(stands.y + 0.08)

    nodes.leftUpperLeg.quaternion.identity()
    for (let i = 0; i < 120; i++)
      cloth.update(FRAME)
    expect(tails([front])[0].distanceTo(stands)).toBeLessThan(0.03)
  })

  it('gets the skirt over the thigh even when the pose changes in one frame', () => {
    const { vrm, joints, nodes } = model()
    const { cloth } = clothOf(vrm)
    cloth.reset()
    for (const side of ['left', 'right'] as const)
      nodes[`${side}UpperLeg`].quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
    for (let i = 0; i < 60; i++)
      cloth.update(FRAME)
    expect(depthInThigh(joints, nodes.leftUpperLeg)).toBeLessThan(0.005)
    expect(depthInThigh(joints, nodes.rightUpperLeg)).toBeLessThan(0.005)
  })

  it('says how high it lies on her lap, whatever her hands do, and nothing where it does not reach', () => {
    const { vrm, nodes } = model()
    const { cloth } = clothOf(vrm)
    for (const side of ['left', 'right'] as const)
      nodes[`${side}UpperLeg`].rotation.x = -Math.PI / 2
    vrm.scene.updateMatrixWorld(true)
    const lap = nodes.leftUpperLeg.getWorldPosition(new Vector3()).add(new Vector3(0, 0, 0.12))
    expect(cloth.topAt(lap, 0.03)).toBeUndefined()
    cloth.reset()
    const top = cloth.topAt(lap, 0.03)!
    expect(top).toBeGreaterThan(lap.y + 0.04)
    expect(top).toBeLessThan(lap.y + 0.25)
    expect(cloth.topAt(lap.clone().setY(5), 0.03)).toBeCloseTo(top)
    expect(cloth.topAt(new Vector3(3, 0, 0), 0.03)).toBeUndefined()

    nodes.leftHand.position.copy(nodes.leftHand.parent!.worldToLocal(lap.clone().setY(top - 0.02)))
    vrm.scene.updateMatrixWorld(true)
    cloth.reset()
    expect(cloth.topAt(lap, 0.03)).toBeCloseTo(top)
  })

  it('says how high her legs are where the skirt does not reach, and nothing beside them', () => {
    const { vrm, nodes } = model()
    const { cloth } = clothOf(vrm)
    for (const side of ['left', 'right'] as const)
      nodes[`${side}UpperLeg`].rotation.x = -Math.PI / 2
    vrm.scene.updateMatrixWorld(true)
    const leg = nodes.leftUpperLeg.getWorldPosition(new Vector3()).add(new Vector3(0, 0, 0.25))
    expect(cloth.legsAt(leg)).toBeUndefined()
    cloth.reset()
    const top = cloth.legsAt(leg)!
    expect(top).toBeGreaterThan(leg.y + 0.02)
    expect(top).toBeLessThan(leg.y + 0.15)
    expect(cloth.legsAt(leg.clone().setY(top + 0.05))).toBeCloseTo(top, 2)
    expect(cloth.legsAt(new Vector3(3, leg.y, 0))).toBeUndefined()
  })

  it('gives way to a hand from outside and holds still under it', () => {
    const { vrm, joints, nodes } = model()
    const { cloth } = clothOf(vrm)
    cloth.reset()
    const beside = joints[JOINTS * (CHAINS / 4) + 1]
    const before = tails([beside])[0]
    const hand = nodes.leftHand
    // Two centimetres inside where the cloth hangs, still outside the thigh.
    hand.position.copy(before).add(new Vector3(-0.02, 0.03, 0))
    hand.parent!.worldToLocal(hand.position)
    for (let i = 0; i < 60; i++)
      cloth.update(FRAME)
    const pressed = tails([beside])[0]
    expect(pressed.x).toBeLessThan(before.x - 0.015)
    cloth.update(FRAME)
    expect(tails([beside])[0].distanceTo(pressed)).toBeLessThan(0.001)
  })

  it('stays within its swing of the drape when she is thrown across the scene', () => {
    const { vrm, joints, nodes } = model()
    const { cloth } = clothOf(vrm)
    cloth.reset()
    const sewn = tails(joints).map(tail => nodes.hips.worldToLocal(tail))
    nodes.hips.position.x += 1
    cloth.update(FRAME)
    const now = tails(joints).map(tail => nodes.hips.worldToLocal(tail))
    expect(Math.max(...now.map((tail, i) => tail.distanceTo(sewn[i])))).toBeLessThan(SKIRT_CLOTH.swing + 0.01)
    expect(now.every(tail => Number.isFinite(tail.x))).toBe(true)
  })

  it('keeps the length of every bone', () => {
    const { vrm, joints, nodes } = model()
    const { cloth } = clothOf(vrm)
    cloth.reset()
    nodes.leftUpperLeg.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -1)
    for (let i = 0; i < 20; i++)
      cloth.update(FRAME)
    for (const joint of joints)
      expect(joint.child.position.length()).toBeCloseTo(Math.hypot(0.02, 0.055), 6)
  })
})

describe('arm clearance', () => {
  /** An arm whose hand is at a point beside the thigh, in the space of the hips. */
  function armAt(x: number, y: number) {
    const { vrm, nodes } = model()
    const rig = readSkirtRig(vrm)
    const body = rig && measureBody(vrm, rig)
    if (!rig || !body)
      throw new Error('no skirt')
    const arms = createArmClearance(vrm, rig, body)
    nodes.leftHand.position.set(x, y, 0).sub(nodes.leftUpperArm.position)
    const pose = nodes.leftUpperArm.quaternion.clone()
    /** One frame: the clip writes its pose again first. */
    const frame = () => {
      nodes.leftUpperArm.quaternion.copy(pose)
      const [angle] = arms.update(FRAME)
      nodes.hips.updateWorldMatrix(true, true)
      return angle
    }
    /** From the middle of the hand to the skin of the thigh, whose middle is at 0.08. */
    const gap = () => nodes.hips.worldToLocal(nodes.leftHand.getWorldPosition(new Vector3())).x - 0.08 - THIGH
    return { body, frame, gap, nodes, pose, rig }
  }

  it('leaves an arm that touches nothing exactly as the clip has it', () => {
    const { frame, nodes, pose } = armAt(0.26, -0.1)
    for (let i = 0; i < 30; i++)
      expect(frame()).toBe(0)
    expect(nodes.leftUpperArm.quaternion.equals(pose)).toBe(true)
    expect(nodes.rightUpperArm.quaternion.equals(pose)).toBe(true)
  })

  it('turns an arm just far enough for the hand to clear the thigh and the skirt', () => {
    const { frame, gap } = armAt(0.14, -0.1)
    for (let i = 0; i < 60; i++)
      frame()
    expect(gap()).toBeGreaterThan(ARM_CLEARANCE.overSkirt)
    expect(gap()).toBeLessThan(ARM_CLEARANCE.overSkirt + 0.03)
  })

  it('lets a hand rest on the hip, and moves one that sinks into it', () => {
    const { body, frame, nodes, pose, rig } = armAt(0, 0.17)
    // The fixture has no skin on its hips.
    const hip = 0.15
    body.pelvis.radius = () => hip
    const palm = Math.max(...rig.arms.filter(({ side, offset }) => side === 'left' && !offset).map(({ radius }) => radius))
    const place = (x: number) => nodes.leftHand.position.setX(x - nodes.leftUpperArm.position.x)

    place(hip + palm)
    for (let i = 0; i < 30; i++)
      expect(frame()).toBe(0)
    expect(nodes.leftUpperArm.quaternion.equals(pose)).toBe(true)

    place(hip - 0.03)
    for (let i = 0; i < 30; i++)
      frame()
    expect(frame()).toBeGreaterThan(0.02)
  })

  it('gives way without a jerk and comes back to the clip', () => {
    const { frame, nodes } = armAt(0.14, -0.1)
    let last = 0
    for (let i = 0; i < 60; i++) {
      const angle = frame()
      expect(Math.abs(angle - last)).toBeLessThan(0.13)
      last = angle
    }
    expect(last).toBeGreaterThan(0.02)
    nodes.leftHand.position.x += 0.15
    for (let i = 0; i < 90; i++)
      last = frame()
    expect(last).toBe(0)
  })
})

describe('attachSkirtCloth', () => {
  it('takes the skirt joints from the spring bones and moves behind them, once', () => {
    const { vrm, manager } = model()
    const springs = manager.update
    expect(attachSkirtCloth(vrm)).toBe(true)
    expect(manager.joints.size).toBe(0)
    vrm.springBoneManager?.update(FRAME)
    expect(springs).toHaveBeenCalledWith(FRAME)
    const wrapped = manager.update
    expect(attachSkirtCloth(vrm)).toBe(false)
    expect(manager.update).toBe(wrapped)
  })

  it('leaves a model alone that has only a few ribbons on its hips', () => {
    const { vrm, manager } = model(3)
    const springs = manager.update
    expect(attachSkirtCloth(vrm)).toBe(false)
    expect(manager.joints.size).toBe(3 * JOINTS)
    expect(manager.update).toBe(springs)
  })
})

describe('surface', () => {
  it('reads angles as atan2 does', () => {
    for (let i = 0; i < 360; i++) {
      const angle = (i - 179.5) / 180 * Math.PI
      expect(turnOf(Math.sin(angle), Math.cos(angle))).toBeCloseTo((angle + Math.PI) / (2 * Math.PI), 3)
    }
  })

  it('fills cells without a vertex from their neighbours', () => {
    const table = new RadiusTable(3)
    for (let a = 0; a < 24; a += 2)
      table.add(1, Math.sin(a / 12 * Math.PI) * 0.1, Math.cos(a / 12 * Math.PI) * 0.1)
    table.close(6, 1)
    expect(table.at(1, 0.03, 0.08)).toBeCloseTo(0.1, 6)
    expect(table.at(0, 0.03, 0.08)).toBeCloseTo(0.1, 6)
  })
})
