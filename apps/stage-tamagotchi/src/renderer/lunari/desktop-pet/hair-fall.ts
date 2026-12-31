/**
 * Lets her hair fall while she is bent over, in a hold or in any other pose, and keeps it on her.
 *
 * Many models give their hair no gravity, only the pull back to its shape at rest, which is right for a head held up:
 * bent over, the hair would stand out behind her head. With gravity it falls, but the few spheres a model has for it
 * are placed for a body that stands, and it would go through her back. So it also collides with her clothes as they
 * are measured for the arms, and with the arms.
 */
import type { Object3D, Plane, SkinnedMesh } from 'three'

import type { ArmShape, TrunkSurface } from './trunk-surface'
import type { StageVrm } from './vrm-types'

import { Matrix4, Quaternion, Object3D as Space, Vector3 } from 'three'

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
/**
 * Standing, her hair keeps the place it was drawn in: where a strand is drawn into her clothes, it may lie as deep and
 * this much deeper, in meters of the model. Bent over, it comes out of them all the way.
 */
const AS_DRAWN = 0.004
/** Standing, only a strand that was pressed against her in so long rubs, in seconds: the others swing as freely as ever. */
const PRESSED_FOR = 0.5
/** It rubs less there: it follows its springs this slowly, in seconds. */
const STANDING_RUB = 0.05
/**
 * Standing, her clothes hold a joint this far out of the shape it is drawn in, in radians, for no longer than so many
 * seconds: the short joints of a tip would fold back on themselves and stay so. After that it gives way this fast, in
 * radians a second.
 */
const MOST_BENT = 25 * Math.PI / 180
const BENT_FOR = 1.5
const UNBENDS = 90 * Math.PI / 180
/** After a hold it rubs only once it is back, this much farther from its pull than before, in radians, or it would stick on its way. */
const SETTLED = 6 * Math.PI / 180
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
 * this deep in its way back, in meters of the model, is tossed over her shoulder: something pulls it up, out and back,
 * so much harder than its stiffness, for so long at most, in seconds.
 */
const IN_THE_WAY = 0.03
const TOSS = 1.2
const TOSS_FOR = 0.35
/**
 * If that was not enough it collides with nothing until each of its joints points to within `BACK` of where its own
 * springs pull it, in radians. A fixed time is not enough: some strands take longer.
 */
const BACK = 12 * Math.PI / 180
/**
 * Standing, a strand can be caught too, on the wrong side of her neck or before her shoulder. One that stays this much
 * farther from its pull than before the hold, in radians, for so long is tossed back in the same way.
 */
const CAUGHT = 28 * Math.PI / 180
const CAUGHT_FOR = 1
/** It is looked for only so long after a hold: in many motions a lock lies on her shoulder, far from its pull. */
const WATCH = 5
/**
 * She turns to walk by herself within a second. Her hair goes along with so much of that turn, or a lock from before her
 * ear would fly across her face.
 */
const TURNS_ALONG = 0.75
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
  let floor: Plane | undefined
  const chest = vrm.humanoid.getRawBoneNode('chest') ?? vrm.humanoid.getRawBoneNode('spine') ?? vrm.scene
  const inverse = new Matrix4()

  /**
   * How far a point of the world is from her, in meters of the model; negative inside.
   *
   * @param at - The point.
   * @param inTrunk - How deep it may be in her trunk and her neck.
   * @param inSleeves - And in her sleeves.
   */
  function gap(at: Vector3, inTrunk = 0, inSleeves = 0) {
    let nearest = Math.min(torso.gap(at) + inTrunk, floor ? floor.distanceToPoint(at) / scale : Infinity)
    for (const { start, along, shape } of sleeves) {
      const way = Math.min(1, Math.max(0, beside.subVectors(at, start).dot(along) / along.lengthSq()))
      nearest = Math.min(nearest, beside.addScaledVector(along, -way).length() / scale - thickness(shape, way) + (shape === NECK ? inTrunk : inSleeves))
    }
    return nearest
  }

  return {
    gap,
    /** Follows the pose of the frame. `ground` is the floor when it is in the way of her hair too. */
    update(ground?: Plane) {
      floor = ground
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
    outward(at: Vector3, out: Vector3, inTrunk = 0, inSleeves = 0) {
      const slope = (x: number, y: number, z: number) =>
        gap(probe.set(x, y, z).multiplyScalar(STEP).add(at), inTrunk, inSleeves) - gap(probe.set(x, y, z).multiplyScalar(-STEP).add(at), inTrunk, inSleeves)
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

function isUnder(node: Object3D, top: Object3D | null | undefined) {
  let at: Object3D | null = node
  while (at && at !== top)
    at = at.parent
  return !!at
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

/**
 * What a strand collides with: her body as it is dressed, with the colliders of the model (`own`) or, bent over, those
 * of its head alone (`laid`), also while it is tossed over her shoulder. On its last way back, nothing.
 */
type StrandState = 'own' | 'laid' | 'tossed' | 'free'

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
      state: 'own' as StrandState,
      /** Since the last hold. If it is caught again after that, a toss does not help it. */
      wasTossed: false,
      joints: members,
      turn(state: StrandState, groups: (own: ColliderGroup[], joint: Joint) => ColliderGroup[]) {
        this.state = state
        this.wasTossed ||= state === 'tossed'
        waited = 0
        for (const { joint, own } of parts)
          joint.colliderGroups = state === 'free' ? [] : groups(own, joint)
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
      stays(so: boolean, dt: number, long = CAUGHT_FOR) {
        waited = so ? waited + dt : 0
        return waited >= long
      },
      isCaught() {
        return this.away() > usual + CAUGHT
      },
      isSettled() {
        return this.away() < usual + SETTLED
      },
    }
  })
}

/** How far along the line between two ways, `angle` apart, the one lies that is `turn` from the first. */
function slerpShare(angle: number, turn: number) {
  const rest = Math.sin(angle - turn)
  const share = Math.sin(turn)
  return share / Math.max(1e-6, share + rest)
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
  /** The floor in the world, while she lies on it or gets up from it. */
  floor?: Plane
  /** How far she has turned to the side she walks to, in radians, while she walks. */
  turn?: number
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
  /**
   * The spaces her hair swings in, each with the one of the model it stands for, if any. They stand still as those do, but
   * for the turn of a walk. A space that moves with her body already takes her hair along, and stays.
   */
  const spaces = new Map<Object3D | null, Space>()
  for (const joint of joints) {
    const own = joint.center as Object3D | null
    if (own && isUnder(own, vrm.humanoid?.getRawBoneNode('hips')))
      continue
    const space = spaces.get(own) ?? new Space()
    own?.updateWorldMatrix(true, false)
    if (own)
      space.matrixWorld.copy(own.matrixWorld)
    spaces.set(own, space)
    joint.center = space
  }
  // NOTICE: as a joint leaves a center, three-vrm drops the cache of its inverse, which other joints still share. Setting
  // the center of those again makes it anew.
  for (const joint of vrm.springBoneManager?.joints ?? []) {
    const { center } = joint
    if (center && spaces.has(center as Object3D))
      joint.center = center
  }
  const turnedSpace = new Matrix4()
  const turnStep = new Matrix4()
  const middle = new Vector3()
  let turnBefore: number | undefined
  function turnSpaces(turn: number | undefined) {
    const by = turn !== undefined && turnBefore !== undefined ? (turn - turnBefore) * TURNS_ALONG : 0
    turnBefore = turn
    if (by) {
      // She turns about her middle.
      vrm.humanoid.getRawBoneNode('hips')?.getWorldPosition(middle)
      turnedSpace.premultiply(turnStep.makeTranslation(-middle.x, 0, -middle.z))
        .premultiply(turnStep.makeRotationY(by))
        .premultiply(turnStep.makeTranslation(middle.x, 0, middle.z))
    }
    for (const [own, space] of spaces) {
      space.matrixWorld.copy(turnedSpace)
      if (own)
        space.matrixWorld.multiply(own.matrixWorld)
    }
  }
  /** The gravity of the model, and how much more each strand gets. */
  const kept = new Map(joints.map(joint => [joint.settings, { gravity: joint.settings.gravityPower, dir: joint.settings.gravityDir.clone(), share: fallOf(strandLength(joint, head!)) }]))
  const torso = trunkOf(vrm)?.withoutHead()
  const body = torso && createBody(vrm, torso)
  let amount = 0
  /** How long her hair still comes down after a flight, in seconds. */
  let comesDown = 0
  /** The time of this frame, in seconds. */
  let step = 0

  // NOTICE: a joint asks each of its colliders for the distance to it and the way out, so a collider of any shape is
  // one object with these two fields. The class of three-vrm is not at hand here, see `vrm-types.ts`.
  // It also sorts the joints after the bones their colliders hang on, up to the root, so a collider needs a `parent`.
  const start = new Vector3()
  const point = new Vector3()
  const drawn = new Vector3()
  const turn = new Quaternion()
  const edges = strandEdges(vrm, new Set(joints.map(joint => joint.bone)))
  function colliderOf({ bone }: Joint) {
    const edge = edges.get(bone as Object3D) ?? []
    const shape = {
      at: new Vector3(),
      /** Where the tail was in the last frame, in the space of her chest. */
      last: undefined as Vector3 | undefined,
      /** Whether it was pressed against her lately, 0 to 1. */
      pressed: 0,
      settled: true,
      /** How far it is from the shape it is drawn in, in radians, and for how long it was too far. */
      bent: 0,
      bentFor: 0,
      rest: new Quaternion(),
      child: new Vector3(),
      /** How deep each point of it is drawn into her: along it, then its edges. */
      drawn: [] as number[],
      calculateCollision(_: Matrix4, tail: Vector3, __: number, out: Vector3) {
        if (!body)
          return 1
        start.setFromMatrixPosition(bone.matrixWorld)
        let worst = Infinity
        let inTrunk = 0
        /** Where it is worst. */
        const at = this.at
        const stands = 1 - amount
        for (let i = 0; i < ALONG.length + edge.length; i++) {
          const way = ALONG[i] ?? 1
          const thick = i < ALONG.length ? STRAND : EDGE
          // The edges stand as the strand did in the last frame.
          if (i < ALONG.length)
            point.lerpVectors(start, tail, way)
          else
            point.copy(edge[i - ALONG.length]).applyMatrix4(bone.matrixWorld)
          const deep = (this.drawn[i] ?? 0) * stands
          const over = (body.gap(point, deep, thick * stands) - thick) / way
          if (over < worst) {
            worst = over
            inTrunk = deep
            at.copy(point)
          }
        }
        const length = start.distanceTo(tail)
        if (worst < 0)
          body.outward(at, out, inTrunk)
        point.copy(tail).addScaledVector(out, Math.max(0, -worst) * body.scale)
        this.pressed = worst < 0 ? 1 : Math.max(0, this.pressed - step / PRESSED_FOR)
        const near = Math.min(1, Math.max(0, 1 - worst / RUB_NEAR))
        const rubs = near * Math.max(Math.exp(-step / RUB) * amount, this.settled ? Math.exp(-step / STANDING_RUB) * this.pressed : 0)
        if (this.last && rubs > 0)
          point.lerp(body.toWorld(at, this.last), rubs)
        point.sub(start).setLength(length)
        if (amount > 0) {
          this.bentFor = 0
        }
        else if (bone.parent && (worst < 0 || rubs > 0)) {
          drawn.copy(this.child).applyQuaternion(bone.parent.getWorldQuaternion(turn).multiply(this.rest)).setLength(length)
          const angle = point.angleTo(drawn)
          this.bentFor = angle > MOST_BENT - 0.01 ? this.bentFor + step : 0
          const most = this.bentFor > BENT_FOR ? Math.max(MOST_BENT, this.bent - UNBENDS * step) : Math.PI
          if (angle > most)
            point.lerpVectors(drawn, point, slerpShare(angle, most)).setLength(length)
          this.bent = Math.min(angle, most)
        }
        point.add(start)
        this.last = body.toBody(this.last ?? new Vector3(), point)
        const push = out.subVectors(point, tail).length()
        out.divideScalar(push || 1)
        return -push
      },
    }
    return {
      group: { colliders: [{ colliderMatrix: new Matrix4(), shape, parent: head }], name: 'lunari-body' } as unknown as ColliderGroup,
      /** Whether its strand is back in its usual place, standing. */
      settle(is: boolean) {
        shape.settled = is
      },
      /** Measures how deep the strand is drawn into her. It has to be in its shape at rest. */
      measure(child: Object3D | null) {
        if (!body || !child)
          return
        shape.rest.copy(bone.quaternion)
        shape.child.copy(child.position)
        start.setFromMatrixPosition(bone.matrixWorld)
        const tail = new Vector3().setFromMatrixPosition(child.matrixWorld)
        const points = [...ALONG.map(way => start.clone().lerp(tail, way)), ...edge.map(local => local.clone().applyMatrix4(bone.matrixWorld))]
        shape.drawn = points.map((at, i) => Math.max(0, (i < ALONG.length ? STRAND : EDGE) - body.gap(at, 0, Infinity) + AS_DRAWN))
      },
      /** What the strand did before it was laid on her does not count. */
      forget() {
        shape.last = undefined
      },
    }
  }
  const colliders = new Map(joints.map(joint => [joint, colliderOf(joint)]))

  const strands = strandsOf(joints, head!)
  // The strands are in their shape at rest now.
  head?.updateWorldMatrix(true, true)
  body?.update()
  for (const joint of joints)
    colliders.get(joint)!.measure(joint.child as Object3D | null)
  type Strand = typeof strands[number]
  const chest = vrm.humanoid?.getNormalizedBoneNode('chest') ?? vrm.humanoid?.getNormalizedBoneNode('spine')
  const [leftLeg, rightLeg] = [vrm.humanoid?.getNormalizedBoneNode('leftUpperLeg'), vrm.humanoid?.getNormalizedBoneNode('rightUpperLeg')]
  /** Where her front is along the z of her bones. */
  const front = leftLeg && rightLeg && leftLeg.position.x < rightLeg.position.x ? -1 : 1
  const upright = new Vector3()
  const turned = new Quaternion()
  let wasHeld = false
  /** How long a caught strand is still looked for, in seconds. */
  let watching = 0

  function turnTo(strand: Strand, state: Strand['state']) {
    if (strand.state === 'free')
      strand.joints.forEach(joint => colliders.get(joint)!.forget())
    strand.turn(state, (own, joint) => body ? [...state === 'own' ? own : onHead(own, head!), colliders.get(joint)!.group] : own)
  }
  for (const strand of strands)
    turnTo(strand, 'own')

  const side = new Vector3()
  const toss = new Vector3()
  const away = new Vector3()
  /** Which way a strand is tossed: up, and around the side of her it hangs on, to her back. */
  function tossOf(strand: Strand, out: Vector3) {
    const tip = strand.joints.at(-1)!.bone as Object3D
    chest!.getWorldQuaternion(turned)
    away.setFromMatrixPosition(tip.matrixWorld).sub(side.setFromMatrixPosition(chest!.matrixWorld)).applyQuaternion(turned.invert())
    turned.invert()
    return out.set(Math.sign(away.x), 0.8, -0.8 * front).normalize().applyQuaternion(turned)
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
      turnSpaces(hold.turn)
      // Caught again while her hair is still in disorder, what it was like before the first hold counts.
      if (held && !wasHeld && watching === 0)
        strands.forEach(strand => strand.remember())
      if (held && !wasHeld)
        strands.forEach(strand => strand.wasTossed = false)
      wasHeld = held
      watching = held ? WATCH : Math.max(0, watching - dt)

      // Swinging by the head or an arm, her hair is thrown outward along her body, so the tilt says nothing then.
      const blows = !!wind && wind.lengthSq() > 1e-6
      comesDown = blows ? COMES_DOWN : Math.max(0, comesDown - dt)
      const wanted = held ? bent : comesDown > 0 ? 1 : Math.max(bent, tilt())
      amount += Math.min(dt / TURN, Math.max(-dt / TURN, wanted - amount))
      body?.update(hold.floor)
      for (const strand of strands) {
        const settled = watching === 0 || (amount === 0 && strand.isSettled())
        strand.joints.forEach(joint => colliders.get(joint)!.settle(settled))
        if (strand.state === 'own') {
          if (amount > 0)
            turnTo(strand, 'laid')
          else if (!held && watching > 0 && strand.stays(strand.isCaught(), dt))
            turnTo(strand, !strand.wasTossed && body && strand.isCutOff(body.gap) ? 'tossed' : 'free')
        }
        else if (strand.state === 'laid') {
          if (amount === 0)
            turnTo(strand, body && strand.isCutOff(body.gap) && !strand.wasTossed ? 'tossed' : 'own')
        }
        else if (strand.state === 'tossed') {
          if (amount > 0)
            turnTo(strand, 'laid')
          else if (strand.stays(true, dt, TOSS_FOR))
            turnTo(strand, 'free')
          else if (!body || !strand.isCutOff(body.gap))
            turnTo(strand, 'own')
        }
        else if (strand.away() < BACK) {
          turnTo(strand, amount > 0 ? 'laid' : 'own')
        }
        const tossed = strand.state === 'tossed' && chest
        if (tossed)
          tossOf(strand, toss)
        for (const { settings } of strand.joints) {
          const { gravity, dir, share } = kept.get(settings)!
          settings.gravityPower = tossed ? settings.stiffness * TOSS : gravity + Math.max(0, settings.stiffness * FALL * share - gravity) * amount
          // In the air nothing pulls her hair down: it trails the way she came.
          settings.gravityDir.copy(tossed ? toss : blows ? wind : dir)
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
