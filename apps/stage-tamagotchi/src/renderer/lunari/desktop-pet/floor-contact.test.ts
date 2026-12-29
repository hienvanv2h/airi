import type { Camera } from 'three'

import type { SidePose } from './carry-pose'
import type { StageVrm, StageVrmBoneName } from './vrm-types'

import { Bone, BoxGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, Object3D, PerspectiveCamera, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { carryTurns } from './carry-pose'
import { measureFloor } from './floor'
import { createFloorContact } from './floor-contact'
import { measureSeat } from './seat-measure'

type Place = [parent: StageVrmBoneName | undefined, at: [number, number, number], size: [number, number, number], middle: [number, number, number]]

/** Bones of a girl of 1.5 m with a box for each part: where it hangs on the one before, how large it is, and its middle. */
const PLACES: Partial<Record<StageVrmBoneName, Place>> = {
  hips: [undefined, [0, 0.9, 0], [0.3, 0.2, 0.2], [0, 0, 0]],
  spine: ['hips', [0, 0.08, 0], [0.2, 0.1, 0.16], [0, 0.05, 0]],
  chest: ['spine', [0, 0.12, 0], [0.24, 0.24, 0.24], [0, 0.1, 0.02]],
  neck: ['chest', [0, 0.25, 0], [0.06, 0.08, 0.06], [0, 0.04, 0]],
  head: ['neck', [0, 0.1, 0], [0.2, 0.24, 0.22], [0, 0.1, 0.02]],
}
for (const [side, x] of [['left', 1], ['right', -1]] as const) {
  Object.assign(PLACES, {
    [`${side}UpperLeg`]: ['hips', [0.08 * x, -0.05, 0], [0.13, 0.4, 0.14], [0, -0.19, 0]],
    [`${side}LowerLeg`]: [`${side}UpperLeg`, [0, -0.38, 0], [0.09, 0.4, 0.1], [0, -0.19, 0]],
    [`${side}Foot`]: [`${side}LowerLeg`, [0, -0.4, 0], [0.08, 0.07, 0.2], [0, -0.035, 0.05]],
    [`${side}UpperArm`]: ['chest', [0.13 * x, 0.18, 0], [0.29, 0.07, 0.07], [0.145 * x, 0, 0]],
    [`${side}LowerArm`]: [`${side}UpperArm`, [0.29 * x, 0, 0], [0.26, 0.06, 0.06], [0.13 * x, 0, 0]],
    [`${side}Hand`]: [`${side}LowerArm`, [0.26 * x, 0, 0], [0.14, 0.03, 0.07], [0.07 * x, 0, 0]],
  } satisfies Partial<Record<StageVrmBoneName, Place>>)
}

function girl() {
  const scene = new Group()
  const nodes = new Map<string, Object3D>()
  const raws = new Map<string, Bone>()
  for (const [name, [parent, at]] of Object.entries(PLACES)) {
    const node = new Object3D()
    const raw = new Bone()
    node.position.set(...at)
    raw.position.set(...at)
    ;(parent ? nodes.get(parent)! : scene).add(node)
    ;(parent ? raws.get(parent)! : scene).add(raw)
    nodes.set(name, node)
    raws.set(name, raw)
  }
  scene.updateMatrixWorld(true)
  for (const [name, [, , size, middle]] of Object.entries(PLACES)) {
    const home = raws.get(name)!.getWorldPosition(new Vector3())
    const geometry = new BoxGeometry(...size).translate(home.x + middle[0], home.y + middle[1], home.z + middle[2])
    const count = geometry.attributes.position.count
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(count * 4), 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(new Float32Array(count * 4).map((_, i) => i % 4 ? 0 : 1), 4))
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
    scene.add(mesh)
    mesh.bind(new Skeleton([raws.get(name)!]))
  }
  const node = (name: StageVrmBoneName) => nodes.get(name)
  const vrm = { scene, humanoid: { getRawBoneNode: (name: string) => raws.get(name) ?? null, getNormalizedBoneNode: (name: string) => nodes.get(name) ?? null } } as unknown as StageVrm
  const floor = measureFloor(vrm)
  const contact = createFloorContact(vrm, floor)

  /** Poses her, her whole body leaning, and lays her down until she is at rest. */
  function lay(pose: SidePose, lean = 0, camera?: Camera, frames = 30) {
    for (let i = 0; i < frames; i++) {
      contact.restore()
      for (const [name, { turn }] of carryTurns(pose, node, 1))
        node(name)?.quaternion.copy(turn)
      node('hips')!.position.set(0, 0.9, 0)
      node('hips')!.rotateX(lean)
      scene.updateMatrixWorld(true)
      contact.apply({ from: pose, to: pose, way: 0 }, 1, 1 / 60, camera)
    }
  }
  return { contact, floor, lay, node, vrm }
}

const LEGS = ['leftUpperLeg', 'rightUpperLeg', 'leftFoot', 'rightFoot'] as const
const ALL = ['hips', 'chest', 'head', ...LEGS, 'leftLowerLeg', 'rightLowerLeg'] as const

describe('createFloorContact', () => {
  it('lays her flat: back or chest, head, thighs and feet are all on the floor', () => {
    const { floor, lay } = girl()
    for (const [pose, lean] of [['prone', Math.PI / 2], ['supine', -Math.PI / 2]] as const) {
      lay(pose, lean)
      expect(floor.lowest(ALL)).toBeGreaterThan(-0.002)
      for (const part of ['hips', 'chest', 'head', 'leftFoot', 'rightFoot'] as const)
        expect(floor.lowest([part]), `${pose} ${part}`).toBeLessThan(0.02)
    }
  })

  it('shows nothing of her below the line of her soles, which the taskbar would cover', () => {
    const { floor, lay, node } = girl()
    const camera = new PerspectiveCamera(30, 1, 0.1, 20)
    camera.position.set(0, 1, 3.7)
    camera.lookAt(0, 1, 0)
    camera.updateMatrixWorld(true)
    // The feet reach 15 cm before her at rest.
    const line = new Vector3(0, 0, 0.15).project(camera).y
    for (const [pose, lean] of [['prone', Math.PI / 2], ['braces', 0], ['holdsHead', 0]] as const) {
      lay(pose, lean, camera)
      const shown = [...ALL, 'leftHand', 'rightHand'].flatMap((name) => {
        const { middle, half } = floor.sizeOf(name as StageVrmBoneName)!
        return [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z =>
          node(name as StageVrmBoneName)!.localToWorld(new Vector3(x, y, z).multiply(half).add(middle)).project(camera).y)))
      })
      expect(Math.min(...shown), pose).toBeGreaterThan(line - 0.015)
      expect(Math.min(...shown), pose).toBeLessThan(line + 0.01)
    }
  })

  it('has her on her knees and hands, or her hands on her head', () => {
    const { floor, lay, node } = girl()
    lay('braces')
    expect(floor.lowest(ALL)).toBeCloseTo(0, 2)
    for (const part of ['leftUpperLeg', 'rightUpperLeg', 'leftFoot', 'rightFoot'] as const)
      expect(floor.lowest([part]), part).toBeLessThan(0.06)
    expect(floor.lowest(['leftHand'])).toBeLessThan(0.05)
    expect(floor.lowest(['rightHand'])).toBeLessThan(0.05)

    lay('holdsHead')
    const head = node('head')!.localToWorld(new Vector3(0, 0.1, 0))
    for (const side of ['left', 'right'] as const)
      expect(node(`${side}Hand`)!.localToWorld(new Vector3(side === 'left' ? 0.06 : -0.06, 0, 0)).distanceTo(head)).toBeLessThan(0.22)
  })

  it('sits with her knees together and her hands on her lap, which come down after her skirt', () => {
    const { floor, lay, node } = girl()
    const at = (name: StageVrmBoneName) => node(name)!.getWorldPosition(new Vector3())
    const overThigh = (side: 'left' | 'right') => at(`${side}Hand`).y - at(`${side}LowerLeg`).y
    lay('perched', 0, undefined, 20)
    const waiting = overThigh('left')
    lay('perched', 0, undefined, 60)
    expect(waiting).toBeGreaterThan(overThigh('left') + 0.05)
    for (const side of ['left', 'right'] as const) {
      expect(overThigh(side)).toBeGreaterThan(0.04)
      expect(overThigh(side)).toBeLessThan(0.2)
      // Before her, between her hips and her knees.
      expect(at(`${side}Hand`).z).toBeGreaterThan(at('hips').z + 0.05)
      expect(at(`${side}Hand`).z).toBeLessThan(at(`${side}LowerLeg`).z)
    }
    expect(at('leftLowerLeg').distanceTo(at('rightLowerLeg'))).toBeLessThan(0.12)
    // Her shoes are the lowest of her, so the window holds all of her legs.
    expect(floor.lowest(['leftFoot', 'rightFoot'])).toBeCloseTo(0, 2)
    expect(floor.lowest(['hips'])).toBeGreaterThan(0.3)
  })

  it('measures how high she sits, and leaves her as she was', () => {
    const { contact, lay, node, vrm } = girl()
    const before = Object.keys(PLACES).map(name => node(name as StageVrmBoneName)!.quaternion.clone())
    const seat = measureSeat(vrm, contact)!
    expect(Object.keys(PLACES).every((name, i) => node(name as StageVrmBoneName)!.quaternion.angleTo(before[i]) < 1e-6)).toBe(true)
    lay('perched')
    const hips = node('hips')!.getWorldPosition(new Vector3()).y
    expect(seat.lowered).toBeCloseTo(0.9 - hips, 2)
    expect(hips - seat.height).toBeCloseTo(0.081, 2)
  })

  it('keeps the length of her arms, and gives the pose back', () => {
    const { contact, lay, node } = girl()
    lay('sore')
    const [upper, lower, hand] = (['leftUpperArm', 'leftLowerArm', 'leftHand'] as const).map(name => node(name)!.getWorldPosition(new Vector3()))
    expect(upper.distanceTo(lower)).toBeCloseTo(0.29)
    expect(lower.distanceTo(hand)).toBeCloseTo(0.26)
    contact.restore()
    const turns = carryTurns('sore', node, 1)
    for (const name of ['leftUpperArm', 'rightLowerArm', 'leftLowerLeg'] as const)
      expect(node(name)!.quaternion.angleTo(turns.get(name)!.turn)).toBeLessThan(1e-6)
  })
})
