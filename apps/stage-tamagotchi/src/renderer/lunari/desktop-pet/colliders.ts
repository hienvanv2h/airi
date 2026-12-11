import type { Camera, Intersection, Object3D } from 'three'

import type { DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { StageVrm as VRM, StageVrmBoneName as VRMHumanBoneName } from './vrm-types'

import { Box3, BoxGeometry, Mesh, MeshBasicMaterial, Quaternion, Raycaster, Vector2, Vector3 } from 'three'

/** Upstream sizes its click colliders against a model of this height, so lunari does too. */
const REFERENCE_MODEL_HEIGHT = 1.6

const ZONE_COLORS: Record<DesktopPetZone, number> = {
  hand: 0x38BDF8,
  body: 0x4ADE80,
  head: 0xFACC15,
  hips: 0xF472B6,
}

/**
 * A box along a bone, from the bone to a later bone, such as the upper arm from the shoulder to the elbow.
 *
 * `width` runs across the body and `depth` front to back, in meters on a model of the reference height.
 */
interface SegmentCollider {
  zone: DesktopPetZone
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
]

const UP = new Vector3(0, 1, 0)

export interface PetColliderSet {
  readonly meshes: readonly Mesh[]
  /** Shows the boxes in the colors of their zones, to check them against the model. */
  setVisible: (visible: boolean) => void
  /** The zone under a point of the canvas, the box nearest to the camera first. */
  pick: (clientX: number, clientY: number, canvas: HTMLElement, camera: Camera) => DesktopPetZone | undefined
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

function addBox(parent: Object3D, zone: DesktopPetZone, size: Vector3, center: Vector3, direction?: Vector3) {
  const material = new MeshBasicMaterial({ color: ZONE_COLORS[zone], wireframe: true, visible: false, depthTest: false })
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
 * Creates the grab zones of lunari on the normalized bones of a model: hands and arms, body, head and hips.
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

  const hips = bone('hips')
  const leftLeg = bone('leftUpperLeg')
  const rightLeg = bone('rightUpperLeg')
  if (hips && leftLeg && rightLeg) {
    // The hips box spans both hip joints and hangs a little below them, over the seat.
    const legWidth = leftLeg.position.distanceTo(rightLeg.position)
    const legs = leftLeg.position.clone().add(rightLeg.position).multiplyScalar(0.5)
    const center = new Vector3(0, legs.y - 0.02 * scale, 0)
    meshes.push(addBox(hips, 'hips', new Vector3(legWidth + 0.14 * scale, 0.2 * scale, 0.22 * scale), center))
  }

  const raycaster = new Raycaster()
  const pointer = new Vector2()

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
      return hits[0]?.object.userData.lunariZone as DesktopPetZone | undefined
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
function endInRest(from: Object3D, end: Object3D): Vector3 | undefined {
  const sum = new Vector3()
  for (let node: Object3D | null = end; node; node = node.parent) {
    if (node === from)
      return sum
    sum.add(node.position)
  }
  return undefined
}
