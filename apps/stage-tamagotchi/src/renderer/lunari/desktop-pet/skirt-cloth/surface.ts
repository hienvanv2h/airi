/**
 * The surface of the legs and the pelvis under a skirt, measured from the skin and stockings of the model as it loads:
 * how far the body reaches from an axis, by height and by angle. Capsules miss the shape of a thigh by centimetres.
 */
import type { Object3D } from 'three'

import type { StageVrm } from '../vrm-types'
import type { SkirtRig } from './rig'

import { Matrix4, Quaternion, Vector3 } from 'three'

import { materialName, quadNormals, samplePoint, weightOn } from './rig'

const ANGLES = 24
const HEIGHTS = 18

/**
 * The angle of a point round an axis as a share of a turn, counted from -x. `Math.atan2` is most of the cost of a
 * lookup; this stays within 0.0001 of a turn.
 */
export function turnOf(y: number, x: number) {
  const ax = Math.abs(x)
  const ay = Math.abs(y)
  const high = ax > ay ? ax : ay
  const r = high === 0 ? 0 : (ax > ay ? ay : ax) / high
  const q = r * r
  let angle = ((-0.0464964749 * q + 0.15931422) * q - 0.327622764) * q * r + r
  if (ay > ax)
    angle = Math.PI / 2 - angle
  if (x < 0)
    angle = Math.PI - angle
  if (y < 0)
    angle = -angle
  const turn = angle / (2 * Math.PI) + 0.5
  return turn < 0 ? 0 : turn
}

/** A table of radii, `ANGLES` for each height, read between its entries. */
export class RadiusTable {
  readonly values: Float64Array
  /** The largest radius, for a quick check before a lookup. */
  max = 0

  constructor(readonly heights: number) {
    this.values = new Float64Array(heights * ANGLES).fill(-1)
  }

  /** Keeps the outermost vertex of each cell. */
  add(height: number, y: number, x: number) {
    const cell = height * ANGLES + Math.round((Math.atan2(y, x) + Math.PI) / (2 * Math.PI) * ANGLES) % ANGLES
    this.values[cell] = Math.max(this.values[cell], Math.hypot(x, y))
  }

  /** Fills cells no vertex fell in from their neighbours: round the axis first, later along it as well. */
  close(passes: number, along: number) {
    for (let pass = 0; pass < passes; pass++) {
      const from = this.values.slice()
      for (let t = 0; t < this.heights; t++) {
        for (let a = 0; a < ANGLES; a++) {
          const cell = t * ANGLES + a
          if (from[cell] >= 0)
            continue
          const near = [t * ANGLES + (a + 1) % ANGLES, t * ANGLES + (a + ANGLES - 1) % ANGLES]
          if (pass >= along && t > 0)
            near.push(cell - ANGLES)
          if (pass >= along && t < this.heights - 1)
            near.push(cell + ANGLES)
          const known = near.map(i => from[i]).filter(radius => radius >= 0)
          if (known.length > 0)
            this.values[cell] = known.reduce((sum, radius) => sum + radius, 0) / known.length
        }
      }
    }
    for (let i = 0; i < this.values.length; i++)
      this.values[i] = Math.max(0, this.values[i])
    this.max = Math.max(...this.values)
  }

  /** The radius at a height (in rows of the table) towards a point. */
  at(height: number, y: number, x: number) {
    const values = this.values
    const h = height < 0 ? 0 : height > this.heights - 1.001 ? this.heights - 1.001 : height
    const low = Math.floor(h)
    const up = h - low
    const angle = turnOf(y, x) * ANGLES
    const first = Math.floor(angle)
    const across = angle - first
    const j = low * ANGLES + first % ANGLES
    const k = low * ANGLES + (first + 1) % ANGLES
    return (1 - up) * ((1 - across) * values[j] + across * values[k]) + up * ((1 - across) * values[j + ANGLES] + across * values[k + ANGLES])
  }
}

/** One bone of a leg, placed in the space of the hips. */
export interface LegSurface {
  bone: Object3D
  length: number
  /** How far down the bone it collides, as a share of its length. */
  end: number
  table: RadiusTable
  /** The axis of the bone and the two directions its angles are counted in, in its own space. */
  axis: Vector3
  side: Vector3
  front: Vector3
  /** Its place at rest. */
  restTurn: Quaternion
  restOrigin: Vector3
  /** Its place now: set by `placeLeg`. */
  origin: Vector3
  down: Vector3
  x: Vector3
  y: Vector3
  /** For each sample of the cloth the direction it lies from this bone at rest: the side it belongs on. */
  home: Float64Array
}

export function placeLeg(leg: LegSurface, turn: Quaternion, origin: Vector3) {
  leg.origin.copy(origin)
  leg.down.copy(leg.axis).applyQuaternion(turn)
  leg.x.copy(leg.side).applyQuaternion(turn)
  leg.y.copy(leg.front).applyQuaternion(turn)
}

/** Upper left, upper right, lower left, lower right leg. */
function measureLegs(vrm: StageVrm, rig: SkirtRig): LegSurface[] | undefined {
  const { hips, meshes, skirtBones, samples, rest, chains, rows, toHips } = rig
  const turnToHips = hips.getWorldQuaternion(new Quaternion()).invert()
  const normals = new Float64Array(chains.length * (rows - 1) * 3)
  quadNormals(rest, chains.length, rows, normals)
  const legs: LegSurface[] = []
  const point = new Vector3()
  for (const [part, next, end] of [['UpperLeg', 'LowerLeg', 1.03], ['LowerLeg', 'Foot', 0.8]] as const) {
    for (const side of ['left', 'right'] as const) {
      const bone = vrm.humanoid.getRawBoneNode(`${side}${part}`)
      const knee = vrm.humanoid.getRawBoneNode(`${side}LowerLeg`)
      const child = vrm.humanoid.getRawBoneNode(`${side}${next}`)
      if (!bone || !child)
        return undefined
      const length = child.position.length()
      const axis = child.position.clone().normalize()
      const across = Math.abs(axis.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)
      across.addScaledVector(axis, -across.dot(axis)).normalize()
      const leg: LegSurface = {
        bone,
        length,
        end,
        axis,
        side: across,
        front: new Vector3().crossVectors(axis, across),
        table: new RadiusTable(HEIGHTS + 1),
        restTurn: turnToHips.clone().multiply(bone.getWorldQuaternion(new Quaternion())),
        restOrigin: toHips(bone.getWorldPosition(new Vector3())),
        origin: new Vector3(),
        down: new Vector3(),
        x: new Vector3(),
        y: new Vector3(),
        home: new Float64Array(samples.count * 2),
      }

      for (const mesh of meshes) {
        const index = mesh.skeleton.bones.findIndex(other => other === bone)
        if (index < 0)
          continue
        const toBone = new Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[index], mesh.bindMatrix)
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          if (weightOn(mesh, i, other => other === bone || other === knee) < 0.3 || weightOn(mesh, i, other => skirtBones.has(other)) > 0)
            continue
          point.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(toBone)
          const along = point.dot(axis) / length
          if (along >= -0.02 && along <= 1.02)
            leg.table.add(Math.min(HEIGHTS, Math.max(0, Math.round(along * HEIGHTS))), point.dot(leg.front), point.dot(leg.side))
        }
      }
      leg.table.close(12, 2)

      placeLeg(leg, leg.restTurn, leg.restOrigin)
      for (let i = 0; i < samples.count; i++) {
        samplePoint(samples, i, rest, normals, 0, point).sub(leg.origin)
        const x = point.dot(leg.x)
        const y = point.dot(leg.y)
        const radius = Math.hypot(x, y) || 1
        leg.home[i * 2] = x / radius
        leg.home[i * 2 + 1] = y / radius
      }
      legs.push(leg)
    }
  }
  return legs
}

/** The pelvis and belly round the upright axis of the hips. They move with the hips, so they stand still in its space. */
export class PelvisSurface {
  static readonly BOTTOM = -0.06
  static readonly STEP = 0.02
  static readonly ROWS = 10
  static readonly TOP = PelvisSurface.BOTTOM + PelvisSurface.STEP * PelvisSurface.ROWS

  readonly table = new RadiusTable(PelvisSurface.ROWS)

  constructor(vrm: StageVrm, rig: SkirtRig) {
    const { hips, meshes, skirtBones, humanAbove, toHips } = rig
    const spine = vrm.humanoid.getRawBoneNode('spine')
    const point = new Vector3()
    for (const mesh of meshes) {
      if (!/skin/i.test(materialName(mesh)))
        continue
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        if (weightOn(mesh, i, bone => bone === spine || humanAbove(bone) === hips) < 0.5 || weightOn(mesh, i, bone => skirtBones.has(bone)) > 0)
          continue
        toHips(mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld))
        const row = Math.round((point.y - PelvisSurface.BOTTOM) / PelvisSurface.STEP)
        if (row >= 0 && row < PelvisSurface.ROWS)
          this.table.add(row, point.z, point.x)
      }
    }
    this.table.close(3, 0)
  }

  radius(x: number, y: number, z: number) {
    return this.table.at((y - PelvisSurface.BOTTOM) / PelvisSurface.STEP, z, x)
  }
}

/** The body as an arm meets it: a thigh, a shin, or the pelvis. */
export interface BodyPart {
  /** From the point to the skin; negative inside. */
  gap: number
  /** From the point to the middle of the part. */
  inward: Vector3
}

/** The legs and the pelvis together. The legs are where `placeLeg` put them last. */
export class BodySurface {
  /** Filled by `measure`: the legs in their order, then the pelvis. */
  readonly parts: BodyPart[]
  private readonly spoke = new Vector3()
  private readonly line = new Vector3()

  constructor(readonly legs: LegSurface[], readonly pelvis: PelvisSurface) {
    this.parts = Array.from({ length: legs.length + 1 }, () => ({ gap: 0, inward: new Vector3() }))
  }

  /** Measures a point against every part. Returns the smallest gap. */
  measure(point: Vector3) {
    const { legs, parts, pelvis, spoke } = this
    let nearest = Infinity
    for (let l = 0; l < legs.length; l++) {
      const leg = legs[l]
      const along = this.along(l, point)
      spoke.copy(point).sub(leg.origin).addScaledVector(leg.down, -along * leg.length)
      const distance = spoke.length() || 1e-6
      parts[l].gap = distance - leg.table.at(along * (leg.table.heights - 1), spoke.dot(leg.y), spoke.dot(leg.x))
      parts[l].inward.copy(spoke).multiplyScalar(-1 / distance)
      nearest = Math.min(nearest, parts[l].gap)
    }
    const height = Math.min(0.12, Math.max(-0.04, point.y))
    spoke.set(point.x, point.y - height, point.z)
    const distance = spoke.length() || 1e-6
    const trunk = parts[legs.length]
    trunk.gap = distance - pelvis.radius(point.x, height, point.z)
    trunk.inward.copy(spoke).multiplyScalar(-1 / distance)
    return Math.min(nearest, trunk.gap)
  }

  /**
   * How far up against `down` the legs reach on the line through a point; nothing where the line passes them by.
   *
   * @param point - The place; its height does not count, but for how far off the legs may be.
   * @param down - Down, as long as 1.
   * @param reach - So far over and under the point they are looked for, in meters.
   */
  legsOver(point: Vector3, down: Vector3, reach: number): number | undefined {
    const { line } = this
    for (let high = reach; high > -reach;) {
      this.measure(line.copy(point).addScaledVector(down, -high))
      let gap = Infinity
      for (let l = 0; l < this.legs.length; l++)
        gap = Math.min(gap, this.parts[l].gap)
      if (gap < 0.0005)
        return high
      // The radius changes along the leg, so the gap is a little more than the way to the skin.
      high -= Math.max(0.0005, gap * 0.8)
    }
    return undefined
  }

  /** How far down a leg a point is, from 0 to 1. */
  along(leg: number, point: Vector3) {
    const { origin, down, length } = this.legs[leg]
    return Math.min(1, Math.max(0, this.spoke.subVectors(point, origin).dot(down) / length))
  }
}

export function measureBody(vrm: StageVrm, rig: SkirtRig): BodySurface | undefined {
  const legs = measureLegs(vrm, rig)
  return legs && new BodySurface(legs, new PelvisSurface(vrm, rig))
}
