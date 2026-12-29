import type { PerspectiveCamera } from 'three'
import type { Ref } from 'vue'

import type { CompanionReach } from './companion-frame'
import type { StageVrm } from './vrm-types'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useEventListener } from '@vueuse/core'
import { onScopeDispose, watch } from 'vue'

import { desktopPetEnterCompanion, desktopPetExitCompanion } from '../../../shared/lunari/desktop-pet'
import { lunariStageClickThrough, lunariStageResizeLocked, lunariStageUiHidden } from '../shared/stage-ui'
import { aimCompanionCamera, frameFor, framePixelsPerMeter, measureReach, snapshotCamera } from './companion-frame'

/** How long the islands stay after a click on her, while the user does nothing with them. */
const UI_SHOWN_MS = 5000

/** What the companion needs of the controls island: whether the pointer is on it, and whether its menu is open. */
export interface CompanionIsland {
  readonly isOutside: boolean
  readonly overlayActive: boolean
}

/**
 * Companion mode of the stage window: a window that frames her from the soles to her raised hands, a camera fixed on
 * her front, and the islands hidden until a click on her.
 *
 * It starts with the module and stops with it. Stopping gives back the window and the camera as they were. The camera
 * settings of AIRI are never written: the camera is aimed again on every frame instead.
 */
export function useCompanionMode(options: {
  camera: () => PerspectiveCamera | undefined
  controlsIsland: () => CompanionIsland | undefined
  scale: Ref<number>
}) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const enter = useElectronEventaInvoke(desktopPetEnterCompanion)
  const exit = useElectronEventaInvoke(desktopPetExitCompanion)

  let measuredVrm: StageVrm | undefined
  let reach: CompanionReach | undefined
  let restoreCamera: (() => void) | undefined
  let hideTimer: ReturnType<typeof setTimeout> | undefined

  function resizeWindow() {
    if (!reach)
      return
    const frame = frameFor(reach, options.scale.value)
    log.log(`companion window ${frame.width}×${frame.height} for a ${reach.height.toFixed(2)} m model`)
    void enter(frame).catch(error => log.withError(error).warn('could not resize the window for companion mode'))
  }

  /** Runs on each frame of the model, from the frame hook. */
  function onFrame(vrm: StageVrm) {
    const camera = options.camera()
    if (!camera)
      return
    if (vrm !== measuredVrm) {
      measuredVrm = vrm
      reach = measureReach(vrm)
      resizeWindow()
    }
    if (!reach)
      return
    restoreCamera ??= snapshotCamera(camera)
    aimCompanionCamera(camera, vrm, reach)
  }

  watch(options.scale, resizeWindow)

  // === Islands ===

  function hideUi() {
    clearTimeout(hideTimer)
    hideTimer = undefined
    lunariStageUiHidden.value = true
  }

  function scheduleHide() {
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      const island = options.controlsIsland()
      // The countdown waits while the pointer is on the islands or their menu is open.
      if (island && (!island.isOutside || island.overlayActive)) {
        scheduleHide()
        return
      }
      hideUi()
    }, UI_SHOWN_MS)
  }

  /** Shows the islands for a few seconds, as after a click on her. */
  function showUi() {
    lunariStageUiHidden.value = false
    scheduleHide()
  }

  // A click in another app hides them at once. The menu of the islands is a window of its own, and opening it also
  // takes the focus, so an open menu keeps them.
  useEventListener(window, 'blur', () => {
    if (!lunariStageUiHidden.value && !options.controlsIsland()?.overlayActive)
      hideUi()
  })

  hideUi()
  lunariStageClickThrough.value = true
  lunariStageResizeLocked.value = true

  function stop() {
    clearTimeout(hideTimer)
    lunariStageUiHidden.value = false
    lunariStageClickThrough.value = false
    lunariStageResizeLocked.value = false
    restoreCamera?.()
    restoreCamera = undefined
    measuredVrm = undefined
    reach = undefined
    void exit().catch(error => log.withError(error).warn('could not give the window back its size'))
  }

  onScopeDispose(stop)

  return {
    onFrame,
    showUi,
    /** How many pixels of the canvas one meter of the model takes, or undefined before the model is measured. */
    pixelsPerMeter(canvasHeight: number) {
      return reach ? framePixelsPerMeter(reach, canvasHeight) : undefined
    },
    /** How tall the model stands, hair included, in meters, once it is measured. */
    get modelHeight() {
      return reach?.height
    },
    /** Drops the measures of the model, so the next frame takes them again, as for a new model. */
    forgetModel() {
      restoreCamera?.()
      restoreCamera = undefined
      measuredVrm = undefined
      reach = undefined
    },
  }
}
