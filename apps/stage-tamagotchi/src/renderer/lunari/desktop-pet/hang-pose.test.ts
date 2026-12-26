import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { createHangPose } from './hang-pose'

const FRAME = 1 / 60

/** A humanoid at rest in a T-pose. A VRM 0 model faces the other way, so its left is at -x. */
function model(faces: 1 | -1 = 1) {
  const bones = new Map<string, Object3D>()
  const add = (name: StageVrmBoneName, parent: StageVrmBoneName | undefined, x: number, y: number, z = 0) => {
    const bone = new Object3D()
    bone.position.set(x * faces, y, z * faces)
    if (parent)
      bones.get(parent)!.add(bone)
    bones.set(name, bone)
  }
  add('hips', undefined, 0, 0.9)
  add('spine', 'hips', 0, 0.1)
  add('chest', 'spine', 0, 0.12)
  add('neck', 'chest', 0, 0.22)
  add('head', 'neck', 0, 0.08)
  for (const [side, x] of [['left', 1], ['right', -1]] as const) {
    add(`${side}Shoulder`, 'chest', 0.03 * x, 0.18)
    add(`${side}UpperArm`, `${side}Shoulder`, 0.1 * x, 0)
    add(`${side}LowerArm`, `${side}UpperArm`, 0.24 * x, 0)
    add(`${side}Hand`, `${side}LowerArm`, 0.22 * x, 0)
    add(`${side}IndexProximal`, `${side}Hand`, 0.06 * x, 0, 0.02)
    add(`${side}IndexIntermediate`, `${side}IndexProximal`, 0.03 * x, 0)
    add(`${side}UpperLeg`, 'hips', 0.08 * x, -0.05)
    add(`${side}LowerLeg`, `${side}UpperLeg`, 0, -0.38)
    add(`${side}Foot`, `${side}LowerLeg`, 0, -0.38)
  }
  const vrm = {
    humanoid: {
      getNormalizedBoneNode: (name: string) => bones.get(name) ?? null,
      normalizedRestPose: { hips: { position: [0, 0.9, 0] } },
    },
  } as unknown as VRM
  const at = (name: StageVrmBoneName) => bones.get(name)!.getWorldPosition(new Vector3())
  return { vrm, at, bone: (name: StageVrmBoneName) => bones.get(name)! }
}

function hang(pose: ReturnType<typeof createHangPose>, held: 'left' | 'right' | undefined, seconds = 2) {
  for (let t = 0; t < seconds; t += FRAME)
    pose.apply({ hangs: true, arm: held }, FRAME)
}

describe('createHangPose', () => {
  it('stretches the arm she is held by over her head, with her weight under it', () => {
    const { vrm, at } = model()
    hang(createHangPose(vrm), 'left')
    expect(at('leftHand').y).toBeGreaterThan(at('head').y + 0.2)
    expect(at('rightHand').y).toBeLessThan(at('chest').y)
    expect(Math.abs(at('leftHand').x - at('spine').x)).toBeLessThan(0.05)
  })

  it('mirrors the arms', () => {
    const left = model()
    const right = model()
    hang(createHangPose(left.vrm), 'left')
    hang(createHangPose(right.vrm), 'right')
    for (const [a, b] of [['leftHand', 'rightHand'], ['rightHand', 'leftHand'], ['leftFoot', 'rightFoot']] as const) {
      const other = right.at(b)
      expect(left.at(a).distanceTo(other.setX(-other.x))).toBeLessThan(1e-6)
    }
  })

  it('takes the same pose on a model that faces the other way', () => {
    const one = model()
    const zero = model(-1)
    hang(createHangPose(one.vrm), 'left')
    hang(createHangPose(zero.vrm), 'left')
    for (const name of ['leftHand', 'rightHand', 'leftFoot', 'rightFoot', 'head'] as const) {
      const other = zero.at(name)
      expect(one.at(name).distanceTo(new Vector3(-other.x, other.y, -other.z))).toBeLessThan(1e-6)
    }
  })

  it('lets both arms hang when she is held by the body', () => {
    const { vrm, at } = model()
    hang(createHangPose(vrm), undefined)
    expect(at('leftHand').y).toBeLessThan(at('chest').y)
    expect(at('leftHand').x).toBeCloseTo(-at('rightHand').x, 6)
  })

  it.each([1, -1] as const)('keeps the arm long when she is pulled by the upper arm, and bends it with a loose fist off the floor (%i)', (faces) => {
    for (const side of ['left', 'right'] as const) {
      const { vrm, at, bone } = model(faces)
      const out = (side === 'left' ? 1 : -1) * faces
      const pose = createHangPose(vrm)
      const camera = new PerspectiveCamera(30, 1, 0.1, 50)
      camera.position.set(0, 1, 5 * faces)
      camera.lookAt(0, 1, 0)
      camera.updateMatrixWorld()
      const box = new Object3D()
      bone(`${side}UpperArm`).add(box)
      const local = new Vector3(0.16 * out, 0, 0)
      const shoulder = at(`${side}UpperArm`)
      const upperArm = () => at(`${side}LowerArm`).sub(at(`${side}UpperArm`)).normalize()
      const lowerArm = () => at(`${side}Hand`).sub(at(`${side}LowerArm`)).normalize()
      const pointsTo = (name: StageVrmBoneName) => new Vector3(out, 0, 0).applyQuaternion(bone(name).getWorldQuaternion(new Quaternion()))
      const fist = bone(`${side}IndexProximal`).quaternion
      const pointer = new Vector3(shoulder.x + 0.15 * out, shoulder.y, 0).project(camera)
      for (let t = 0; t < 3; t += FRAME)
        pose.apply({ hangs: false, arm: side, grip: { box, local }, lead: { box, local, pointer, camera } }, FRAME)
      expect((at(`${side}LowerArm`).x - shoulder.x) * out).toBeGreaterThan(0.18)
      expect(upperArm().angleTo(lowerArm())).toBeCloseTo(0.3, 1)
      expect(fist.equals(new Quaternion())).toBe(true)
      for (let t = 0; t < 2; t += FRAME)
        pose.apply({ hangs: true, arm: side, grip: { box, local } }, FRAME)
      expect(at(`${side}LowerArm`).y).toBeGreaterThan(at(`${side}UpperArm`).y + 0.05)
      expect(upperArm().angleTo(lowerArm())).toBeCloseTo(1.36, 1)
      // The lower arm folds over towards her head, and the hand sinks from it.
      expect(lowerArm().x * out).toBeLessThan(-0.3)
      expect(lowerArm().y).toBeGreaterThan(0.2)
      expect(pointsTo(`${side}Hand`).y).toBeLessThan(lowerArm().y - 0.4)
      expect(pointsTo(`${side}Hand`).angleTo(pointsTo(`${side}IndexProximal`))).toBeGreaterThan(1)
      expect(bone(`${side === 'left' ? 'right' : 'left'}IndexProximal`).quaternion.equals(new Quaternion())).toBe(true)
    }
  })

  it.each([1, -1] as const)('lets the lower arm swing a little as she is carried about by the upper arm (%i)', (faces) => {
    for (const side of ['left', 'right'] as const) {
      const { vrm, at, bone } = model(faces)
      const pose = createHangPose(vrm)
      const box = new Object3D()
      bone(`${side}UpperArm`).add(box)
      const hold = { hangs: true, arm: side, grip: { box, local: new Vector3(0.16 * faces * (side === 'left' ? 1 : -1), 0, 0) } }
      const bend = () => at(`${side}LowerArm`).sub(at(`${side}UpperArm`)).angleTo(at(`${side}Hand`).sub(at(`${side}LowerArm`)))
      for (let t = 0; t < 2; t += FRAME)
        pose.apply(hold, FRAME)
      const still = bend()
      let least = still
      let most = still
      let fastest = 0
      let before = still
      for (let t = 0; t < 3; t += FRAME) {
        pose.apply(hold, FRAME, 0.35 * Math.sin(t * 5))
        const now = bend()
        least = Math.min(least, now)
        most = Math.max(most, now)
        fastest = Math.max(fastest, Math.abs(now - before))
        before = now
      }
      expect(most - still).toBeGreaterThan(0.08)
      expect(still - least).toBeGreaterThan(0.08)
      expect(Math.max(most - still, still - least)).toBeLessThan(0.22)
      expect(fastest).toBeLessThan(0.05)
      for (let t = 0; t < 4; t += FRAME)
        pose.apply(hold, FRAME)
      expect(bend()).toBeCloseTo(still, 2)
    }
  })

  it('gives the bones back as the clip left them, and keeps what a clip wrote since', () => {
    const { vrm, bone } = model()
    const ofClip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.4)
    const later = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.7)
    bone('leftUpperArm').quaternion.copy(ofClip)
    const pose = createHangPose(vrm)
    hang(pose, 'left')
    expect(bone('leftUpperArm').quaternion.angleTo(ofClip)).toBeGreaterThan(0.5)
    bone('head').quaternion.copy(later)
    pose.restore()
    expect(bone('leftUpperArm').quaternion.equals(ofClip)).toBe(true)
    expect(bone('head').quaternion.equals(later)).toBe(true)
  })

  it('leaves soon after she is let go', () => {
    const { vrm, bone } = model()
    const pose = createHangPose(vrm)
    hang(pose, 'right')
    for (let t = 0; t < 0.3; t += FRAME)
      pose.apply({ hangs: false, arm: undefined }, FRAME)
    expect(bone('rightUpperArm').quaternion.equals(new Quaternion())).toBe(true)
  })

  it('knows the arm a box hangs on', () => {
    const { vrm, bone } = model()
    const pose = createHangPose(vrm)
    const box = new Object3D()
    bone('rightLowerArm').add(box)
    expect(pose.armOf(box)).toBe('right')
    expect(pose.armOf(bone('chest'))).toBeUndefined()
  })

  it.each([1, -1] as const)('keeps the hand under the pointer while she stands, on a straight way up past her (%i)', (faces) => {
    for (const side of ['left', 'right'] as const) {
      const { vrm, at, bone } = model(faces)
      const out = (side === 'left' ? 1 : -1) * faces
      const pose = createHangPose(vrm)
      const camera = new PerspectiveCamera(30, 1, 0.1, 50)
      camera.position.set(0, 1, 5 * faces)
      camera.lookAt(0, 1, 0)
      camera.updateMatrixWorld()
      const box = new Object3D()
      bone(`${side}Hand`).add(box)
      const shoulder = at(`${side}UpperArm`)
      const local = new Vector3(0.05 * out, 0, 0)
      const reach = pose.reachOf(side, { box, local })
      expect(reach).toBeCloseTo(0.51, 6)
      for (let height = -0.45; height <= 0.45; height += 0.01) {
        const wanted = new Vector3(shoulder.x + 0.18 * out, shoulder.y + height, 0)
        const { x, y } = wanted.clone().project(camera)
        for (let i = 0; i < 12; i++)
          pose.apply({ hangs: false, arm: side, lead: { box, local, pointer: { x, y }, camera } }, FRAME)
        box.updateWorldMatrix(true, false)
        const seen = local.clone().applyMatrix4(box.matrixWorld).project(camera)
        expect(Math.hypot(seen.x - x, seen.y - y)).toBeLessThan(0.02)
        // The elbow stays on its side of her, and the arm never folds through itself.
        expect((at(`${side}LowerArm`).x - shoulder.x) * out).toBeGreaterThan(-0.02)
        expect(bone(`${side}LowerArm`).quaternion.angleTo(new Quaternion())).toBeLessThan(2.6)
      }
      expect(bone('head').quaternion.equals(new Quaternion())).toBe(true)
      expect(bone('hips').quaternion.equals(new Quaternion())).toBe(true)
    }
  })
})
