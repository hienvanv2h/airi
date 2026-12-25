/**
 * What a skirt is made of, read from the model as it loads: the chains of bones round the hips, the points of the
 * cloth between them that collide, and the balls along the arms. Everything is measured in the space of the hips.
 */
import type { Object3D, SkinnedMesh } from 'three'

import type { StageVrm, StageVrmBoneName } from '../vrm-types'

import { Matrix4, Quaternion, Vector3 } from 'three'

type SpringBoneManager = NonNullable<StageVrm['springBoneManager']>
export type SpringJoint = SpringBoneManager extends { joints: Set<infer J> } ? J : never
type Collider = SpringJoint['colliderGroups'][number]['colliders'][number]

/** Fewer chains than this are ribbons or a tail, not a skirt that closes round the body. */
const MIN_CHAINS = 8
/** Where the cloth collides between two chains and down one segment, as shares of the way. */
const ACROSS = [0, 1 / 3, 2 / 3]
const DOWN = [0, 0.5]

export interface Segment {
  bone: Object3D
  /** The stiff piece sewn under the belt: only contacts move it. */
  sewn: boolean
  /** The rotation of the bone at rest, and the direction to its child in its own space. */
  rotation: Quaternion
  axis: Vector3
  length: number
  stiffness: number
  drag: number
  gravity: number
}

export interface Chain {
  /** The rotation of the parent of the first bone, in the space of the hips. */
  root: Quaternion
  segments: Segment[]
}

/** Points of the cloth: each hangs on the four nodes of its quad. */
export interface Samples {
  count: number
  /** Four offsets into a sheet for each sample, the weight of each, and how far each moves when the sample is pushed. */
  nodes: Int32Array
  weights: Float64Array
  shares: Float64Array
  /** The offset of the sample's quad in the normals. */
  quads: Int32Array
  /** How far the inner and outer face of the real cloth lie from the bones, along the normal. */
  inner: Float64Array
  outer: Float64Array
}

/** A ball on an arm: between two bones, or on a collider of the sleeve. */
export interface ArmBall {
  side: 'left' | 'right'
  from: Object3D
  to?: Object3D
  share: number
  offset?: Vector3
  radius: number
}

export interface BodyBall {
  radius: number
  center: Vector3
}

export interface SkirtRig {
  hips: Object3D
  joints: SpringJoint[]
  chains: Chain[]
  /** Nodes down one chain. */
  rows: number
  /** The sewn shape: x, y, z of each node, chain by chain. */
  rest: Float64Array
  /** From each node to its neighbour in the next chain, at rest. */
  widths: Float64Array
  samples: Samples
  arms: ArmBall[]
  /** The model's own colliders on the hips. */
  balls: BodyBall[]
  meshes: SkinnedMesh[]
  skirtBones: Set<Object3D>
  /** The humanoid bone a node hangs on. */
  humanAbove: (node: Object3D | null) => Object3D | null
  toHips: (world: Vector3) => Vector3
}

interface Shape { offset: Vector3, radius: number, tail?: Vector3 }

/** The shape of a sphere or capsule collider; three-vrm types only the base class, planes have no radius. */
function roundShape(collider: Collider): Shape | undefined {
  const offset: unknown = Reflect.get(collider.shape, 'offset')
  const radius: unknown = Reflect.get(collider.shape, 'radius')
  const tail: unknown = Reflect.get(collider.shape, 'tail')
  if (!(offset instanceof Vector3) || typeof radius !== 'number')
    return undefined
  return { offset, radius, tail: tail instanceof Vector3 ? tail : undefined }
}

const other = new Vector3()

/** Where the ball of an arm is now, in the space of the hips. */
export function ballCenter({ from, to, share, offset }: ArmBall, toHips: Matrix4, out: Vector3) {
  if (offset)
    out.copy(offset).applyMatrix4(from.matrixWorld)
  else
    out.setFromMatrixPosition(from.matrixWorld)
  if (to)
    out.lerp(other.setFromMatrixPosition(to.matrixWorld), share)
  return out.applyMatrix4(toHips)
}

/** Brings the world matrices of some nodes up to date, parents first; the rest of the model can wait for the renderer. */
export function poseReader(nodes: (Object3D | null | undefined)[]) {
  const read: Object3D[] = []
  const listed = new Set<Object3D>()
  const list = (node?: Object3D | null) => {
    if (!node || listed.has(node))
      return
    listed.add(node)
    list(node.parent)
    read.push(node)
  }
  nodes.forEach(list)
  return () => {
    for (const node of read) {
      if (node.matrixAutoUpdate)
        node.updateMatrix()
      if (node.parent)
        node.matrixWorld.multiplyMatrices(node.parent.matrixWorld, node.matrix)
      else
        node.matrixWorld.copy(node.matrix)
    }
  }
}

/** Share of a vertex' skin weight on the bones that pass. */
export function weightOn(mesh: SkinnedMesh, vertex: number, passes: (bone: Object3D) => boolean) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes
  let weight = 0
  for (let k = 0; k < 4; k++) {
    if (passes(mesh.skeleton.bones[skinIndex.getComponent(vertex, k)]))
      weight += skinWeight.getComponent(vertex, k)
  }
  return weight
}

export function materialName(mesh: SkinnedMesh) {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  return material?.name ?? ''
}

/** The normal of each quad of a sheet, outward, into `out`. */
export function quadNormals(sheet: Float64Array, chains: number, rows: number, out: Float64Array) {
  const size = chains * rows * 3
  let q = 0
  for (let c = 0; c < chains; c++) {
    const here = c * rows * 3
    const next = (here + rows * 3) % size
    for (let k = 0; k < (rows - 1) * 3; k += 3, q += 3) {
      const a = here + k
      const b = next + k
      const d = a + 3
      const e = b + 3
      const ax = sheet[b] - sheet[a] + sheet[e] - sheet[d]
      const ay = sheet[b + 1] - sheet[a + 1] + sheet[e + 1] - sheet[d + 1]
      const az = sheet[b + 2] - sheet[a + 2] + sheet[e + 2] - sheet[d + 2]
      const bx = sheet[d] - sheet[a] + sheet[e] - sheet[b]
      const by = sheet[d + 1] - sheet[a + 1] + sheet[e + 1] - sheet[b + 1]
      const bz = sheet[d + 2] - sheet[a + 2] + sheet[e + 2] - sheet[b + 2]
      const x = by * az - bz * ay
      const y = bz * ax - bx * az
      const z = bx * ay - by * ax
      const length = Math.sqrt(x * x + y * y + z * z) || 1
      out[q] = x / length
      out[q + 1] = y / length
      out[q + 2] = z / length
    }
  }
}

/** The point of a sample on a sheet, `offset` along its normal. */
export function samplePoint(samples: Samples, i: number, sheet: Float64Array, normals: Float64Array, offset: number, out: Vector3) {
  const { nodes, weights, quads } = samples
  out.fromArray(normals, quads[i]).multiplyScalar(offset)
  for (let k = i * 4; k < i * 4 + 4; k++) {
    out.x += weights[k] * sheet[nodes[k]]
    out.y += weights[k] * sheet[nodes[k] + 1]
    out.z += weights[k] * sheet[nodes[k] + 2]
  }
  return out
}

function makeSamples(chains: number, rows: number): Samples {
  const nodes: number[] = []
  const weights: number[] = []
  const shares: number[] = []
  const quads: number[] = []
  const at = (c: number, k: number) => ((c % chains) * rows + k) * 3
  for (let c = 0; c < chains; c++) {
    for (let k = 0; k < rows - 1; k++) {
      for (const v of k === rows - 2 ? [...DOWN, 1] : DOWN) {
        for (const u of ACROSS) {
          const weight = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]
          // The first row is sewn to the belt and never moves.
          const free = weight.map((w, i) => (i < 2 && k === 0) ? 0 : w)
          const sum = free.reduce((total, w) => total + w * w, 0)
          if (sum <= 0.02)
            continue
          nodes.push(at(c, k), at(c + 1, k), at(c, k + 1), at(c + 1, k + 1))
          weights.push(...weight)
          shares.push(...free.map(w => w / sum))
          quads.push((c * (rows - 1) + k) * 3)
        }
      }
    }
  }
  const count = quads.length
  return {
    count,
    nodes: Int32Array.from(nodes),
    weights: Float64Array.from(weights),
    shares: Float64Array.from(shares),
    quads: Int32Array.from(quads),
    inner: new Float64Array(count),
    outer: new Float64Array(count),
  }
}

/** The bones of a skirt lie centimetres inside its cloth, so the faces of the real cloth are measured at each sample. */
function measureCloth(rig: Pick<SkirtRig, 'chains' | 'rows' | 'rest' | 'samples' | 'meshes' | 'skirtBones' | 'toHips'>) {
  const { chains, rows, rest, samples, meshes, skirtBones, toHips } = rig
  const point = new Vector3()
  const cloth: Vector3[] = []
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      if (weightOn(mesh, i, bone => skirtBones.has(bone)) >= 0.5)
        cloth.push(toHips(mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld)))
    }
  }
  const normals = new Float64Array(chains.length * (rows - 1) * 3)
  quadNormals(rest, chains.length, rows, normals)
  for (let i = 0; i < samples.count; i++) {
    const [nx, ny, nz] = normals.subarray(samples.quads[i], samples.quads[i] + 3)
    samplePoint(samples, i, rest, normals, 0, point)
    let heights: number[] = []
    for (let radius = 0.018; radius < 0.06 && heights.length < 4; radius += 0.008) {
      heights = []
      for (const vertex of cloth) {
        const x = vertex.x - point.x
        const y = vertex.y - point.y
        const z = vertex.z - point.z
        const height = x * nx + y * ny + z * nz
        if (Math.abs(height) < 0.08 && x * x + y * y + z * z - height * height < radius * radius)
          heights.push(height)
      }
    }
    if (heights.length === 0)
      continue
    heights.sort((a, b) => a - b)
    samples.inner[i] = heights[Math.floor(heights.length * 0.1)]
    samples.outer[i] = heights[Math.floor(heights.length * 0.9)]
  }
}

function armBalls(bone: (name: StageVrmBoneName) => Object3D | null, colliders: Set<Collider>, humanAbove: SkirtRig['humanAbove']) {
  const balls: ArmBall[] = []
  const line = (side: ArmBall['side'], from: StageVrmBoneName, to: StageVrmBoneName, radius: number, count: number) => {
    const a = bone(from)
    const b = bone(to)
    if (!a || !b)
      return
    for (let i = 1; i <= count; i++)
      balls.push({ side, from: a, to: b, share: i / count, radius })
  }
  for (const side of ['left', 'right'] as const) {
    for (const finger of ['Index', 'Middle', 'Ring', 'Little'] as const) {
      line(side, `${side}Hand`, `${side}${finger}Proximal`, 0.012, 3)
      line(side, `${side}${finger}Proximal`, `${side}${finger}Intermediate`, 0.010, 1)
      line(side, `${side}${finger}Intermediate`, `${side}${finger}Distal`, 0.010, 1)
    }
    line(side, `${side}Hand`, `${side}ThumbProximal`, 0.012, 2)
    line(side, `${side}ThumbProximal`, `${side}ThumbDistal`, 0.010, 1)
    for (const collider of colliders) {
      const shape = roundShape(collider)
      if (!shape || humanAbove(collider) !== bone(`${side}LowerArm`))
        continue
      for (let i = 0; i <= 3; i++)
        balls.push({ side, from: collider, share: 0, offset: shape.offset.clone().lerp(shape.tail ?? shape.offset, i / 3), radius: shape.radius })
    }
  }
  return balls
}

/**
 * The skirt of a model in its rest pose.
 *
 * @returns Nothing when the model has no skirt: too few chains of spring bones hang on its hips, or uneven ones.
 */
export function readSkirtRig(vrm: StageVrm): SkirtRig | undefined {
  const manager = vrm.springBoneManager
  const bone = (name: StageVrmBoneName) => vrm.humanoid.getRawBoneNode(name)
  const hips = bone('hips')
  if (!manager || !hips)
    return undefined

  const human = new Set<Object3D>()
  for (const humanBone of Object.values(vrm.humanoid.humanBones)) {
    if (humanBone?.node)
      human.add(humanBone.node)
  }
  const humanAbove = (node: Object3D | null) => {
    while (node && !human.has(node))
      node = node.parent
    return node
  }

  const joints = [...manager.joints].filter(joint => humanAbove(joint.bone.parent) === hips)
  const jointOf = new Map<Object3D, SpringJoint>(joints.map(joint => [joint.bone, joint]))
  const strands = joints.filter(joint => !joint.bone.parent || !jointOf.has(joint.bone.parent)).map((first) => {
    const strand: SpringJoint[] = []
    for (let joint: SpringJoint | undefined = first; joint; joint = joint.child ? jointOf.get(joint.child) : undefined)
      strand.push(joint)
    return strand
  })
  const depth = strands[0]?.length ?? 0
  if (strands.length < MIN_CHAINS || depth < 2 || strands.some(strand => strand.length !== depth || strand.some(joint => !joint.child) || strand[0].bone.parent === hips))
    return undefined

  // The springs may have swung it already.
  for (const joint of joints) {
    joint.reset()
    joint.bone.updateMatrix()
  }
  hips.updateWorldMatrix(true, true)

  const inverse = new Matrix4().copy(hips.matrixWorld).invert()
  const turnToHips = hips.getWorldQuaternion(new Quaternion()).invert()
  const toHips = (world: Vector3) => world.applyMatrix4(inverse)
  const place = (node: Object3D) => toHips(node.getWorldPosition(new Vector3()))
  const angle = (strand: SpringJoint[]) => {
    const at = place(strand[0].bone)
    return Math.atan2(at.x, at.z)
  }
  strands.sort((a, b) => angle(a) - angle(b))

  const rows = depth + 2
  const rest = new Float64Array(strands.length * rows * 3)
  const skirtBones = new Set<Object3D>()
  const chains = strands.map((strand, c): Chain => {
    // The bone the strand hangs on belongs to the skirt too: contacts may lift it, nothing else moves it.
    const sewn = strand[0].bone.parent!
    sewn.traverse(node => skirtBones.add(node))
    const links = [{ bone: sewn, child: strand[0].bone }, ...strand.map(joint => ({ bone: joint.bone, child: joint.child!, settings: joint.settings }))]
    place(sewn).toArray(rest, c * rows * 3)
    links.forEach((link, k) => place(link.child).toArray(rest, (c * rows + k + 1) * 3))
    return {
      root: turnToHips.clone().multiply(sewn.parent!.getWorldQuaternion(new Quaternion())),
      segments: links.map((link) => {
        const settings = 'settings' in link ? link.settings : undefined
        return {
          bone: link.bone,
          sewn: !settings,
          rotation: link.bone.quaternion.clone(),
          axis: link.child.position.clone().normalize(),
          length: place(link.child).distanceTo(place(link.bone)),
          stiffness: settings?.stiffness ?? 0,
          drag: settings?.dragForce ?? 1,
          gravity: settings?.gravityPower ?? 0,
        }
      }),
    }
  })

  const nodes = chains.length * rows
  const widths = new Float64Array(nodes)
  for (let i = 0; i < nodes; i++) {
    const a = i * 3
    const b = ((i + rows) % nodes) * 3
    widths[i] = Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2])
  }

  const meshes: SkinnedMesh[] = []
  vrm.scene.traverse((node) => {
    if ((node as SkinnedMesh).isSkinnedMesh)
      meshes.push(node as SkinnedMesh)
  })
  for (const mesh of meshes)
    mesh.skeleton.update()

  const colliders = new Set(joints.flatMap(joint => joint.colliderGroups).flatMap(group => group.colliders))
  const balls: BodyBall[] = []
  for (const collider of colliders) {
    const shape = roundShape(collider)
    if (shape && humanAbove(collider) === hips)
      balls.push({ radius: shape.radius, center: toHips(shape.offset.clone().applyMatrix4(collider.matrixWorld)) })
  }

  const samples = makeSamples(chains.length, rows)
  const rig: SkirtRig = { hips, joints, chains, rows, rest, widths, samples, arms: armBalls(bone, colliders, humanAbove), balls, meshes, skirtBones, humanAbove, toHips }
  measureCloth(rig)
  return rig
}
