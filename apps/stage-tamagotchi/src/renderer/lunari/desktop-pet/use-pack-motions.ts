/**
 * The body motions of the pack in use: while she is held the motion of the grab line she said, else `hang`; while she
 * falls or flies the motion of the throw line, else `fall`; once she lands the motion of the landing line, else `land`.
 * A pack without a motion for the fall or the landing gets the built-in one. A motion is a `.vrma` file of the pack,
 * turned into a clip of the model on stage, or a clip the model carries.
 *
 * A clip is bound to its model, so the clips are made again for each model and each pack.
 */
import type { ThreeScene } from '@proj-airi/stage-ui-three'
import type { AnimationClip } from 'three'
import type { Ref } from 'vue'

import type { ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { BuiltInMotion } from './built-in-motions'
import type { StageVrm } from './vrm-types'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { clipFromVRMAnimation, loadVRMAnimation } from '@proj-airi/stage-ui-three/composables/vrm'
import { VectorKeyframeTrack } from 'three'
import { watch } from 'vue'

import { desktopPetPacksReadFile, isPackMotionFile, REACTION_TRIGGERS } from '../../../shared/lunari/desktop-pet-pack'
import { BUILT_IN_MOTIONS } from './built-in-motions'
import { isBackOnFloor } from './reactions'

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
/** How long the editor shows a motion held while she is held or falls. */
const PREVIEW_HOLD_MS = 2_500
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
  /** The built-in clips made for the model now. */
  let builtIn: Partial<Record<BuiltInMotion, Playable>> = {}
  /** Each build counts, so a slow one never replaces a later one. */
  let builds = 0
  let onceTimer: ReturnType<typeof setTimeout> | undefined
  /** A clip the editor made for a preview of a line, which its look plays once she stands. */
  let previewed: { key: string, clip: Playable } | undefined

  const keyOf = (usage: Usage, motion: string) => `${usage}:${motion}`

  /** A grab line plays its motion while she is held, a throw line while she flies, a landing line once she stands. */
  function usageOfLine(trigger: ReactionTrigger): Usage {
    if (trigger === 'throw')
      return 'fall'
    return isBackOnFloor(trigger) ? 'once' : 'hang'
  }

  /** The motions of the pack, each with what it is used for. */
  function wanted(pack: ScenarioPack): [Usage, string][] {
    const list: [Usage, string][] = []
    if (pack.states.hang)
      list.push(['hang', pack.states.hang])
    if (pack.states.fall)
      list.push(['fall', pack.states.fall])
    if (pack.states.land)
      list.push(['once', pack.states.land])
    for (const trigger of REACTION_TRIGGERS) {
      for (const line of pack.triggers[trigger]?.lines ?? []) {
        if (line.motion)
          list.push([usageOfLine(trigger), line.motion])
      }
    }
    return list
  }

  async function clipOfUrl(url: string, model: StageVrm) {
    const animation = await loadVRMAnimation(url)
    if (!animation)
      throw new Error('no animation in the file')
    const clip = await clipFromVRMAnimation(model, animation)
    if (!clip)
      throw new Error('the animation does not fit the model')
    anchorToRest(clip, model)
    return clip
  }

  async function clipOfFile(packId: string, path: string, model: StageVrm) {
    const bytes = await readFile({ id: packId, path })
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'model/gltf-binary' }))
    try {
      return await clipOfUrl(url, model)
    }
    finally {
      URL.revokeObjectURL(url)
    }
  }

  /** Makes the built-in clips for a model. They are the same for every pack. */
  async function buildBuiltIn(model: StageVrm) {
    builtIn = {}
    for (const motion of ['fall', 'land'] as const) {
      try {
        const clip = await clipOfUrl(BUILT_IN_MOTIONS[motion], model)
        if (model !== vrm)
          return
        const name = `lunari-built-in:${motion}`
        if (options.stage()?.addMotionClip(name, clip, { loop: motion === 'fall', fade: motion === 'fall' ? FALL_CLIP_FADE : PACK_CLIP_FADE }))
          builtIn[motion] = { name, duration: clip.duration }
      }
      catch (error) {
        log.withError(error).warn(`could not make the built-in motion ${motion}`)
      }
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
        const clip = await clipOfFile(pack.id, motion, model)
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
    void buildBuiltIn(next)
    void build()
  }

  /**
   * How fast a held motion comes in: a fall or a flight is short, so its pose shows at once, even
   * from a clip of the model whose own fade is long; otherwise the clip's own fade.
   */
  function fadeOf(usage: 'hang' | 'fall') {
    return usage === 'fall' ? FALL_CLIP_FADE : undefined
  }

  /**
   * Holds the motion of the line, else the one of the pack for the state, else the built-in one of a fall; none of them,
   * and she keeps what she does.
   */
  function hold(usage: 'hang' | 'fall', lineMotion?: string) {
    const ofPack = [lineMotion, options.pack.value.states[usage]].map(motion => motion && playable.get(keyOf(usage, motion)))
    for (const clip of [...ofPack, usage === 'fall' ? builtIn.fall : undefined]) {
      if (!clip)
        continue
      clearTimeout(onceTimer)
      const held = options.stage()?.holdMotion([clip.name], TAG_HELD, fadeOf(usage)) ?? false
      log.debug(`motion ${usage}: ${clip.name}${held ? '' : ' (refused)'}`)
      if (held)
        return true
    }
    return false
  }

  /** She is held: the motion of the grab line she said, else her `hang` motion, if the pack has one. */
  function hang(lineMotion?: string) {
    return hold('hang', lineMotion)
  }

  /** Whether the line or the pack brings a motion of its own for the fall. */
  function hasFall(lineMotion?: string) {
    return [lineMotion, options.pack.value.states.fall].some(motion => !!motion && playable.has(keyOf('fall', motion)))
  }

  /** She falls or flies: the motion of the throw line she said, else her `fall` motion, else the built-in one. */
  function fall(lineMotion?: string) {
    return hold('fall', lineMotion)
  }

  function onceMs(clip: Playable) {
    return clip.duration ? clip.duration * 1000 : MODEL_CLIP_ONCE_MS
  }

  /** Plays a clip once: held, then let go by time, since a looping clip played once would become her idle. */
  function playOnce(clip: Playable) {
    const stage = options.stage()
    if (!stage?.holdMotion([clip.name], TAG_ONCE))
      return false
    clearTimeout(onceTimer)
    onceTimer = setTimeout(() => options.stage()?.releaseMotion(TAG_ONCE), onceMs(clip))
    return true
  }

  /** She landed and says a line with a motion: it plays once. @returns Whether it does. */
  function landLine(lineMotion?: string) {
    const preview = previewed
    previewed = undefined
    if (!lineMotion)
      return false
    const key = keyOf('once', lineMotion)
    const clip = preview?.key === key ? preview.clip : playable.get(key)
    return !!clip && playOnce(clip)
  }

  /**
   * She landed: `land` of the pack, else the built-in landing, once. It takes over from the fall by itself; without one
   * the fall is let go.
   *
   * @returns In how many ms another clip may follow, just before this one is let go; 0 when none plays.
   */
  function land() {
    const motion = options.pack.value.states.land
    for (const clip of [motion ? playable.get(keyOf('once', motion)) : undefined, builtIn.land]) {
      if (clip && playOnce(clip))
        return Math.max(0, onceMs(clip) - PACK_CLIP_FADE * 1000)
    }
    options.stage()?.releaseMotion(TAG_HELD)
    return 0
  }

  /**
   * Makes a clip of a motion of any pack for the editor, apart from the clips of the pack in use. The pack open in the
   * editor may not be the one in use, and its edits may not be saved yet.
   */
  async function clipForPreview(packId: string, usage: Usage, motion: string): Promise<Playable | undefined> {
    const stage = options.stage()
    const model = vrm
    if (!stage || !model)
      return undefined
    if (!isPackMotionFile(motion))
      return stage.motionClips.includes(motion) ? { name: motion } : undefined
    try {
      const clip = await clipOfFile(packId, motion, model)
      const name = `lunari-preview:${usage}`
      return stage.addMotionClip(name, clip, { loop: usage !== 'once', fade: usage === 'fall' ? FALL_CLIP_FADE : PACK_CLIP_FADE })
        ? { name, duration: clip.duration }
        : undefined
    }
    catch (error) {
      log.withError(error).warn(`could not make the motion ${motion} of pack ${packId} for a preview`)
      return undefined
    }
  }

  /** Readies the motion of a line the editor plays, for `landLine` to play once her look has her stand. */
  async function prepareLinePreview(packId: string, motion: string) {
    const clip = await clipForPreview(packId, 'once', motion)
    previewed = clip ? { key: keyOf('once', motion), clip } : undefined
  }

  /**
   * Shows a motion of a pack's state on her as she stands: held a while for `hang` and `fall`, once for `land`. Without a
   * motion it is the built-in one, which a hold has none of.
   */
  async function previewState(packId: string, state: 'hang' | 'fall' | 'land', motion?: string) {
    const clip = motion
      ? await clipForPreview(packId, state === 'land' ? 'once' : state, motion)
      : state === 'hang' ? undefined : builtIn[state]
    const stage = options.stage()
    if (!clip || !stage)
      return false
    if (state === 'land')
      return playOnce(clip)
    clearTimeout(onceTimer)
    if (!stage.holdMotion([clip.name], TAG_HELD, fadeOf(state)))
      return false
    onceTimer = setTimeout(() => options.stage()?.releaseMotion(TAG_HELD), PREVIEW_HOLD_MS)
    return true
  }

  /** She stands again without a landing, as when she is let go with gravity off. */
  function rest() {
    options.stage()?.releaseMotion(TAG_HELD)
  }

  function dispose() {
    clearTimeout(onceTimer)
    builds++
  }

  return { setVrm, hang, hasFall, fall, landLine, land, rest, prepareLinePreview, previewState, dispose }
}
