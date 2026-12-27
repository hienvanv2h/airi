/**
 * Lets her hair fall while she is bent over, in a hold or in any other pose, and keeps it on her.
 *
 * Many models give their hair no gravity, only the pull back to its shape at rest, which is right for a head held up:
 * bent over, the hair would stand out behind her head. With gravity it falls, but the few spheres a model has for it
 * are placed for a body that stands, and it would go through her back. So it also collides with her clothes as they
 * are measured for the arms, and with the arms.
 */
import type { Object3D, SkinnedMesh } from 'three'

import type { ArmShape, TrunkSurface } from './trunk-surface'
import type { StageVrm } from './vrm-types'

import { Matrix4, Quaternion, Vector3 } from 'three'

import { measureArm, thickness, trunkOf } from './trunk-surface'

/** The gravity a joint gets in full, as a part of its pull back to rest. */
const FALL = 1.2
/**
 * A fringe falls by no more than this part of it, or it would hang over her face like a curtain. It is told by its
 * length from root to tip: strands from the second length on fall in full. In meters of the model.
 */
const FRINGE_FALL = 0.1
const FRINGE = [0.16, 0.3] as const
/**
 * Hair that lies on her rubs on her clothes: it follows its springs this slowly there, in seconds. Without it a strand
 * is pushed out, falls back and is pushed out again, and trembles by centimeters while she is held still.
 */
const RUB = 0.2
/** It rubs less and less up to so far over them, or a strand would jump each time it comes off. */
const RUB_NEAR = 0.03
/** Strands are thicker than the line of their bones: they stay this far over her clothes, in meters of the model. */
const STRAND = 0.022
/** As the pose comes in, the strands that lay inside her clothes come out over this much, rather than at once. */
const COME_OUT = 0.06
/** The edges of a lock stay this far over her clothes, and count from this far out of the bone, in meters of the model. */
const EDGE = 0.005
const EDGE_FAR = 0.02
const EDGE_WAYS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as const
/** How thick her neck is, in meters of the model. Without it the hair of her nape falls through to her throat. */
const NECK = [0.048, 0.048] as const
/** Where a strand is held off her, by the way from one joint to the next: the joints alone would let it cut a corner. */
const ALONG = [0.5, 1] as const
/**
 * Her hair falls in any pose, not only in a hold: it begins as her chest tilts this far from upright, and is full at the
 * second angle, in radians.
 */
const TILT = [12 * Math.PI / 180, 35 * Math.PI / 180] as const
/** It comes and goes in no less than so long, in seconds. */
const TURN = 0.15
/** Blown about in a flight, her hair comes down on her for so long after it, in seconds, before it goes back to its shape. */
const COMES_DOWN = 0.6
/**
 * As she straightens up, strands that hung down past her neck would be caught before it for good. One that has her body
 * this deep in its way back, in meters of the model, collides with nothing until each of its joints points to within
 * `BACK` of where its own springs pull it, in radians. A fixed time is not enough: some strands take longer.
 */
const IN_THE_WAY = 0.03
const BACK = 12 * Math.PI / 180
/**
 * The colliders of the model alone can catch a strand too, on the wrong side of her neck after a shake by the head. One
 * that stays this much farther from its pull than before the hold, in radians, for so long is let go in the same way.
 */
const CAUGHT = 45 * Math.PI / 180
const CAUGHT_FOR = 1
/** It is looked for only so long after a hold: in many motions a lock lies on her shoulder, far from its pull. */
const WATCH = 5
/** For the way out of her: how far apart the gap is measured. */
const STEP = 0.008

type Springs = NonNullable<StageVrm['springBoneManager']>
type Joint = Springs['joints'] extends Set<infer T> ? T : never
type ColliderGroup = Joint['colliderGroups'][number]

/** A part of an arm, or the neck: from one joint to the next, as thick as it is dressed. */
interface Sleeve {
  from: Object3D
  to: Object3D
  shape: readonly number[]
  start: Vector3
  along: Vector3
}

/** The shape of her body for the hair: her clothes from the hips to the neck, and her sleeves. */
function createBody(vrm: StageVrm, torso: TrunkSurface) {
  const sleeves = (['left', 'right'] as const).flatMap((side): Sleeve[] => {
    const [upper, lower, hand] = (['UpperArm', 'LowerArm', 'Hand'] as const).map(name => vrm.humanoid.getRawBoneNode(`${side}${name}`))
    if (!upper || !lower || !hand)
      return []
    const shape: ArmShape = measureArm(vrm, side)
    return [
      { from: upper, to: lower, shape: shape.upper, start: new Vector3(), along: new Vector3() },
      { from: lower, to: hand, shape: shape.lower, start: new Vector3(), along: new Vector3() },
    ]
  })
  const [neck, head] = [vrm.humanoid.getRawBoneNode('neck'), vrm.humanoid.getRawBoneNode('head')]
  if (neck && head)
    sleeves.push({ from: neck, to: head, shape: NECK, start: new Vector3(), along: new Vector3() })
  const beside = new Vector3()
  const probe = new Vector3()
  let scale = 1
  const chest = vrm.humanoid.getRawBoneNode('chest') ?? vrm.humanoid.getRawBoneNode('spine') ?? vrm.scene
  const inverse = new Matrix4()

  /** How far a point of the world is from her, in meters of the model; negative inside. */
  function gap(at: Vector3) {
    let nearest = torso.gap(at)
    for (const { start, along, shape } of sleeves) {
      const way = Math.min(1, Math.max(0, beside.subVectors(at, start).dot(along) / along.lengthSq()))
      nearest = Math.min(nearest, beside.addScaledVector(along, -way).length() / scale - thickness(shape, way))
    }
    return nearest
  }

  return {
    gap,
    /** Follows the pose of the frame. */
    update() {
      torso.update()
      chest.updateWorldMatrix(true, false)
      inverse.copy(chest.matrixWorld).invert()
      scale = vrm.scene.getWorldScale(probe).y || 1
      for (const sleeve of sleeves) {
        sleeve.from.updateWorldMatrix(true, false)
        sleeve.to.updateWorldMatrix(true, false)
        sleeve.start.setFromMatrixPosition(sleeve.from.matrixWorld)
        sleeve.along.setFromMatrixPosition(sleeve.to.matrixWorld).sub(sleeve.start)
      }
    },
    /** The way out of her, into `out`. */
    outward(at: Vector3, out: Vector3) {
      const slope = (x: number, y: number, z: number) =>
        gap(probe.set(x, y, z).multiplyScalar(STEP).add(at)) - gap(probe.set(x, y, z).multiplyScalar(-STEP).add(at))
      out.set(slope(1, 0, 0), slope(0, 1, 0), slope(0, 0, 1))
      return out.lengthSq() > 1e-12 ? out.normalize() : out.set(0, 1, 0)
    },
    toBody: (out: Vector3, at: Vector3) => out.copy(at).applyMatrix4(inverse),
    toWorld: (out: Vector3, at: Vector3) => out.copy(at).applyMatrix4(chest.matrixWorld),
    get scale() {
      return scale
    },
  }
}

/**
 * The points of the mesh farthest from each bone of the hair, in the space of the bone. A bone of VRoid moves several
 * locks side by side, up to 10 cm from it, and those would go through her while the bone lies on her.
 */
function strandEdges(vrm: StageVrm, bones: Set<unknown>) {
  const edges = new Map<Object3D, Vector3[]>()
  const reach = new Map<Object3D, number[]>()
  const point = new Vector3()
  vrm.scene?.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh)
      return
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const drawn = new Set(mesh.geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i))
    for (const i of drawn) {
      for (let k = 0; k < 4; k++) {
        const at = skinIndex.getComponent(i, k)
        const bone = mesh.skeleton.bones[at]
        if (skinWeight.getComponent(i, k) < 0.6 || !bones.has(bone))
          continue
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[at])
        const found = edges.get(bone) ?? EDGE_WAYS.map(() => new Vector3())
        const far = reach.get(bone) ?? EDGE_WAYS.map(() => 0)
        for (const [way, [x, y, z]] of EDGE_WAYS.entries()) {
          const distance = point.x * x + point.y * y + point.z * z
          if (distance > far[way]) {
            far[way] = distance
            found[way].copy(point)
          }
        }
        edges.set(bone, found)
        reach.set(bone, far)
      }
    }
  })
  // What is close to the bone is covered by the bone.
  return new Map([...edges].map(([bone, found]) => [bone, found.filter((_, way) => reach.get(bone)![way] > EDGE_FAR)]))
}

/** The colliders of the model on her head alone: those on her body are in the way of its real surface. */
function onHead(groups: ColliderGroup[], head: Object3D): ColliderGroup[] {
  const under = (collider: unknown) => {
    let at = collider as Object3D | null
    while (at && at !== head)
      at = at.parent
    return !!at
  }
  return groups.map(group => ({ ...group, colliders: group.colliders.filter(under) }))
}

/** How long the strand of a joint is, from where it grows out of the head to its tip. */
function strandLength(joint: Joint, head: Object3D) {
  let length = 0
  let root = joint.bone as Object3D
  while (root.parent && root.parent !== head) {
    length += root.position.length()
    root = root.parent
  }
  // The place of the root is no part of the strand.
  for (let at = joint.bone.children[0]; at; at = at.children[0])
    length += at.position.length()
  return length
}

/** The joints of her hair by the strand they are part of, which gets its colliders back as one. */
function strandsOf(joints: Joint[], head: Object3D) {
  const byRoot = new Map<Object3D, Joint[]>()
  for (const joint of joints) {
    let root = joint.bone as Object3D
    while (root.parent && root.parent !== head)
      root = root.parent
    byRoot.set(root, [...byRoot.get(root) ?? [], joint])
  }
  const turn = new Quaternion()
  const pull = new Vector3()
  const points = new Vector3()
  return [...byRoot.values()].map((members) => {
    const parts = members.map((joint) => {
      // Its shape at rest is private to the joint, and a reset puts the bone back to it.
      joint.reset()
      return { joint, own: joint.colliderGroups, rest: joint.bone.quaternion.clone() }
    })
    const home = new Map<Object3D, Matrix4>(parts.map(({ joint }) => [joint.bone, new Matrix4()]))
    const local = new Matrix4()
    const tail = new Vector3()
    const tailHome = new Vector3()
    let waited = 0
    /** How far it lay from its pull before the hold. */
    let usual = 0
    return {
      /** What it collides with: the colliders of the model, her body as it is dressed, or nothing on its way back. */
      state: 'own' as 'own' | 'laid' | 'free',
      joints: members,
      turn(state: 'own' | 'laid' | 'free', groups: (own: ColliderGroup[], joint: Joint) => ColliderGroup[]) {
        this.state = state
        waited = 0
        for (const { joint, own } of parts)
          joint.colliderGroups = state === 'free' ? [] : state === 'own' ? own : groups(own, joint)
      },
      /** Right before a hold. */
      remember() {
        if (this.state === 'own')
          usual = this.away()
      },
      /** How far it lies from where its stiffness and its gravity pull it, at the joint that is farthest, in radians. */
      away: () => Math.max(...parts.map(({ joint: { bone, child, settings }, rest }) => {
        if (!child || !bone.parent)
          return 0
        bone.parent.getWorldQuaternion(turn).multiply(rest)
        pull.copy(child.position).normalize().applyQuaternion(turn).multiplyScalar(settings.stiffness)
        pull.addScaledVector(settings.gravityDir, settings.gravityPower)
        points.copy(child.position).applyQuaternion(bone.getWorldQuaternion(turn))
        return pull.lengthSq() < 1e-8 ? 0 : points.angleTo(pull)
      })),
      /** Whether her body is between where it lies and where it lies at rest. */
      isCutOff(gap: (at: Vector3) => number) {
        return parts.some(({ joint: { bone, child }, rest }) => {
          const at = home.get(bone)!
          at.multiplyMatrices(home.get(bone.parent!) ?? bone.parent!.matrixWorld, local.compose(bone.position, rest, bone.scale))
          if (!child)
            return false
          tailHome.copy(child.position).applyMatrix4(at)
          tail.copy(child.position).applyMatrix4(bone.matrixWorld)
          const open = Math.min(0, gap(tail), gap(tailHome)) - IN_THE_WAY
          return [0.25, 0.5, 0.75].some(way => gap(points.lerpVectors(tail, tailHome, way)) < open)
        })
      },
      /** Whether it was so for a while, frame after frame. */
      stays(so: boolean, dt: number) {
        waited = so ? waited + dt : 0
        return waited >= CAUGHT_FOR
      },
      isCaught() {
        return this.away() > usual + CAUGHT
      },
    }
  })
}

function fallOf(length: number) {
  const long = Math.min(1, Math.max(0, (length - FRINGE[0]) / (FRINGE[1] - FRINGE[0])))
  return FRINGE_FALL + (1 - FRINGE_FALL) * long
}

const UP = new Vector3(0, 1, 0)

export interface HairHold {
  /** How far she is bent over by a hold, or stretched out in a flight, 0 to 1. */
  bent: number
  /** Whether she hangs from the pointer, by any part. */
  held: boolean
  /** In a flight, which way the air blows her hair in the world, and how hard. It takes the place of her weight. */
  wind?: Vector3
}

export function createHairFall(vrm: StageVrm) {
  const head = vrm.humanoid?.getRawBoneNode('head')
  const joints: Joint[] = []
  for (const joint of vrm.springBoneManager?.joints ?? []) {
    let at: Object3D | null = joint.bone
    while (at && at !== head)
      at = at.parent
    if (at)
      joints.push(joint)
  }
  /** The gravity of the model, and how much more each strand gets. */
  const kept = new Map(joints.map(joint => [joint.settings, { gravity: joint.settings.gravityPower, dir: joint.settings.gravityDir.clone(), share: fallOf(strandLength(joint, head!)) }]))
  const torso = trunkOf(vrm)?.withoutHead()
  const body = torso && createBody(vrm, torso)
  let amount = 0
  let blown = false
  /** How long her hair still comes down after a flight, in seconds. */
  let comesDown = 0
  /** The time of this frame, in seconds. */
  let step = 0

  // NOTICE: a joint asks each of its colliders for the distance to it and the way out, so a collider of any shape is
  // one object with these two fields. The class of three-vrm is not at hand here, see `vrm-types.ts`.
  const start = new Vector3()
  const point = new Vector3()
  const edges = strandEdges(vrm, new Set(joints.map(joint => joint.bone)))
  function colliderOf({ bone }: Joint) {
    const edge = edges.get(bone as Object3D) ?? []
    const shape = {
      at: new Vector3(),
      /** Where the tail was in the last frame, in the space of her chest. */
      last: undefined as Vector3 | undefined,
      calculateCollision(_: Matrix4, tail: Vector3, __: number, out: Vector3) {
        if (!body)
          return 1
        start.setFromMatrixPosition(bone.matrixWorld)
        let worst = Infinity
        /** Where it is worst. */
        const at = this.at
        for (const way of ALONG) {
          const over = (body.gap(point.lerpVectors(start, tail, way)) - STRAND + COME_OUT * (1 - amount)) / way
          if (over < worst) {
            worst = over
            at.copy(point)
          }
        }
        // The edges stand as the strand did in the last frame.
        for (const local of edge) {
          const over = body.gap(point.copy(local).applyMatrix4(bone.matrixWorld)) - EDGE + COME_OUT * (1 - amount)
          if (over < worst) {
            worst = over
            at.copy(point)
          }
        }
        const length = start.distanceTo(tail)
        if (worst < 0)
          body.outward(at, out)
        point.copy(tail).addScaledVector(out, Math.max(0, -worst) * body.scale)
        const near = Math.min(1, Math.max(0, 1 - worst / RUB_NEAR))
        if (this.last && near > 0)
          point.lerp(body.toWorld(at, this.last), Math.exp(-step / RUB) * near)
        point.sub(start).setLength(length).add(start)
        this.last = body.toBody(this.last ?? new Vector3(), point)
        const push = out.subVectors(point, tail).length()
        out.divideScalar(push || 1)
        return -push
      },
    }
    return {
      group: { colliders: [{ colliderMatrix: new Matrix4(), shape }], name: 'lunari-body' } as unknown as ColliderGroup,
      /** What the strand did before it was laid on her does not count. */
      forget() {
        shape.last = undefined
      },
    }
  }
  const colliders = new Map(joints.map(joint => [joint, colliderOf(joint)]))

  const strands = strandsOf(joints, head!)
  type Strand = typeof strands[number]
  const chest = vrm.humanoid?.getNormalizedBoneNode('chest') ?? vrm.humanoid?.getNormalizedBoneNode('spine')
  const upright = new Vector3()
  const turned = new Quaternion()
  let wasHeld = false
  /** How long a caught strand is still looked for, in seconds. */
  let watching = 0

  function turnTo(strand: Strand, state: Strand['state']) {
    if (state === 'laid')
      strand.joints.forEach(joint => colliders.get(joint)!.forget())
    strand.turn(state, (own, joint) => body ? [...onHead(own, head!), colliders.get(joint)!.group] : own)
  }

  /** How far she is bent over by her pose, 0 to 1. */
  function tilt() {
    if (!chest)
      return 0
    const angle = upright.set(0, 1, 0).applyQuaternion(chest.getWorldQuaternion(turned)).angleTo(UP)
    const way = Math.min(1, Math.max(0, (angle - TILT[0]) / (TILT[1] - TILT[0])))
    return way * way * (3 - 2 * way)
  }

  return {
    /**
     * Runs right before the springs.
     *
     * @param hold - What is done to her.
     * @param dt - The time since the last frame, in seconds.
     */
    update(hold: HairHold, dt: number) {
      const { bent, held, wind } = hold
      step = dt
      // Caught again while her hair is still in disorder, what it was like before the first hold counts.
      if (held && !wasHeld && watching === 0)
        strands.forEach(strand => strand.remember())
      wasHeld = held
      watching = held ? WATCH : Math.max(0, watching - dt)

      // Swinging by the head or an arm, her hair is thrown outward along her body, so the tilt says nothing then.
      const blows = !!wind && wind.lengthSq() > 1e-6
      comesDown = blows ? COMES_DOWN : Math.max(0, comesDown - dt)
      const wanted = held ? bent : comesDown > 0 ? 1 : Math.max(bent, tilt())
      const next = amount + Math.min(dt / TURN, Math.max(-dt / TURN, wanted - amount))
      const straightens = next < amount || next === 0
      if (next !== amount) {
        amount = next
        for (const [settings, { gravity, share }] of kept)
          settings.gravityPower = gravity + Math.max(0, settings.stiffness * FALL * share - gravity) * amount
      }
      // In the air nothing pulls her hair down: it trails the way she came.
      if (blows || blown) {
        blown = blows
        for (const [settings, { dir }] of kept)
          settings.gravityDir.copy(blows ? wind : dir)
      }
      if (amount > 0 || strands.some(strand => strand.state === 'laid'))
        body?.update()
      for (const strand of strands) {
        if (strand.state === 'own') {
          if (amount > 0)
            turnTo(strand, 'laid')
          else if (!held && watching > 0 && strand.stays(strand.isCaught(), dt))
            turnTo(strand, 'free')
        }
        else if (strand.state === 'laid') {
          if (amount === 0 && strand.away() < BACK)
            turnTo(strand, 'own')
          else if (straightens && ((body && strand.isCutOff(body.gap)) || strand.stays(amount === 0, dt)))
            turnTo(strand, 'free')
        }
        else if (strand.away() < BACK) {
          turnTo(strand, amount > 0 ? 'laid' : 'own')
        }
      }
    },
  }
}

const known = new WeakSet<StageVrm>()

/**
 * Gives a model the fall of its hair, once.
 *
 * NOTICE: like the arms in `body-clearance.ts` it goes right before the spring bones, on the manager of this one model.
 * Attach it before the arms: what is attached last runs first, and the hair lies on the arms where they end up.
 *
 * @param vrm - The model.
 * @param holdOf - What is done to her now.
 */
export function attachHairFall(vrm: StageVrm, holdOf: () => HairHold): boolean {
  const manager = vrm.springBoneManager
  if (known.has(vrm) || !manager)
    return false
  known.add(vrm)
  const hair = createHairFall(vrm)
  const update = manager.update.bind(manager)
  manager.update = (delta) => {
    hair.update(holdOf(), delta)
    update(delta)
  }
  return true
}
