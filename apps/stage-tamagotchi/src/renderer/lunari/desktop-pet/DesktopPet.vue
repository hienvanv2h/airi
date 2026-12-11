<script setup lang="ts">
/**
 * The stage part of the desktop companion: grab the character by a hand, the body, the head or the hips and drag her;
 * let go and she falls onto the taskbar.
 *
 * The main process moves the window. This component finds what the pointer grabs, says when a drag starts and ends,
 * and keeps the main process told where her feet are in the window.
 */
import type { WidgetStage } from '@proj-airi/stage-ui/components/scenes'

import type { DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { PetColliderSet } from './colliders'
import type { StageVrm as VRM } from './vrm-types'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaContext, useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useEventListener } from '@vueuse/core'
import { Vector3 } from 'three'
import { computed, onUnmounted, watch } from 'vue'

import { desktopPetGrabEnd, desktopPetGrabStart, desktopPetSetFeet, desktopPetStateChanged } from '../../../shared/lunari/desktop-pet'
import { lunariPointerHeld } from '../shared/pointer-hold'
import { createPetColliders } from './colliders'
import { useDesktopPetSettings } from './settings'

const props = defineProps<{
  stage?: InstanceType<typeof WidgetStage>
}>()

/** A pointer that moves farther than this is a drag. Upstream uses the same distance to tell a click. */
const DRAG_DISTANCE = 8
/** Feet reports stop at this rate, and skip changes smaller than `FEET_MIN_CHANGE` pixels. */
const FEET_INTERVAL_MS = 100
const FEET_MIN_CHANGE = 2

const log = useLogg('lunari:desktop-pet').useGlobalConfig()
const settings = useDesktopPetSettings()
const grabStart = useElectronEventaInvoke(desktopPetGrabStart)
const grabEnd = useElectronEventaInvoke(desktopPetGrabEnd)
const setFeet = useElectronEventaInvoke(desktopPetSetFeet)
const eventa = useElectronEventaContext()

const viewer = computed(() => props.stage?.vrmViewer())

// === Grab zones and feet, from the frame hook ===

let currentVrm: VRM | undefined
let colliders: PetColliderSet | undefined
let lastFeet: { x: number, y: number, at: number } | undefined
const feetWorld = new Vector3()
const hipsWorld = new Vector3()

function dropColliders() {
  colliders?.dispose()
  colliders = undefined
  currentVrm = undefined
}

/**
 * Reports the point under her feet, in window pixels: the ground below her hips.
 *
 * The ground is the origin of the model, where VRM puts the soles. So the point stays still while an idle clip moves
 * her legs, and it follows the camera and zoom the user picks in Settings.
 */
function reportFeet(vrm: VRM) {
  const camera = viewer.value?.camera()
  const canvas = viewer.value?.canvasElement()
  const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
  if (!camera || !canvas || !hips)
    return
  const now = performance.now()
  if (lastFeet && now - lastFeet.at < FEET_INTERVAL_MS)
    return

  vrm.scene.getWorldPosition(feetWorld)
  hips.getWorldPosition(hipsWorld)
  feetWorld.set(hipsWorld.x, feetWorld.y, hipsWorld.z).project(camera)
  const rect = canvas.getBoundingClientRect()
  const x = Math.min(Math.max(rect.left + (feetWorld.x + 1) / 2 * rect.width, 0), window.innerWidth)
  // A camera framed close cuts her legs off at the bottom of the window. Then that edge stands on the floor, so the part
  // of her that shows does not hover above the taskbar.
  const y = Math.min(rect.top + (1 - feetWorld.y) / 2 * rect.height, window.innerHeight)
  if (!Number.isFinite(x) || !Number.isFinite(y))
    return
  if (lastFeet && Math.abs(lastFeet.x - x) < FEET_MIN_CHANGE && Math.abs(lastFeet.y - y) < FEET_MIN_CHANGE) {
    lastFeet.at = now
    return
  }
  lastFeet = { x, y, at: now }
  void setFeet({ x, y }).catch(error => log.withError(error).warn('could not report the feet'))
}

function onFrame(vrm: VRM) {
  if (vrm !== currentVrm) {
    dropColliders()
    currentVrm = vrm
    colliders = createPetColliders(vrm)
    colliders.setVisible(settings.showZones.value)
    log.log(`grab zones ready: ${colliders.meshes.length} boxes`)
  }
  reportFeet(vrm)
}

watch(viewer, (next, previous) => {
  previous?.setVrmFrameHook(undefined)
  dropColliders()
  next?.setVrmFrameHook(onFrame)
}, { immediate: true })

watch(settings.showZones, visible => colliders?.setVisible(visible))

// === Grab ===

interface Hold {
  pointerId: number
  zone: DesktopPetZone
  screenX: number
  screenY: number
  dragging: boolean
}

let hold: Hold | undefined

function canvasOf(event: Event): HTMLCanvasElement | undefined {
  const canvas = viewer.value?.canvasElement()
  return canvas && event.target === canvas ? canvas : undefined
}

function release(dragged: boolean) {
  hold = undefined
  lunariPointerHeld.value = false
  if (!dragged)
    return
  void grabEnd({ gravity: settings.gravity.value, throwStrength: settings.throwStrength.value })
    .catch(error => log.withError(error).warn('could not end the grab'))
}

// NOTICE:
// These run in the capture phase of `window`, before the canvas. Upstream turns a canvas drag into a camera orbit and
// a press into a touch reaction. A press on a zone still reaches upstream, so a click keeps its reaction; only its
// moves stop here.
useEventListener(window, 'pointerdown', (event: PointerEvent) => {
  if (!event.isTrusted || !event.isPrimary || event.button !== 0)
    return
  const canvas = canvasOf(event)
  const camera = viewer.value?.camera()
  if (!canvas || !camera || !colliders)
    return
  const zone = colliders.pick(event.clientX, event.clientY, canvas, camera)
  if (!zone)
    return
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
  log.debug(`grabbed by the ${hold.zone}`)
  void grabStart({ zone: hold.zone }).catch(error => log.withError(error).warn('could not start the grab'))
}, { capture: true })

useEventListener(window, 'pointerup', (event: PointerEvent) => {
  if (!hold || event.pointerId !== hold.pointerId)
    return
  const dragged = hold.dragging
  if (dragged) {
    // The window followed the pointer, so the press reads as a click to upstream: both ends sit at the same spot of
    // the canvas. A cancel first ends the click and the orbit of upstream without a touch reaction.
    const canvas = viewer.value?.canvasElement()
    canvas?.dispatchEvent(new PointerEvent('pointercancel', { pointerId: event.pointerId, isPrimary: true, bubbles: true }))
  }
  release(dragged)
}, { capture: true })

useEventListener(window, 'pointercancel', (event: PointerEvent) => {
  if (event.isTrusted && hold && event.pointerId === hold.pointerId)
    release(hold.dragging)
}, { capture: true })

// A window that loses focus may never see the release, as when another app steals it mid-drag.
useEventListener(window, 'blur', () => {
  if (hold)
    release(hold.dragging)
})

const stopStateEvents = eventa.value.on(desktopPetStateChanged, (event) => {
  const change = event?.body
  if (change)
    log.debug(`state ${change.state}${change.thrown ? ' (thrown)' : ''}${change.landing ? ` (landing ${change.landing})` : ''}`)
})

onUnmounted(() => {
  stopStateEvents?.()
  viewer.value?.setVrmFrameHook(undefined)
  dropColliders()
  if (hold)
    release(hold.dragging)
})
</script>

<template>
  <div hidden data-lunari-module="desktop-pet" />
</template>
