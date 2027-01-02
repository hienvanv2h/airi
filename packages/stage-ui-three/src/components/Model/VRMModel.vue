<script setup lang="ts">
/*
  * - Core component for loading and displaying VRM model
  * - Load model, get some geometry data for initialisation
  * - Shader injection and rendering setting
  * - Load & initialise animation
*/

import type { VRM } from '@pixiv/three-vrm'
import type {
  AnimationClip,
  Group,
  Material,
  Object3D,
  PerspectiveCamera,
  ShaderMaterial,
  SphericalHarmonics3,
  Texture,
  WebGLRenderer,
} from 'three'

import type {
  VrmDisposeHookContext,
  VrmFrameHookContext,
  VrmHook,
  VrmLoadHookContext,
  VrmMaterialHookContext,
} from '../../composables/vrm/hooks'
import type { VrmInteractionColliderSet } from '../../composables/vrm/interaction'
import type { SceneBootstrap, TrackingMode, Vec3 } from '../../stores/model-store'
import type { VrmLifecycleReason } from '../../trace'
import type { ManagedVrmInstance } from './vrm-instance-cache'

import { VRMUtils } from '@pixiv/three-vrm'
import { useLoop, useTresContext } from '@tresjs/core'
import { until } from '@vueuse/core'
import {
  AnimationMixer,
  Box3,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Raycaster,

  SRGBColorSpace,
  Vector3,
} from 'three'
import {
  computed,
  onMounted,
  onUnmounted,
  ref,

  shallowRef,

  toRef,
  toRefs,
  watch,

} from 'vue'

import { useVRMEyeFocusFor } from '../../composables/eye-tracking'
import {
  createIblProbeController,
  injectDiffuseIBL,
  normalizeEnvMode,
  updateNprShaderSetting,
} from '../../composables/shader/ibl'
// From stage-ui-three package
import {
  clipFromVRMAnimation,
  loadVRMAnimation,
  reAnchorRootPositionTrack,
  useBlink,
  useIdleEyeSaccades,
} from '../../composables/vrm/animation'
import { loadVrm } from '../../composables/vrm/core'
import { useVRMEmote } from '../../composables/vrm/expression'
import { createVrmInteractionColliders } from '../../composables/vrm/interaction'
import { resolveInternalVrmHooks } from '../../composables/vrm/internal-hooks'
import { useVRMLipSync } from '../../composables/vrm/lip-sync'
import { useVRMMotion } from '../../composables/vrm/motion'
import {
  createThreeRendererMemorySnapshot,
  createVrmSceneSummarySnapshot,
  getStageThreeRuntimeTraceContext,
  isStageThreeRuntimeTraceEnabled,
  stageThreeTraceVrmDisposeEndEvent,
  stageThreeTraceVrmDisposeStartEvent,
  stageThreeTraceVrmLoadEndEvent,
  stageThreeTraceVrmLoadErrorEvent,
  stageThreeTraceVrmLoadStartEvent,
  stageThreeTraceVrmUpdateFrameEvent,
} from '../../trace'
import {
  clearManagedVrmInstance,
  stashManagedVrmInstance,
  takeManagedVrmInstance,
} from './vrm-instance-cache'

/*
  * Props:
  * - modelId: stable display model identity
  * - modelSrc: model src string to load model asset
  * - idleAnimation: animation src for model
  * - loadAnimations: TBC
  * - paused: if the animation is paused
  * - nprIrrSH: Spherical Harmonics computed from the sky box, used for IBL
  *
  * - modelOffset: The placing offset of model (x, y, z)
  * - modelRotationY: The rotation of the model (y-axis)
*/
const props = withDefaults(defineProps<{
  /** The context that creates the lip sync node. It must be the context of the played speech. */
  audioContext?: AudioContext
  /** Connects the lip sync node to the played speech and returns the disconnection. */
  connectSpeech?: (node: AudioNode) => () => void
  /** Whether speech is currently audible. Required when `connectSpeech` is set. */
  speechActive?: boolean
  cursorPosition?: { x: number, y: number }
  /** The stable identity of the last model that completed scene binding. */
  lastCommittedModelId?: string
  /** Stable display model identity. Runtime resource URLs can change across reloads. */
  modelId: string
  modelSrc?: string
  idleAnimation: string
  // loadAnimations?: string[]
  paused?: boolean

  envSelect: string
  skyBoxIntensity: number
  nprIrrSH?: SphericalHarmonics3 | null

  modelOffset: Vec3
  modelRotationY: number
  trackingMode: TrackingMode
  eyeHeight: number
  screenBoundingBox: () => { top: number, left: number, width: number, height: number }
  cameraPosition: Vec3

  camera: PerspectiveCamera
}>(), {
  paused: false,
})
/*
  * Emits:
  * - model-core-loading-progress
  * - model-core-error
  * - model-core-ready
  *
*/
const emit = defineEmits<{
  (e: 'loadingProgress', value: number): void
  (e: 'loadStart', value: 'initial-load' | 'model-reload' | 'model-switch'): void
  (e: 'sceneBootstrap', value: SceneBootstrap): void

  (e: 'error', value: unknown): void
  (e: 'loaded', value: string): void
}>()

const {
  audioContext,
  connectSpeech,
  lastCommittedModelId,
  modelId,
  modelSrc,
  idleAnimation,
  // loadAnimations, // TBC
  paused,

  envSelect,
  skyBoxIntensity,
  nprIrrSH,

  modelOffset,
  modelRotationY,
  eyeHeight,

  camera,
} = toRefs(props)

// Model and scene ref
const { renderer, scene } = useTresContext()
const vrm = shallowRef<VRM>()
const vrmGroup = shallowRef<Group>()
/** Height of the loaded model in world units, measured when the scene is built. */
const modelHeight = shallowRef(0)
/** Scratch for {@link headAnchor}, so a rendered frame allocates nothing. */
const headPosition = new Vector3()
const headUp = new Vector3()
const modelLoaded = ref<boolean>(false)
const interactionColliders = shallowRef<VrmInteractionColliderSet>()

let loadSequence = 0
// for eye tracking modes
const raycaster = new Raycaster()

// Animation related ref
const vrmAnimationMixer = ref<AnimationMixer>()
const { onBeforeRender, stop, start } = useLoop()

const vrmHooks: readonly VrmHook[] = resolveInternalVrmHooks()
type VrmFrameRuntimeHook = (vrm: VRM, delta: number) => void
const vrmFrameRuntimeHook = shallowRef<VrmFrameRuntimeHook>()
let disposeBeforeRenderLoop: (() => void | undefined) | undefined

// material type with optional update function for per-frame update, used for three-vrm's MToon material and custom shader materials with IBL injection
type UpdatableMaterial = Material & {
  update?: (delta: number) => void
}

// Expressions
const blink = useBlink()
const idleEyeSaccades = useIdleEyeSaccades()
// shallowRef: the composable object must stay non-reactive, otherwise Vue
// deep-unwraps nested refs/computed (e.g. isEmoteActive) and breaks reads
// like vrmEmote.value.isEmoteActive.value in the render loop.
const vrmEmote = shallowRef<ReturnType<typeof useVRMEmote>>()
// Body clips on the mixer: base idle, fidgets and held clips.
const vrmMotion = shallowRef<ReturnType<typeof useVRMMotion>>()
const vrmLipSync = useVRMLipSync(audioContext, connectSpeech, toRef(props, 'speechActive'))

// #region lunari:desktop-pet — a mouth driven from outside, such as a voice that is not speech
/** The weights of the mouth expressions, by name, while lunari plays a voice. They win over lip sync and the emote. */
type VisemeOverride = Partial<Record<'aa' | 'ih' | 'ou' | 'ee' | 'oh', number>>
const VISEME_NAMES = ['aa', 'ih', 'ou', 'ee', 'oh'] as const
let visemeOverride: VisemeOverride | undefined
let visemeOverrideWritten = false

/**
 * Writes the outside mouth weights, after lip sync and before the emote. Once they go, the mouth closes once:
 * nothing else writes it back when the face is neutral.
 *
 * @returns Whether the mouth belongs to the override this frame, so the emote leaves it alone.
 */
function applyVisemeOverride(vrm: VRM | undefined) {
  const expressions = vrm?.expressionManager
  if (!expressions)
    return false
  if (visemeOverride) {
    for (const name of VISEME_NAMES)
      expressions.setValue(name, visemeOverride[name] ?? 0)
    visemeOverrideWritten = true
    return true
  }
  if (visemeOverrideWritten) {
    for (const name of VISEME_NAMES)
      expressions.setValue(name, 0)
    visemeOverrideWritten = false
  }
  return false
}
// #endregion lunari:desktop-pet

// For sky box update
const nprProgramVersion = ref(0)
// For MToon IBL
let airiIblProbe: ReturnType<typeof createIblProbeController> | null = null
const stageThreeRuntimeTraceContext = getStageThreeRuntimeTraceContext()

function measureFrameStep(enabled: boolean, fn: () => void) {
  if (!enabled) {
    fn()
    return 0
  }

  const startedAt = performance.now()
  fn()
  return performance.now() - startedAt
}

function getRendererInstance() {
  return renderer?.instance as WebGLRenderer | undefined
}

function updateIblProbe(mode = normalizeEnvMode(envSelect.value)) {
  if (!airiIblProbe && scene.value)
    airiIblProbe = createIblProbeController(scene.value)

  airiIblProbe?.update(mode, skyBoxIntensity.value, nprIrrSH.value ?? null)
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error)
    return error.message
  if (typeof error === 'string')
    return error

  try {
    return JSON.stringify(error)
  }
  catch {
    return String(error)
  }
}

function emitVrmLoadError(reason: VrmLifecycleReason, startedAt: number, error: unknown) {
  if (!isStageThreeRuntimeTraceEnabled())
    return

  stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmLoadErrorEvent, {
    durationMs: performance.now() - startedAt,
    errorMessage: toErrorMessage(error),
    modelSrc: modelSrc.value,
    reason,
    rendererMemory: createThreeRendererMemorySnapshot(getRendererInstance()),
    sceneSummary: createVrmSceneSummarySnapshot({ mixer: vrmAnimationMixer.value, vrm: vrm.value }),
    ts: performance.now(),
  })
}

function invalidatePendingLoads() {
  loadSequence += 1
  return loadSequence
}

function isLoadRequestCurrent(requestId: number) {
  return loadSequence === requestId
}

function disposeDetachedVrm(detachedVrm?: VRM, detachedGroup?: Group) {
  detachedGroup?.removeFromParent()

  if (detachedVrm)
    VRMUtils.deepDispose(detachedVrm.scene as unknown as Object3D)
}

function detachVrmGroup(detachedGroup?: Group) {
  detachedGroup?.removeFromParent()
}

function createManagedVrmInstance(instance: Omit<ManagedVrmInstance, 'modelSrc' | 'scopeKey'>): ManagedVrmInstance {
  return {
    modelSrc: modelSrc.value!,
    scopeKey: getManagedVrmScopeKey(),
    ...instance,
  }
}

function getManagedVrmScopeKey() {
  return typeof window !== 'undefined' ? window.location.href : 'unknown'
}

function getActiveManagedVrmInstance() {
  if (!modelSrc.value || !vrm.value || !vrmGroup.value || !vrmAnimationMixer.value || !vrmEmote.value || !vrmMotion.value)
    return undefined

  return createManagedVrmInstance({
    emote: vrmEmote.value,
    motion: vrmMotion.value,
    group: vrmGroup.value,
    interactionColliders: interactionColliders.value!,
    mixer: vrmAnimationMixer.value,
    vrm: vrm.value,
  })
}

function clearActiveManagedVrmRefs() {
  vrmAnimationMixer.value = undefined
  vrmEmote.value = undefined
  vrmMotion.value = undefined
  vrm.value = undefined
  vrmGroup.value = undefined
  interactionColliders.value = undefined
}

function applyModelTransform(group: Group) {
  group.position.set(
    modelOffset.value.x,
    modelOffset.value.y,
    modelOffset.value.z,
  )
  group.rotation.y = MathUtils.degToRad(modelRotationY.value)
}

function applyManagedVrmInstance(instance: ManagedVrmInstance) {
  // A reload creates a new group while the saved transform can stay unchanged.
  // Apply it during every commit because the value watchers will not run again.
  applyModelTransform(instance.group)
  vrm.value = instance.vrm
  vrmGroup.value = instance.group
  vrmAnimationMixer.value = instance.mixer
  vrmEmote.value = instance.emote
  vrmMotion.value = instance.motion
  interactionColliders.value = instance.interactionColliders
}

function destroyManagedVrmInstance(instance?: ManagedVrmInstance) {
  if (!instance)
    return

  instance.emote.dispose()
  instance.motion.dispose()
  instance.mixer.stopAllAction()
  instance.interactionColliders.dispose()
  disposeDetachedVrm(instance.vrm, instance.group)
}

function isManagedVrmInstanceReusable(instance: ManagedVrmInstance) {
  try {
    instance.group.updateMatrixWorld(true)
    instance.vrm.scene.updateMatrixWorld(true)
    instance.vrm.humanoid.update()
    return true
  }
  catch {
    return false
  }
}

function shouldDestroyVrmResources(reason: VrmLifecycleReason) {
  return reason === 'model-switch'
}

function shouldStashVrmResources(reason: VrmLifecycleReason) {
  return reason === 'component-unmount'
}

function updateManagedVrmMaterials(activeVrm: VRM | undefined, delta: number) {
  // NOTICE: three-vrm drives MToon per-frame uniforms, including alphaTest used by MASK cutout,
  // through material.update(delta). Our render loop updates VRM subsystems manually instead of
  // calling vrm.update(delta), so material updates must be forwarded here as well.
  activeVrm?.materials?.forEach((material) => {
    (material as UpdatableMaterial).update?.(delta)
  })
}

function runVrmLoadHooks(context: VrmLoadHookContext) {
  for (const hook of vrmHooks) {
    hook.onLoad?.(context)
  }
}

function runVrmMaterialHooks(context: VrmMaterialHookContext) {
  for (const hook of vrmHooks) {
    hook.onMaterial?.(context)
  }
}

function runVrmFrameHooks(context: VrmFrameHookContext) {
  for (const hook of vrmHooks) {
    try {
      hook.onFrame?.(context)
    }
    catch (error) {
      console.error(error)
      emit('error', error)
    }
  }
}

function runVrmFrameRuntimeHook(vrm: VRM, delta: number) {
  try {
    vrmFrameRuntimeHook.value?.(vrm, delta)
  }
  catch (error) {
    console.error(error)
    emit('error', error)
  }
}

function runVrmDisposeHooks(context: VrmDisposeHookContext) {
  for (const hook of vrmHooks) {
    try {
      hook.onDispose?.(context)
    }
    catch (error) {
      console.error(error)
      emit('error', error)
    }
  }
}

function runVrmDisposeHooksForInstance(instance: ManagedVrmInstance | undefined, reason: VrmLifecycleReason) {
  if (!instance)
    return

  runVrmDisposeHooks({
    camera: camera.value,
    reason,
    vrm: instance.vrm,
    vrmGroup: instance.group,
  })
}

function destroyManagedVrmInstanceWithHooks(instance: ManagedVrmInstance | undefined, reason: VrmLifecycleReason) {
  if (!instance)
    return

  runVrmDisposeHooksForInstance(instance, reason)
  destroyManagedVrmInstance(instance)
}

function bindManagedVrmInstanceRenderLoop() {
  disposeBeforeRenderLoop?.()

  disposeBeforeRenderLoop = onBeforeRender(({ delta }) => {
    // Manually update VRM components in the render loop because we manage the render loop on our own.
    // See:
    // 1. https://github.com/pixiv/three-vrm/blob/2c4aac612467216e0c8e7dc4500c2fa309208cc7/packages/three-vrm-core/src/VRMCore.ts#L72-L82
    // 2. https://github.com/pixiv/three-vrm/blob/2c4aac612467216e0c8e7dc4500c2fa309208cc7/packages/three-vrm/src/VRM.ts#L49-L67
    const traceStart = isStageThreeRuntimeTraceEnabled() ? performance.now() : 0
    const tracingEnabled = traceStart > 0

    const animationMixerMs = measureFrameStep(tracingEnabled, () => {
      vrmMotion.value?.update(delta)
      vrmAnimationMixer.value?.update(delta)
    })
    const activeVrm = vrm.value
    const activeVrmGroup = vrmGroup.value
    updateManagedVrmMaterials(activeVrm, delta)
    const vrmFrameHookMs = measureFrameStep(tracingEnabled, () => {
      if (activeVrm && activeVrmGroup) {
        runVrmFrameHooks({
          camera: camera.value,
          delta,
          vrm: activeVrm,
          vrmGroup: activeVrmGroup,
        })
      }
    })
    const vrmRuntimeHookMs = measureFrameStep(tracingEnabled, () => {
      if (activeVrm)
        runVrmFrameRuntimeHook(activeVrm, delta)
    })
    const humanoidMs = measureFrameStep(tracingEnabled, () => {
      activeVrm?.humanoid.update()
    })
    const lookAtMs = measureFrameStep(tracingEnabled, () => {
      activeVrm?.lookAt?.update?.(delta)
    })
    const isEmoteActive = vrmEmote.value?.isEmoteActive?.value ?? false

    const blinkAndSaccadeMs = measureFrameStep(tracingEnabled, () => {
      // The blink controller always advances so an emote starting mid-blink
      // cannot leave the eyelid stuck; during an emote it only holds the
      // blink morph at 0 instead of driving the sine curve.
      blink.update(activeVrm, delta, { suppress: isEmoteActive })
    })
    const lipSyncMs = measureFrameStep(tracingEnabled, () => {
      vrmLipSync.update(activeVrm, delta)
    })
    // Read after lipSyncMs, not before: vrmLipSync.update() is what flips
    // this flag for the current frame. Reading it earlier in the frame would
    // hand the emote a stale value from the previous frame, letting it
    // overwrite the mouth morph lip sync just wrote on the first frame of an
    // utterance.
    const isLipSyncActive = vrmLipSync.isLipSyncActive?.value ?? false
    // #region lunari:desktop-pet
    const hasVisemeOverride = applyVisemeOverride(activeVrm)
    // #endregion lunari:desktop-pet
    const emoteMs = measureFrameStep(tracingEnabled, () => {
      // Runs after lip sync: while speech is active the emote yields viseme
      // mouth morphs (skipVisemes), and once lip sync falls silent the emote
      // re-asserts its mouth targets over lip sync's zeroed weights. The
      // state machine keeps advancing either way, so emotion transitions and
      // the reset timeout stay in sync during long utterances.
      // lunari:desktop-pet — an outside mouth also keeps the emote off the mouth.
      vrmEmote.value?.update(delta, { skipVisemes: isLipSyncActive || hasVisemeOverride })
      applyEmoteGaze(activeVrm)
    })
    const expressionMs = measureFrameStep(tracingEnabled, () => {
      activeVrm?.expressionManager?.update()
    })
    const nodeConstraintMs = measureFrameStep(tracingEnabled, () => {
      activeVrm?.nodeConstraintManager?.update()
    })
    const springBoneMs = measureFrameStep(tracingEnabled, () => {
      activeVrm?.springBoneManager?.update(delta)
    })

    if (traceStart > 0) {
      stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmUpdateFrameEvent, {
        animationMixerMs,
        blinkAndSaccadeMs,
        deltaMs: delta * 1000,
        durationMs: performance.now() - traceStart,
        emoteMs,
        expressionMs,
        humanoidMs,
        lipSyncMs,
        lookAtMs,
        nodeConstraintMs,
        springBoneMs,
        ts: traceStart,
        vrmFrameHookMs,
        vrmRuntimeHookMs,
      })
    }
  }).off
}

function commitManagedVrmInstance(
  instance: ManagedVrmInstance,
  reason: 'initial-load' | 'model-reload' | 'model-switch',
) {
  // Keep the active model visible until its replacement is ready. No asynchronous
  // work occurs between this cleanup and the replacement scene commit.
  if (reason !== 'initial-load')
    componentCleanUp(reason, { invalidate: false })

  updateIblProbe()
  scene.value?.add(instance.group)
  applyManagedVrmInstance(instance)
  bindManagedVrmInstanceRenderLoop()
  emit('loaded', modelSrc.value!)
  modelLoaded.value = true
}

// clean the previous vrm model loaded
function componentCleanUp(
  reason: VrmLifecycleReason,
  options: { invalidate?: boolean } = {},
) {
  const { invalidate = true } = options
  if (invalidate)
    invalidatePendingLoads()

  const startedAt = performance.now()
  const activeInstance = getActiveManagedVrmInstance()
  const shouldDestroyResources = shouldDestroyVrmResources(reason)
  const clearedInstance = shouldDestroyResources ? clearManagedVrmInstance(getManagedVrmScopeKey()) : undefined
  const rendererInstance = getRendererInstance()
  const hasCleanupWork = !!disposeBeforeRenderLoop
    || !!activeInstance
    || !!airiIblProbe

  if (hasCleanupWork && isStageThreeRuntimeTraceEnabled()) {
    stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmDisposeStartEvent, {
      modelSrc: modelSrc.value,
      reason,
      rendererMemory: createThreeRendererMemorySnapshot(rendererInstance),
      sceneSummary: createVrmSceneSummarySnapshot({ mixer: activeInstance?.mixer, vrm: activeInstance?.vrm }),
      ts: startedAt,
    })
  }

  disposeBeforeRenderLoop?.()
  disposeBeforeRenderLoop = undefined

  if (activeInstance)
    detachVrmGroup(activeInstance.group)

  if (shouldDestroyResources) {
    destroyManagedVrmInstanceWithHooks(activeInstance, reason)
    destroyManagedVrmInstanceWithHooks(clearedInstance, reason)
  }
  else if (shouldStashVrmResources(reason)) {
    destroyManagedVrmInstanceWithHooks(activeInstance ? stashManagedVrmInstance(activeInstance) : undefined, reason)
  }
  else {
    destroyManagedVrmInstanceWithHooks(activeInstance, reason)
  }

  airiIblProbe?.dispose()
  airiIblProbe = null
  clearActiveManagedVrmRefs()
  modelLoaded.value = false

  if (hasCleanupWork && isStageThreeRuntimeTraceEnabled()) {
    stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmDisposeEndEvent, {
      durationMs: performance.now() - startedAt,
      modelSrc: modelSrc.value,
      reason,
      rendererMemory: createThreeRendererMemorySnapshot(rendererInstance),
      sceneSummary: createVrmSceneSummarySnapshot(),
      ts: performance.now(),
    })
  }
}

const defaultTookAt = computed(() => new Vector3(0, eyeHeight.value, -100))

function computeBoundingBox(vrmScene: Object3D) {
  const box = new Box3()
  const childBox = new Box3()

  vrmScene.updateMatrixWorld(true)

  vrmScene.traverse((obj) => {
    if (!obj.visible)
      return

    const mesh = obj as Mesh
    if (!mesh.isMesh || !mesh.geometry)
      return

    if (mesh.name.startsWith('VRMC_springBone_collider'))
      return

    if (!mesh.geometry.boundingBox)
      mesh.geometry.computeBoundingBox()

    childBox.copy(mesh.geometry.boundingBox!)
    childBox.applyMatrix4(mesh.matrixWorld)
    box.union(childBox)
  })

  return box
}

function getEyePosition(activeVrm: VRM): number | null {
  const eye = activeVrm.humanoid?.getNormalizedBoneNode('head')
  if (!eye)
    return null

  const eyePos = new Vector3()
  eye.getWorldPosition(eyePos)
  return eyePos.y
}

function buildSceneBootstrap(activeVrm: VRM, cacheHit: boolean): SceneBootstrap {
  const bootstrapRoot = activeVrm.scene.parent ?? activeVrm.scene
  const box = computeBoundingBox(bootstrapRoot)
  const modelSize = new Vector3()
  const modelCenter = new Vector3()
  box.getSize(modelSize)
  box.getCenter(modelCenter)
  modelHeight.value = modelSize.y
  modelCenter.y += modelSize.y / 5

  const fov = camera.value?.fov ?? 40
  const radians = (fov / 2 * Math.PI) / 180
  const initialCameraOffset = new Vector3(
    modelSize.x / 16,
    modelSize.y / 8,
    -(modelSize.y / 3) / Math.tan(radians),
  )

  const eyePositionY = getEyePosition(activeVrm) ?? modelCenter.y
  const cameraPosition = modelCenter.clone().add(initialCameraOffset)

  return {
    cacheHit,
    cameraDistance: cameraPosition.distanceTo(modelCenter),
    cameraPosition: { x: cameraPosition.x, y: cameraPosition.y, z: cameraPosition.z },
    eyeHeight: eyePositionY,
    lookAtTarget: defaultTookAt.value,
    modelOffset: {
      x: bootstrapRoot.position.x,
      y: bootstrapRoot.position.y,
      z: bootstrapRoot.position.z,
    },
    modelOrigin: { x: modelCenter.x, y: modelCenter.y, z: modelCenter.z },
    modelSize: { x: modelSize.x, y: modelSize.y, z: modelSize.z },
  }
}

function resolveVrmLoadReason(): 'initial-load' | 'model-reload' | 'model-switch' {
  if (!lastCommittedModelId.value)
    return 'initial-load'

  if (lastCommittedModelId.value !== modelId.value)
    return 'model-switch'

  return 'model-reload'
}

async function loadModel() {
  const requestId = invalidatePendingLoads()
  const currentLoadReason = resolveVrmLoadReason()
  const loadStartedAt = performance.now()
  let nextVrm: VRM | undefined
  let nextVrmGroup: Group | undefined
  let nextVrmAnimationMixer: AnimationMixer | undefined
  let nextVrmEmote: ReturnType<typeof useVRMEmote> | undefined
  let nextVrmMotion: ReturnType<typeof useVRMMotion> | undefined
  let didCommitLoad = false

  try {
    if (!scene.value) {
      await until(() => scene.value).toBeTruthy()
      if (!isLoadRequestCurrent(requestId))
        return
    }
    if (!modelSrc.value) {
      console.warn('NO model src, cannot load VRM model.')
      return
    }

    emit('loadStart', currentLoadReason)

    if (isStageThreeRuntimeTraceEnabled()) {
      stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmLoadStartEvent, {
        modelSrc: modelSrc.value,
        reason: currentLoadReason,
        rendererMemory: createThreeRendererMemorySnapshot(getRendererInstance()),
        sceneSummary: createVrmSceneSummarySnapshot(),
        ts: loadStartedAt,
      })
    }

    modelLoaded.value = false
    const reusableInstance = takeManagedVrmInstance(getManagedVrmScopeKey(), modelSrc.value)
    if (reusableInstance) {
      if (!isManagedVrmInstanceReusable(reusableInstance)) {
        destroyManagedVrmInstanceWithHooks(reusableInstance, currentLoadReason)
      }
      else {
        if (!isLoadRequestCurrent(requestId)) {
          destroyManagedVrmInstanceWithHooks(stashManagedVrmInstance(reusableInstance), currentLoadReason)
          return
        }

        nextVrm = reusableInstance.vrm
        nextVrmGroup = reusableInstance.group
        nextVrmAnimationMixer = reusableInstance.mixer
        nextVrmEmote = reusableInstance.emote
        nextVrmMotion = reusableInstance.motion

        runVrmLoadHooks({
          cacheHit: true,
          camera: camera.value,
          reason: currentLoadReason,
          vrm: reusableInstance.vrm,
          vrmGroup: reusableInstance.group,
        })
        emit('sceneBootstrap', buildSceneBootstrap(reusableInstance.vrm, true))
        commitManagedVrmInstance(reusableInstance, currentLoadReason)
        didCommitLoad = true

        if (isStageThreeRuntimeTraceEnabled()) {
          stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmLoadEndEvent, {
            durationMs: performance.now() - loadStartedAt,
            modelSrc: modelSrc.value,
            reason: currentLoadReason,
            rendererMemory: createThreeRendererMemorySnapshot(getRendererInstance()),
            sceneSummary: createVrmSceneSummarySnapshot({ mixer: reusableInstance.mixer, vrm: reusableInstance.vrm }),
            ts: performance.now(),
          })
        }
        return
      }
    }

    const _vrmInfo = await loadVrm(modelSrc.value, {
      lookAt: true,
      onProgress: progress => emit(
        'loadingProgress',
        Number((100 * progress.loaded / progress.total).toFixed(2)),
      ),
    })
    if (!_vrmInfo || !_vrmInfo._vrm || !_vrmInfo._vrmGroup) {
      if (isLoadRequestCurrent(requestId)) {
        emitVrmLoadError(currentLoadReason, loadStartedAt, 'VRM model loading failure')
        console.warn('VRM model loading failure!')
        emit('error', new Error('VRM model loading failure'))
      }
      return
    }
    const {
      _vrm,
      _vrmGroup,
    } = _vrmInfo
    nextVrm = _vrm
    nextVrmGroup = _vrmGroup

    if (!isLoadRequestCurrent(requestId)) {
      disposeDetachedVrm(nextVrm, nextVrmGroup)
      return
    }

    runVrmLoadHooks({
      cacheHit: false,
      camera: camera.value,
      reason: currentLoadReason,
      vrm: _vrm,
      vrmGroup: _vrmGroup,
    })

    /*
      * Animation setting
    */
    // A model that carries its own base idle does not need the default one.
    const animationMetadata = _vrmInfo.animationMetadata
    const hasOwnIdle = animationMetadata?.idle.base.some(name => _vrmInfo.animationClips.has(name)) ?? false
    const clip = hasOwnIdle
      ? undefined
      : await clipFromVRMAnimation(_vrm, await loadVRMAnimation(idleAnimation.value))
    if (!isLoadRequestCurrent(requestId)) {
      disposeDetachedVrm(nextVrm, nextVrmGroup)
      return
    }
    if (!clip && !hasOwnIdle) {
      disposeDetachedVrm(nextVrm, nextVrmGroup)
      emitVrmLoadError(currentLoadReason, loadStartedAt, 'No VRM animation loaded')
      console.warn('No VRM animation loaded')
      if (isLoadRequestCurrent(requestId))
        emit('error', new Error('No VRM animation loaded'))
      return
    }
    // Re-anchor the root position track to the model origin
    if (clip)
      reAnchorRootPositionTrack(clip, _vrm)

    // play animation
    nextVrmAnimationMixer = new AnimationMixer(_vrm.scene)
    nextVrmMotion = useVRMMotion(nextVrmAnimationMixer, _vrmInfo.animationClips, clip, { metadata: animationMetadata })

    nextVrmEmote = useVRMEmote(_vrm, { metadata: _vrmInfo.expressionMetadata })

    /*
      * Shader setting
    */
    const isShaderMat = (m: any): m is ShaderMaterial => !!m?.isShaderMaterial

    function configureInjectedShaderMaterial(mat: ShaderMaterial) {
      if ('toneMapped' in mat)
        mat.toneMapped = false
      if ('envMap' in mat && mat.envMap)
        mat.envMap = null

      // NPR materials usually use sRGB textures.
      const tex = (mat as any).map as Texture | undefined
      if (tex && (tex as any).colorSpace !== undefined) {
        try {
          (tex as any).colorSpace = SRGBColorSpace
        }
        catch (e) {
          console.warn('Failed to set colorSpace on texture:', e)
        }
      }

      injectDiffuseIBL(mat)
    }

    // Material traverse setting
    _vrm.scene.traverse((child) => {
      if (child instanceof Mesh && child.material) {
        const material = Array.isArray(child.material) ? child.material : [child.material]
        material.forEach((mat, materialIndex) => {
          if (mat instanceof MeshStandardMaterial || mat instanceof MeshPhysicalMaterial) {
            // Should read envMap intensity from outside props
            mat.envMapIntensity = 1.0
            mat.needsUpdate = true
          }
          else if (mat?.isMToonMaterial) {
            // --- MToon material ---
            // NOTICE: three-vrm MToon already consumes scene LightProbe irradiance.
            // Keep it on a single IBL path to avoid double-applying diffuse IBL.
            if ('toneMapped' in mat)
              mat.toneMapped = false
          }
          else if (isShaderMat(mat)) {
            // --- Shader material, further IBL injection needed ---
            // TODO: stylised shader injection
            // Lilia: I plan to replace all injected shader code to be my own, so that it can always avoid double injection and unknown user upload VRM injected shader behaviour...
            configureInjectedShaderMaterial(mat)
          }

          runVrmMaterialHooks({
            camera: camera.value,
            material: mat,
            materialIndex,
            mesh: child,
            reason: currentLoadReason,
            vrm: _vrm,
            vrmGroup: _vrmGroup,
          })
        })
      }
    })

    emit('sceneBootstrap', buildSceneBootstrap(_vrm, false))

    const nextInteractionColliders = createVrmInteractionColliders(_vrm)

    commitManagedVrmInstance(createManagedVrmInstance({
      emote: nextVrmEmote,
      motion: nextVrmMotion,
      group: _vrmGroup,
      interactionColliders: nextInteractionColliders,
      mixer: nextVrmAnimationMixer,
      vrm: _vrm,
    }), currentLoadReason)
    didCommitLoad = true

    if (isStageThreeRuntimeTraceEnabled()) {
      stageThreeRuntimeTraceContext.emit(stageThreeTraceVrmLoadEndEvent, {
        durationMs: performance.now() - loadStartedAt,
        modelSrc: modelSrc.value,
        reason: currentLoadReason,
        rendererMemory: createThreeRendererMemorySnapshot(getRendererInstance()),
        sceneSummary: createVrmSceneSummarySnapshot({ mixer: vrmAnimationMixer.value, vrm: _vrm }),
        ts: performance.now(),
      })
    }
  }
  catch (err) {
    if (!didCommitLoad) {
      if (nextVrm && nextVrmGroup) {
        runVrmDisposeHooks({
          camera: camera.value,
          reason: currentLoadReason,
          vrm: nextVrm,
          vrmGroup: nextVrmGroup,
        })
      }

      nextVrmEmote?.dispose()
      nextVrmMotion?.dispose()
      nextVrmAnimationMixer?.stopAllAction()
      disposeDetachedVrm(nextVrm, nextVrmGroup)
    }
    if (!isLoadRequestCurrent(requestId))
      return

    emitVrmLoadError(currentLoadReason, loadStartedAt, err)
    console.error(err)
    emit('error', err)
  }
}

const focusPos = useVRMEyeFocusFor({
  cameraPosition: () => props.cameraPosition,
  context: () => ({
    camera: camera.value,
    raycaster,
    defaultLookAt: defaultTookAt.value,
  }),
  screenBoundingBox: props.screenBoundingBox,
  source: () => props.cursorPosition,
  trackingMode: () => props.trackingMode,
})

onMounted(async () => {
  // watch if the model needs to be reloaded
  // Registered BEFORE the initial load to avoid missing src changes
  // that arrive while the first loadModel() is still in-flight.
  watch(modelSrc, (newSrc, oldSrc) => {
    if (newSrc !== oldSrc) {
      loadModel()
    }
  })

  // wait until scene is not undefined
  await until(() => scene.value).toBeTruthy()
  await loadModel()

  /*
    * Downward info flow
    * - Pinia store value updated => command take effect
  */
  // watch if the animation should be paused
  watch(paused, (isPaused) => {
    if (isPaused) {
      stop()
    }
    else {
      start()
    }
  }, { immediate: true })
  // update model position
  watch(modelOffset, () => {
    if (vrmGroup.value)
      applyModelTransform(vrmGroup.value)
  }, { immediate: true, deep: true })
  // update model rotation
  watch(modelRotationY, () => {
    if (vrmGroup.value)
      applyModelTransform(vrmGroup.value)
  }, { immediate: true })
  // update NPR sky box
  watch([envSelect, skyBoxIntensity, nprIrrSH], async () => {
    if (!vrm.value)
      return
    // force the program to flush
    nprProgramVersion.value += 1
    const mode = normalizeEnvMode(envSelect.value)

    // TODO: after bumping up to three 0.180.0 with @types/three 0.180.0,
    //   Argument of type 'Group<Object3DEventMap>' is not assignable to parameter of type 'Object3D<Object3DEventMap>'.
    //     Type 'Group<Object3DEventMap>' is missing the following properties from type 'Object3D<Object3DEventMap>': setPointerCapture, releasePointerCapture, hasPointerCapture
    //
    // Currently, AFAIK, https://github.com/pmndrs/xr/blob/456aa380206e93888cd3a5741a1534e672ae3106/packages/pointer-events/src/pointer.ts#L69-L100 declares
    // declare module 'three' {
    //   interface Object3D {
    //     setPointerCapture(pointerId: number): void
    //     releasePointerCapture(pointerId: number): void
    //     hasPointerCapture(pointerId: number): boolean

    //     intersectChildren?: boolean
    //     interactableDescendants?: Array<Object3D>
    //     /**
    //      * @deprecated
    //      */
    //     ancestorsHaveListeners?: boolean
    //     ancestorsHavePointerListeners?: boolean
    //     ancestorsHaveWheelListeners?: boolean
    //   }
    // }
    //
    // And in @tresjs/core v5, it uses the @pmndrs/pointer-events internally.
    // Somehow the Object3D from @types/three and the one augmented by @pmndrs/pointer-events are not compatible.
    // This needs to be fixed later.
    updateNprShaderSetting(vrm.value?.scene as unknown as Object3D, {
      mode,
      intensity: skyBoxIntensity.value,
      sh: nprIrrSH.value ?? null,
    })
    updateIblProbe(mode)
  }, { immediate: true })
  watch(focusPos, (newPos) => {
    idleEyeSaccades.instantUpdate(vrm.value, newPos)
  }, { immediate: true })
})

onUnmounted(() => {
  componentCleanUp('component-unmount')
})

if (import.meta.hot) {
  // Ensure cleanup on HMR
  import.meta.hot.dispose(() => {
    componentCleanUp('manual-reload')
  })
}

/**
 * The head's reach as a share of the model's height.
 *
 * A VRM describes a humanoid, and a humanoid's head is a stable fraction of its
 * height, so this holds across models without measuring any of them. It only has
 * to be close: a caller uses it to stand clear of the head, not to trace it.
 */
const headReachPerModelHeight = 1 / 14

/**
 * Where the head is in world space, and how far it reaches.
 *
 * The position comes from the rig, so it turns and nods with the head and needs
 * no measuring. The reach is a share of the model's height, because nothing in
 * the format states the head's size, and the alternatives all assume something
 * about how the model was built.
 *
 * A radius rather than a box: the head turns, and a caller placing something
 * beside it needs a clearance that does not change as it does.
 *
 * The returned position is scratch, rewritten by the next call. This runs on
 * every rendered frame the bubble is visible, and a caller reads it before
 * asking again; one that keeps it must copy it.
 */
function headAnchor() {
  const activeVrm = vrm.value
  const head = activeVrm?.humanoid?.getNormalizedBoneNode('head')
  if (!head || modelHeight.value <= 0)
    return undefined

  const radius = modelHeight.value * headReachPerModelHeight

  head.getWorldPosition(headPosition)

  // The bone sits at the base of the skull, so the drawn head is above it. The
  // offset follows the bone's own up axis rather than the world's, which keeps
  // it correct while the head is tilted.
  headUp.setFromMatrixColumn(head.matrixWorld, 1).normalize()
  headPosition.addScaledVector(headUp, radius)

  return { position: headPosition, radius }
}

// Whether the last frame added an emote gaze offset to the lookAt, so the plain
// lookAt can be restored once the offset is gone. VRMLookAt only re-applies its
// yaw/pitch when they change, which would otherwise leave the eyes turned.
let emoteGazeApplied = false

/** Turns the eyes by the gaze offset of the current expression variant (e.g. a sideways glance). */
function applyEmoteGaze(activeVrm?: VRM) {
  const lookAt = activeVrm?.lookAt
  if (!lookAt)
    return
  const gaze = vrmEmote.value?.gazeOffset()
  const hasGaze = !!gaze && (Math.abs(gaze.yaw) > 0.01 || Math.abs(gaze.pitch) > 0.01)
  if (hasGaze)
    lookAt.applier.applyYawPitch(lookAt.yaw + gaze.yaw, lookAt.pitch + gaze.pitch)
  else if (emoteGazeApplied)
    lookAt.applier.applyYawPitch(lookAt.yaw, lookAt.pitch)
  emoteGazeApplied = hasGaze
}

defineExpose({
  headAnchor,
  getInteractionColliders: () => interactionColliders.value?.colliders ?? [],
  /** Shows an expression for 3 s. `variant` picks one of the model's variants for it; random when omitted. */
  setExpression(expression: string, intensity = 1, variant?: string) {
    vrmEmote.value?.setEmotionWithResetAfter(expression, 3000, intensity, variant)
  },
  /** Shows an expression with no automatic reset until releaseExpression; short expressions meanwhile return to it. */
  holdExpression(expression: string, intensity = 1, variant?: string) {
    vrmEmote.value?.holdEmotion(expression, intensity, variant)
  },
  /** Whether the model can show this emotion directly (a built-in state or variants from its metadata). */
  supportsExpression(expression: string) {
    return vrmEmote.value?.hasEmotion(expression) ?? false
  },
  /** Emotions the model has several faces for, with their variants. */
  expressionVariants: computed(() => vrmEmote.value?.variantMap() ?? {}),
  /** Variant the current emotion shows, or null. */
  currentVariant: computed(() => vrmEmote.value?.currentVariant.value ?? null),
  /** Returns a held expression to neutral after `afterMs`, unless another expression already replaced it. */
  releaseExpression(expression: string, afterMs = 0) {
    vrmEmote.value?.releaseEmotion(expression, afterMs)
  },
  // NOTICE: This runtime frame hook is intentionally separate from internal VRM model hooks.
  // External callers use it for live pose/tracking input; internal hooks remain reserved for
  // stage-ui-three's own model/material lifecycle extensions.
  setVrmFrameHook(hook?: VrmFrameRuntimeHook) {
    vrmFrameRuntimeHook.value = hook
  },
  scene: computed(() => vrm.value?.scene),
  /** Emotion the emote currently drives, or null when it rests on no emotion. */
  currentEmotion: computed(() => vrmEmote.value?.currentEmotion.value ?? null),
  /** Body clips the model can play, by name. */
  motionClips: computed(() => vrmMotion.value?.clipNames ?? []),
  /** Body clip playing now, or null. */
  currentMotion: computed(() => vrmMotion.value?.currentClip.value ?? null),
  /** Plays a body clip once (a looping clip becomes the base idle). */
  playMotion(name: string) {
    return vrmMotion.value?.play(name) ?? false
  },
  /**
   * Holds one of the clips, or of the model's think clips when omitted, until releaseMotion.
   * `tag` names the holder; releaseMotion(tag) only ends that holder's clip.
   * `fade` (lunari:desktop-pet) fades in over that many seconds in place of the clip's own fade.
   */
  holdMotion(names?: string[], tag?: string, fade?: number) {
    return vrmMotion.value?.hold(names ?? vrmMotion.value.thinkClips, tag, fade) ?? false
  },
  /** Fades a held clip back to the base idle; with a tag, only that holder's clip. */
  releaseMotion(tag?: string) {
    vrmMotion.value?.release(tag)
  },
  // #region lunari:desktop-pet
  /** Adds a body clip by name, such as one made from a VRMA file at run time. False without a loaded model. */
  addMotionClip(name: string, clip: AnimationClip, options?: { loop?: boolean, fade?: number }) {
    if (!vrmMotion.value)
      return false
    vrmMotion.value.addClip(name, clip, options)
    return true
  },
  /** Ends the body clip playing now and keeps her in the base idle, fading over `fade` seconds, until releaseMotion(tag). */
  restMotion(tag: string, fade: number) {
    return vrmMotion.value?.rest(tag, fade) ?? false
  },
  /** What the body clip playing now is for: her resting motion (`base`), a clip that plays once, or one held. */
  motionMode: computed(() => vrmMotion.value?.mode.value ?? null),
  /** Drives the mouth from outside, by expression name, until called with undefined. */
  setVisemeOverride(weights?: VisemeOverride) {
    visemeOverride = weights
  },
  // #endregion lunari:desktop-pet
  /** Plays one of the emotion's body clips; a looping one is held under the 'emotion' tag. Null without clips. */
  playEmotionMotion(emotion: string) {
    return vrmMotion.value?.playEmotion(emotion) ?? null
  },
  lookAtUpdate(target: Vec3) {
    idleEyeSaccades.instantUpdate(vrm.value, target)
  },
})
</script>

<template>
  <slot v-if="modelLoaded" />
</template>
