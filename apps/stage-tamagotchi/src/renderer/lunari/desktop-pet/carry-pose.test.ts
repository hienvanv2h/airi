import type { StageVrmBoneName } from './vrm-types'

import { BoxGeometry, Mesh, Object3D, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { carryPoint, carryTurns, carryZoneOf, turnsBackBy } from './carry-pose'
import { createHairFall } from './hair-fall'

const FRAME = 1 / 60

/** A humanoid at rest in a T-pose. A VRM 0 model faces the other way, so its left is at -x. */
function model(faces: 1 | -1 = 1, without: StageVrmBoneName[] = []) {
  const bones = new Map<string, Object3D>()
  const add = (name: StageVrmBoneName, parents: StageVrmBoneName[], x: number, y: number) => {
    const bone = new Object3D()
    bone.position.set(x * faces, y, 0)
    if (without.includes(name))
      return
    bones.get(parents.find(parent => bones.has(parent)) ?? '')?.add(bone)
    bones.set(name, bone)
  }
  add('hips', [], 0, 0.9)
  add('spine', ['hips'], 0, 0.1)
  add('chest', ['spine'], 0, 0.12)
  add('upperChest', ['chest'], 0, 0.1)
  add('neck', ['upperChest', 'chest', 'spine'], 0, 0.12)
  add('head', ['neck', 'upperChest'], 0, 0.08)
  for (const [side, x] of [['left', 1], ['right', -1]] as const) {
    add(`${side}Shoulder`, ['upperChest', 'chest', 'spine'], 0.03 * x, 0.1)
    add(`${side}UpperArm`, [`${side}Shoulder`, 'upperChest', 'chest'], 0.1 * x, 0)
    add(`${side}LowerArm`, [`${side}UpperArm`], 0.24 * x, 0)
    add(`${side}Hand`, [`${side}LowerArm`], 0.22 * x, 0)
    add(`${side}UpperLeg`, ['hips'], 0.08 * x, -0.05)
    add(`${side}LowerLeg`, [`${side}UpperLeg`], 0, -0.38)
    add(`${side}Foot`, [`${side}LowerLeg`], 0, -0.38)
  }
  const pose = (zone: 'body' | 'hips') => {
    for (const [name, { turn }] of carryTurns(zone, name => bones.get(name), faces))
      bones.get(name)!.quaternion.copy(turn)
  }
  /** Where a bone is: x to her left, y up, z to her front. */
  const at = (name: StageVrmBoneName) => bones.get(name)!.getWorldPosition(new Vector3()).multiply(new Vector3(faces, 1, faces))
  return { pose, at }
}

describe('carryTurns', () => {
  const variants: [1 | -1, StageVrmBoneName[]][] = [[1, []], [-1, []], [1, ['upperChest']], [1, ['leftShoulder', 'rightShoulder', 'neck']]]

  it.each(variants)('leans her a little forward by the body, with her limbs hanging down (%i, without %j)', (faces, without) => {
    const { pose, at } = model(faces, without)
    pose('body')
    const trunk = at('head').sub(at('hips'))
    const lean = Math.atan2(trunk.z, trunk.y) * 180 / Math.PI
    expect(lean).toBeGreaterThan(15)
    expect(lean).toBeLessThan(45)
    expect(at('leftFoot').y).toBeLessThan(at('hips').y - 0.6)
  })

  it.each(variants)('folds her over by the hips: the head no higher than the hips, before them (%i, without %j)', (faces, without) => {
    const { pose, at } = model(faces, without)
    pose('hips')
    expect(at('head').z).toBeGreaterThan(at('hips').z + 0.3)
    expect(at('head').y).toBeLessThan(at('hips').y + 0.15)
    expect(at('leftFoot').y).toBeLessThan(at('hips').y - 0.6)
  })

  it.each(variants)('hangs the arms straight down however far she is bent (%i, without %j)', (faces, without) => {
    for (const zone of ['body', 'hips'] as const) {
      const { pose, at } = model(faces, without)
      pose(zone)
      for (const side of ['left', 'right'] as const) {
        const upper = at(`${side}LowerArm`).sub(at(`${side}UpperArm`))
        expect(upper.angleTo(new Vector3(0, -1, 0))).toBeLessThan(20 * Math.PI / 180)
        expect(at(`${side}Hand`).y).toBeLessThan(at(`${side}LowerArm`).y - 0.15)
      }
    }
  })
})

describe('carryPoint', () => {
  it.each([1, -1] as const)('moves the hold to her back, and up to the waist for the hips (%i)', (faces) => {
    const box = new Mesh(new BoxGeometry(0.28, 0.2, 0.2))
    const local = new Vector3(0.05, 0.04, 0.1 * faces)
    const body = carryPoint('body', { zone: 'body', box, local }, faces)
    expect(body.z * faces).toBeLessThan(0)
    expect(body.y).toBeCloseTo(0.04, 9)
    const hips = carryPoint('hips', { zone: 'hips', box, local }, faces)
    expect(hips.z * faces).toBeLessThan(0)
    expect(hips.y).toBeGreaterThan(0.05)
  })

  it('is for the body and the hips only', () => {
    expect((['hand', 'body', 'head', 'hips'] as const).map(carryZoneOf)).toEqual([undefined, 'body', undefined, 'hips'])
  })
})

describe('createHairFall', () => {
  /** A strand of so many meters on her head, and a skirt that is none of its business. */
  function hair(length: number) {
    const head = new Object3D()
    const chest = new Object3D()
    const strand = new Object3D()
    const tip = new Object3D()
    tip.position.y = -length
    head.add(strand.add(tip))
    const own = [{ colliders: [] }]
    const joint = (bone: Object3D) => ({ bone, child: bone.children[0] ?? null, colliderGroups: own, reset: () => bone.quaternion.identity(), settings: { gravityPower: 0, gravityDir: new Vector3(0, -1, 0), stiffness: 0.4 } })
    const joints = [joint(strand), joint(new Object3D())]
    const humanoid = { getRawBoneNode: () => head, getNormalizedBoneNode: (name: string) => name === 'chest' ? chest : null, normalizedRestPose: {} }
    const fall = createHairFall({ humanoid, springBoneManager: { joints: new Set(joints) } } as never)
    const run = (hold: { bent: number, held: boolean }, seconds: number) => {
      for (let t = 0; t < seconds; t += FRAME)
        fall.update(hold, FRAME)
    }
    return { run, own, chest, strand: joints[0], skirt: joints[1] }
  }

  const CARRIED = { bent: 1, held: true }
  const FREE = { bent: 0, held: false }

  it('gives gravity to what grows on her head, and takes it back', () => {
    const { run, strand, skirt } = hair(0.4)
    run(CARRIED, 1)
    expect(strand.settings.gravityPower).toBeGreaterThan(0.4)
    expect(skirt.settings.gravityPower).toBe(0)
    run(FREE, 1)
    expect(strand.settings.gravityPower).toBe(0)
  })

  it('does so in any pose that bends her over, but not while she swings by an arm', () => {
    const { run, chest, strand } = hair(0.4)
    chest.rotation.x = 0.1
    run(FREE, 1)
    expect(strand.settings.gravityPower).toBe(0)
    chest.rotation.x = 1
    run({ bent: 0, held: true }, 1)
    expect(strand.settings.gravityPower).toBe(0)
    run(FREE, 1)
    expect(strand.settings.gravityPower).toBeGreaterThan(0.4)
    chest.rotation.x = -1.5
    run(FREE, 1)
    expect(strand.settings.gravityPower).toBeGreaterThan(0.4)
  })

  it('leaves the fringe nearly as it is, so her face shows', () => {
    const { run, strand } = hair(0.15)
    run(CARRIED, 1)
    expect(strand.settings.gravityPower).toBeLessThan(0.1)
  })

  it('lets a strand that cannot get back collide with nothing until it is where its springs pull it', () => {
    const { run, own, strand, skirt } = hair(0.4)
    run(CARRIED, 1)
    strand.bone.rotation.x = 2
    // However long it takes.
    run(FREE, 5)
    expect(strand.colliderGroups).toEqual([])
    expect(skirt.colliderGroups).toBe(own)
    strand.bone.rotation.x = 0.1
    run(FREE, FRAME)
    expect(strand.colliderGroups).toBe(own)
  })

  it('lets a strand go that the colliders of the model caught in a hold, but not one that always lay so', () => {
    const { run, own, strand } = hair(0.4)
    const held = { bent: 0, held: true }
    strand.bone.rotation.x = 1.5
    run(FREE, 3)
    run(held, 1)
    run(FREE, 8)
    expect(strand.colliderGroups).toBe(own)
    strand.bone.rotation.x = 0
    run(held, 1)
    strand.bone.rotation.x = 1.5
    run(FREE, 0.5)
    expect(strand.colliderGroups).toBe(own)
    run(FREE, 1)
    expect(strand.colliderGroups).toEqual([])
  })
})

describe('turnsBackBy', () => {
  it('follows the setting', () => {
    const zones = ['body', 'hips'] as const
    expect(zones.map(zone => turnsBackBy(zone, 'never'))).toEqual([false, false])
    expect(zones.map(zone => turnsBackBy(zone, 'body'))).toEqual([true, false])
    expect(zones.map(zone => turnsBackBy(zone, 'both'))).toEqual([true, true])
  })
})
