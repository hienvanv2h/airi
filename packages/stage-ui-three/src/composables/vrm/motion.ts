import type { AnimationAction, AnimationClip, AnimationMixer } from 'three'

import type { VRMAnimationMetadata } from './animation-metadata'

import { LoopOnce, LoopRepeat } from 'three'
import { shallowRef } from 'vue'

import { DEFAULT_FIDGET_INTERVAL } from './animation-metadata'

export interface VRMMotionOptions {
  /** Body animations the model carries; without base clips the fallback idle is used. */
  metadata?: VRMAnimationMetadata
  /** Seconds of cross-fade between clips; a clip's own `fade` in the metadata wins. */
  fade?: number
  /**
   * Seconds spent fading back to the base idle when one non-base clip follows another, before
   * the next one fades in (0: cross-fade straight across). See fadeTo.
   */
  via?: number
  /** Returns a number in [0, 1); injectable for tests. */
  random?: () => number
}

type MotionMode = 'base' | 'fidget' | 'hold'

/** What an emotion started: a one-shot clip plays once, a held clip stays until released. */
export interface EmotionMotion {
  clip: string
  held: boolean
  /** Seconds the emotion's face should last, when the clip ends it (see VRMAnimationMetadata). */
  faceSeconds?: number
}

/**
 * Drives the body clips of a VRM on one AnimationMixer: the model rests in a looping base
 * idle, now and then plays a one-shot fidget and fades back, and can hold a clip (for
 * example while it waits for a reply) until released. Emotions pick from their own clips.
 *
 * @param mixer The model's mixer; this composable owns its actions.
 * @param clips Clips by name, already bound to the model.
 * @param fallbackIdle The idle clip for models whose metadata has no base clips.
 * @param options Metadata, fade time and random source.
 */
export function useVRMMotion(
  mixer: AnimationMixer,
  clips: ReadonlyMap<string, AnimationClip>,
  fallbackIdle: AnimationClip | undefined,
  options: VRMMotionOptions = {},
) {
  const fade = options.fade ?? 0.6
  const via = options.via ?? 0.35
  const random = options.random ?? Math.random
  const metadata = options.metadata
  const clipFades = new Map(Object.entries(metadata?.clips ?? {})
    .filter(([, clip]) => clip.fade !== undefined)
    .map(([name, clip]) => [name, clip.fade!]))
  const fadeOf = (name: string | undefined) => (name !== undefined ? clipFades.get(name) : undefined) ?? fade
  const loops = new Set(Object.entries(metadata?.clips ?? {}).filter(([, clip]) => clip.loop).map(([name]) => name))

  const named = new Map(clips)
  const baseNames = metadata?.idle.base.filter(name => named.has(name)) ?? []
  if (baseNames.length === 0 && fallbackIdle) {
    named.set(fallbackIdle.name || 'idle', fallbackIdle)
    loops.add(fallbackIdle.name || 'idle')
    baseNames.push(fallbackIdle.name || 'idle')
  }
  const fidgetNames = metadata?.idle.fidgets.filter(name => named.has(name)) ?? []
  const thinkNames = metadata?.think.filter(name => named.has(name)) ?? []
  const emotionNames: Record<string, string[]> = {}
  for (const [emotion, names] of Object.entries(metadata?.emotions ?? {})) {
    const valid = names.filter(name => named.has(name))
    if (valid.length > 0)
      emotionNames[emotion] = valid
  }
  const baseSet = new Set(baseNames)
  const [minInterval, maxInterval] = metadata?.idle.interval ?? DEFAULT_FIDGET_INTERVAL

  const currentClip = shallowRef<string>()
  const mode = shallowRef<MotionMode>('base')
  let current: AnimationAction | undefined
  let fidgetIn = 0
  // Who holds the clip, so one owner's release cannot end another owner's hold.
  let holdTag: string | undefined
  // A clip waiting for the fade back to the base to finish (see fadeTo).
  let pending: { name: string, restart: boolean, duration: number } | undefined
  let pendingIn = 0

  function pick(names: readonly string[]): string | undefined {
    return names[Math.floor(random() * names.length)] ?? names[0]
  }

  function scheduleFidget() {
    fidgetIn = minInterval + random() * (maxInterval - minInterval)
  }

  function actionOf(name: string) {
    const clip = named.get(name)
    if (!clip)
      return undefined
    const action = mixer.clipAction(clip)
    if (loops.has(name)) {
      action.setLoop(LoopRepeat, Infinity)
      action.clampWhenFinished = false
    }
    else {
      action.setLoop(LoopOnce, 1)
      action.clampWhenFinished = true
    }
    return action
  }

  /**
   * Fades to a clip, over `duration` seconds (by default the clip's own fade). Without
   * restart, a clip faded out earlier resumes where it stopped, so a base idle does not jump
   * back to its first frame.
   *
   * Between two non-base clips it goes through the base: `via` seconds back to the base, then
   * the next clip fades in. A straight cross-fade blends each bone's rotation from one pose to
   * the other, and between two arm poses (a hand at the cheek, a sleeve over the mouth) that
   * path can sweep a hand through the body; each clip's way in from and out to the base is
   * posed, so it is clear. A clip with its own fade (a startle) still starts at once, and so
   * does one given a `duration` (lunari:desktop-pet).
   */
  function fadeTo(name: string, restart: boolean, duration?: number) {
    pending = undefined
    const from = currentClip.value
    if (via > 0 && current && from !== undefined && from !== name && !baseSet.has(from) && !baseSet.has(name)
      && !clipFades.has(name) && duration === undefined && named.has(name)) {
      const base = pick(baseNames)
      if (base && crossFade(base, false, via)) {
        pending = { name, restart, duration: fadeOf(name) }
        pendingIn = via
        // Callers see the clip they asked for; the base is only on the way.
        currentClip.value = name
        return true
      }
    }
    return crossFade(name, restart, duration ?? fadeOf(name))
  }

  function crossFade(name: string, restart: boolean, duration: number) {
    const next = actionOf(name)
    if (!next)
      return false
    if (next === current) {
      if (restart)
        next.reset().play()
      currentClip.value = name
      return true
    }
    if (restart)
      next.reset()
    next.enabled = true
    next.paused = false
    next.setEffectiveTimeScale(1)
    next.setEffectiveWeight(1)
    next.play()
    // A clamped one-shot is paused on its last frame; its weight still fades out.
    if (current)
      next.crossFadeFrom(current, duration, false)
    current = next
    currentClip.value = name
    return true
  }

  function toBase() {
    const name = pick(baseNames)
    // Leaving a clip with its own fade (a startle that settles by itself) keeps that fade.
    const duration = fadeOf(currentClip.value)
    mode.value = 'base'
    scheduleFidget()
    if (name)
      fadeTo(name, false, duration)
  }

  /** Plays a one-shot clip now (the debug panel's button), then fades back to the base. */
  function play(name: string) {
    if (!named.has(name))
      return false
    if (loops.has(name)) {
      mode.value = 'base'
      scheduleFidget()
      return fadeTo(name, false)
    }
    mode.value = 'fidget'
    holdTag = undefined
    return fadeTo(name, true)
  }

  /**
   * Plays one of the clips until release(); fidgets wait meanwhile.
   * @param names The clips to pick from.
   * @param tag The holder; release(tag) only ends a hold with the same tag.
   * @param fade Seconds to fade in, in place of the clip's own fade, straight from what plays now
   * (lunari:desktop-pet: a pose that must show at once, such as flying when thrown).
   */
  function hold(names: readonly string[], tag?: string, fade?: number) {
    const name = pick(names.filter(name => named.has(name)))
    if (!name)
      return false
    mode.value = 'hold'
    holdTag = tag
    return fadeTo(name, true, fade)
  }

  /** Fades a held clip back to the base. With a tag, only that holder's clip. */
  function release(tag?: string) {
    if (mode.value !== 'hold' || (tag !== undefined && tag !== holdTag))
      return
    holdTag = undefined
    toBase()
  }

  /**
   * Plays one of an emotion's clips: a looping clip is held (with the tag) until released,
   * a one-shot clip plays once and fades back to the base. Returns undefined without clips.
   */
  function playEmotion(emotion: string, tag = 'emotion'): EmotionMotion | undefined {
    const name = pick(emotionNames[emotion] ?? [])
    if (!name)
      return undefined
    if (loops.has(name)) {
      hold([name], tag)
      return { clip: name, held: true }
    }
    mode.value = 'fidget'
    holdTag = undefined
    fadeTo(name, true)
    const faceSeconds = metadata?.clips[name]?.faceSeconds
    return faceSeconds === undefined ? { clip: name, held: false } : { clip: name, held: false, faceSeconds }
  }

  function update(delta: number) {
    dropReplaced() // lunari:desktop-pet
    if (pending) {
      pendingIn -= delta
      if (pendingIn <= 0) {
        const { name, restart, duration } = pending
        pending = undefined
        crossFade(name, restart, duration)
      }
      return
    }
    if (mode.value === 'base') {
      if (fidgetNames.length === 0)
        return
      fidgetIn -= delta
      if (fidgetIn <= 0) {
        const name = pick(fidgetNames)
        if (name) {
          mode.value = 'fidget'
          fadeTo(name, true)
        }
      }
      return
    }
    if (mode.value === 'fidget' && current) {
      // Start the fade early enough that the base is fully back when the clip ends.
      const remaining = current.getClip().duration - current.time
      if (remaining <= fadeOf(currentClip.value))
        toBase()
    }
  }

  function dispose() {
    pending = undefined
    mixer.stopAllAction()
    current = undefined
    currentClip.value = undefined
  }

  // #region lunari:desktop-pet — clips loaded at run time, such as a VRMA file of lunari, beside the model's own
  /** Clips that gave their name to a newer one; the mixer keeps each until it no longer shows on the model. */
  let replaced: AnimationClip[] = []

  function dropReplaced() {
    if (replaced.length === 0)
      return
    replaced = replaced.filter((clip) => {
      const action = mixer.existingAction(clip)
      // The mixer disables an action once it has faded out. Dropped any sooner, the pose would jump.
      if (action && (action === current || action.enabled))
        return true
      mixer.uncacheClip(clip)
      return false
    })
  }

  /**
   * Adds a clip by name, or replaces one, so play and hold can use it. A `fade` of its own, in seconds, makes it start
   * at once from any clip and leave with that fade, as a clip with a fade in the metadata does.
   */
  function addClip(name: string, clip: AnimationClip, options: { loop?: boolean, fade?: number } = {}) {
    const old = named.get(name)
    if (old && old !== clip)
      replaced.push(old)
    named.set(name, clip)
    if (options.loop)
      loops.add(name)
    else
      loops.delete(name)
    if (options.fade !== undefined)
      clipFades.set(name, options.fade)
    else
      clipFades.delete(name)
  }

  /**
   * Ends what plays and keeps her in the base idle until release(tag); fidgets wait meanwhile. It may be called each
   * frame, which also ends a clip that started since. A base idle that plays already goes on from where it is.
   */
  function rest(tag: string, duration: number) {
    if (mode.value === 'hold' && holdTag === tag)
      return true
    const playing = currentClip.value
    const name = playing !== undefined && baseSet.has(playing) ? playing : pick(baseNames)
    if (!name)
      return false
    mode.value = 'hold'
    holdTag = tag
    return fadeTo(name, false, duration)
  }
  // #endregion lunari:desktop-pet

  toBase()

  return {
    currentClip,
    mode,
    clipNames: [...named.keys()],
    /** Clips the model holds while it waits for a reply. */
    thinkClips: thinkNames,
    /** Emotion -> clips it picks from. */
    emotionClips: emotionNames,
    play,
    playEmotion,
    hold,
    release,
    update,
    dispose,
    // #region lunari:desktop-pet
    addClip,
    rest,
    // #endregion lunari:desktop-pet
  }
}
