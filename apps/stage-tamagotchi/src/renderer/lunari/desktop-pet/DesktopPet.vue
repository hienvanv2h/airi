<script setup lang="ts">
/**
 * The stage part of the desktop companion: grab the character by a hand, the body, the head or the hips and drag her;
 * let go and she falls onto the taskbar, or, put down on the top edge of a window, she sits on it. On the taskbar she
 * also walks.
 *
 * The main process moves the window. This component finds what the pointer grabs, says when a drag starts and ends,
 * and keeps the main process told where her body is in the window. It also runs companion mode, see
 * `use-companion-mode`.
 */
import type { WidgetStage } from '@proj-airi/stage-ui/components/scenes'
import type { Camera, PerspectiveCamera } from 'three'

import type { DesktopPetArm, DesktopPetBodyBounds, DesktopPetMotionState, DesktopPetSeat, DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { PackLine } from '../../../shared/lunari/desktop-pet-pack'
import type { PetBodyBox, PetColliderSet, PetGrabPoint } from './colliders'
import type { HangPose } from './hang-pose'
import type { PetChannelMessage } from './pet-channel'
import type { ReactionTrigger } from './reactions'
import type { SeatMoveKind } from './seat-moves'
import type { CompanionIsland } from './use-companion-mode'
import type { SaidLine } from './use-pet-reactions'
import type { PreparedVoice } from './use-pet-voice'
import type { StageVrm as VRM } from './vrm-types'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaContext, useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useBroadcastChannel, useEventListener } from '@vueuse/core'
import { Vector3 } from 'three'
import { computed, onUnmounted, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import SpeechBubble from './SpeechBubble.vue'

import { desktopPetComeDown, desktopPetFlies, desktopPetGrabEnd, desktopPetGrabStart, desktopPetMoveGrab, desktopPetSetBodyBounds, desktopPetStateChanged } from '../../../shared/lunari/desktop-pet'
import { lunariPointerHeld } from '../shared/pointer-hold'
import { lunariStageUiHidden } from '../shared/stage-ui'
import { attachBodyClearance } from './body-clearance'
import { carryZoneOf, turnsBackBy } from './carry-pose'
import { createPetColliders } from './colliders'
import { createFlight } from './flight'
import { attachHairFall } from './hair-fall'
import { createHangPose } from './hang-pose'
import { PET_CHANNEL } from './pet-channel'
import { isBackOnFloor, pickLine } from './reactions'
import { extraFor, lengthOf, nextSeatMove } from './seat-moves'
import { useDesktopPetSettings } from './settings'
import { attachSkirtCloth } from './skirt-cloth'
import { useCompanionMode } from './use-companion-mode'
import { useLineTiming } from './use-line-timing'
import { usePackMotions } from './use-pack-motions'
import { usePackVoices } from './use-pack-voices'
import { usePetReactions } from './use-pet-reactions'
import { usePetSway } from './use-pet-sway'
import { usePetVoice } from './use-pet-voice'
import { usePetWalk } from './use-pet-walk'
import { useScenarioPack } from './use-scenario-pack'
import { useSpeechBubble } from './use-speech-bubble'
import { createWalkSchedule, isAtRest, SEAT_QUIET, SEAT_WAITS } from './walk-schedule'

const props = defineProps<{
  stage?: InstanceType<typeof WidgetStage>
  controlsIsland?: CompanionIsland
}>()

/** A pointer that moves farther than this is a drag. Upstream uses the same distance to tell a click. */
const DRAG_DISTANCE = 8
/** How often the body box goes to the main process while she stands, and while she moves. */
const BOUNDS_INTERVAL_IDLE_MS = 100
const BOUNDS_INTERVAL_MOVING_MS = 33
/** Changes smaller than this, in pixels, are not sent. */
const BOUNDS_MIN_CHANGE = 1
/** Her motion ends so fast once her arm is led, in seconds, about as fast as the arm comes to the pointer. */
const LED_CALM_FADE = 0.35
const TAG_LED = 'lunari-led'
/** The point she is held by may drift this far from the pointer, in pixels, before the window makes up for it. */
const GRAB_MIN_SHIFT = 0.5
/** The gap between the pointer and that point as the drag began closes with this time constant, in seconds. */
const GRAB_GAP_FADE = 0.12
/** How far before her an arm passes that is led across her, in meters. */
const ARM_ROUND_BODY = 0.36
/** Turned to a side by more than this as she is put down, in radians, she sits facing that side. */
const SEAT_KEEPS_SIDE = 0.15
/** A pixel at least this opaque, out of 255, shows the model. Upstream hit-tests with the same value. */
const MODEL_ALPHA = 10
/** The module starts, and she stands this long, in seconds, before she falls to the floor if she is in the air. */
const COMES_DOWN_AFTER = 1
/** Sitting, she takes this much room to each side of her middle, as a part of her height. */
const SEAT_HALF_WIDTH = 0.15

const log = useLogg('lunari:desktop-pet').useGlobalConfig()
const settings = useDesktopPetSettings()
const grabStart = useElectronEventaInvoke(desktopPetGrabStart)
const grabEnd = useElectronEventaInvoke(desktopPetGrabEnd)
const moveGrab = useElectronEventaInvoke(desktopPetMoveGrab)
const setBodyBounds = useElectronEventaInvoke(desktopPetSetBodyBounds)
const comeDown = useElectronEventaInvoke(desktopPetComeDown)
const eventa = useElectronEventaContext()

const viewer = computed(() => props.stage?.vrmViewer())
const companion = useCompanionMode({
  camera: () => viewer.value?.camera() as PerspectiveCamera | undefined,
  controlsIsland: () => props.controlsIsland,
  scale: settings.scale,
})

let motionState: DesktopPetMotionState = 'idle'

// === Reactions and the speech bubble ===

const { locale } = useI18n()
const bubble = useSpeechBubble({ enabled: settings.speechBubble, aiReplies: settings.bubbleAiReplies })
const bubbleLine = bubble.line
/** The box of her head in the page, kept while the bubble shows. */
const headBox = shallowRef<PetBodyBox>()
const scenario = useScenarioPack({ activePack: settings.activePack, lineLanguage: settings.lineLanguage, appLocale: locale })
const lastLine = new Map<ReactionTrigger, number>()
// The lines of another pack count from scratch.
watch(scenario.pack, () => lastLine.clear())
const packVoices = usePackVoices(scenario.pack)
const voice = usePetVoice({ stage: () => viewer.value, volume: settings.reactionVolume })
// The AI takes over: a reaction voice stops, as its line leaves the bubble.
watch(bubble.aiActive, active => active && voice.stop())
const timing = useLineTiming(voice.blocking)
/** Grabs wait while she talks: the AI replies, or the line after a throw shows or still speaks. */
const talking = computed(() => bubble.busy.value || voice.blocking.value)

/**
 * Says a line: the bubble, and the voice when it is ready. Quiet while the AI replies.
 *
 * @returns Whether she said it.
 */
function performLine(line: PackLine, prepared: PreparedVoice | undefined, blocking: boolean) {
  if (bubble.aiActive.value)
    return false
  // The bubble stays until the voice is done, and a little after.
  bubble.sayReaction(line.text, blocking, prepared ? prepared.buffer.duration * 1000 + 300 : 0)
  if (prepared)
    voice.play(prepared, { blocking })
  else
    voice.stop()
  return true
}

/** Says a line of a trigger, after the wait the pack gives it. @returns The face and motion of the line, when she says it. */
function sayLine(trigger: ReactionTrigger): SaidLine | undefined {
  const lines = scenario.linesOf(trigger)
  const index = pickLine(lines, lastLine.get(trigger))
  if (index === undefined)
    return undefined
  lastLine.set(trigger, index)
  const line = lines[index]
  if (bubble.aiActive.value)
    return undefined
  // The line after a throw holds off grabs until it is said, so nothing cuts it off.
  timing.after(scenario.delayOf(trigger), () => performLine(line, line.voice ? packVoices.get(line.voice) : undefined, isBackOnFloor(trigger)))
  return { face: line.expression, motion: line.motion }
}

const packMotions = usePackMotions({ stage: () => viewer.value, pack: scenario.pack })
const flight = createFlight()
const walk = usePetWalk({
  stage: () => viewer.value,
  pixelsPerMeter: () => companion.pixelsPerMeter(viewer.value?.canvasElement()?.getBoundingClientRect().height ?? 0),
})
// A reply comes: she stops and turns back to the user.
watch(bubble.aiActive, active => active && walk.stop())
// The islands move with the window, away from the pointer that goes for them.
watch(lunariStageUiHidden, hidden => !hidden && walk.stop())
const walkSchedule = createWalkSchedule()
watch(settings.walkFrequency, (frequency) => {
  walkSchedule.setFrequency(frequency)
  if (frequency === 'never')
    walk.stop()
}, { immediate: true })
const seatSchedule = createWalkSchedule(Math.random, SEAT_WAITS, SEAT_QUIET)
watch(settings.seatMoveFrequency, frequency => seatSchedule.setFrequency(frequency), { immediate: true })
const sway = usePetSway({ strength: settings.swayStrength, flight, walk })
let hangPose: HangPose | undefined
/** She hangs in the pose of lunari: she was grabbed, and neither the line nor the pack brought a motion for it. */
let hangsLimp = false
/** She falls in the built-in motion, so a throw may stretch her out in flight. */
let fallsFreely = true
/** The motions for the reactions. A clip that starts may keep the pose it finds, so the hang pose steps aside first. */
const reactionMotions = {
  hang(lineMotion?: string) {
    hangPose?.restore()
    const moves = packMotions.hang(lineMotion)
    hangsLimp = !moves
    return moves
  },
  fall(lineMotion?: string) {
    hangPose?.restore()
    fallsFreely = !packMotions.hasFall(lineMotion)
    return packMotions.fall(lineMotion)
  },
  landLine(lineMotion?: string) {
    hangPose?.restore()
    return packMotions.landLine(lineMotion)
  },
  land() {
    hangPose?.restore()
    return packMotions.land()
  },
  getsUpIn: () => flight.isDown ? flight.land() : 0,
  rest() {
    hangPose?.restore()
    hangsLimp = false
    packMotions.rest()
  },
}

const reactions = usePetReactions({
  stage: () => viewer.value,
  cooldownOf: trigger => scenario.cooldownOf(trigger),
  lookOf: trigger => scenario.lookOf(trigger),
  hasLook: trigger => scenario.hasLook(trigger),
  motions: reactionMotions,
  onReaction: (reaction) => {
    log.debug(`reaction ${reaction.trigger}${reaction.speak ? '' : ' (quiet)'}`)
    // A line still to come belongs to a moment that is over.
    timing.drop()
    if (reaction.speak)
      return sayLine(reaction.trigger)
  },
})

// The editor plays a line on her: no cooldown, and nothing held off, since no grab waits on it.
const { data: petMessage, post: postPetMessage } = useBroadcastChannel<PetChannelMessage, PetChannelMessage>({ name: PET_CHANNEL })

/**
 * The faces the model on stage can show. The stage lists the emotions that have variants; the other emotions are those
 * the emote of upstream sets up with one face, kept if the model has them.
 */
// NOTICE: the names below mirror the emotion states that `useVRMEmote` (stage-ui-three, `composables/vrm/expression.ts`)
// starts with. The stage has no list of all its emotions; an emotion added later with one face is not offered here.
const SINGLE_FACE_EMOTIONS = ['happy', 'sad', 'angry', 'surprised', 'neutral', 'think', 'relaxed']
function modelFaces(): Record<string, string[]> {
  const stage = viewer.value
  if (!stage)
    return {}
  const variants = stage.expressionVariants ?? {}
  const faces: Record<string, string[]> = {}
  for (const emotion of SINGLE_FACE_EMOTIONS) {
    if (stage.supportsExpression(emotion))
      faces[emotion] = []
  }
  for (const [emotion, list] of Object.entries(variants))
    faces[emotion] = list.length > 1 ? [...list] : []
  return faces
}
/** The body clips of the model, without the clips lunari adds to it. */
function modelClips(): string[] {
  return (viewer.value?.motionClips ?? []).filter(name => !name.startsWith('lunari-'))
}

function postFaces() {
  postPetMessage({ type: 'faces', emotions: modelFaces(), clips: modelClips() })
}

watch(() => JSON.stringify([modelFaces(), modelClips()]), postFaces)

watch(petMessage, async (message) => {
  if (message?.type === 'faces-request') {
    postFaces()
    return
  }
  if (message?.type === 'preview-motion') {
    // A motion shows only while she stands and the AI is quiet, as a line does.
    if (motionState === 'idle' && !bubble.aiActive.value)
      await packMotions.previewState(message.packId, message.state, message.motion)
    return
  }
  if (message?.type !== 'preview-line')
    return
  const { packId, line, look, trigger } = message
  if (bubble.aiActive.value)
    return
  // A face shows only while she stands: held or flying, her face is the one of the drag.
  if (look && motionState === 'idle') {
    const lands = !trigger || isBackOnFloor(trigger)
    if (line?.motion && lands) {
      await packMotions.prepareLinePreview(packId, line.motion)
      reactions.perform(look, line.motion)
    }
    else {
      // The motion of a grab or a throw line is held a while, as the editor shows Held or Falling.
      const moves = line?.motion ? await packMotions.previewState(packId, trigger === 'throw' ? 'fall' : 'hang', line.motion) : false
      reactions.perform(look, undefined, moves)
    }
  }
  if (!line)
    return
  const prepared = line.voice
    ? await packVoices.prepare(packId, line.voice).catch((error) => {
        log.withError(error).warn(`could not play the voice ${line.voice} of pack ${packId}`)
        return undefined
      })
    : undefined
  performLine(line, prepared, false)
})

// === Hitboxes and body box, from the frame hook ===

let currentVrm: VRM | undefined
/** The model the hang pose is made for. */
let posedVrm: VRM | undefined
let colliders: PetColliderSet | undefined
let lastBounds: (DesktopPetBodyBounds & { at: number }) | undefined

function dropColliders() {
  colliders?.dispose()
  colliders = undefined
  currentVrm = undefined
}

/** A point of the stage in the window, in pixels. */
function inWindow(point: Vector3, canvas: HTMLElement, camera: Camera) {
  const rect = canvas.getBoundingClientRect()
  const { x, y } = point.project(camera)
  return { x: rect.left + (x + 1) / 2 * rect.width, y: rect.top + (1 - y) / 2 * rect.height }
}

/** Where she would sit in the window, and the room she needs over it. */
function seatInWindow(canvas: HTMLElement, camera: Camera): DesktopPetSeat | undefined {
  const pixelsPerMeter = companion.pixelsPerMeter(canvas.getBoundingClientRect().height)
  const height = companion.modelHeight
  if (!currentVrm || !sway.seat || !pixelsPerMeter || !height)
    return undefined
  const point = currentVrm.scene.localToWorld(new Vector3(0, sway.seat.height, 0))
  return { ...inWindow(point, canvas, camera), headroom: (height - sway.seat.lowered - sway.seat.height) * pixelsPerMeter, halfWidth: SEAT_HALF_WIDTH * height * pixelsPerMeter }
}

/** Where her hips are in the window now. */
function hipsInWindow() {
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  const hips = posedVrm?.humanoid?.getNormalizedBoneNode('hips')
  return camera && canvas && hips ? inWindow(hips.getWorldPosition(new Vector3()), canvas, camera) : undefined
}

/** Sends the box around her hitboxes to the main process, which keeps it inside the screen when she falls. */
function reportBodyBounds() {
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  if (!camera || !canvas || !colliders)
    return
  const now = performance.now()
  const interval = isAtRest(motionState) ? BOUNDS_INTERVAL_IDLE_MS : BOUNDS_INTERVAL_MOVING_MS
  if (lastBounds && now - lastBounds.at < interval)
    return
  const box = colliders.bounds(canvas, camera)
  if (!box)
    return
  // The line of her soles at rest, raised by the sink: the main process puts it on the floor, so her soles sink that
  // deep. It hangs on the frame, not on her pose, so the window keeps still while she shifts her weight.
  const soleLine = colliders.restSoleLine(canvas, camera) ?? box.bottom
  const pixelsPerMeter = companion.pixelsPerMeter(canvas.getBoundingClientRect().height) ?? 0
  const bounds = { ...box, ground: soleLine - settings.footSink.value / 100 * pixelsPerMeter, seat: seatInWindow(canvas, camera) }
  const unchanged = lastBounds
    && Math.abs(lastBounds.left - bounds.left) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.top - bounds.top) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.right - bounds.right) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.bottom - bounds.bottom) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.ground - bounds.ground) < BOUNDS_MIN_CHANGE
    && Math.abs((lastBounds.seat?.y ?? 0) - (bounds.seat?.y ?? 0)) < BOUNDS_MIN_CHANGE
  if (unchanged) {
    lastBounds!.at = now
    return
  }
  lastBounds = { ...bounds, at: now }
  void setBodyBounds(bounds).catch(error => log.withError(error).warn('could not report the body box'))
}

/** Follows her head while the bubble shows. Changes under half a pixel are dropped. */
function trackHead() {
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  if (!bubbleLine.value || !camera || !canvas || !colliders) {
    headBox.value = undefined
    return
  }
  const box = colliders.zoneBounds('head', canvas, camera)
  const last = headBox.value
  const moved = !box || !last
    || Math.abs(box.left - last.left) > 0.5 || Math.abs(box.top - last.top) > 0.5
    || Math.abs(box.right - last.right) > 0.5 || Math.abs(box.bottom - last.bottom) > 0.5
  if (moved)
    headBox.value = box
}

/** The press on the canvas now. */
interface Hold {
  pointerId: number
  /** Undefined for a press beside the zones. It still turns no camera, and a click with it shows the islands. */
  zone?: DesktopPetZone
  /** Where on the zone she is held, which she swings around. */
  grab?: PetGrabPoint
  /** She is held by an arm: it follows the pointer first, and she is grabbed once the main process lifts her. */
  byArm?: 'left' | 'right'
  screenX: number
  screenY: number
  /** Where the press was on the screen, across. */
  pressX: number
  /** The pointer in the window as it last moved. */
  clientX: number
  clientY: number
  dragging: boolean
  /** She reacted to this hold already. Led by an arm, one hold may lift her many times. */
  reacted: boolean
}

let hold: Hold | undefined

let lastFrame: number | undefined
/** How far the pointer was from the point she is held by as she was grabbed. It fades, so she never jumps to it. */
let grabGap: { x: number, y: number } | undefined
/** Where the main process has that point in the window. */
let sentPoint: { x: number, y: number } | undefined

/**
 * Keeps the point she is held by under the pointer: her pose moves it in the window, as when a hanging hand is pulled
 * up over her head, and the main process moves the window the other way.
 */
function keepUnderPointer(point: Vector3 | undefined, canvas: HTMLElement, camera: Camera, dt: number) {
  if (!point || !hold?.dragging) {
    grabGap = undefined
    sentPoint = undefined
    return
  }
  const rect = canvas.getBoundingClientRect()
  const { x, y } = point.clone().project(camera)
  const at = { x: rect.left + (x + 1) / 2 * rect.width, y: rect.top + (1 - y) / 2 * rect.height }
  grabGap ??= { x: hold.clientX - at.x, y: hold.clientY - at.y }
  const next = { x: at.x + grabGap.x, y: at.y + grabGap.y }
  const keep = Math.exp(-dt / GRAB_GAP_FADE)
  grabGap.x *= keep
  grabGap.y *= keep
  if (sentPoint && Math.hypot(next.x - sentPoint.x, next.y - sentPoint.y) < GRAB_MIN_SHIFT)
    return
  sentPoint = next
  void moveGrab(next).catch(error => log.withError(error).warn('could not keep her hand under the pointer'))
}

/** What leads her arm while she is held by it and still stands: the pointer, in the view of the camera. */
function armLead(camera: Camera | undefined, canvas: HTMLElement | undefined) {
  if (!hold?.dragging || !hold.byArm || !hold.grab || motionState !== 'idle' || !camera || !canvas)
    return undefined
  const rect = canvas.getBoundingClientRect()
  const pointer = { x: (hold.clientX - rect.left) / rect.width * 2 - 1, y: 1 - (hold.clientY - rect.top) / rect.height * 2 }
  return { box: hold.grab.box, local: hold.grab.local, pointer, camera }
}

/** Her motion waits while her arm is led. */
let armCalms = false

/**
 * Ends the motion she plays while she stands and her arm is led: the clip would bend the part of the arm below the hand
 * that leads it, as one with a hand on her hip does. She rests until she is let go, or a motion for the grab takes over.
 */
function calmForArm() {
  if (hold?.dragging && hold.byArm) {
    if (motionState === 'idle')
      armCalms = viewer.value?.restMotion(TAG_LED, LED_CALM_FADE) ?? false
  }
  else if (armCalms) {
    armCalms = false
    viewer.value?.releaseMotion(TAG_LED)
  }
}

/** Her shoulder in the window and the reach of the arm she is held by, for the main process to tell when it lifts her. */
function heldArm(): DesktopPetArm | undefined {
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  const shoulder = hold?.byArm && posedVrm?.humanoid?.getNormalizedBoneNode(`${hold.byArm}UpperArm`)
  if (!hold?.byArm || !hold.grab || !hangPose || !shoulder || !camera || !canvas)
    return undefined
  const rect = canvas.getBoundingClientRect()
  const pixelsPerMeter = companion.pixelsPerMeter(rect.height)
  if (!pixelsPerMeter)
    return undefined
  const at = shoulder.getWorldPosition(new Vector3()).project(camera)
  return {
    x: rect.left + (at.x + 1) / 2 * rect.width,
    y: rect.top + (1 - at.y) / 2 * rect.height,
    reach: hangPose.reachOf(hold.byArm, hold.grab) * pixelsPerMeter,
    // She faces the viewer, so her left arm is to the right of her.
    across: (hold.byArm === 'left' ? -1 : 1) * ARM_ROUND_BODY * pixelsPerMeter,
    upper: hangPose.holdsUpperArm(hold.byArm, hold.grab),
  }
}

/** Whether something keeps her from acting by herself: a hand, a line, a reaction, or the user at the islands. */
function isKept() {
  return !isAtRest(motionState) || !!hold || talking.value || flight.isDown || !lunariStageUiHidden.value || viewer.value?.motionMode === 'hold'
}

let lastSeatMove: SeatMoveKind | undefined

/** She moves a little where she sits on a window. */
function moveOnSeat() {
  const kind = nextSeatMove(lastSeatMove)
  const extra = extraFor(kind)
  if (!flight.moveOnSeat(kind, extra))
    return
  lastSeatMove = kind
  seatSchedule.next()
  log.log(`on her seat: ${kind}, ${lengthOf({ kind, extra }).toFixed(1)} s`)
}

async function goForWalk() {
  walkSchedule.next()
  log.log(`walk: ${await walk.start() ? 'she goes' : 'she stays'}`)
}

/** How long she has stood since the module started, in seconds, until she came down once or the user moved her. */
let stoodFor: number | undefined = 0

/**
 * Brings her to the floor once, as the module starts: the app may have closed while she sat on a window, and opens her
 * at the same place, in the air. With gravity off she stays there, as after a release.
 */
function comeDownOnce(dt: number) {
  if (stoodFor === undefined || !companion.framed)
    return
  if (motionState !== 'idle' || hold?.dragging) {
    stoodFor = undefined
    return
  }
  // A window that was covered, or just made, counts from its next frames.
  stoodFor += Math.min(dt, 0.1)
  if (stoodFor < COMES_DOWN_AFTER)
    return
  stoodFor = undefined
  if (settings.gravity.value)
    void comeDown().then(falls => falls && log.log('she stood in the air, and falls to the floor')).catch(error => log.withError(error).warn('could not bring her to the floor'))
}

const wind = new Vector3()
const upView = new Vector3()

/** Which way the air blows her hair in a flight, in the space of the stage. */
function airOnHair() {
  const camera = viewer.value?.camera()
  const { x, y } = flight.wind
  if (!camera || !flight.flies)
    return undefined
  wind.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(x)
  return wind.addScaledVector(upView.setFromMatrixColumn(camera.matrixWorld, 1), y)
}

function onFrame(vrm: VRM) {
  const now = performance.now()
  const dt = lastFrame === undefined ? 0 : (now - lastFrame) / 1000
  lastFrame = now
  if (vrm !== posedVrm) {
    posedVrm = vrm
    hangPose = createHangPose(vrm)
  }
  // Her own turn goes off first: the camera stands in front of the hips as the clip has them, and would follow it.
  walk.restore()
  sway.restore(vrm)
  hangPose?.restore()
  // The camera comes before the boxes, which project through it.
  walk.onFrame(vrm, motionState === 'idle' && !hold?.dragging && !flight.isDown, dt)
  companion.onFrame(vrm, walk.shows)
  // A clip that starts keeps the pose it finds, so it comes while the pose of the drag is off.
  calmForArm()
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  // A press that took no hold of her, as during a fall, leaves the pose alone.
  const side = hold?.dragging && hold.zone ? undefined : flight.pose
  hangPose?.apply(side
    ? { hangs: true, arm: undefined, side }
    : { hangs: hangsLimp && hold?.dragging === true, arm: hold?.byArm, grip: hold?.grab, lead: armLead(camera, canvas), carry: carryZoneOf(hold?.zone) }, dt, sway.legLag, sway.facing)
  if (camera && canvas) {
    const point = sway.onFrame(vrm, camera, companion.pixelsPerMeter(canvas.getBoundingClientRect().height))
    keepUnderPointer(point, canvas, camera, dt)
  }
  walk.lookBack(vrm)
  // A small move of hers, as a look around, ends first.
  const calm = viewer.value?.motionMode === 'base'
  const sits = motionState === 'seated'
  if (walkSchedule.update(dt, sits || isKept()) && calm)
    void goForWalk()
  // The wait for the next one starts as the last one ends.
  if (sits && !flight.seat.pose.move && seatSchedule.update(dt, isKept()) && calm)
    moveOnSeat()
  voice.onFrame()
  packMotions.setVrm(vrm)
  if (vrm !== currentVrm) {
    dropColliders()
    currentVrm = vrm
    colliders = createPetColliders(vrm)
    colliders.setVisible(settings.showZones.value)
    log.log(`hitboxes ready: ${colliders.meshes.length} boxes`)
    if (attachSkirtCloth(vrm, () => vrm === posedVrm ? sway.floor : undefined, () => vrm === posedVrm ? flight.seat.share : 0))
      log.log('her skirt is cloth')
    if (attachHairFall(vrm, () => ({ bent: vrm === posedVrm ? (flight.flies ? 1 : hangPose?.carried() ?? 0) : 0, held: vrm === posedVrm && hold?.dragging === true, wind: vrm === posedVrm ? airOnHair() : undefined, floor: vrm === posedVrm ? sway.floor : undefined, turn: vrm === posedVrm && walk.shows ? walk.turn : undefined })))
      log.log('her hair falls when she is bent over')
    if (attachBodyClearance(vrm, side => vrm === posedVrm ? hangPose?.shownOn(side) ?? 0 : 0))
      log.log('her arms stay out of her body')
  }
  reportBodyBounds()
  comeDownOnce(dt)
  trackHead()
}

watch(viewer, (next, previous) => {
  previous?.setVrmFrameHook(undefined)
  dropColliders()
  companion.forgetModel()
  next?.setVrmFrameHook(onFrame)
}, { immediate: true })

watch(settings.showZones, visible => colliders?.setVisible(visible))

// === Grab, and the lock of the camera ===

function canvasOf(event: Event): HTMLCanvasElement | undefined {
  const canvas = viewer.value?.canvasElement()
  return canvas && event.target === canvas ? canvas : undefined
}

/** Whether the model is drawn at a point of the window, hair and clothes included, not only where a hitbox is. */
function drawsModelAt(clientX: number, clientY: number) {
  const read = props.stage?.readRenderTargetRegionAtClientPoint(clientX, clientY, 0)
  return read ? read.data[3] >= MODEL_ALPHA : false
}

function release(dragged: boolean, clientX?: number, clientY?: number) {
  const zone = hold?.zone
  hold = undefined
  lunariPointerHeld.value = false
  sway.release()
  if (!dragged) {
    // A click on the empty canvas, which the edges of the window can still take, leaves the islands hidden.
    if (zone || (clientX !== undefined && clientY !== undefined && drawsModelAt(clientX, clientY)))
      companion.showUi()
    return
  }
  if (!zone)
    return
  void grabEnd({ gravity: settings.gravity.value, throwStrength: settings.throwStrength.value, hips: settings.sitOnWindows.value ? hipsInWindow() : undefined })
    .catch(error => log.withError(error).warn('could not end the grab'))
}

/** The side of the screen with more room beside a point of it: 1 is right. */
function towardsMiddle(screenX: number) {
  const { availLeft = 0, availWidth } = window.screen as Screen & { availLeft?: number }
  return screenX < availLeft + availWidth / 2 ? 1 : -1
}

/** She hangs from the pointer now: she reacts, and starts to swing. */
function takeHold() {
  if (!hold?.zone || !hold.grab)
    return
  reactions.onGrab(hold.zone, hold.reacted)
  hold.reacted = true
  const zone = carryZoneOf(hold.zone)
  sway.start(hold.grab, hold.screenX, hold.screenY, zone && hangPose && hangsLimp
    ? { local: hangPose.carriedBy(zone, hold.grab), moved: hold.screenX - hold.pressX, fallback: towardsMiddle(hold.screenX), turnsBack: turnsBackBy(zone, settings.turnBack.value) }
    : undefined)
}

// NOTICE:
// These run in the capture phase of `window`, before the canvas. Upstream turns a canvas drag into a camera orbit and
// a press into a touch reaction. A press still reaches upstream, so a click keeps its reaction; its moves stop here.
useEventListener(window, 'pointerdown', (event: PointerEvent) => {
  if (!event.isTrusted || !event.isPrimary || event.button !== 0)
    return
  const canvas = canvasOf(event)
  const camera = viewer.value?.camera()
  if (!canvas || !camera)
    return
  // While she talks or gets up after a fall, a press on her moves nothing, so her words are never cut off. A click still reaches upstream.
  const grab = talking.value || flight.isDown ? undefined : colliders?.pick(event.clientX, event.clientY, canvas, camera)
  hold = {
    pointerId: event.pointerId,
    zone: grab?.zone,
    grab,
    byArm: grab && hangPose?.armOf(grab.box),
    screenX: event.screenX,
    screenY: event.screenY,
    pressX: event.screenX,
    clientX: event.clientX,
    clientY: event.clientY,
    dragging: false,
    reacted: false,
  }
  lunariPointerHeld.value = true
  // The window moves under the pointer during the drag. Capture keeps the release here if the pointer outruns it.
  canvas.setPointerCapture(event.pointerId)
}, { capture: true })

useEventListener(window, 'pointermove', (event: PointerEvent) => {
  if (!hold || event.pointerId !== hold.pointerId)
    return
  event.stopPropagation()
  hold.clientX = event.clientX
  hold.clientY = event.clientY
  if (hold.dragging) {
    hold.screenX = event.screenX
    hold.screenY = event.screenY
    sway.moveTo(event.screenX, event.screenY)
    return
  }
  if (Math.hypot(event.screenX - hold.screenX, event.screenY - hold.screenY) <= DRAG_DISTANCE)
    return
  hold.screenX = event.screenX
  hold.screenY = event.screenY
  hold.dragging = true
  // Pressed while she flew, but she hit the floor before the pointer moved.
  if (flight.isDown)
    hold.zone = hold.grab = hold.byArm = undefined
  if (!hold.zone)
    return
  log.debug(`grabbed by the ${hold.zone}`)
  void grabStart({ zone: hold.zone, arm: heldArm() }).catch(error => log.withError(error).warn('could not start the grab'))
  // Held by an arm she may still stand: the main process says when she is lifted.
  if (!hold.byArm)
    takeHold()
}, { capture: true })

useEventListener(window, 'pointerup', (event: PointerEvent) => {
  if (!hold || event.pointerId !== hold.pointerId)
    return
  const dragged = hold.dragging
  if (dragged) {
    // After a drag both ends of the press can sit at the same spot of the canvas, as the window followed the pointer, so
    // upstream would take it for a click. A cancel first ends its click and its orbit without a touch reaction.
    const canvas = viewer.value?.canvasElement()
    canvas?.dispatchEvent(new PointerEvent('pointercancel', { pointerId: event.pointerId, isPrimary: true, bubbles: true }))
  }
  release(dragged, event.clientX, event.clientY)
}, { capture: true })

useEventListener(window, 'pointercancel', (event: PointerEvent) => {
  if (event.isTrusted && hold && event.pointerId === hold.pointerId)
    release(true)
}, { capture: true })

// The wheel would zoom the camera, which companion mode keeps fixed.
useEventListener(window, 'wheel', (event: WheelEvent) => {
  if (canvasOf(event))
    event.stopPropagation()
}, { capture: true, passive: true })

// A window that loses focus may never see the release, as when another app steals it mid-drag.
useEventListener(window, 'blur', () => {
  if (hold)
    release(true)
})

const stopStateEvents = eventa.value.on(desktopPetStateChanged, (event) => {
  const change = event?.body
  if (!change)
    return
  const previous = motionState
  motionState = change.state
  walk.onStateChanged(change)
  if (change.state === 'walking' || (previous === 'walking' && change.state === 'idle')) {
    log.debug(`state ${change.state}${change.walk?.stops ? ' (stops)' : ''}`)
    return
  }
  // A flight ends on the floor or in a hand; its first step comes after the state. A fall goes on until she has got up.
  if (change.landing)
    flight.land()
  else if (change.state === 'grabbed' || (change.state === 'idle' && previous === 'seated') || (change.state === 'falling' && previous !== 'falling'))
    flight.end()
  else if (change.state === 'seated')
    flight.sit(Math.abs(sway.facing) > SEAT_KEEPS_SIDE ? (sway.facing > 0 ? 1 : -1) : towardsMiddle(window.screenX + window.innerWidth / 2))
  reactions.onStateChanged(change, previous)
  if (hold?.dragging && hold.byArm && change.state === 'grabbed')
    takeHold()
  // Set down on her feet by the arm: it follows the pointer again.
  if (hold?.byArm && change.state === 'idle')
    sway.release()
  log.debug(`state ${change.state}${change.thrown ? ' (thrown)' : ''}${change.landing ? ` (landing ${change.landing})` : ''}`)
})

const stopFlightEvents = eventa.value.on(desktopPetFlies, (event) => {
  // A pack with a motion for the fall, or one for the line, moves her itself.
  if (event?.body && motionState === 'falling' && fallsFreely)
    flight.fly(event.body)
})

onUnmounted(() => {
  stopStateEvents?.()
  stopFlightEvents?.()
  walk.dispose()
  if (armCalms)
    viewer.value?.releaseMotion(TAG_LED)
  reactions.dispose()
  packMotions.dispose()
  viewer.value?.setVrmFrameHook(undefined)
  dropColliders()
  if (hold)
    release(true)
})
</script>

<template>
  <div hidden data-lunari-module="desktop-pet" />
  <SpeechBubble :line="bubbleLine" :head="headBox" />
</template>
