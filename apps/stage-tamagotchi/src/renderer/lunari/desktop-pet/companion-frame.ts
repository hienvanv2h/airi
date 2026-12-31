import type { Object3D, PerspectiveCamera } from 'three'

import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Box3, Quaternion, Vector3 } from 'three'

import { forEachDrawnVertex } from './mesh-measure'

/** At scale 1, one meter of the model takes this many pixels: a 1.6 m character stands 300 px tall. */
export const PIXELS_PER_METER = 187.5
/** A narrow lens bends the body less than the wide one of the stage. */
const COMPANION_FOV = 30
/** Room around the reach of her arms, as a part of it. */
const FRAME_MARGIN = 0.05
/** Room below the soles, in meters. The toes stand nearer to the camera than the ankles, so they show a little lower. */
const FLOOR_MARGIN = 0.06
/** The window holds her swinging this far to a side under a raised arm, in radians: 30°. */
export const COMPANION_SWING = 30 * Math.PI / 180
/** From the line of her swing to the outside of her body, in meters. */
const SWING_BODY = 0.25
/** The narrowest window, in DIP, so the speech bubble has room beside a small character. Clicks pass the empty part. */
const MIN_FRAME_WIDTH = 360

/**
 * How far the model reaches, in meters of the model, measured once on its bones at rest.
 *
 * The frame of companion mode stands on her soles and holds her arms raised straight up and spread to a T, so a pose
 * that hangs her from a hand stays inside the window. The window is wide enough for her to swing from it too.
 */
export interface CompanionReach {
  /** From the ground to the top of the mesh as drawn, hair included. Scale works on this real height. */
  height: number
  /** From the soles to the highest point a raised hand reaches, or the top of the head if that is higher. */
  top: number
  /** From the middle of the body to the tips of the fingers, with the arms spread to a T. */
  halfSpan: number
}

export interface CompanionFrame {
  /** The size of the window, in DIP. */
  width: number
  height: number
}

/** The position of `bone` at rest, relative to the model origin, where VRM puts the soles. */
function restPosition(hips: Object3D, bone: Object3D | undefined): Vector3 | undefined {
  if (!bone)
    return undefined
  const offset = new Vector3()
  for (let node: Object3D | null = bone; node; node = node.parent) {
    if (node === hips)
      return offset.add(hips.position)
    offset.add(node.position)
  }
  return undefined
}

/** Measures the reach of a model, or returns undefined if it lacks the bones for it. */
export function measureReach(vrm: VRM): CompanionReach | undefined {
  const bone = (name: StageVrmBoneName) => vrm.humanoid?.getNormalizedBoneNode(name) ?? undefined
  const hips = bone('hips')
  if (!hips)
    return undefined

  const origin = vrm.scene.getWorldPosition(new Vector3())
  const stageScale = vrm.scene.getWorldScale(new Vector3()).y || 1
  const drawn = new Box3()
  forEachDrawnVertex(vrm, vertex => drawn.expandByPoint(vertex))
  const meshTop = (drawn.max.y - origin.y) / stageScale

  let top = meshTop
  let halfSpan = 0
  for (const side of ['left', 'right'] as const) {
    const shoulder = restPosition(hips, bone(`${side}UpperArm`))
    const elbow = restPosition(hips, bone(`${side}LowerArm`))
    const wrist = restPosition(hips, bone(`${side}Hand`))
    if (!shoulder || !elbow || !wrist)
      continue
    const fingerTip = restPosition(hips, bone(`${side}MiddleDistal`))
    const handLength = fingerTip ? wrist.distanceTo(fingerTip) + 0.03 : 0.18
    const arm = shoulder.distanceTo(elbow) + elbow.distanceTo(wrist) + handLength
    top = Math.max(top, shoulder.y + arm)
    halfSpan = Math.max(halfSpan, Math.abs(shoulder.x) + arm)
  }
  if (!Number.isFinite(meshTop) || meshTop <= 0 || halfSpan <= 0)
    return undefined
  return { height: meshTop, top, halfSpan }
}

/** How many meters of the model the frame holds from its bottom edge to its top edge. */
function frameMeters(reach: CompanionReach) {
  return reach.top * (1 + FRAME_MARGIN) + FLOOR_MARGIN
}

/** How many pixels of a canvas of `canvasHeight` one meter of the model takes in the frame. */
export function framePixelsPerMeter(reach: CompanionReach, canvasHeight: number) {
  return canvasHeight / frameMeters(reach)
}

/** The window for a reach at a scale, in DIP. */
export function frameFor(reach: CompanionReach, scale: number): CompanionFrame {
  const pixels = PIXELS_PER_METER * scale
  const halfWidth = Math.max(reach.halfSpan, reach.top * Math.sin(COMPANION_SWING) + SWING_BODY)
  return {
    width: Math.max(MIN_FRAME_WIDTH, Math.ceil(halfWidth * 2 * (1 + FRAME_MARGIN) * pixels)),
    height: Math.ceil(frameMeters(reach) * pixels),
  }
}

/**
 * The way she faces, level, in the space of the stage.
 *
 * It is across the hip joints: VRM puts the left leg on the model's left, so their line and the up axis give it,
 * whatever the stage turns her to.
 */
export function frontOf(vrm: VRM): Vector3 | undefined {
  const leftLeg = vrm.humanoid?.getNormalizedBoneNode('leftUpperLeg')
  const rightLeg = vrm.humanoid?.getNormalizedBoneNode('rightUpperLeg')
  if (!leftLeg || !rightLeg)
    return undefined
  const left = leftLeg.getWorldPosition(new Vector3()).sub(rightLeg.getWorldPosition(new Vector3()))
  left.y = 0
  if (left.lengthSq() < 1e-8)
    return undefined
  // The left of the model crossed with up points out of her chest.
  return left.normalize().cross(new Vector3(0, 1, 0))
}

/**
 * Points the camera at the model from straight in front, so the frame of `reach` fills the canvas with the soles at
 * its bottom edge.
 *
 * @param camera - The camera of the stage.
 * @param vrm - The model.
 * @param reach - What the frame holds.
 * @param front - The way she faces, unless her hips have it.
 */
export function aimCompanionCamera(camera: PerspectiveCamera, vrm: VRM, reach: CompanionReach, front = frontOf(vrm)) {
  if (!front)
    return
  const origin = vrm.scene.getWorldPosition(new Vector3())
  const stageScale = vrm.scene.getWorldScale(new Vector3()).y || 1
  const frameHeight = frameMeters(reach) * stageScale
  const center = new Vector3(origin.x, origin.y - FLOOR_MARGIN * stageScale + frameHeight / 2, origin.z)
  const distance = frameHeight / 2 / Math.tan(COMPANION_FOV * Math.PI / 360)

  if (camera.fov !== COMPANION_FOV) {
    camera.fov = COMPANION_FOV
    camera.updateProjectionMatrix()
  }
  camera.position.copy(center).addScaledVector(front, distance)
  camera.lookAt(center)
}

/** The camera as it was before companion mode, to give it back exactly. */
export function snapshotCamera(camera: PerspectiveCamera) {
  const position = camera.position.clone()
  const quaternion = new Quaternion().copy(camera.quaternion)
  const fov = camera.fov
  return () => {
    camera.position.copy(position)
    camera.quaternion.copy(quaternion)
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}
