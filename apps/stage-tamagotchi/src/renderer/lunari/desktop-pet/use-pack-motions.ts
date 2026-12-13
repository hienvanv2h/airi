/**
 * The body motions of the pack in use: `hang` while she is held, `fall` while she falls or flies, and once she lands
 * the motion of the landing line, else `land`. A motion is a `.vrma` file of the pack, turned into a clip of the model
 * on stage, or a clip the model carries.
 *
 * A clip is bound to its model, so the clips are made again for each model and each pack.
 */
import type { ThreeScene } from '@proj-airi/stage-ui-three'
import type { AnimationClip } from 'three'
import type { Ref } from 'vue'

import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { StageVrm } from './vrm-types'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { clipFromVRMAnimation, loadVRMAnimation } from '@proj-airi/stage-ui-three/composables/vrm'
import { VectorKeyframeTrack } from 'three'
import { watch } from 'vue'

import { desktopPetPacksReadFile, isPackMotionFile } from '../../../shared/lunari/desktop-pet-pack'

type Stage = InstanceType<typeof ThreeScene>

/**
 * How fast a clip of the pack comes in and goes, in seconds. A pack clip starts at once rather than by way of the idle,
 * which takes the stage about a second. A fall after a throw near the floor lasts a fifth of a second, so it comes in
 * faster still.
 */
const PACK_CLIP_FADE = 0.2
const FALL_CLIP_FADE = 0.08
/** How long a clip of the model that plays once is held, when its length is not known. */
const MODEL_CLIP_ONCE_MS = 3_000
const TAG_HELD = 'lunari-held'
const TAG_ONCE = 'lunari-once'

type Usage = 'hang' | 'fall' | 'once'

interface Playable {
  /** The name the stage knows the clip by. */
  name: string
  /** In seconds; unknown for a clip of the model. */
  duration?: number
}

export interface PackMotionsOptions {
  stage: () => Stage | undefined
  pack: Ref<ScenarioPack>
}

/**
 * Puts a clip under her where she stands: the hips start where the rest pose has them across the floor, so she stays
 * in the middle of her window. Their height is kept as the clip has it, since a crouch or a hang means it.
 *
 * NOTICE: `reAnchorRootPositionTrack` of stage-ui-three anchors to the hips as they are now, which is the rest pose only
 * while a model loads. Clips here are made while she moves, so they anchor to the rest pose of the humanoid instead.
 */
function anchorToRest(clip: AnimationClip, vrm: StageVrm) {
  const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
  const rest = vrm.humanoid?.normalizedRestPose.hips?.position
  const track = clip.tracks.find(track => track instanceof VectorKeyframeTrack && track.name === `${hips?.name}.position`)
  if (!hips || !rest || !track)
    return
  const dx = track.values[0] - rest[0]
  const dz = track.values[2] - rest[2]
  for (let i = 0; i < track.values.length; i += 3) {
    track.values[i] -= dx
    track.values[i + 2] -= dz
  }
}

export function usePackMotions(options: PackMotionsOptions) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const readFile = useElectronEventaInvoke(desktopPetPacksReadFile)

  let vrm: StageVrm | undefined
  /** The clips made for the pack and model now, by usage and motion. */
  let playable = new Map<string, Playable>()
  /** Each build counts, so a slow one never replaces a later one. */
  let builds = 0
  let onceTimer: ReturnType<typeof setTimeout> | undefined

  const keyOf = (usage: Usage, motion: string) => `${usage}:${motion}`

  /** The motions of the pack, each with what it is used for. */
  function wanted(pack: ScenarioPack): [Usage, string][] {
    const list: [Usage, string][] = []
    if (pack.states.hang)
      list.push(['hang', pack.states.hang])
    if (pack.states.fall)
      list.push(['fall', pack.states.fall])
    if (pack.states.land)
      list.push(['once', pack.states.land])
    for (const trigger of ['land-soft', 'land-hard'] as const) {
      for (const line of pack.triggers[trigger]?.lines ?? []) {
        if (line.motion)
          list.push(['once', line.motion])
      }
    }
    return list
  }

  async function clipOfFile(pack: ScenarioPack, path: string, model: StageVrm) {
    const bytes = await readFile({ id: pack.id, path })
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'model/gltf-binary' }))
    try {
      const animation = await loadVRMAnimation(url)
      if (!animation)
        throw new Error('no animation in the file')
      const clip = await clipFromVRMAnimation(model, animation)
      if (!clip)
        throw new Error('the animation does not fit the model')
      anchorToRest(clip, model)
      return clip
    }
    finally {
      URL.revokeObjectURL(url)
    }
  }

  async function build() {
    const build = ++builds
    const stage = options.stage()
    const model = vrm
    const pack = options.pack.value
    const next = new Map<string, Playable>()
    if (!stage || !model) {
      playable = next
      return
    }
    for (const [usage, motion] of wanted(pack)) {
      const key = keyOf(usage, motion)
      if (next.has(key))
        continue
      if (!isPackMotionFile(motion)) {
        // A clip of the model: playable as it is, when the model has it.
        if (stage.motionClips.includes(motion))
          next.set(key, { name: motion })
        continue
      }
      try {
        const clip = await clipOfFile(pack, motion, model)
        if (build !== builds)
          return
        const name = `lunari-pack:${usage}:${motion}`
        if (stage.addMotionClip(name, clip, { loop: usage !== 'once', fade: usage === 'fall' ? FALL_CLIP_FADE : PACK_CLIP_FADE }))
          next.set(key, { name, duration: clip.duration })
      }
      catch (error) {
        log.withError(error).warn(`could not make the motion ${motion} of pack ${pack.id}`)
      }
    }
    if (build === builds)
      playable = next
  }

  watch(options.pack, () => void build())

  /** The model on stage, from the frame hook; a new one gets its clips made again. */
  function setVrm(next: StageVrm) {
    if (next === vrm)
      return
    vrm = next
    void build()
  }

  function hold(usage: 'hang' | 'fall') {
    const motion = options.pack.value.states[usage]
    const clip = motion && playable.get(keyOf(usage, motion))
    if (!clip)
      return false
    clearTimeout(onceTimer)
    const held = options.stage()?.holdMotion([clip.name], TAG_HELD) ?? false
    log.debug(`motion ${usage}: ${clip.name}${held ? '' : ' (refused)'}`)
    return held
  }

  /** She is held: her `hang` motion, if the pack has one. */
  function hang() {
    return hold('hang')
  }

  /** She falls or flies: her `fall` motion, if the pack has one. */
  function fall() {
    return hold('fall')
  }

  /**
   * She landed: the motion of the line she says, else `land` of the pack, once.
   *
   * @returns Whether a motion plays; when none does, the look may play the model's own clip for the emotion.
   */
  function land(lineMotion?: string) {
    const stage = options.stage()
    stage?.releaseMotion(TAG_HELD)
    for (const motion of [lineMotion, options.pack.value.states.land]) {
      const clip = motion && playable.get(keyOf('once', motion))
      if (!stage || !clip)
        continue
      // Held and let go by time rather than played: a looping clip played once would become her idle.
      if (!stage.holdMotion([clip.name], TAG_ONCE))
        continue
      clearTimeout(onceTimer)
      onceTimer = setTimeout(() => options.stage()?.releaseMotion(TAG_ONCE), clip.duration ? clip.duration * 1000 : MODEL_CLIP_ONCE_MS)
      return true
    }
    return false
  }

  /** She stands again without a landing, as when she is let go with gravity off. */
  function rest() {
    options.stage()?.releaseMotion(TAG_HELD)
  }

  function dispose() {
    clearTimeout(onceTimer)
    builds++
  }

  return { setVrm, hang, fall, land, rest, dispose }
}
