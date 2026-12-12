/**
 * The lip sync track of a voice file: what wLipSync heard in each frame, analyzed once and kept beside the file.
 *
 * It keeps the raw values, volume and the six AEIOUS weights, not mouth weights: the vowel driver of upstream smooths
 * them at playback, with the real frame time, as it does for speech. The track knows vowels, not models, so it fits any
 * character.
 */
import type { WLipSyncFrame } from '@proj-airi/model-driver-lipsync/shared/wlipsync'

export const TRACK_FPS = 60
export const TRACK_CHANNELS = ['volume', 'A', 'E', 'I', 'O', 'U', 'S'] as const

export interface LipsyncTrack {
  version: 1
  fps: number
  channels: typeof TRACK_CHANNELS
  /** One row per frame, in the order of `channels`. */
  frames: number[][]
}

/** Two decimals are plenty for a mouth, and keep a six-second track near 6 KB. */
const round = (value: number) => Math.round(value * 100) / 100

/** Makes a track from the frames read off the wLipSync node, one per 1/fps second. */
export function trackFromFrames(frames: readonly WLipSyncFrame[], fps = TRACK_FPS): LipsyncTrack {
  return {
    version: 1,
    fps,
    channels: TRACK_CHANNELS,
    frames: frames.map(frame => [
      round(frame.volume ?? 0),
      ...TRACK_CHANNELS.slice(1).map(channel => round(frame.weights[channel as keyof WLipSyncFrame['weights']] ?? 0)),
    ]),
  }
}

/** Reads a track from its JSON, or undefined when it is not one this code can play. */
export function parseTrack(input: unknown): LipsyncTrack | undefined {
  if (!input || typeof input !== 'object')
    return undefined
  const track = input as Partial<LipsyncTrack>
  const channelsMatch = Array.isArray(track.channels)
    && track.channels.length === TRACK_CHANNELS.length
    && track.channels.every((channel, index) => channel === TRACK_CHANNELS[index])
  const framesFit = Array.isArray(track.frames)
    && track.frames.every(row => Array.isArray(row) && row.length === TRACK_CHANNELS.length && row.every(Number.isFinite))
  if (track.version !== 1 || !channelsMatch || !framesFit || typeof track.fps !== 'number' || track.fps <= 0)
    return undefined
  return track as LipsyncTrack
}

/** The frame of a track at a time of the voice, in seconds; silence before it starts and after it ends. */
export function frameAt(track: LipsyncTrack, seconds: number): WLipSyncFrame {
  const index = Math.floor(seconds * track.fps)
  const row = index >= 0 ? track.frames[index] : undefined
  if (!row)
    return { volume: 0, weights: {} }
  const [volume, A, E, I, O, U, S] = row
  return { volume, weights: { A, E, I, O, U, S } }
}
