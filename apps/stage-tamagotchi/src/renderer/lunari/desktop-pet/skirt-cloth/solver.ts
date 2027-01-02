/**
 * Her skirt as one sheet of cloth on the model's own skirt bones, solved every frame in the space of her hips.
 *
 * 1. Drape: where the skirt lies in this pose. It starts from the sewn shape and lets the legs move from standing to
 *    where they are, lifting the cloth on the way; then the arms press it in from outside. The drape depends on the
 *    pose alone, so cloth is never left on the wrong side of a leg or a hand, whatever pose came before.
 * 2. Swing: the spring formula of VRM around the drape, for the life of the skirt as she moves.
 *
 * The bones only move at the end, and nothing here knows a clip: any pose of any motion is handled the same way.
 */
import type { SkirtRig } from './rig'
import type { BodySurface } from './surface'

import { Matrix4, Plane, Quaternion, Vector3 } from 'three'

import { ballCenter, poseReader, quadNormals, samplePoint } from './rig'
import { PelvisSurface, placeLeg } from './surface'

/** Distances are in metres, times in seconds. */
export const SKIRT_CLOTH = {
  /** The legs move to the pose in steps of at most this many degrees, within these numbers of steps. */
  stepDegrees: 14,
  minSteps: 2,
  maxSteps: 10,
  /** The arms close in from this far outside, in this many steps. */
  armApproach: 0.06,
  armSteps: 4,
  /** Room between the skin and the inner face of the cloth, and between an arm and its outer face. */
  legMargin: 0.006,
  armMargin: 0.005,
  /** How far inside the cloth an arm may be and still push it, rather than being under it. */
  armReach: 0.05,
  /** How far cloth reaches past the ball of an arm before it is free of it. */
  armRim: 0.012,
  /** How gradually an arm changes from pressing toward one part of the body to the next. */
  armBlend: 0.015,
  /** How fast the dent of an arm forms and fades, so cloth never flickers under a still hand. */
  dentIn: 0.035,
  dentOut: 0.12,
  /** The widest and narrowest two chains get, as a share of the sewn width. */
  stretch: 1.05,
  squeeze: 0.4,
  /** How strongly the cloth returns to its sewn shape at each step, the stiff piece under the belt too, and sags. */
  shape: 0.35,
  shapeNearArms: 0.15,
  shapeSewn: 0.8,
  sag: 0.05,
  /** On her lap the cloth is not held up by its shape: it falls so much more, the more level it lies, in this many steps. */
  lapSag: 0.35,
  lapSteps: 6,
  /** And so many as loose as it is near an arm: without them it would sink only once a hand is there, away from it. */
  lapLoose: 8,
  /** The drape moves at most this much in a 60th of a second. */
  drapeSpeed: 0.03,
  /** The hips carry the cloth along above this speed (metres per second): it feels a sway, not a jump. */
  carrySpeed: 0.7,
  /** The hem swings at most this far from the drape. */
  swing: 0.10,
  swingPasses: 2,
  smooth: 0.03,
  /** The farthest one contact moves the cloth at once: out of a leg, in from an arm. */
  legPush: 0.05,
  armPush: 0.04,
} as const

/** After a pause longer than this (a hidden window) the skirt starts from the pose instead of swinging into it. */
const LONGEST_FRAME = 0.1
/** Numbers kept for a leg and for an arm ball in the flat tables of the inner loops. */
const LEG = 14
const BALL = 8
const MAX_CONTACTS = 4096

interface NearBall {
  center: Vector3
  /** Toward the body, the way the ball presses. */
  press: Vector3
  radius: number
  /** From the center to the skin, less the margin. */
  room: number
}

/** The turn that takes one unit direction to another, applied after `turn`; both flat [x, y, z, w]. */
function swingTurn(turn: Float64Array, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  let x = ay * bz - az * by
  let y = az * bx - ax * bz
  let z = ax * by - ay * bx
  let w = 1 + ax * bx + ay * by + az * bz
  if (w < 1e-8) {
    // Opposite directions: any axis across them.
    x = Math.abs(ax) > Math.abs(az) ? -ay : 0
    y = Math.abs(ax) > Math.abs(az) ? ax : -az
    z = Math.abs(ax) > Math.abs(az) ? 0 : ay
    w = 0
  }
  const length = Math.sqrt(x * x + y * y + z * z + w * w)
  x /= length
  y /= length
  z /= length
  w /= length
  const [tx, ty, tz, tw] = turn
  turn[0] = w * tx + x * tw + y * tz - z * ty
  turn[1] = w * ty - x * tz + y * tw + z * tx
  turn[2] = w * tz + x * ty - y * tx + z * tw
  turn[3] = w * tw - x * tx - y * ty - z * tz
}

/** Cloth counts as something to lie on from here: the cosine of its tilt. */
const LOOKS_UP = 0.35
/** Her legs are felt so far over and under a hand, in meters. */
const LAP_REACH = 0.2

/** Single pleats reach this much lower than the faces measured for the cloth, in meters. */
const FLOOR_MARGIN = 0.012

/**
 * @param rig - The bones and the sewn shape of the skirt.
 * @param body - What the cloth lies on.
 * @param groundOf - The floor in the world, while she is down on it.
 * @param lapOf - How much she sits with her legs down before her, 0 to 1.
 */
export function createSkirtCloth(rig: SkirtRig, body: BodySurface, groundOf?: () => Plane | undefined, lapOf?: () => number) {
  const { legs, pelvis } = body

  const options = SKIRT_CLOTH
  const { hips, chains, rows, rest, widths, samples, balls } = rig
  const { nodes, weights, shares, quads, inner, outer } = samples
  const nodeCount = chains.length * rows
  const size = nodeCount * 3
  const column = rows * 3

  /** What the loops read of each segment: length, and the direction to its child at rest in the space of the hips. */
  const lengths = new Float64Array(nodeCount)
  const restDirections = new Float64Array(size)
  for (let c = 0; c < chains.length; c++) {
    for (let k = 0; k < rows - 1; k++) {
      const a = (c * rows + k) * 3
      const length = chains[c].segments[k].length
      lengths[c * rows + k] = length
      const direction = new Vector3().fromArray(rest, a + 3).sub(new Vector3().fromArray(rest, a)).normalize()
      direction.toArray(restDirections, a)
    }
  }

  // Sheets: x, y, z of every node in the space of the hips, except the last two, which are in the world.
  const drape = new Float64Array(size)
  const lastDrape = new Float64Array(size)
  const undented = new Float64Array(size)
  /** Whether the heights for `topAt` are those of this frame. */
  let felt = false
  const dent = new Float64Array(size)
  const sheet = new Float64Array(size)
  const shown = new Float64Array(size)
  const free = new Float64Array(size)
  const world = new Float64Array(size)
  const lastWorld = new Float64Array(size)
  /** How much an arm holds each node, this frame and eased over time. */
  const touched = new Float64Array(nodeCount)
  const held = new Float64Array(nodeCount)
  const normals = new Float64Array(chains.length * (rows - 1) * 3)

  const toHips = new Matrix4()
  const lastHips = new Matrix4()
  const moved = new Matrix4()
  const hipsTurn = new Quaternion()
  const down = new Vector3()
  /** How much she sits with her legs down before her, 0 to 1. */
  let lap = 0
  /** The floor in the space of the hips. */
  const ground = new Plane()
  let grounded = false
  const turn = new Float64Array(4)
  const v1 = new Vector3()
  const v2 = new Vector3()
  const v3 = new Vector3()
  const q1 = new Quaternion()
  const q2 = new Quaternion()
  const q3 = new Quaternion()

  // === Cloth: lengths down the chains, widths between them, the sewn shape ===

  function keepLengths(of: Float64Array, final: boolean) {
    for (let c = 0; c < chains.length; c++) {
      for (let k = 1; k < rows; k++) {
        const a = (c * rows + k - 1) * 3
        const b = a + 3
        const dx = of[b] - of[a]
        const dy = of[b + 1] - of[a + 1]
        const dz = of[b + 2] - of[a + 2]
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const off = (length - lengths[c * rows + k - 1]) / length
        const upper = final || k === 1 ? 0 : 0.35 * off
        const lower = off - upper
        of[a] += dx * upper
        of[a + 1] += dy * upper
        of[a + 2] += dz * upper
        of[b] -= dx * lower
        of[b + 1] -= dy * lower
        of[b + 2] -= dz * lower
      }
    }
  }

  function keepWidths(of: Float64Array) {
    for (let i = 0; i < nodeCount; i++) {
      if (i % rows === 0)
        continue
      const a = i * 3
      const b = (a + column) % size
      const dx = of[b] - of[a]
      const dy = of[b + 1] - of[a + 1]
      const dz = of[b + 2] - of[a + 2]
      const width = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
      const widest = widths[i] * options.stretch
      const narrowest = widths[i] * options.squeeze
      const pull = width > widest ? (width - widest) / width * 0.5 : width < narrowest ? (width - narrowest) / width * 0.25 : 0
      if (pull === 0)
        continue
      of[a] += dx * pull
      of[a + 1] += dy * pull
      of[a + 2] += dz * pull
      of[b] -= dx * pull
      of[b + 1] -= dy * pull
      of[b + 2] -= dz * pull
    }
  }

  /** Bends every segment some way back to its sewn angle on the segment above, and a little down. */
  function keepShape(of: Float64Array, strength: number) {
    const sag = options.sag * strength
    for (let c = 0; c < chains.length; c++) {
      turn[0] = turn[1] = turn[2] = 0
      turn[3] = 1
      for (let k = 0; k < rows - 1; k++) {
        const a = (c * rows + k) * 3
        const b = a + 3
        const [qx, qy, qz, qw] = turn
        const rx = restDirections[a]
        const ry = restDirections[a + 1]
        const rz = restDirections[a + 2]
        const cx = 2 * (qy * rz - qz * ry)
        const cy = 2 * (qz * rx - qx * rz)
        const cz = 2 * (qx * ry - qy * rx)
        const ex = rx + qw * cx + qy * cz - qz * cy
        const ey = ry + qw * cy + qz * cx - qx * cz
        const ez = rz + qw * cz + qx * cy - qy * cx
        let gx = of[b] - of[a]
        let gy = of[b + 1] - of[a + 1]
        let gz = of[b + 2] - of[a + 2]
        const now = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-6
        const sewn = chains[c].segments[k].sewn
        const share = sewn ? options.shapeSewn : strength
        const level = lap > 0 ? Math.max(0, 1 - (gx * down.x + gy * down.y + gz * down.z) / now) : 0
        const fall = sewn ? 0 : sag + lap * options.lapSag * level
        gx = gx / now * (1 - share) + ex * share + down.x * fall
        gy = gy / now * (1 - share) + ey * share + down.y * fall
        gz = gz / now * (1 - share) + ez * share + down.z * fall
        const length = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-6
        gx /= length
        gy /= length
        gz /= length
        swingTurn(turn, ex, ey, ez, gx, gy, gz)
        const reach = lengths[c * rows + k]
        of[b] = of[a] + gx * reach
        of[b + 1] = of[a + 1] + gy * reach
        of[b + 2] = of[a + 2] + gz * reach
      }
    }
  }

  function push(of: Float64Array, sample: number, x: number, y: number, z: number) {
    for (let k = sample * 4; k < sample * 4 + 4; k++) {
      const share = shares[k]
      if (share === 0)
        continue
      const node = nodes[k]
      of[node] += x * share
      of[node + 1] += y * share
      of[node + 2] += z * share
    }
  }

  // === Body: the legs, the pelvis and the model's own balls on the hips, always inside the cloth ===

  /** Cloth sewn closer to the pelvis than the margin keeps its own distance: the sewn shape is never pushed. */
  const pelvisEase = new Float64Array(samples.count)
  quadNormals(rest, chains.length, rows, normals)
  for (let i = 0; i < samples.count; i++) {
    samplePoint(samples, i, rest, normals, inner[i], v1)
    if (v1.y > PelvisSurface.BOTTOM && v1.y < PelvisSurface.TOP)
      pelvisEase[i] = Math.max(0, pelvis.radius(v1.x, v1.y, v1.z) + options.legMargin - Math.hypot(v1.x, v1.z))
  }

  const legTable = new Float64Array(legs.length * LEG)
  const pelvisReach = (pelvis.table.max + options.legMargin) ** 2

  function placeLegTable() {
    for (let i = 0; i < legs.length; i++) {
      const { origin, down: axis, x, y, length, end, table } = legs[i]
      const p = i * LEG
      legTable[p] = origin.x
      legTable[p + 1] = origin.y
      legTable[p + 2] = origin.z
      legTable[p + 3] = axis.x / length
      legTable[p + 4] = axis.y / length
      legTable[p + 5] = axis.z / length
      legTable[p + 6] = x.x
      legTable[p + 7] = x.y
      legTable[p + 8] = x.z
      legTable[p + 9] = y.x
      legTable[p + 10] = y.y
      legTable[p + 11] = y.z
      legTable[p + 12] = end
      legTable[p + 13] = (table.max + options.legMargin) ** 2
    }
  }

  function clearBody(of: Float64Array) {
    quadNormals(of, chains.length, rows, normals)
    for (let i = 0; i < samples.count; i++) {
      const q = quads[i]
      const k = i * 4
      const n0 = nodes[k]
      const n1 = nodes[k + 1]
      const n2 = nodes[k + 2]
      const n3 = nodes[k + 3]
      const w0 = weights[k]
      const w1 = weights[k + 1]
      const w2 = weights[k + 2]
      const w3 = weights[k + 3]
      const x0 = w0 * of[n0] + w1 * of[n1] + w2 * of[n2] + w3 * of[n3] + normals[q] * inner[i]
      const y0 = w0 * of[n0 + 1] + w1 * of[n1 + 1] + w2 * of[n2 + 1] + w3 * of[n3 + 1] + normals[q + 1] * inner[i]
      const z0 = w0 * of[n0 + 2] + w1 * of[n1 + 2] + w2 * of[n2 + 2] + w3 * of[n3 + 2] + normals[q + 2] * inner[i]
      let x = x0
      let y = y0
      let z = z0

      for (let l = 0; l < legs.length; l++) {
        const p = l * LEG
        const px = x - legTable[p]
        const py = y - legTable[p + 1]
        const pz = z - legTable[p + 2]
        const along = px * legTable[p + 3] + py * legTable[p + 4] + pz * legTable[p + 5]
        if (along < 0 || along > legTable[p + 12])
          continue
        const u = px * legTable[p + 6] + py * legTable[p + 7] + pz * legTable[p + 8]
        const v = px * legTable[p + 9] + py * legTable[p + 10] + pz * legTable[p + 11]
        const square = u * u + v * v
        if (square > legTable[p + 13])
          continue
        const leg = legs[l]
        const distance = Math.sqrt(square) || 1e-6
        const radius = leg.table.at(along * (leg.table.heights - 1), v, u) + options.legMargin
        if (distance >= radius)
          continue
        // Out on the side of the leg this bit of cloth belongs to, going round when it is on the far side.
        const homeU = leg.home[i * 2]
        const homeV = leg.home[i * 2 + 1]
        const facing = (u * homeU + v * homeV) / distance
        let toU = u / distance
        let toV = v / distance
        if (facing < 0) {
          toU -= facing * homeU
          toV -= facing * homeV
          const length = Math.sqrt(toU * toU + toV * toV)
          toU = length < 1e-3 ? -homeV : toU / length
          toV = length < 1e-3 ? homeU : toV / length
        }
        let du = toU * radius - u
        let dv = toV * radius - v
        const step = Math.sqrt(du * du + dv * dv)
        if (step > options.legPush) {
          du *= options.legPush / step
          dv *= options.legPush / step
        }
        x += du * legTable[p + 6] + dv * legTable[p + 9]
        y += du * legTable[p + 7] + dv * legTable[p + 10]
        z += du * legTable[p + 8] + dv * legTable[p + 11]
      }

      const square = x * x + z * z
      if (y > PelvisSurface.BOTTOM && y < PelvisSurface.TOP && square < pelvisReach) {
        const distance = Math.sqrt(square) || 1e-6
        const radius = pelvis.radius(x, y, z) + options.legMargin - pelvisEase[i]
        if (distance < radius) {
          x *= radius / distance
          z *= radius / distance
        }
      }

      for (let b = 0; b < balls.length; b++) {
        const { center, radius } = balls[b]
        const px = x - center.x
        const py = y - center.y
        const pz = z - center.z
        const distance = px * px + py * py + pz * pz
        if (distance < radius * radius) {
          const out = radius / (Math.sqrt(distance) || 1e-6) - 1
          x += px * out
          y += py * out
          z += pz * out
        }
      }

      // The floor goes last: it gives way to nothing.
      if (grounded) {
        const { normal, constant } = ground
        // The point is on the inner face; pleats lie centimetres outside it, and either face may be the lower one.
        const q = quads[i]
        const outside = (outer[i] - inner[i]) * (normals[q] * normal.x + normals[q + 1] * normal.y + normals[q + 2] * normal.z)
        const over = x * normal.x + y * normal.y + z * normal.z + constant + Math.min(0, outside) - FLOOR_MARGIN
        if (over < 0) {
          x -= normal.x * over
          y -= normal.y * over
          z -= normal.z * over
        }
      }

      if (x !== x0 || y !== y0 || z !== z0)
        push(of, i, x - x0, y - y0, z - z0)
    }
  }

  function settle(of: Float64Array) {
    keepWidths(of)
    clearBody(of)
    keepLengths(of, false)
  }

  // === Arms: always outside, pressing the cloth toward the body as far as the body leaves room ===

  const near: NearBall[] = []
  const pool = rig.arms.map((): NearBall => ({ center: new Vector3(), press: new Vector3(), radius: 0, room: 0 }))
  const ballTable = new Float64Array(rig.arms.length * BALL)
  const contactSample = new Int32Array(MAX_CONTACTS)
  const contactBall = new Int32Array(MAX_CONTACTS)
  let contacts = 0

  /** The arm balls near the sheet, each with the way to the body and the room it leaves. */
  function findArms(of: Float64Array) {
    near.length = 0
    const low = v2.set(Infinity, Infinity, Infinity)
    const high = v3.set(-Infinity, -Infinity, -Infinity)
    for (let i = 0; i < size; i += 3) {
      v1.fromArray(of, i)
      low.min(v1)
      high.max(v1)
    }
    const [lowX, lowY, lowZ, highX, highY, highZ] = [low.x, low.y, low.z, high.x, high.y, high.z]
    for (let i = 0; i < rig.arms.length; i++) {
      const { radius } = rig.arms[i]
      const ball = pool[i]
      const { center, press } = ball
      ballCenter(rig.arms[i], toHips, center)
      const slack = radius + 0.05
      if (center.x < lowX - slack || center.x > highX + slack || center.y < lowY - slack || center.y > highY || center.z < lowZ - slack || center.z > highZ + slack)
        continue

      const gap = body.measure(center)
      press.set(0, 0, 0)
      for (const part of body.parts)
        press.addScaledVector(part.inward, Math.exp(-(part.gap - gap) / options.armBlend))
      press.normalize()
      ball.radius = radius
      ball.room = gap - options.legMargin
      if (ball.room > -radius && ball.room < 0.25)
        near.push(ball)
    }
    for (let i = 0; i < near.length; i++) {
      const { center, press, radius, room } = near[i]
      center.toArray(ballTable, i * BALL)
      press.toArray(ballTable, i * BALL + 3)
      ballTable[i * BALL + 6] = radius
      ballTable[i * BALL + 7] = room
    }
  }

  /** The samples each ball may meet while it closes in, so that pressing need not test them all. */
  function findContacts(of: Float64Array) {
    contacts = 0
    quadNormals(of, chains.length, rows, normals)
    const slack = options.armApproach
    // One box per arm, as the hands are usually on two sides of her.
    const boxes = [1, -1].map((side) => {
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
      for (let b = 0; b < near.length * BALL; b += BALL) {
        if (ballTable[b] * side <= 0)
          continue
        const reach = Math.max(options.armReach, ballTable[b + 6] + slack + options.armRim)
        for (let axis = 0; axis < 3; axis++) {
          box[axis] = Math.min(box[axis], ballTable[b + axis] - reach)
          box[axis + 3] = Math.max(box[axis + 3], ballTable[b + axis] + reach)
        }
      }
      return box
    })
    for (let i = 0; i < samples.count; i++) {
      const { x, y, z } = samplePoint(samples, i, of, normals, outer[i], v1)
      if (!boxes.some(box => x > box[0] && y > box[1] && z > box[2] && x < box[3] && y < box[4] && z < box[5]))
        continue
      for (let j = 0; j < near.length; j++) {
        const b = j * BALL
        const dx = x - ballTable[b]
        const dy = y - ballTable[b + 1]
        const dz = z - ballTable[b + 2]
        const depth = dx * ballTable[b + 3] + dy * ballTable[b + 4] + dz * ballTable[b + 5]
        if (depth > ballTable[b + 6] + slack || depth < -options.armReach)
          continue
        const rim = ballTable[b + 6] + options.armRim + slack
        if (dx * dx + dy * dy + dz * dz - depth * depth < rim * rim && contacts < MAX_CONTACTS) {
          contactSample[contacts] = i
          contactBall[contacts++] = b
        }
      }
    }
  }

  /** Presses the cloth in front of the arms, held `back` that far outside where they are. */
  function pressArms(of: Float64Array, back: number) {
    if (contacts === 0)
      return
    quadNormals(of, chains.length, rows, normals)
    let last = -1
    let x = 0
    let y = 0
    let z = 0
    for (let j = 0; j < contacts; j++) {
      const i = contactSample[j]
      const b = contactBall[j]
      const q = quads[i]
      if (i !== last) {
        last = i;
        ({ x, y, z } = samplePoint(samples, i, of, normals, outer[i], v1))
      }
      const px = ballTable[b + 3]
      const py = ballTable[b + 4]
      const pz = ballTable[b + 5]
      const radius = ballTable[b + 6]
      const dx = x - ballTable[b]
      const dy = y - ballTable[b + 1]
      const dz = z - ballTable[b + 2]
      const depth = dx * px + dy * py + dz * pz
      if (depth < -options.armReach || depth > radius + options.armMargin)
        continue
      const beside = dx * dx + dy * dy + dz * dz - depth * depth
      const rim = radius + options.armRim
      if (beside > rim * rim)
        continue
      // Pleats take room too: the outer face stops where the inner one meets the skin.
      const thickness = (outer[i] - inner[i]) * Math.abs(normals[q] * px + normals[q + 1] * py + normals[q + 2] * pz)
      const target = Math.min(ballTable[b + 7] - thickness, Math.min(radius, Math.sqrt(rim * rim - beside)) + options.armMargin) - back
      if (target <= depth)
        continue
      const step = Math.min(target - depth, options.armPush)
      for (let k = i * 4; k < i * 4 + 4; k++)
        touched[nodes[k] / 3] = Math.max(touched[nodes[k] / 3], weights[k])
      push(of, i, px * step, py * step, pz * step)
      x += px * step
      y += py * step
      z += pz * step
    }
  }

  // === Drape and swing ===

  /** Where the skirt lies in the pose she has. `ease` spreads the dent of the arms over time; without it, it is whole at once. */
  function drapeNow(delta: number, ease: boolean) {
    drape.set(rest)
    touched.fill(0)
    let angle = 0
    const turns = legs.map((leg) => {
      const now = new Quaternion()
      leg.bone.matrixWorld.decompose(v1, now, v2)
      now.premultiply(hipsTurn)
      angle = Math.max(angle, leg.restTurn.angleTo(now))
      return now
    })
    const steps = Math.min(options.maxSteps, Math.max(options.minSteps, Math.ceil(angle * 180 / Math.PI / options.stepDegrees)))
    for (let step = 1; step <= steps; step++) {
      for (let side = 0; side < 2; side++) {
        const upper = legs[side]
        const lower = legs[side + 2]
        placeLeg(upper, q1.slerpQuaternions(upper.restTurn, turns[side], step / steps), upper.restOrigin)
        v1.copy(upper.origin).addScaledVector(upper.down, upper.length)
        placeLeg(lower, q1.slerpQuaternions(lower.restTurn, turns[side + 2], step / steps), v1)
      }
      placeLegTable()
      keepShape(drape, options.shape)
      settle(drape)
    }

    const onLap = lap > 0 ? options.lapSteps + options.lapLoose : 0
    for (let step = 0; step < onLap; step++) {
      keepShape(drape, step < options.lapSteps ? options.shape : options.shapeNearArms)
      settle(drape)
    }

    undented.set(drape)
    felt = false
    findArms(drape)
    if (near.length > 0) {
      findContacts(drape)
      for (let step = 1; step <= options.armSteps; step++) {
        keepShape(drape, options.shapeNearArms)
        pressArms(drape, options.armApproach * (1 - step / options.armSteps))
        settle(drape)
      }
    }
    const fadeIn = ease ? 1 - Math.exp(-delta / options.dentIn) : 1
    const fadeOut = ease ? 1 - Math.exp(-delta / options.dentOut) : 1
    for (let i = 0; i < nodeCount; i++) {
      const a = i * 3
      const x = drape[a] - undented[a]
      const y = drape[a + 1] - undented[a + 1]
      const z = drape[a + 2] - undented[a + 2]
      const deeper = x * x + y * y + z * z > dent[a] ** 2 + dent[a + 1] ** 2 + dent[a + 2] ** 2
      const share = deeper ? fadeIn : fadeOut
      dent[a] += (x - dent[a]) * share
      dent[a + 1] += (y - dent[a + 1]) * share
      dent[a + 2] += (z - dent[a + 2]) * share
      held[i] += (touched[i] - held[i]) * (touched[i] > held[i] ? fadeIn : fadeOut)
      drape[a] = undented[a] + dent[a]
      drape[a + 1] = undented[a + 1] + dent[a + 1]
      drape[a + 2] = undented[a + 2] + dent[a + 2]
    }
    keepLengths(drape, false)
    clearBody(drape)
    keepLengths(drape, false)
    clearBody(drape)
    keepLengths(drape, true)
  }

  /** Last frame's cloth in the space of the hips now, carried along with the hips above `carrySpeed`. */
  function carry(delta: number) {
    moved.copy(lastHips).invert().premultiply(hips.matrixWorld)
    lastHips.copy(hips.matrixWorld)
    const feels = options.carrySpeed * delta
    for (let i = 0; i < size; i += 3) {
      v1.fromArray(world, i)
      v2.copy(v1).applyMatrix4(moved).sub(v1)
      const distance = v2.length()
      v3.fromArray(lastWorld, i)
      if (distance > feels) {
        v2.multiplyScalar(1 - feels / distance)
        v1.add(v2)
        v3.add(v2)
      }
      v1.applyMatrix4(toHips).toArray(sheet, i)
      v3.applyMatrix4(toHips).toArray(lastWorld, i)
    }
  }

  /** The spring formula of VRM, with the drape as the shape each segment returns to. */
  function swing(delta: number) {
    const frames = delta * 60
    for (let c = 0; c < chains.length; c++) {
      const top = c * column
      for (let i = top; i < top + 6; i++)
        sheet[i] = drape[i]
      q1.identity()
      for (let k = 1; k < rows - 1; k++) {
        const segment = chains[c].segments[k]
        const a = top + k * 3
        const b = a + 3
        const aim = v1.set(drape[b] - drape[a], drape[b + 1] - drape[a + 1], drape[b + 2] - drape[a + 2]).normalize().applyQuaternion(q1)
        const keeps = (1 - segment.drag) ** frames
        const tail = v2.fromArray(sheet, b)
        v3.fromArray(lastWorld, b)
        tail.set(tail.x + (tail.x - v3.x) * keeps, tail.y + (tail.y - v3.y) * keeps, tail.z + (tail.z - v3.z) * keeps)
        tail.addScaledVector(aim, segment.stiffness * delta).addScaledVector(down, segment.gravity * delta)
        tail.sub(v3.fromArray(sheet, a)).normalize()
        q1.premultiply(q2.setFromUnitVectors(aim, tail))
        tail.multiplyScalar(segment.length).add(v3)
        v3.fromArray(drape, b)
        const farthest = options.swing * k / (rows - 2)
        const distance = v1.subVectors(tail, v3).length()
        if (distance > farthest)
          tail.copy(v3).addScaledVector(v1, farthest / distance)
        tail.toArray(sheet, b)
      }
    }
  }

  function writeBones(of: Float64Array) {
    for (let c = 0; c < chains.length; c++) {
      q1.copy(chains[c].root)
      for (let k = 0; k < rows - 1; k++) {
        const { bone, axis, rotation } = chains[c].segments[k]
        const a = (c * rows + k) * 3
        q3.copy(q1).multiply(rotation)
        v1.copy(axis).applyQuaternion(q3)
        v2.set(of[a + 3] - of[a], of[a + 4] - of[a + 1], of[a + 5] - of[a + 2]).normalize()
        q3.premultiply(q2.setFromUnitVectors(v1, v2))
        bone.quaternion.copy(q1).invert().multiply(q3)
        // NOTICE: three-vrm turns `matrixAutoUpdate` off on spring bones, so the matrix is made here.
        bone.updateMatrix()
        q1.copy(q3)
      }
    }
  }

  function remember(of: Float64Array) {
    lastWorld.set(world)
    for (let i = 0; i < size; i += 3)
      v1.fromArray(of, i).applyMatrix4(hips.matrixWorld).toArray(world, i)
  }

  const readMatrices = poseReader([...legs.map(leg => leg.bone), ...rig.arms.flatMap(({ from, to }) => [from, to])])

  function readPose() {
    readMatrices()
    toHips.copy(hips.matrixWorld).invert()
    hips.matrixWorld.decompose(v1, hipsTurn, v2)
    hipsTurn.invert()
    down.set(0, -1, 0).applyQuaternion(hipsTurn)
    lap = lapOf?.() ?? 0
    const floor = groundOf?.()
    grounded = !!floor
    if (floor)
      ground.copy(floor).applyMatrix4(toHips)
  }

  let fresh = true

  /** Lays the skirt where the pose has it, at rest. */
  function reset() {
    readPose()
    lastHips.copy(hips.matrixWorld)
    drapeNow(0, false)
    lastDrape.set(drape)
    sheet.set(drape)
    shown.set(drape)
    writeBones(drape)
    remember(drape)
    remember(drape)
    fresh = false
  }

  /** Moves the skirt by a frame; the pose of the frame is on the raw bones already. */
  function update(delta: number) {
    if (fresh || delta > LONGEST_FRAME) {
      reset()
      return
    }
    readPose()
    drapeNow(delta, true)
    const farthest = options.drapeSpeed * delta * 60
    for (let i = 0; i < size; i += 3) {
      v1.fromArray(lastDrape, i)
      v2.fromArray(drape, i).sub(v1).clampLength(0, farthest)
      v1.add(v2).toArray(drape, i)
    }
    lastDrape.set(drape)

    carry(delta)
    swing(delta)
    free.set(sheet)
    for (let i = 0; i < nodeCount; i++) {
      for (let j = i * 3; j < i * 3 + 3; j++)
        sheet[j] = drape[j] + (sheet[j] - drape[j]) * (1 - held[i])
    }
    for (let pass = 0; pass < options.swingPasses; pass++)
      settle(sheet)
    const lag = Math.exp(-delta / options.smooth)
    for (let i = 0; i < size; i++)
      sheet[i] += (shown[i] - sheet[i]) * lag
    clearBody(sheet)
    keepLengths(sheet, true)
    shown.set(sheet)
    writeBones(sheet)
    // The swing goes on from where it was without the contacts, or a contact would be felt as a blow.
    remember(free)
  }

  const topNormals = new Float64Array(normals.length)

  /**
   * How high the skirt lies at a place, as it would without her arms, so that a hand can come to rest on it.
   *
   * @param point - The place, in the world; its height does not count.
   * @param within - Cloth so near to the line up through it counts, in meters.
   * @returns The height in the world of the highest cloth that looks up there, as of the last frame; nothing where none does.
   */
  function topAt(point: Vector3, within: number) {
    if (fresh)
      return undefined
    if (!felt) {
      quadNormals(undented, chains.length, rows, topNormals)
      felt = true
    }
    const at = v2.copy(point).applyMatrix4(toHips)
    let highest = -Infinity
    for (let i = 0; i < samples.count; i++) {
      const q = quads[i]
      const up = -(topNormals[q] * down.x + topNormals[q + 1] * down.y + topNormals[q + 2] * down.z)
      if (up < LOOKS_UP)
        continue
      const to = samplePoint(samples, i, undented, topNormals, outer[i], v1).sub(at)
      const high = -to.dot(down)
      if (to.lengthSq() - high * high >= within * within)
        continue
      // On the line itself the cloth is as high as its slope says, not as high as beside it.
      const there = (topNormals[q] * to.x + topNormals[q + 1] * to.y + topNormals[q + 2] * to.z) / up
      highest = Math.max(highest, there)
    }
    return highest === -Infinity ? undefined : at.addScaledVector(down, -highest).applyMatrix4(lastHips).y
  }

  /** How high her legs are at a place, in the world, as `topAt`; nothing beside them. */
  function legsAt(point: Vector3) {
    if (fresh)
      return undefined
    const at = v2.copy(point).applyMatrix4(toHips)
    const high = body.legsOver(at, down, LAP_REACH)
    return high === undefined ? undefined : at.addScaledVector(down, -high).applyMatrix4(lastHips).y
  }

  return { update, reset, topAt, legsAt }
}
