import type { Camera, Intersection, Object3D } from 'three'

import type { DesktopPetBodyBounds, DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { StageVrm as VRM, StageVrmBoneName as VRMHumanBoneName } from './vrm-types'

import { Box3, BoxGeometry, Mesh, MeshBasicMaterial, Quaternion, Raycaster, Vector2, Vector3 } from 'three'

import { forEachDrawnVertex } from './mesh-measure'

/** Upstream sizes its click colliders against a model of this height, so lunari does too. */
const REFERENCE_MODEL_HEIGHT = 1.6

/** A box of the body that the user cannot grab: the legs. It still collides with the edges of the screen. */
type BoxKind = DesktopPetZone | 'leg'

const BOX_COLORS: Record<BoxKind, number> = {
  hand: 0x38BDF8,
  body: 0x4ADE80,
  head: 0xFACC15,
  hips: 0xF472B6,
  leg: 0x9CA3AF,
}

/**
 * A box along a bone, from the bone to a later bone, such as the upper arm from the shoulder to the elbow.
 *
 * `width` runs across the body and `depth` front to back, in meters on a model of the reference height.
 */
interface SegmentCollider {
  zone: BoxKind
  from: VRMHumanBoneName
  /** The first of these bones that the model has ends the box. */
  to: VRMHumanBoneName[]
  width: number
  depth: number
  /** Added to the length of the box at its far end. */
  extend?: number
}

const SEGMENTS: SegmentCollider[] = [
  ...(['left', 'right'] as const).flatMap((side): SegmentCollider[] => [
    { zone: 'hand', from: `${side}UpperArm`, to: [`${side}LowerArm`], width: 0.09, depth: 0.09 },
    { zone: 'hand', from: `${side}LowerArm`, to: [`${side}Hand`], width: 0.08, depth: 0.08 },
    { zone: 'hand', from: `${side}Hand`, to: [`${side}MiddleProximal`, `${side}IndexProximal`], width: 0.1, depth: 0.06, extend: 0.06 },
  ]),
  { zone: 'body', from: 'spine', to: ['chest', 'upperChest', 'neck'], width: 0.26, depth: 0.18 },
  { zone: 'body', from: 'chest', to: ['upperChest', 'neck'], width: 0.28, depth: 0.2 },
  { zone: 'body', from: 'upperChest', to: ['neck'], width: 0.28, depth: 0.2 },
  { zone: 'head', from: 'head', to: [], width: 0.22, depth: 0.24 },
  ...(['left', 'right'] as const).flatMap((side): SegmentCollider[] => [
    { zone: 'leg', from: `${side}UpperLeg`, to: [`${side}LowerLeg`], width: 0.13, depth: 0.13 },
    { zone: 'leg', from: `${side}LowerLeg`, to: [`${side}Foot`], width: 0.1, depth: 0.1 },
  ]),
]

const UP = new Vector3(0, 1, 0)

/**
 * The bottom of a shoe, as points in the space of its foot bone.
 *
 * They set how low she reaches on the screen. A box around the shoe would reach lower: its corner takes the height of
 * the heel at the depth of the toes, nearer to the camera, which draws it below every point of the real shoe.
 */
interface Sole {
  foot: Object3D
  points: Vector3[]
}

/** How high above the lowest point of a shoe its sole reaches, for a 1.6 m model. The toes curve up a little. */
const SOLE_BAND = 0.03
const MAX_SOLE_POINTS = 96

/** The box of her body on the canvas. The ground she stands on comes from the frame, not from her pose. */
export type PetBodyBox = Omit<DesktopPetBodyBounds, 'ground'>

/** What a press grabs: a zone, and the point of its box under the pointer. */
export interface PetGrabPoint {
  zone: DesktopPetZone
  /** The box that was hit. It hangs on a bone, so the point follows her pose. */
  box: Object3D
  /** The point that was hit, in the space of the box. */
  local: Vector3
}

export interface PetColliderSet {
  readonly meshes: readonly Mesh[]
  /** Shows the boxes in the colors of their zones, to check them against the model. */
  setVisible: (visible: boolean) => void
  /**
   * The zone under a point of the canvas, and where on it. The box nearest to the camera decides, so a leg in front
   * hides the hips.
   */
  pick: (clientX: number, clientY: number, canvas: HTMLElement, camera: Camera) => PetGrabPoint | undefined
  /** The box around all boxes on the canvas, legs included, in the pixels of the canvas element's page. */
  bounds: (canvas: HTMLElement, camera: Camera) => PetBodyBox | undefined
  /** The box around the boxes of one zone on the canvas, in the same pixels, such as the head for the speech bubble. */
  zoneBounds: (zone: DesktopPetZone, canvas: HTMLElement, camera: Camera) => PetBodyBox | undefined
  /**
   * Where her soles meet the floor when she stands at rest, in the same pixels. Her pose never moves it, so the window
   * keeps still while an idle pose shifts her weight. Undefined for a model with no measured shoe.
   */
  restSoleLine: (canvas: HTMLElement, camera: Camera) => number | undefined
  dispose: () => void
}

/** The height of the model against the reference, in the units of its own bones, whatever the stage scales it by. */
function modelScale(vrm: VRM) {
  const size = new Box3().setFromObject(vrm.scene).getSize(new Vector3())
  const stageScale = vrm.scene.getWorldScale(new Vector3()).y
  const height = size.y / (stageScale > 0 ? stageScale : 1)
  if (!Number.isFinite(height) || height <= 0)
    return 1
  return Math.min(1.5, Math.max(0.65, height / REFERENCE_MODEL_HEIGHT))
}

function addBox(parent: Object3D, zone: BoxKind, size: Vector3, center: Vector3, direction?: Vector3) {
  const material = new MeshBasicMaterial({ color: BOX_COLORS[zone], wireframe: true, visible: false, depthTest: false })
  const mesh = new Mesh(new BoxGeometry(size.x, size.y, size.z), material)
  mesh.name = `lunari_desktop_pet_${zone}`
  mesh.userData.lunariZone = zone
  mesh.position.copy(center)
  if (direction)
    mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, direction))
  mesh.renderOrder = 999
  parent.add(mesh)
  return mesh
}

/**
 * Creates the hitboxes of lunari on the normalized bones of a model. Hands and arms, body, head and hips are grab
 * zones. The legs and feet only collide: they bound her body against the edges of the screen.
 *
 * Upstream has click colliders too, but none on the body or the hips, and its boxes do not follow the arms. These
 * boxes run from each bone to the next one, measured on the model, so they fit any proportions.
 */
export function createPetColliders(vrm: VRM): PetColliderSet {
  const humanoid = vrm.humanoid
  const scale = modelScale(vrm)
  const meshes: Mesh[] = []
  const bone = (name: VRMHumanBoneName) => humanoid?.getNormalizedBoneNode(name) ?? undefined

  for (const segment of SEGMENTS) {
    const from = bone(segment.from)
    if (!from)
      continue
    const end = segment.to.map(bone).find(node => node !== undefined)

    if (!end) {
      // The head ends nowhere: a box above the neck joint covers the skull.
      if (segment.zone === 'head')
        meshes.push(addBox(from, 'head', new Vector3(segment.width, 0.25, segment.depth).multiplyScalar(scale), new Vector3(0, 0.1 * scale, 0)))
      continue
    }

    const restOffset = endInRest(from, end)
    if (!restOffset)
      continue
    const length = restOffset.length() + (segment.extend ?? 0) * scale
    if (length <= 1e-4)
      continue
    const direction = restOffset.clone().normalize()
    const center = direction.clone().multiplyScalar(length / 2)
    meshes.push(addBox(from, segment.zone, new Vector3(segment.width * scale, length, segment.depth * scale), center, direction))
  }

  let soles: Sole[] = []
  let restSoles: Vector3[] = []
  const hips = bone('hips')
  const leftLeg = bone('leftUpperLeg')
  const rightLeg = bone('rightUpperLeg')
  if (hips && leftLeg && rightLeg) {
    // The hips box spans both hip joints and hangs a little below them, over the seat.
    const legWidth = leftLeg.position.distanceTo(rightLeg.position)
    const legs = leftLeg.position.clone().add(rightLeg.position).multiplyScalar(0.5)
    const center = new Vector3(0, legs.y - 0.02 * scale, 0)
    meshes.push(addBox(hips, 'hips', new Vector3(legWidth + 0.14 * scale, 0.2 * scale, 0.22 * scale), center))

    soles = addFeet(vrm, hips, scale, meshes)
    restSoles = restSolesOf(vrm, hips, soles)
  }

  const raycaster = new Raycaster()
  const pointer = new Vector2()
  const corner = new Vector3()

  return {
    meshes,
    setVisible(visible) {
      for (const mesh of meshes)
        (mesh.material as MeshBasicMaterial).visible = visible
    },
    pick(clientX, clientY, canvas, camera) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0)
        return undefined
      pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const hits: Intersection[] = raycaster.intersectObjects(meshes, false)
      const hit = hits[0]
      const kind = hit?.object.userData.lunariZone as BoxKind | undefined
      if (!hit || !kind || kind === 'leg')
        return undefined
      return { zone: kind, box: hit.object, local: hit.object.worldToLocal(hit.point.clone()) }
    },
    bounds(canvas, camera) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0 || meshes.length === 0)
        return undefined
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      for (const mesh of meshes) {
        const box = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)
        const isFoot = mesh.userData.lunariFoot === true
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
          corner.applyMatrix4(mesh.matrixWorld).project(camera)
          const x = rect.left + (corner.x + 1) / 2 * rect.width
          const y = rect.top + (1 - corner.y) / 2 * rect.height
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          // The soles below say how low a measured shoe reaches.
          if (!isFoot)
            bottom = Math.max(bottom, y)
        }
      }
      for (const sole of soles) {
        for (const point of sole.points) {
          corner.copy(point).applyMatrix4(sole.foot.matrixWorld).project(camera)
          bottom = Math.max(bottom, rect.top + (1 - corner.y) / 2 * rect.height)
        }
      }
      if (![left, top, right, bottom].every(Number.isFinite))
        return undefined
      return { left, top, right, bottom }
    },
    zoneBounds(zone, canvas, camera) {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0)
        return undefined
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      for (const mesh of meshes) {
        if (mesh.userData.lunariZone !== zone)
          continue
        const box = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
          corner.applyMatrix4(mesh.matrixWorld).project(camera)
          const x = rect.left + (corner.x + 1) / 2 * rect.width
          const y = rect.top + (1 - corner.y) / 2 * rect.height
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y)
        }
      }
      if (![left, top, right, bottom].every(Number.isFinite))
        return undefined
      return { left, top, right, bottom }
    },
    restSoleLine(canvas, camera) {
      const rect = canvas.getBoundingClientRect()
      let line = -Infinity
      for (const point of restSoles) {
        corner.copy(point).applyMatrix4(vrm.scene.matrixWorld).project(camera)
        line = Math.max(line, rect.top + (1 - corner.y) / 2 * rect.height)
      }
      return Number.isFinite(line) ? line : undefined
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent()
        mesh.geometry.dispose();
        (mesh.material as MeshBasicMaterial).dispose()
      }
      meshes.length = 0
    },
  }
}

/**
 * The position of `end` in the space of `from` at rest, or undefined when `end` does not descend from `from`.
 *
 * A normalized bone keeps its rest offset in `position` and has no rotation at rest, so the offsets of the bones
 * between them add up.
 */
/**
 * Adds a box around each shoe: the drawn vertices below that ankle, nearer to it than to the other one. Its bottom is
 * the real sole, which stands her on the taskbar; a box guessed from the bones stops a few pixels away from it.
 *
 * The box sits in the space of the normalized foot bone, which turns as the foot turns, so it fits in any pose.
 */
function addFeet(vrm: VRM, hips: Object3D, scale: number, meshes: Mesh[]): Sole[] {
  const feet = (['left', 'right'] as const).map(side => vrm.humanoid?.getNormalizedBoneNode(`${side}Foot`) ?? undefined)
  const [left, right] = feet
  if (!left || !right)
    return []

  const ankles = [left.getWorldPosition(new Vector3()), right.getWorldPosition(new Vector3())]
  const reach = 0.25 * scale * (vrm.scene.getWorldScale(new Vector3()).y || 1)
  const boxes = [new Box3(), new Box3()]
  const points: Vector3[][] = [[], []]
  forEachDrawnVertex(vrm, (vertex) => {
    const side = vertex.distanceToSquared(ankles[0]) <= vertex.distanceToSquared(ankles[1]) ? 0 : 1
    const ankle = ankles[side]
    if (vertex.y > ankle.y || Math.hypot(vertex.x - ankle.x, vertex.z - ankle.z) > reach)
      return
    const local = feet[side]!.worldToLocal(vertex.clone())
    boxes[side].expandByPoint(local)
    points[side].push(local)
  })

  const soles: Sole[] = []
  boxes.forEach((box, side) => {
    const foot = feet[side]!
    if (!box.isEmpty()) {
      const mesh = addBox(foot, 'leg', box.getSize(new Vector3()), box.getCenter(new Vector3()))
      mesh.userData.lunariFoot = true
      meshes.push(mesh)
      soles.push({ foot, points: solePoints(points[side], box.min.y + SOLE_BAND * scale) })
      return
    }
    // A model with no mesh under the ankle: a box from the ankle down to the origin of the model.
    const ankle = endInRest(hips, foot)
    const ankleHeight = ankle ? hips.position.y + ankle.y : 0
    if (ankleHeight > 0)
      meshes.push(addBox(foot, 'leg', new Vector3(0.1 * scale, ankleHeight, 0.2 * scale), new Vector3(0, -ankleHeight / 2, 0.03 * scale)))
  })
  return soles
}

/** The vertices of a shoe up to `maxY` above its sole, at most `MAX_SOLE_POINTS` of them, spread along it. */
function solePoints(points: Vector3[], maxY: number): Vector3[] {
  const low = points.filter(point => point.y <= maxY)
  const step = Math.max(1, Math.ceil(low.length / MAX_SOLE_POINTS))
  return low.filter((_, i) => i % step === 0)
}

/** The points of the soles with each foot at its rest place, in the space of the model. */
function restSolesOf(vrm: VRM, hips: Object3D, soles: Sole[]): Vector3[] {
  const hipsRest = vrm.humanoid?.normalizedRestPose.hips?.position
  const hipsAt = hipsRest ? new Vector3().fromArray(hipsRest) : hips.position.clone()
  return soles.flatMap((sole) => {
    const foot = endInRest(hips, sole.foot)
    if (!foot)
      return []
    const at = foot.add(hipsAt)
    return sole.points.map(point => point.clone().add(at))
  })
}

function endInRest(from: Object3D, end: Object3D): Vector3 | undefined {
  const sum = new Vector3()
  for (let node: Object3D | null = end; node; node = node.parent) {
    if (node === from)
      return sum
    sum.add(node.position)
  }
  return undefined
}
