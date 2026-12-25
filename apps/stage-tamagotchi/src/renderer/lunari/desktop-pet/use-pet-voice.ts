/**
 * Plays the voice of a reaction line and moves her mouth with it.
 *
 * The voice has its own audio context and volume, apart from the speech of the AI, which never plays at the same time:
 * reactions keep quiet while the AI replies. The mouth comes from the lip sync track of the voice, read at the real
 * time of playback and smoothed by the vowel driver of upstream, then written through the outside mouth of the stage.
 */
import type { Ref } from 'vue'

import type { LipsyncTrack } from './lipsync-track'

import { createWLipSyncVowelDriver } from '@proj-airi/model-driver-lipsync/shared/wlipsync'
import { onScopeDispose, ref, watch } from 'vue'

import { frameAt } from './lipsync-track'

/** A voice ready to play: decoded, with its track. */
export interface PreparedVoice {
  buffer: AudioBuffer
  track: LipsyncTrack
}

interface StageMouth {
  setVisemeOverride: (weights?: Partial<Record<'aa' | 'ih' | 'ou' | 'ee' | 'oh', number>>) => void
}

export interface PetVoiceOptions {
  stage: () => StageMouth | undefined
  /** The volume of reaction voices, 0 to 1. */
  volume: Ref<number>
}

/** A voice cut off fades out this fast, in seconds, so it does not click. */
const FADE_SECONDS = 0.08
/** Room before a voice starts, in seconds, so the audio thread can schedule it. */
const START_DELAY_SECONDS = 0.02

interface Playing {
  source: AudioBufferSourceNode
  gain: GainNode
  track: LipsyncTrack
  startAt: number
}

export function usePetVoice(options: PetVoiceOptions) {
  let context: AudioContext | undefined
  let master: GainNode | undefined
  let playing: Playing | undefined
  let lastFrameAt: number | undefined
  const driver = createWLipSyncVowelDriver()
  /** A voice plays that grabs must not cut off, such as the line after a throw. */
  const blocking = ref(false)

  function audio() {
    if (!context || !master) {
      context = new AudioContext()
      master = context.createGain()
      master.connect(context.destination)
    }
    master.gain.value = Math.min(1, Math.max(0, options.volume.value))
    if (context.state === 'suspended')
      void context.resume()
    return { context, master }
  }

  function finish() {
    playing = undefined
    blocking.value = false
    lastFrameAt = undefined
    options.stage()?.setVisemeOverride(undefined)
  }

  /** Stops the voice that plays, with a short fade. */
  function stop() {
    if (!playing || !context)
      return
    const { source, gain } = playing
    gain.gain.setTargetAtTime(0, context.currentTime, FADE_SECONDS / 3)
    source.stop(context.currentTime + FADE_SECONDS)
    finish()
  }

  /** Plays a voice in place of the one that plays. */
  function play(voice: PreparedVoice, playOptions: { blocking?: boolean } = {}) {
    stop()
    const { context: audioContext, master: output } = audio()
    const gain = audioContext.createGain()
    gain.connect(output)
    const source = audioContext.createBufferSource()
    source.buffer = voice.buffer
    source.connect(gain)
    const startAt = audioContext.currentTime + START_DELAY_SECONDS
    source.start(startAt)
    driver.reset()
    playing = { source, gain, track: voice.track, startAt }
    blocking.value = playOptions.blocking ?? false
    source.addEventListener('ended', () => {
      if (playing?.source === source)
        finish()
    })
  }

  /** Moves the mouth for the frame. Call it from the frame hook. */
  function onFrame() {
    if (!playing || !context)
      return
    const now = performance.now()
    const delta = lastFrameAt === undefined ? 1 / 60 : (now - lastFrameAt) / 1000
    lastFrameAt = now
    const weights = driver.update(frameAt(playing.track, context.currentTime - playing.startAt), delta)
    options.stage()?.setVisemeOverride({ aa: weights.A, ee: weights.E, ih: weights.I, oh: weights.O, ou: weights.U })
  }

  watch(options.volume, (volume) => {
    if (master)
      master.gain.value = Math.min(1, Math.max(0, volume))
  })

  onScopeDispose(() => {
    stop()
    void context?.close()
  })

  return { play, stop, onFrame, blocking }
}
