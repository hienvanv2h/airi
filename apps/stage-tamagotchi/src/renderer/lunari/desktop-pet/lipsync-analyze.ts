/**
 * Analyzes a voice into a lip sync track, faster than it plays: the wLipSync node of upstream runs in an
 * `OfflineAudioContext`, which stops every 1/60 s so each frame can be read. A six-second voice takes about 1.5 s.
 */
import type { Profile, WLipSyncAudioNode } from '@proj-airi/model-driver-lipsync/shared/wlipsync'

import type { LipsyncTrack } from './lipsync-track'

import { createWLipSyncNode } from '@proj-airi/model-driver-lipsync/runtime/wlipsync'
import { wlipsyncProfile } from '@proj-airi/model-driver-lipsync/shared/wlipsync'

import { TRACK_FPS, trackFromFrames } from './lipsync-track'

// NOTICE:
// wlipsync types its factory for an `AudioContext`, but the node it makes is an AudioWorkletNode, which takes any
// `BaseAudioContext`; it was run in an `OfflineAudioContext` before this was written (see notes of lunari 1c-2).
const createOfflineNode = createWLipSyncNode as (context: BaseAudioContext, profile: Profile) => Promise<WLipSyncAudioNode>

/** Decodes the bytes of a voice file, in any format the browser plays. */
export async function decodeVoice(bytes: Uint8Array): Promise<AudioBuffer> {
  // `decodeAudioData` takes the buffer over, so it gets a copy.
  const copy = bytes.slice().buffer
  const context = new OfflineAudioContext(1, 1, 44_100)
  return context.decodeAudioData(copy)
}

export async function analyzeVoice(voice: AudioBuffer): Promise<LipsyncTrack> {
  const context = new OfflineAudioContext(1, Math.max(1, voice.length), voice.sampleRate)
  const node = await createOfflineNode(context, wlipsyncProfile as Profile)
  const source = context.createBufferSource()
  source.buffer = voice
  source.connect(node)
  node.connect(context.destination)
  source.start()

  const count = Math.floor(voice.duration * TRACK_FPS)
  const frames: { volume: number, weights: Record<string, number> }[] = Array.from({ length: count })
  for (let index = 0; index < count; index++) {
    void context.suspend((index + 1) / TRACK_FPS).then(async () => {
      // The node posts its values from the audio thread; a task later they are in.
      await new Promise(resolve => setTimeout(resolve, 0))
      frames[index] = { volume: node.volume ?? 0, weights: { ...node.weights } }
      void context.resume()
    })
  }
  await context.startRendering()
  return trackFromFrames(frames.map(frame => frame ?? { volume: 0, weights: {} }))
}
