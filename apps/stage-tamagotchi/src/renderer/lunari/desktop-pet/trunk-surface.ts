/**
 * The surface of her head, chest and hips as she is dressed, for an arm that is led across them to stay outside.
 *
 * It is measured once on the model as it is sewn: how far the body reaches from an upright axis, by height and by
 * angle. Each part then moves with its bone. Hair is left out, since a hand goes through loose strands.
 */
import type { Object3D, SkinnedMesh } from 'three'

import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Box3, Matrix4, Vector3 } from 'three'

import { materialName } from './skirt-cloth/rig'
import { RadiusTable } from './skirt-cloth/surface'

/** The height of a row of a table, in meters of the model. */
const ROW = 0.02
/** Fewer vertices than this are no surface to go by. */
const MIN_VERTICES = 60

/** The parts, each with the bones it is measured on; the first of them that the model has carries it. */
const PARTS: readonly (readonly StageVrmBoneName[])[] = [
  ['head', 'neck'],
  ['upperChest', 'chest'],
  ['spine'],
  ['hips'],
]
/** How far from upright an arm hangs at her side, in radians. */
const HANG_OUT = 0.17

interface Part {
  bone: Object3D
  /** The skirt lies on the hips, and has a collision of its own. */
  hips: boolean
  /** The head and the neck. */
  head: boolean
  /** The axis, in the space of the bone. */
  x: number
  z: number
  bottom: number
  table: RadiusTable
  /** From the world into the space of the bone, as of the last `update`. */
  inverse: Matrix4
}

/** Where a bone is at rest, in the space of the model. */
function restPosition(bone: Object3D, hips: Object3D, hipsAt: Vector3) {
  const at = new Vector3()
  for (let node: Object3D | null = bone; node && node !== hips; node = node.parent)
    at.add(node.position)
  return at.add(hipsAt)
}

export class TrunkSurface {
  private readonly point = new Vector3()
  private readonly probe = new Vector3()

  constructor(private readonly parts: readonly Part[]) {}

  /** The same surface from the hips to the neck, for the hair, which grows out of the head. */
  withoutHead() {
    return new TrunkSurface(this.parts.filter(part => !part.head))
  }

  /** Follows the pose of the frame. */
  update() {
    for (const part of this.parts) {
      part.bone.updateWorldMatrix(true, false)
      part.inverse.copy(part.bone.matrixWorld).invert()
    }
  }

  /** How far a point of the world is from her, in meters of the model; negative inside. */
  gap(world: Vector3, withHips = true) {
    let nearest = Infinity
    for (const { hips, x, z, bottom, table, inverse } of this.parts) {
      if (hips && !withHips)
        continue
      const point = this.point.copy(world).applyMatrix4(inverse)
      const across = point.x - x
      const deep = point.z - z
      const height = Math.min(bottom + (table.heights - 1) * ROW, Math.max(bottom, point.y))
      const past = Math.abs(point.y - height)
      const distance = Math.hypot(across, deep)
      if (Math.max(past, distance - table.max) >= nearest)
        continue
      const beside = distance - table.at((height - bottom) / ROW, deep, across)
      // Over the top and under the bottom of a part there is room: a lower arm folded under the chest is not inside it.
      nearest = Math.min(nearest, past === 0 ? beside : beside > 0 ? Math.hypot(beside, past) : past)
    }
    return nearest
  }

  /** The way out of her at a point of the world, into `out`. */
  outward(world: Vector3, out: Vector3, withHips = true) {
    const probe = this.probe
    const slope = (x: number, y: number, z: number) =>
      this.gap(probe.copy(world).addScaledVector(out.set(x, y, z), 0.008), withHips) - this.gap(probe.copy(world).addScaledVector(out, -0.008), withHips)
    const x = slope(1, 0, 0)
    const y = slope(0, 1, 0)
    const z = slope(0, 0, 1)
    out.set(x, y, z)
    return out.lengthSq() > 1e-12 ? out.normalize() : out.set(0, 0, 0)
  }
}

/** An arm as she is dressed: how thick it is, by the way down the upper arm and then the lower arm, from 0 to 1. */
export interface ArmShape {
  upper: readonly number[]
  lower: readonly number[]
}

/** Read between the entries of a list, `way` from 0 to 1. */
export function thickness(list: readonly number[], way: number) {
  const at = Math.min(1, Math.max(0, way)) * (list.length - 1)
  const low = Math.min(list.length - 2, Math.floor(at))
  return list[low] + (list[low + 1] - list[low]) * (at - low)
}

const ARM_BINS = 6
const PLAIN_ARM: ArmShape = { upper: Array.from<number>({ length: ARM_BINS }).fill(0.04), lower: Array.from<number>({ length: ARM_BINS }).fill(0.035) }

/** Measures the sleeves, or the bare arm, of one side at rest. */
export function measureArm(vrm: VRM, side: 'left' | 'right'): ArmShape {
  const raw = (name: 'UpperArm' | 'LowerArm' | 'Hand') => vrm.humanoid?.getRawBoneNode?.(`${side}${name}`) ?? undefined
  const joints = [raw('UpperArm'), raw('LowerArm'), raw('Hand')]
  if (!vrm.scene || joints.some(joint => !joint))
    return PLAIN_ARM
  const found: number[][][] = [0, 1].map(() => Array.from({ length: ARM_BINS }, () => []))
  const point = new Vector3()
  const ends = [new Vector3(), new Vector3()]
  const inverse = new Matrix4()
  vrm.scene.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh)
      return
    const at = joints.map(joint => mesh.skeleton.bones.findIndex(bone => bone === joint))
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const drawn = mesh.geometry.index ? new Set(mesh.geometry.index.array) : undefined
    for (const [segment, bins] of found.entries()) {
      if (at[segment] < 0 || at[segment + 1] < 0)
        continue
      for (const end of [0, 1])
        ends[end].setFromMatrixPosition(inverse.copy(mesh.skeleton.boneInverses[at[segment + end]]).invert())
      const along = ends[1].sub(ends[0])
      const length = along.length()
      along.divideScalar(length)
      for (let i = 0; i < position.count; i++) {
        if (drawn && !drawn.has(i))
          continue
        let weight = 0
        for (let k = 0; k < 4; k++) {
          if (skinIndex.getComponent(i, k) === at[segment])
            weight += skinWeight.getComponent(i, k)
        }
        if (weight < 0.5)
          continue
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).sub(ends[0])
        const way = point.dot(along)
        if (way >= 0 && way <= length)
          bins[Math.round(way / length * (ARM_BINS - 1))].push(Math.sqrt(Math.max(0, point.lengthSq() - way * way)))
      }
    }
  })
  const [upper, lower] = found.map((bins, segment) => bins.map((radii, bin) => {
    if (radii.length < 6)
      return (segment ? PLAIN_ARM.lower : PLAIN_ARM.upper)[bin]
    radii.sort((a, b) => a - b)
    return Math.min(0.065, Math.max(0.015, radii[Math.floor(radii.length * 0.75)]))
  }))
  return { upper, lower }
}

/**
 * Takes the room of an arm that hangs at her side out of a table. Loose clothes reach farther out there than the arm
 * does, and give way to it; without this her arms would stand off from her in every pose.
 */
function makeRoomForArms(vrm: VRM, table: RadiusTable, axis: Vector3, bottom: number, hips: Object3D, hipsAt: Vector3) {
  for (const side of ['left', 'right'] as const) {
    const [upper, lower] = [vrm.humanoid.getNormalizedBoneNode(`${side}UpperArm`), vrm.humanoid.getNormalizedBoneNode(`${side}LowerArm`)]
    const hand = vrm.humanoid.getNormalizedBoneNode(`${side}Hand`)
    if (!upper || !lower || !hand)
      continue
    const shape = measureArm(vrm, side)
    const shoulder = restPosition(upper, hips, hipsAt)
    const first = lower.position.length()
    const second = hand.position.length()
    for (let row = 0; row < table.heights; row++) {
      const way = (shoulder.y - axis.y - bottom - row * ROW) / Math.cos(HANG_OUT)
      if (way < first * 0.3 || way > first + second + 0.16)
        continue
      const radius = way < first ? thickness(shape.upper, way / first) : thickness(shape.lower, (way - first) / second)
      const x = shoulder.x + Math.sign(shoulder.x) * Math.sin(HANG_OUT) * way - axis.x
      const z = shoulder.z - axis.z
      const angles = table.values.length / table.heights
      for (let a = 0; a < angles; a++) {
        const angle = a / angles * 2 * Math.PI - Math.PI
        const near = x * Math.cos(angle) + z * Math.sin(angle)
        const inside = radius * radius - (x * x + z * z - near * near)
        if (near > 0 && inside > 0)
          table.values[row * angles + a] = Math.min(table.values[row * angles + a], Math.max(0, near - Math.sqrt(inside)))
      }
    }
  }
}

const measured = new WeakMap<VRM, TrunkSurface | undefined>()

/** The surface of a model, measured the first time it is asked for. */
export function trunkOf(vrm: VRM): TrunkSurface | undefined {
  if (!measured.has(vrm))
    measured.set(vrm, measureTrunk(vrm))
  return measured.get(vrm)
}

/** Measures a model, or returns nothing for one without a mesh on these bones. */
export function measureTrunk(vrm: VRM): TrunkSurface | undefined {
  const { humanoid, scene } = vrm
  const hips = humanoid?.getNormalizedBoneNode('hips')
  const hipsRest = humanoid?.normalizedRestPose?.hips?.position
  if (!scene || !hips || !hipsRest)
    return undefined
  const hipsAt = new Vector3(hipsRest[0], hipsRest[1], hipsRest[2])

  // Which part a bone of the mesh belongs to, by the human bone above it. A strand of hair belongs to none.
  const human = new Map<Object3D, StageVrmBoneName>()
  for (const [name, bone] of Object.entries(humanoid.humanBones)) {
    if (bone?.node)
      human.set(bone.node, name as StageVrmBoneName)
  }
  const strands = new Set([...(vrm.springBoneManager?.joints ?? [])].map(joint => joint.bone))
  const partOf = new Map<Object3D, number>()
  const findPart = (bone: Object3D) => {
    let swings = false
    let at: Object3D | null = bone
    while (at && !human.has(at)) {
      swings ||= strands.has(at)
      at = at.parent
    }
    const name = at && human.get(at)
    const part = name ? PARTS.findIndex(names => names.includes(name)) : -1
    return swings && part === 0 ? -1 : part
  }

  const points: Vector3[][] = PARTS.map(() => [])
  /** The skin of her head and neck, without bows, glasses and the like. */
  const face: Vector3[] = []
  const share = PARTS.map(() => 0)
  scene.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh)
      return
    // A hand on her cheek goes through the locks beside it, also those that no spring moves.
    if (/hair/i.test(materialName(mesh)))
      return
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    // Meshes may share one buffer, each drawing its own part of it.
    const drawn = mesh.geometry.index ? new Set(mesh.geometry.index.array) : undefined
    for (let i = 0; i < position.count; i++) {
      if (drawn && !drawn.has(i))
        continue
      share.fill(0)
      for (let k = 0; k < 4; k++) {
        const weight = skinWeight.getComponent(i, k)
        const bone = weight > 0 ? mesh.skeleton.bones[skinIndex.getComponent(i, k)] : undefined
        if (!bone)
          continue
        let part = partOf.get(bone)
        if (part === undefined)
          partOf.set(bone, part = findPart(bone))
        if (part >= 0)
          share[part] += weight
      }
      const part = share.indexOf(Math.max(...share))
      if (share.reduce((sum, weight) => sum + weight, 0) > 0.5) {
        const point = new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix)
        points[part].push(point)
        if (part === 0 && /skin/i.test(materialName(mesh)))
          face.push(point.clone())
      }
    }
  })

  const parts: Part[] = []
  PARTS.forEach((names, index) => {
    const bone = names.map(name => humanoid.getNormalizedBoneNode(name)).find(node => !!node)
    const list = index === 0 && face.length >= MIN_VERTICES ? face : points[index]
    if (!bone || list.length < MIN_VERTICES)
      return
    const origin = restPosition(bone, hips, hipsAt)
    let bottom = Infinity
    let top = -Infinity
    const middle = new Vector3()
    for (const point of list) {
      point.sub(origin)
      bottom = Math.min(bottom, point.y)
      top = Math.max(top, point.y)
      middle.add(point)
    }
    middle.divideScalar(list.length)
    // More vertices lie on one side of a head than on the other, and most of them on the face.
    if (index === 0)
      new Box3().setFromPoints(list).getCenter(middle)
    const table = new RadiusTable(Math.max(2, Math.ceil((top - bottom) / ROW) + 1))
    for (const point of list)
      table.add(Math.round((point.y - bottom) / ROW), point.z - middle.z, point.x - middle.x)
    table.close(6, 2)
    if (index > 0)
      makeRoomForArms(vrm, table, middle.clone().add(origin), bottom, hips, hipsAt)
    parts.push({ bone, hips: names.includes('hips'), head: index === 0, x: middle.x, z: middle.z, bottom, table, inverse: new Matrix4() })
  })
  return parts.length > 0 ? new TrunkSurface(parts) : undefined
}
