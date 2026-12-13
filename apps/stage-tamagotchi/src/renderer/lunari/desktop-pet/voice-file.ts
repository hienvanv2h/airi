/**
 * The rules for a voice file of a scenario line, apart from the editor: what kind of sound some bytes are, where a new
 * voice goes in the pack, and which lines still use a file. Pure, so they are testable.
 */
import type { ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

export type VoiceExtension = '.wav' | '.ogg' | '.mp3'

function startsWith(bytes: Uint8Array, text: string, at = 0) {
  return [...text].every((char, index) => bytes[at + index] === char.charCodeAt(0))
}

/**
 * The kind of sound some bytes hold, from their first bytes rather than a file name: a TTS server answers with bytes
 * alone, and a file can be misnamed.
 */
export function voiceExtensionOf(bytes: Uint8Array): VoiceExtension | undefined {
  if (startsWith(bytes, 'RIFF') && startsWith(bytes, 'WAVE', 8))
    return '.wav'
  if (startsWith(bytes, 'OggS'))
    return '.ogg'
  // An MP3 opens with an ID3 tag, or straight with a frame: eleven set bits of sync.
  if (startsWith(bytes, 'ID3') || (bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0))
    return '.mp3'
  return undefined
}

/**
 * The path of a new voice of a situation. Each new sound gets a new name, so a window that holds the old sound under
 * the old name never plays it for the new one.
 */
export function newVoicePath(trigger: ReactionTrigger, extension: VoiceExtension, now = Date.now()): string {
  return `voices/${trigger}-${now.toString(36)}${extension}`
}

/** How many lines of a pack use a voice file; a file no line uses can go. */
export function voiceUses(pack: ScenarioPack, path: string): number {
  return Object.values(pack.triggers).reduce((count, trigger) => count + (trigger?.lines.filter(line => line.voice === path).length ?? 0), 0)
}

/** A short name for a voice file, without its folder. */
export function voiceFileName(path: string) {
  return path.slice(path.lastIndexOf('/') + 1)
}
