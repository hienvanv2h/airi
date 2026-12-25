import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { describe, expect, it } from 'vitest'

import { isPackFilePath } from '../../../shared/lunari/desktop-pet-pack'
import { newVoicePath, voiceExtensionOf, voiceFileName, voiceUses } from './voice-file'

function bytesOf(...parts: (string | number[])[]) {
  return new Uint8Array(parts.flatMap(part => typeof part === 'string' ? [...part].map(char => char.charCodeAt(0)) : part))
}

describe('voiceExtensionOf', () => {
  it('knows a sound by its first bytes', () => {
    expect(voiceExtensionOf(bytesOf('RIFF', [0, 0, 0, 0], 'WAVEfmt '))).toBe('.wav')
    expect(voiceExtensionOf(bytesOf('OggS', [0]))).toBe('.ogg')
    expect(voiceExtensionOf(bytesOf('ID3', [4, 0]))).toBe('.mp3')
    expect(voiceExtensionOf(bytesOf([0xFF, 0xFB, 0x90]))).toBe('.mp3')
  })

  it('knows nothing else', () => {
    expect(voiceExtensionOf(bytesOf('RIFF', [0, 0, 0, 0], 'AVI '))).toBeUndefined()
    expect(voiceExtensionOf(bytesOf('{"error"'))).toBeUndefined()
    expect(voiceExtensionOf(new Uint8Array())).toBeUndefined()
  })
})

describe('newVoicePath', () => {
  it('names a file the pack takes, new each time', () => {
    const first = newVoicePath('grab-hips-angry', '.wav', 1_797_000_000_000)
    expect(isPackFilePath(first)).toBe(true)
    expect(newVoicePath('grab-hips-angry', '.wav', 1_797_000_000_001)).not.toBe(first)
    expect(voiceFileName(first)).toBe(first.slice('voices/'.length))
  })
})

describe('voiceUses', () => {
  it('counts the lines that use a file across situations', () => {
    const pack = {
      version: 1,
      id: 'p',
      name: 'P',
      language: 'vi',
      states: {},
      triggers: {
        'grab-hand': { cooldownMs: 0, lines: [{ text: 'a', weight: 1, voice: 'voices/x.wav' }] },
        'land-hard': { cooldownMs: 0, lines: [{ text: 'b', weight: 1, voice: 'voices/x.wav' }, { text: 'c', weight: 1 }] },
      },
    } satisfies ScenarioPack
    expect(voiceUses(pack, 'voices/x.wav')).toBe(2)
    expect(voiceUses(pack, 'voices/y.wav')).toBe(0)
  })
})
