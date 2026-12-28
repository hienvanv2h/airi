/**
 * Puts her on the floor in any pose: finds how far the lowest point of her body and clothes is over it.
 *
 * Each humanoid bone keeps the few points of the mesh that are farthest from it, one for each way it may turn to the
 * floor. Hair and skirt hang on bones of their own, so they do not count.
 */
import type { Bone, Camera, Object3D, SkinnedMesh } from 'three'

import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Box3, Matrix4, Plane, Vector3 } from 'three'

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const
/** The bones of each hand with its fingers, which curl: the palm alone says nothing of their tips. */
export const HANDS = {
  left: handParts('left'),
  right: handParts('right'),
}

function handParts(side: 'left' | 'right') {
  return [`${side}Hand`, ...FINGERS.flatMap(finger => ([finger === 'Thumb' ? 'Metacarpal' : 'Intermediate', 'Proximal', 'Distal'] as const).map(part => `${side}${finger}${part}`))] as StageVrmBoneName[]
}

const BONES = [
  'hips',
  'spine',
  'chest',
  'upperChest',
  'head',
  ...(['left', 'right'] as const).flatMap(side => (['UpperLeg', 'LowerLeg', 'Foot', 'Toes', 'UpperArm', 'LowerArm'] as const).map(part => `${side}${part}` as const)),
  ...HANDS.left,
  ...HANDS.right,
] as const satisfies readonly StageVrmBoneName[]

/** A vertex counts for the bone that moves it by at least this part. */
const MOSTLY = 0.5
const BUST = /bust|breast/i
/** The ways a bone is looked at from: 26, along the sides, the edges and the corners of a cube. */
const WAYS = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => new Vector3(x, y, z)))).filter(way => way.lengthSq() > 0).map(way => way.normalize())

/** How finely a turn to the ground is looked for, in radians. */
const TURN_STEP = Math.PI / 180
/** The sole of a foot is this thick, in meters: higher up a shoe does not touch the ground. */
const SOLE = 0.02

export interface PetFloor {
  /**
   * Tilts the ground so that a camera sees all of it on one line, that of her soles as she stands. The floor of the
   * screen is the edge of the taskbar, which cuts off all that shows below it, and what is nearer to a camera shows
   * lower: a hand held out to the viewer by 12 cm. Without a camera the ground is level.
   */
  seenFrom: (camera?: Camera) => void
  /** The ground in the world. */
  readonly plane: Plane
  /** How high the ground is under a point of the world. */
  heightAt: (x: number, z: number) => number
  /** How far her lowest point, or that of some parts of her, is over the ground, in meters of the stage; below 0 is under it. */
  lowest: (parts?: readonly StageVrmBoneName[]) => number
  /**
   * How far some parts have to turn about a joint for the lowest of them to touch the ground, in radians: the smallest
   * such turn, or the one that gets nearest.
   *
   * @param parts - What turns.
   * @param joint - The joint, in the world.
   * @param axis - The axis it turns about, in the world, of length 1.
   * @param most - The farthest it turns to either way.
   */
  turnToGround: (parts: readonly StageVrmBoneName[], joint: Vector3, axis: Vector3, most: number) => number
  /** The middle and the half size of a part, in the space of its bone at rest. */
  sizeOf: (part: StageVrmBoneName) => { middle: Vector3, half: Vector3 } | undefined
}

export function measureFloor(vrm: VRM): PetFloor {
  const names = new Map<Object3D, StageVrmBoneName>()
  for (const name of BONES) {
    const raw = vrm.humanoid?.getRawBoneNode(name)
    if (raw)
      names.set(raw, name)
  }
  // The bones of the bust are no part of the humanoid, but she lies on it.
  const trunkBones = [...names]
  for (const [raw, name] of trunkBones) {
    if (name === 'chest' || name === 'upperChest')
      raw.children.forEach(child => child.traverse(bone => BUST.test(bone.name) && names.set(bone, name)))
  }
  const found = new Map<StageVrmBoneName, { reach: Float64Array, points: Float64Array }>()
  const homes = new Map<StageVrmBoneName, Vector3>()
  const point = new Vector3()
  const bind = new Matrix4()

  vrm.scene.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh || !mesh.visible)
      return
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const bones = mesh.skeleton.bones.map((bone, i) => {
      const name = names.get(bone)
      if (!name)
        return undefined
      const far = found.get(name) ?? { reach: new Float64Array(WAYS.length).fill(-Infinity), points: new Float64Array(WAYS.length * 3) }
      found.set(name, far)
      // The points turn with the humanoid bone, also those of the bust, so they are measured from it.
      const main = mesh.skeleton.bones.indexOf(vrm.humanoid!.getRawBoneNode(name) as Bone)
      const home = new Vector3().setFromMatrixPosition(bind.copy(mesh.skeleton.boneInverses[main < 0 ? i : main]).invert())
      homes.set(name, home)
      return { ...far, home }
    })
    // Meshes can share the vertices of the whole model, so only those drawn here count, once each.
    const { index } = mesh.geometry
    const seen = new Uint8Array(position.count)
    const count = index?.count ?? position.count
    // A model has a hundred thousand vertices and this runs while it loads: the loop makes no objects.
    for (let n = 0; n < count; n++) {
      const i = index ? index.getX(n) : n
      if (seen[i])
        continue
      seen[i] = 1
      let k = 0
      while (k < 4 && skinWeight.getComponent(i, k) < MOSTLY)
        k++
      const bone = k < 4 ? bones[skinIndex.getComponent(i, k)] : undefined
      if (!bone)
        continue
      // At rest the normalized bones have no turn of their own, so the way from the bone in the model is all it takes.
      const { x, y, z } = point.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).sub(bone.home)
      for (let way = 0; way < WAYS.length; way++) {
        const direction = WAYS[way]
        const distance = x * direction.x + y * direction.y + z * direction.z
        if (distance <= bone.reach[way])
          continue
        bone.reach[way] = distance
        bone.points[way * 3] = x
        bone.points[way * 3 + 1] = y
        bone.points[way * 3 + 2] = z
      }
    }
  })
  const bones = [...found].flatMap(([name, { points, reach }]) => {
    const bone = vrm.humanoid?.getNormalizedBoneNode(name)
    return bone && reach[0] > -Infinity ? [{ name, bone, points }] : []
  })

  /** How far before her middle her soles reach at rest, in meters of the model: they show lowest there. */
  function measureSoles() {
    const [left, right] = [homes.get('leftUpperLeg'), homes.get('rightUpperLeg')]
    const front = left && right && left.x < right.x ? -1 : 1
    const soles = bones.filter(({ name }) => /Foot|Toes/.test(name)).flatMap(({ name, points }) =>
      Array.from({ length: points.length / 3 }, (_, i) => new Vector3().fromArray(points, i * 3).add(homes.get(name)!)))
    const lowest = Math.min(...soles.map(({ y }) => y))
    return Math.max(0, ...soles.filter(({ y }) => y < lowest + SOLE).map(({ z }) => z * front))
  }
  const soles = measureSoles()

  const origin = new Vector3()
  const toCamera = new Vector3()
  const plane = new Plane(new Vector3(0, 1, 0))
  let camera: Camera | undefined
  /** The height over the ground is y + slopeX * x + slopeZ * z + level. */
  let slopeX = 0
  let slopeZ = 0
  let level = 0

  function updateGround() {
    vrm.scene.getWorldPosition(origin)
    plane.normal.set(0, 1, 0)
    if (camera) {
      camera.getWorldPosition(toCamera).sub(origin)
      const high = toCamera.y
      const far = toCamera.setY(0).length()
      const before = soles * (vrm.scene.getWorldScale(point).y || 1)
      if (far > before + 0.1 && high > 0) {
        toCamera.divideScalar(far)
        plane.normal.multiplyScalar(far - before).addScaledVector(toCamera, -high).normalize()
        origin.addScaledVector(toCamera, before)
      }
    }
    plane.setFromNormalAndCoplanarPoint(plane.normal, origin)
    slopeX = plane.normal.x / plane.normal.y
    slopeZ = plane.normal.z / plane.normal.y
    level = plane.constant / plane.normal.y
  }
  /** Points of the parts that turn, from the joint: their height, and what a turn makes of it. */
  let turning = new Float64Array(0)

  function turnToGround(parts: readonly StageVrmBoneName[], joint: Vector3, axis: Vector3, most: number) {
    updateGround()
    const turned = bones.filter(({ name }) => parts.includes(name))
    const size = turned.reduce((sum, { points }) => sum + points.length, 0)
    if (!size)
      return 0
    if (turning.length < size)
      turning = new Float64Array(size)
    let count = 0
    for (const { bone, points } of turned) {
      for (let i = 0; i < points.length; i += 3) {
        const { x, y, z } = point.fromArray(points, i).applyMatrix4(bone.matrixWorld).sub(joint)
        const along = (axis.x * slopeX + axis.y + axis.z * slopeZ) * (axis.x * x + axis.y * y + axis.z * z)
        turning[count++] = x * slopeX + y + z * slopeZ - along
        turning[count++] = (axis.y * z - axis.z * y) * slopeX + axis.z * x - axis.x * z + (axis.x * y - axis.y * x) * slopeZ
        turning[count++] = along
      }
    }
    const over = joint.y + joint.x * slopeX + joint.z * slopeZ + level
    const heightAt = (angle: number) => {
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      let low = Infinity
      for (let i = 0; i < count; i += 3)
        low = Math.min(low, turning[i] * cos + turning[i + 1] * sin + turning[i + 2])
      return low + over
    }
    const here = heightAt(0)
    let nearest = { angle: 0, gap: Math.abs(here) }
    let [before, behind] = [here, here]
    for (let step = 1; step <= Math.ceil(most / TURN_STEP); step++) {
      const angle = Math.min(most, step * TURN_STEP)
      const ahead = heightAt(angle)
      const back = heightAt(-angle)
      const crossings = [[ahead, before, 1], [back, behind, -1]].filter(([now, last]) => now * last <= 0)
      if (crossings.length) {
        const [now, last, way] = crossings[0]
        return way * (angle - TURN_STEP * Math.abs(now) / Math.max(1e-9, Math.abs(now) + Math.abs(last)))
      }
      for (const [gap, at] of [[Math.abs(ahead), angle], [Math.abs(back), -angle]]) {
        if (gap < nearest.gap - 1e-5)
          nearest = { angle: at, gap }
      }
      before = ahead
      behind = back
    }
    return nearest.angle
  }

  return {
    seenFrom(from) {
      camera = from
      updateGround()
    },
    plane,
    heightAt: (x, z) => -(x * slopeX + z * slopeZ + level),
    lowest(parts) {
      updateGround()
      let low = Infinity
      for (const { name, bone, points } of bones) {
        if (parts && !parts.includes(name))
          continue
        const { elements: m } = bone.matrixWorld
        // The matrix of the bone and then the height over the ground, in one.
        const [x, y, z, at] = [0, 4, 8, 12].map(i => m[i] * slopeX + m[i + 1] + m[i + 2] * slopeZ)
        for (let i = 0; i < points.length; i += 3)
          low = Math.min(low, x * points[i] + y * points[i + 1] + z * points[i + 2] + at)
      }
      return Number.isFinite(low) ? low + level : 0
    },
    turnToGround,
    sizeOf(part) {
      const found = bones.find(({ name }) => name === part)
      if (!found)
        return undefined
      const box = new Box3().setFromArray([...found.points])
      return { middle: box.getCenter(new Vector3()), half: box.getSize(new Vector3()).multiplyScalar(0.5) }
    },
  }
}
