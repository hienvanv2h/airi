<script setup lang="ts">
/**
 * The stage part of the desktop companion: grab the character by a hand, the body, the head or the hips and drag her;
 * let go and she falls onto the taskbar.
 *
 * The main process moves the window. This component finds what the pointer grabs, says when a drag starts and ends,
 * and keeps the main process told where her body is in the window. It also runs companion mode, see
 * `use-companion-mode`.
 */
import type { WidgetStage } from '@proj-airi/stage-ui/components/scenes'
import type { PerspectiveCamera } from 'three'

import type { DesktopPetBodyBounds, DesktopPetMotionState, DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { PetColliderSet } from './colliders'
import type { CompanionIsland } from './use-companion-mode'
import type { StageVrm as VRM } from './vrm-types'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaContext, useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useEventListener } from '@vueuse/core'
import { computed, onUnmounted, watch } from 'vue'

import { desktopPetGrabEnd, desktopPetGrabStart, desktopPetSetBodyBounds, desktopPetStateChanged } from '../../../shared/lunari/desktop-pet'
import { lunariPointerHeld } from '../shared/pointer-hold'
import { createPetColliders } from './colliders'
import { useDesktopPetSettings } from './settings'
import { useCompanionMode } from './use-companion-mode'
import { usePetReactions } from './use-pet-reactions'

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
/** A pixel at least this opaque, out of 255, shows the model. Upstream hit-tests with the same value. */
const MODEL_ALPHA = 10

const log = useLogg('lunari:desktop-pet').useGlobalConfig()
const settings = useDesktopPetSettings()
const grabStart = useElectronEventaInvoke(desktopPetGrabStart)
const grabEnd = useElectronEventaInvoke(desktopPetGrabEnd)
const setBodyBounds = useElectronEventaInvoke(desktopPetSetBodyBounds)
const eventa = useElectronEventaContext()

const viewer = computed(() => props.stage?.vrmViewer())
const companion = useCompanionMode({
  camera: () => viewer.value?.camera() as PerspectiveCamera | undefined,
  controlsIsland: () => props.controlsIsland,
  scale: settings.scale,
})

let motionState: DesktopPetMotionState = 'idle'

// === Reactions: her face now, her lines with the speech bubble ===

const reactions = usePetReactions({
  stage: () => viewer.value,
  // The speech bubble will say a line here.
  onReaction: (reaction) => {
    log.debug(`reaction ${reaction.trigger}${reaction.speak ? '' : ' (quiet)'}`)
  },
})

// === Hitboxes and body box, from the frame hook ===

let currentVrm: VRM | undefined
let colliders: PetColliderSet | undefined
let lastBounds: (DesktopPetBodyBounds & { at: number }) | undefined

function dropColliders() {
  colliders?.dispose()
  colliders = undefined
  currentVrm = undefined
}

/** Sends the box around her hitboxes to the main process, which keeps it inside the screen when she falls. */
function reportBodyBounds() {
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  if (!camera || !canvas || !colliders)
    return
  const now = performance.now()
  const interval = motionState === 'idle' ? BOUNDS_INTERVAL_IDLE_MS : BOUNDS_INTERVAL_MOVING_MS
  if (lastBounds && now - lastBounds.at < interval)
    return
  const box = colliders.bounds(canvas, camera)
  if (!box)
    return
  // The line of her soles at rest, raised by the sink: the main process puts it on the floor, so her soles sink that
  // deep. It hangs on the frame, not on her pose, so the window keeps still while she shifts her weight.
  const soleLine = colliders.restSoleLine(canvas, camera) ?? box.bottom
  const pixelsPerMeter = companion.pixelsPerMeter(canvas.getBoundingClientRect().height) ?? 0
  const bounds = { ...box, ground: soleLine - settings.footSink.value / 100 * pixelsPerMeter }
  const unchanged = lastBounds
    && Math.abs(lastBounds.left - bounds.left) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.top - bounds.top) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.right - bounds.right) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.bottom - bounds.bottom) < BOUNDS_MIN_CHANGE
    && Math.abs(lastBounds.ground - bounds.ground) < BOUNDS_MIN_CHANGE
  if (unchanged) {
    lastBounds!.at = now
    return
  }
  lastBounds = { ...bounds, at: now }
  void setBodyBounds(bounds).catch(error => log.withError(error).warn('could not report the body box'))
}

function onFrame(vrm: VRM) {
  // The camera comes first: the boxes project through it.
  companion.onFrame(vrm)
  if (vrm !== currentVrm) {
    dropColliders()
    currentVrm = vrm
    colliders = createPetColliders(vrm)
    colliders.setVisible(settings.showZones.value)
    log.log(`hitboxes ready: ${colliders.meshes.length} boxes`)
  }
  reportBodyBounds()
}

watch(viewer, (next, previous) => {
  previous?.setVrmFrameHook(undefined)
  dropColliders()
  companion.forgetModel()
  next?.setVrmFrameHook(onFrame)
}, { immediate: true })

watch(settings.showZones, visible => colliders?.setVisible(visible))

// === Grab, and the lock of the camera ===

interface Hold {
  pointerId: number
  /** Undefined for a press beside the zones. It still turns no camera, and a click with it shows the islands. */
  zone?: DesktopPetZone
  screenX: number
  screenY: number
  dragging: boolean
}

let hold: Hold | undefined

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
  if (!dragged) {
    // A click on the empty canvas, which the edges of the window can still take, leaves the islands hidden.
    if (zone || (clientX !== undefined && clientY !== undefined && drawsModelAt(clientX, clientY)))
      companion.showUi()
    return
  }
  if (!zone)
    return
  void grabEnd({ gravity: settings.gravity.value, throwStrength: settings.throwStrength.value })
    .catch(error => log.withError(error).warn('could not end the grab'))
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
  const zone = colliders?.pick(event.clientX, event.clientY, canvas, camera)
  hold = { pointerId: event.pointerId, zone, screenX: event.screenX, screenY: event.screenY, dragging: false }
  lunariPointerHeld.value = true
  // The window moves under the pointer during the drag. Capture keeps the release here if the pointer outruns it.
  canvas.setPointerCapture(event.pointerId)
}, { capture: true })

useEventListener(window, 'pointermove', (event: PointerEvent) => {
  if (!hold || event.pointerId !== hold.pointerId)
    return
  event.stopPropagation()
  if (hold.dragging)
    return
  if (Math.hypot(event.screenX - hold.screenX, event.screenY - hold.screenY) <= DRAG_DISTANCE)
    return
  hold.dragging = true
  if (!hold.zone)
    return
  log.debug(`grabbed by the ${hold.zone}`)
  void grabStart({ zone: hold.zone }).catch(error => log.withError(error).warn('could not start the grab'))
  reactions.onGrab(hold.zone)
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
  reactions.onStateChanged(change, previous)
  log.debug(`state ${change.state}${change.thrown ? ' (thrown)' : ''}${change.landing ? ` (landing ${change.landing})` : ''}`)
})

onUnmounted(() => {
  stopStateEvents?.()
  reactions.dispose()
  viewer.value?.setVrmFrameHook(undefined)
  dropColliders()
  if (hold)
    release(true)
})
</script>

<template>
  <div hidden data-lunari-module="desktop-pet" />
</template>
