import type { StageVrm, StageVrmBoneName } from './vrm-types'

import { AnimationMixer, Object3D, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { createWalkGait } from './walk-gait'

/** A humanoid at rest in a T-pose, without a mesh. A VRM 0 model faces the other way, so its left is at -x. */
function model(faces: 1 | -1, without: StageVrmBoneName[] = []) {
  const scene = new Object3D()
  const nodes = new Map<string, Object3D>()
  const add = (name: StageVrmBoneName, parent: StageVrmBoneName | undefined, x: number, y: number, z = 0) => {
    if (without.includes(name))
      return
    const node = new Object3D()
    node.name = `n_${name}`
    node.position.set(x * faces, y, z * faces)
    ;(parent ? nodes.get(parent)! : scene).add(node)
    nodes.set(name, node)
  }
  add('hips', undefined, 0, 0.9)
  add('spine', 'hips', 0, 0.1)
  add('chest', 'spine', 0, 0.12)
  add('neck', 'chest', 0, 0.25)
  add('head', 'neck', 0, 0.1)
  for (const [side, x] of [['left', 1], ['right', -1]] as const) {
    add(`${side}UpperLeg`, 'hips', 0.08 * x, -0.05)
    add(`${side}LowerLeg`, `${side}UpperLeg`, 0, -0.38)
    add(`${side}Foot`, `${side}LowerLeg`, 0, -0.38)
    add(`${side}Toes`, `${side}Foot`, 0, -0.06, 0.1)
    add(`${side}UpperArm`, 'chest', 0.13 * x, 0.18)
    add(`${side}LowerArm`, `${side}UpperArm`, 0.25 * x, 0)
    add(`${side}Hand`, `${side}LowerArm`, 0.22 * x, 0)
    add(`${side}IndexProximal`, `${side}Hand`, 0.08 * x, 0)
  }
  const getNormalizedBoneNode = (name: string) => nodes.get(name) ?? null
  const vrm = { scene, humanoid: { getNormalizedBoneNode, getRawBoneNode: () => null, normalizedRestPose: { hips: { position: [0, 0.9, 0] } } } } as unknown as StageVrm
  // Her arms hang down and a finger is bent.
  const stance = new Map<StageVrmBoneName, Quaternion>([
    ['leftUpperArm', new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -1.25 * faces)],
    ['rightUpperArm', new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 1.25 * faces)],
    ['leftIndexProximal', new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -0.3 * faces)],
  ])
  return { vrm, scene, stance, node: (name: StageVrmBoneName) => nodes.get(name)! }
}

describe('createWalkGait', () => {
  for (const faces of [1, -1] as const) {
    describe(faces === 1 ? 'on a VRM 1 model' : 'on a VRM 0 model', () => {
      const { vrm, scene, stance, node } = model(faces)
      const gait = createWalkGait(vrm, stance)!
      const mixer = new AnimationMixer(scene)
      mixer.clipAction(gait.clip).play()
      /** A point of her at a part of the cycle: `x` to her left, `z` ahead. */
      function at(name: StageVrmBoneName, phase: number) {
        mixer.setTime(phase * gait.clip.duration)
        scene.updateMatrixWorld(true)
        const { x, y, z } = node(name).getWorldPosition(new Vector3())
        return { x: x * faces, y, z: z * faces }
      }

      it('has the foot that carries her go back under her as fast as she walks', () => {
        for (const [foot, half] of [['left', 0], ['right', 0.5]] as const) {
          const [from, to] = [0.14, 0.34].map(phase => at(`${foot}Toes`, phase + half))
          expect((from.z - to.z) / (0.2 * gait.clip.duration)).toBeCloseTo(gait.speed, 1)
          expect(Math.abs(from.y - to.y)).toBeLessThan(0.02)
        }
        expect(gait.speed).toBeGreaterThan(0.4)
        expect(gait.speed).toBeLessThan(0.8)
      })

      it('keeps her feet on the floor and near one line', () => {
        for (let phase = 0; phase < 1; phase += 0.05) {
          const toes = [at('leftToes', phase), at('rightToes', phase)]
          expect(Math.min(...toes.map(({ y }) => y))).toBeGreaterThan(-0.01)
          expect(Math.min(...toes.map(({ y }) => y))).toBeLessThan(0.06)
          for (const { x } of toes)
            expect(Math.abs(x)).toBeLessThan(0.16)
        }
      })

      it('swings each arm with the other leg, and keeps the pose of her fingers', () => {
        expect(at('leftFoot', 0).z).toBeGreaterThan(at('rightFoot', 0).z + 0.2)
        expect(at('leftHand', 0).z).toBeLessThan(at('rightHand', 0).z - 0.05)
        expect(node('leftIndexProximal').quaternion.angleTo(stance.get('leftIndexProximal')!)).toBeLessThan(1e-3)
      })

      it('loops without a jump', () => {
        for (const track of gait.clip.tracks) {
          const size = track.getValueSize()
          const [first, last] = [track.values.slice(0, size), track.values.slice(-size)]
          const dot = first.reduce((sum, value, i) => sum + value * last[i], 0)
          const norm = first.reduce((sum, value) => sum + value * value, 0)
          expect(Math.abs(dot)).toBeCloseTo(norm, 4)
        }
      })
    })
  }

  it('makes one for a model without toes, and none without legs', () => {
    const bare = model(1, ['leftToes', 'rightToes'])
    expect(createWalkGait(bare.vrm, bare.stance)?.speed).toBeGreaterThan(0.4)
    const legless = model(1, ['leftFoot', 'leftToes'])
    expect(createWalkGait(legless.vrm, legless.stance)).toBeUndefined()
  })
})
