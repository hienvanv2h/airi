/**
 * Swings her body while she hangs from the pointer, around the point she is held by.
 *
 * The frame hook of lunari runs after the animation mixer and before the humanoid rig copies the normalized bones to
 * the model, so turning the normalized hips here turns her whole body, and her hair and skirt follow by their spring
 * bones. `vrm.scene` is left alone, so the line of her soles at rest, which the window stands on, does not move.
 */
import type { Camera, Quaternion } from 'three'
import type { Ref } from 'vue'

import type { DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { PetGrabPoint } from './colliders'
import type { StageVrm as VRM } from './vrm-types'

import { Matrix4, Vector3 } from 'three'

import { createPendulum } from './sway'

/** How far each hold lets her swing: from a hand she hangs loose, from the head she barely swings. */
const ZONE_SWING: Record<DesktopPetZone, number> = { hand: 1, body: 1, hips: 0.7, head: 0.5 }
/** After a release the swing fades with this time constant, in seconds: nearly gone after half a second. */
const RELEASE_FADE = 0.12
/** A swing smaller than this, in radians, is over. */
const STILL_ANGLE = 1e-3
/** The widest swing at any strength, in radians: 50°, so a strong setting never turns her over. */
const MAX_SWING = 50 * Math.PI / 180
/** Pixels per meter of the model when the frame has not measured her yet. */
const FALLBACK_PIXELS_PER_METER = 190

interface Written {
  position: Vector3
  quaternion: Quaternion
}

export interface PetSwayOptions {
  /** How much she swings: 1 as measured, 0 not at all. */
  strength: Ref<number>
}

export function usePetSway(options: PetSwayOptions) {
  const pendulum = createPendulum()
  let grab: PetGrabPoint | undefined
  let held = false
  let angle = 0
  let pointerX = 0
  let pointerY = 0
  let pixelsPerMeter = FALLBACK_PIXELS_PER_METER
  let lastTime: number | undefined
  /** Whether the pendulum still has to be hung, on the first frame of a hold, when the bones are known. */
  let pendingStart = false

  /** The pose of the hips before the swing, and what the swing wrote, to undo it if no animation writes them. */
  let base: Written | undefined
  let written: Written | undefined

  const pivot = new Vector3()
  const hipsWorld = new Vector3()
  const axis = new Vector3()
  const scale = new Vector3()
  const turn = new Matrix4()
  const move = new Matrix4()
  const matrix = new Matrix4()

  /** Starts a swing from a grabbed point, with the pointer at a point of the screen. */
  function start(point: PetGrabPoint, screenX: number, screenY: number) {
    grab = point
    held = true
    pointerX = screenX
    pointerY = screenY
    pendingStart = true
    lastTime = undefined
  }

  /** Follows the pointer, in pixels of the screen. */
  function moveTo(screenX: number, screenY: number) {
    pointerX = screenX
    pointerY = screenY
  }

  /** Lets go: the swing fades out, and she falls without swinging. */
  function release() {
    held = false
    pendingStart = false
  }

  /**
   * Puts the hips back as the animation left them, where no animation wrote them since the last swing. A clip can
   * move the hips and leave their turn alone, or the other way round, so each is checked apart: a part left as the
   * swing wrote it would take the swing again on top, frame after frame.
   */
  function undoLastSwing(hips: { position: Vector3, quaternion: Quaternion }) {
    if (base && written) {
      if (hips.position.equals(written.position))
        hips.position.copy(base.position)
      if (hips.quaternion.equals(written.quaternion))
        hips.quaternion.copy(base.quaternion)
    }
    base = undefined
    written = undefined
  }

  /**
   * Runs one frame of the swing and turns her hips. Call it from the frame hook.
   *
   * @param vrm - The model of the frame.
   * @param camera - The camera of the stage, whose line of sight she swings around.
   * @param measuredPixelsPerMeter - How many pixels one meter of the model takes on the screen, if known.
   */
  function onFrame(vrm: VRM, camera: Camera, measuredPixelsPerMeter?: number) {
    const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
    if (!hips?.parent)
      return
    undoLastSwing(hips)
    if (!grab || (!held && Math.abs(angle) < STILL_ANGLE)) {
      angle = 0
      grab = held ? grab : undefined
      return
    }

    const now = performance.now()
    const dt = lastTime === undefined ? 0 : (now - lastTime) / 1000
    lastTime = now
    if (measuredPixelsPerMeter && measuredPixelsPerMeter > 0)
      pixelsPerMeter = measuredPixelsPerMeter

    grab.box.updateWorldMatrix(true, false)
    pivot.copy(grab.local).applyMatrix4(grab.box.matrixWorld)
    hips.getWorldPosition(hipsWorld)
    // The pendulum runs in meters of the model, the stage scale taken out; the screen is y down, the pendulum y up.
    const stageScale = vrm.scene.getWorldScale(scale).y || 1
    const x = pointerX / pixelsPerMeter
    const y = -pointerY / pixelsPerMeter

    if (pendingStart) {
      pendulum.start(x, y, pivot.distanceTo(hipsWorld) / stageScale)
      pendingStart = false
    }
    if (held) {
      const swing = pendulum.step(x, y, dt) * ZONE_SWING[grab.zone] * Math.max(0, options.strength.value)
      angle = Math.min(MAX_SWING, Math.max(-MAX_SWING, swing))
    }
    else {
      angle *= Math.exp(-dt / RELEASE_FADE)
    }

    // Turn the hips about the pivot, around the line of sight: a positive angle swings her to the right of the screen.
    camera.getWorldDirection(axis).negate()
    turn.makeRotationAxis(axis, angle)
    matrix.makeTranslation(pivot.x, pivot.y, pivot.z)
      .multiply(turn)
      .multiply(move.makeTranslation(-pivot.x, -pivot.y, -pivot.z))
      .multiply(hips.matrixWorld)
    matrix.premultiply(move.copy(hips.parent.matrixWorld).invert())

    base = { position: hips.position.clone(), quaternion: hips.quaternion.clone() }
    matrix.decompose(hips.position, hips.quaternion, scale)
    written = { position: hips.position.clone(), quaternion: hips.quaternion.clone() }
  }

  return { start, moveTo, release, onFrame }
}
