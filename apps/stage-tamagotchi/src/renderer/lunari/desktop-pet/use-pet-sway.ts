/**
 * Swings her body while she hangs from the pointer, around the point she is held by, and turns it towards the way she
 * is dragged.
 *
 * The frame hook of lunari runs after the animation mixer and before the humanoid rig copies the normalized bones to
 * the model, so turning the normalized hips here turns her whole body, and her hair and skirt follow by their spring
 * bones. `vrm.scene` is left alone, so the line of her soles at rest, which the window stands on, does not move.
 */
import type { Camera, Quaternion } from 'three'
import type { Ref } from 'vue'

import type { DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { PetGrabPoint } from './colliders'
import type { Flight } from './flight'
import type { FloorContact } from './floor-contact'
import type { SeatMeasure } from './seat-measure'
import type { StageVrm as VRM } from './vrm-types'

import { Matrix4, Vector3 } from 'three'

import { COMPANION_SWING } from './companion-frame'
import { measureFloor } from './floor'
import { createFloorContact } from './floor-contact'
import { measureSeat } from './seat-measure'
import { createCarryTurn, createDragTurn, createPendulum, createSpring } from './sway'

/** How far each hold lets her swing: from a hand she hangs loose, from the head she barely swings. */
const ZONE_SWING: Record<DesktopPetZone, number> = { hand: 1, body: 1, hips: 0.7, head: 0.5 }
/** After a release the swing fades with this time constant, in seconds: nearly gone after half a second. */
const RELEASE_FADE = 0.12
/** Carried by the body or the hips she has farther to turn back. */
const CARRY_FADE = 0.16
/** Thrown, she turns about the point she was held by at first, and about her own middle after so long, in seconds. */
const FLIGHT_SHIFT = 0.25
/** How long the hold takes to move from her front to her back, in seconds. */
const CARRY_SHIFT = 0.35
/** A swing smaller than this, in radians, is over. */
const STILL_ANGLE = 1e-3
/** The widest swing at any strength, in radians: 50°, so a strong setting never turns her over. */
const MAX_SWING = 50 * Math.PI / 180
/** The same for a hold by an arm, which has her whole length under it: 30°, as wide as the window of the companion. */
const MAX_ARM_SWING = COMPANION_SWING
/** The widest turn at any strength, in radians: 60°, so she never shows her back. */
const MAX_TURN = 60 * Math.PI / 180
/** Her legs follow the swing on their own, and trail her body by no more than this, in radians: 22°. */
const MAX_LEG_LAG = 22 * Math.PI / 180
const LEG_FREQUENCY = 8
const LEG_DAMPING = 0.3
/** Pixels per meter of the model when the frame has not measured her yet. */
const FALLBACK_PIXELS_PER_METER = 190

interface Written {
  position: Vector3
  quaternion: Quaternion
}

function within(value: number, limit: number) {
  return Math.min(limit, Math.max(-limit, value))
}

/** She is carried by the body or the hips: turned to a side, and held at another point than the one that was hit. */
export interface PetCarry {
  /** The point she hangs from, in the space of the box that was hit. */
  local: Vector3
  /** How far the pointer came across the screen since the press, in pixels. */
  moved: number
  /** The side she turns to when the pointer does not move across: 1 is right. */
  fallback: number
  /** She turns round when she is dragged back far enough; else she keeps the side she was picked up with. */
  turnsBack: boolean
}

export interface PetSwayOptions {
  /** How much she swings: 1 as measured, 0 not at all. */
  strength: Ref<number>
  /** How she flies after a throw. */
  flight?: Flight
  /** How far she is turned to the side she walks to, in radians. */
  walk?: { readonly turn: number }
}

export function usePetSway(options: PetSwayOptions) {
  const pendulum = createPendulum()
  const dragTurn = createDragTurn()
  const carryTurn = createCarryTurn()
  const legs = createSpring(LEG_FREQUENCY, LEG_DAMPING)
  let grab: PetGrabPoint | undefined
  let carry: PetCarry | undefined
  /** How far the hold has moved to the point she is carried by, 0 to 1. */
  let shifted = 0
  let held = false
  /** She flies, or has just landed from a flight. */
  let flew = false
  /** She is turned to a side by a walk. */
  let walks = false
  /** How far the point she turns about has moved to her middle, 0 to 1. */
  let loosened = 0
  /** Caught in the air or on a walk, how far she still leans and is turned from it. */
  let leftAngle = 0
  let leftFacing = 0
  let angle = 0
  let facing = 0
  let legLag = 0
  let pointerX = 0
  let pointerY = 0
  let pixelsPerMeter = FALLBACK_PIXELS_PER_METER
  let lastTime: number | undefined
  /** Whether the pendulum still has to be hung, on the first frame of a hold, when the bones are known. */
  let pendingStart = false

  /** The pose of the hips before the swing, and what the swing wrote, to undo it if no animation writes them. */
  let base: Written | undefined
  let written: Written | undefined

  let measured: VRM | undefined
  let contact: FloorContact | undefined
  let seat: SeatMeasure | undefined

  const pivot = new Vector3()
  const hipsWorld = new Vector3()
  const axis = new Vector3()
  const up = new Vector3(0, 1, 0)
  const scale = new Vector3()
  const turn = new Matrix4()
  const face = new Matrix4()
  const move = new Matrix4()
  const matrix = new Matrix4()

  /** Starts a swing from a grabbed point, with the pointer at a point of the screen. */
  function start(point: PetGrabPoint, screenX: number, screenY: number, carried?: PetCarry) {
    grab = point
    carry = carried
    shifted = 0
    held = true
    leftAngle = flew ? angle : 0
    leftFacing = (flew || walks) && !carried ? facing : 0
    flew = false
    walks = false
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
  function restore(vrm: VRM) {
    contact?.restore()
    const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
    if (hips && base && written) {
      if (hips.position.equals(written.position))
        hips.position.copy(base.position)
      if (hips.quaternion.equals(written.quaternion))
        hips.quaternion.copy(base.quaternion)
    }
    base = undefined
    written = undefined
  }

  /** The point she hangs from, in the world, as her bones stand now. */
  function heldPoint({ box, local }: PetGrabPoint, into: Vector3) {
    box.updateWorldMatrix(true, false)
    into.copy(local)
    if (carry)
      into.lerp(carry.local, shifted * shifted * (3 - 2 * shifted))
    into.applyMatrix4(box.matrixWorld)
  }

  /**
   * Runs one frame of the swing and turns her hips. Call it from the frame hook, after `restore`.
   *
   * @param vrm - The model of the frame.
   * @param camera - The camera of the stage, whose line of sight she swings around.
   * @param measuredPixelsPerMeter - How many pixels one meter of the model takes on the screen, if known.
   * @returns The point she is held by, in the space of the stage, while she is held. The swing leaves it in place, so it
   * moves only as her pose does.
   */
  function onFrame(vrm: VRM, camera: Camera, measuredPixelsPerMeter?: number): Vector3 | undefined {
    const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
    if (!hips?.parent)
      return undefined
    // Once per model, as it comes on stage rather than on the first grab.
    if (vrm !== measured) {
      measured = vrm
      contact = options.flight && createFloorContact(vrm, measureFloor(vrm))
      seat = contact && measureSeat(vrm, contact)
    }
    const flies = !held && !!options.flight && (options.flight.flies || options.flight.isDown || options.flight.isSeated)
    walks = !held && !flies && !!options.walk?.turn
    if (!flies && !walks && ((!grab && !flew) || (!held && Math.max(Math.abs(angle), Math.abs(facing)) < STILL_ANGLE))) {
      angle = 0
      facing = 0
      legLag = 0
      flew = false
      grab = held ? grab : undefined
      return undefined
    }

    const now = performance.now()
    const dt = lastTime === undefined ? 0 : (now - lastTime) / 1000
    lastTime = now
    if (measuredPixelsPerMeter && measuredPixelsPerMeter > 0)
      pixelsPerMeter = measuredPixelsPerMeter

    if (flies && !flew) {
      flew = true
      loosened = 0
      options.flight!.start(-angle, facing)
    }
    hips.getWorldPosition(hipsWorld)
    if (grab) {
      if (carry)
        shifted = Math.min(1, shifted + dt / CARRY_SHIFT)
      heldPoint(grab, pivot)
    }
    else {
      pivot.copy(hipsWorld)
    }
    if (flew) {
      loosened = Math.min(1, loosened + dt / FLIGHT_SHIFT)
      pivot.lerp(hipsWorld, loosened * loosened * (3 - 2 * loosened))
    }
    // The pendulum runs in meters of the model, the stage scale taken out; the screen is y down, the pendulum y up.
    const stageScale = vrm.scene.getWorldScale(scale).y || 1
    const x = pointerX / pixelsPerMeter
    const y = -pointerY / pixelsPerMeter

    if (pendingStart && grab) {
      pendulum.start(x, y, pivot.distanceTo(hipsWorld) / stageScale)
      dragTurn.start(x)
      if (carry)
        carryTurn.start(x, carry.moved / pixelsPerMeter, carry.fallback, facing, carry.turnsBack)
      legs.reset()
      pendingStart = false
    }
    // Off her seat she still has to rise from it, in a hand or falling.
    if (flies || options.flight?.seat.share)
      options.flight!.step(dt)
    if (held && grab) {
      const strength = Math.max(0, options.strength.value)
      pendulum.setLength(pivot.distanceTo(hipsWorld) / stageScale)
      const swing = pendulum.step(x, y, dt) * ZONE_SWING[grab.zone] * strength
      // An arm slows the swing towards its end, rather than stop it dead there.
      angle = grab.zone === 'hand' ? MAX_ARM_SWING * Math.tanh(swing / MAX_ARM_SWING) : within(swing, MAX_SWING)
      // The strength is of the swing: being carried is a pose, whatever she swings.
      facing = carry ? carryTurn.step(x, dt) : within(dragTurn.step(x, dt) * strength, MAX_TURN)
      const keep = Math.exp(-dt / CARRY_FADE)
      leftAngle *= keep
      leftFacing *= keep
      angle += leftAngle
      facing += leftFacing
      legLag = within(legs.step(angle, dt) - angle, MAX_LEG_LAG)
    }
    else if (flies) {
      angle = -options.flight!.lean
      facing = options.flight!.turn
      // On the floor her legs lie still.
      legLag = within(legs.step(angle, dt) - angle, MAX_LEG_LAG) * (1 - options.flight!.laid) * (1 - options.flight!.seat.share)
    }
    else {
      const keep = Math.exp(-dt / (carry || flew ? CARRY_FADE : RELEASE_FADE))
      angle *= keep
      facing = walks ? options.walk!.turn : facing * keep
      legLag *= keep
    }

    // Turn the hips about the pivot, around the line of sight: a positive angle swings her to the right of the screen.
    camera.getWorldDirection(axis).negate()
    // Before that she turns about the line she hangs on: a positive turn faces her to the right of the screen.
    turn.makeRotationAxis(axis, angle).multiply(face.makeRotationAxis(up, facing))
    matrix.makeTranslation(pivot.x, pivot.y, pivot.z)
      .multiply(turn)
      .multiply(move.makeTranslation(-pivot.x, -pivot.y, -pivot.z))
      .multiply(hips.matrixWorld)
    matrix.premultiply(move.copy(hips.parent.matrixWorld).invert())

    base = { position: hips.position.clone(), quaternion: hips.quaternion.clone() }
    matrix.decompose(hips.position, hips.quaternion, scale)
    const laid = flies ? options.flight!.laid : 0
    const pose = laid > 0 ? options.flight!.pose : undefined
    const sits = options.flight?.seat
    if (contact && (pose || sits?.share)) {
      hips.updateWorldMatrix(false, true)
      if (pose)
        contact.apply(pose, laid, dt, camera)
      else if (sits)
        contact.apply(sits.pose, sits.share, dt, camera)
      // Rising from her seat moves the point she is held by.
      if (held && grab)
        heldPoint(grab, pivot)
    }
    written = { position: hips.position.clone(), quaternion: hips.quaternion.clone() }
    return held ? pivot : undefined
  }

  return {
    start,
    moveTo,
    release,
    restore,
    onFrame,
    /** How far she is turned from the camera, and how far her legs trail the swing, as of the last frame, in radians. */
    get facing() {
      return facing
    },
    get legLag() {
      return legLag
    },
    /** How she sits, once the model is measured. */
    get seat() {
      return seat
    },
    /** The floor, in the world, while she is down on it after a fall. Hair and skirt lie on it too. */
    get floor() {
      return options.flight?.isDown ? contact?.ground : undefined
    },
  }
}
