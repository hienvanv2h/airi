import { describe, expect, it } from 'vitest'

import { frameAt, parseTrack, trackFromFrames } from './lipsync-track'

describe('trackFromFrames', () => {
  it('keeps volume and the six weights, rounded', () => {
    const track = trackFromFrames([
      { volume: 0.98765, weights: { A: 0.5, S: 0.123 } },
      { volume: 0, weights: {} },
    ])
    expect(track.frames).toEqual([[0.99, 0.5, 0, 0, 0, 0, 0.12], [0, 0, 0, 0, 0, 0, 0]])
    expect(parseTrack(JSON.parse(JSON.stringify(track)))).toEqual(track)
  })
})

describe('parseTrack', () => {
  it('refuses what is not a track', () => {
    const good = trackFromFrames([{ volume: 1, weights: { A: 1 } }])
    expect(parseTrack(null)).toBeUndefined()
    expect(parseTrack({ ...good, version: 2 })).toBeUndefined()
    expect(parseTrack({ ...good, channels: ['volume', 'A'] })).toBeUndefined()
    expect(parseTrack({ ...good, frames: [[1, 2]] })).toBeUndefined()
    expect(parseTrack({ ...good, frames: [[1, 0, 0, 0, 0, 0, Number.NaN]] })).toBeUndefined()
    expect(parseTrack({ ...good, fps: 0 })).toBeUndefined()
  })
})

describe('frameAt', () => {
  const track = trackFromFrames([
    { volume: 0.1, weights: { A: 1 } },
    { volume: 0.2, weights: { O: 1 } },
  ], 10)

  it('reads the frame under a time', () => {
    expect(frameAt(track, 0.05)).toEqual({ volume: 0.1, weights: { A: 1, E: 0, I: 0, O: 0, U: 0, S: 0 } })
    expect(frameAt(track, 0.15).weights.O).toBe(1)
  })

  it('is silent outside the voice', () => {
    expect(frameAt(track, -0.1)).toEqual({ volume: 0, weights: {} })
    expect(frameAt(track, 5)).toEqual({ volume: 0, weights: {} })
  })
})
