/**
 * The voices of the lines in the scenario editor. A new voice, from a file or from TTS, is checked, analyzed into its
 * lip sync track here, and written into the pack beside the track, so the window she stands in only reads both. A voice
 * no line uses any more is deleted.
 */
import type { Ref } from 'vue'

import type { PackLine, ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { LipsyncTrack } from './lipsync-track'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { computed, reactive, watch } from 'vue'

import {
  desktopPetPacksReadFile,
  desktopPetPacksRemoveFile,
  desktopPetPacksWriteFile,
  lipsyncPathOf,
  PACK_MAX_VOICE_BYTES,
  PACK_MAX_VOICE_SECONDS,
} from '../../../shared/lunari/desktop-pet-pack'
import { analyzeVoice, decodeVoice } from './lipsync-analyze'
import { parseTrack } from './lipsync-track'
import { newVoicePath, voiceExtensionOf, voiceUses } from './voice-file'

/** Why a voice was refused; the editor words each one. */
export type VoiceProblem = 'too-large' | 'too-long' | 'unknown-format' | 'write-failed'

export class VoiceError extends Error {
  override name = 'VoiceError'
  constructor(readonly problem: VoiceProblem, cause?: unknown) {
    super(problem, { cause })
  }
}

/** What the editor shows of a voice: how long it is and its track. */
export interface VoiceInfo {
  duration: number
  track: LipsyncTrack
}

export interface LineVoicesOptions {
  packId: Ref<string>
  draft: Ref<ScenarioPack | undefined>
  /** The built-in pack, which nothing is written into. */
  readOnly: Ref<boolean>
}

export function useLineVoices(options: LineVoicesOptions) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const readFile = useElectronEventaInvoke(desktopPetPacksReadFile)
  const writeFile = useElectronEventaInvoke(desktopPetPacksWriteFile)
  const removeFile = useElectronEventaInvoke(desktopPetPacksRemoveFile)

  /** Each voice of the pack open, by path: its info, or that it is loading or cannot be read. */
  const voices = reactive(new Map<string, VoiceInfo | 'loading' | 'missing'>())
  /** The lines whose voice is being made or analyzed now. */
  const busy = reactive(new Set<PackLine>())

  async function load(packId: string, path: string) {
    voices.set(path, 'loading')
    try {
      const buffer = await decodeVoice(await readFile({ id: packId, path }))
      const stored = await readFile({ id: packId, path: lipsyncPathOf(path) })
        .then(bytes => parseTrack(JSON.parse(new TextDecoder().decode(bytes))))
        .catch(() => undefined)
      const info = { duration: buffer.duration, track: stored ?? await analyzeVoice(buffer) }
      // A voice without its track, as from an imported pack: the track made here is kept, so no window makes it again.
      if (!stored && !options.readOnly.value && packId === options.packId.value) {
        await writeFile({ id: packId, path: lipsyncPathOf(path), data: new TextEncoder().encode(JSON.stringify(info.track)) })
          .catch(error => log.withError(error).warn(`could not keep the lip sync track of ${path}`))
      }
      if (packId === options.packId.value)
        voices.set(path, info)
    }
    catch (error) {
      log.withError(error).warn(`could not read the voice ${path} of pack ${packId}`)
      if (packId === options.packId.value)
        voices.set(path, 'missing')
    }
  }

  const paths = computed(() => [...new Set(Object.values(options.draft.value?.triggers ?? {})
    .flatMap(trigger => trigger?.lines ?? [])
    .flatMap(line => line.voice ? [line.voice] : []))])

  watch(options.packId, () => voices.clear())
  watch(paths, (list) => {
    for (const path of list) {
      if (!voices.has(path))
        void load(options.packId.value, path)
    }
  }, { immediate: true })

  /** Deletes a voice file and its track once no line of the pack uses it. */
  async function release(path: string | undefined) {
    const draft = options.draft.value
    if (!path || !draft || voiceUses(draft, path) > 0)
      return
    voices.delete(path)
    const id = options.packId.value
    await Promise.all([removeFile({ id, path }), removeFile({ id, path: lipsyncPathOf(path) })])
      .catch(error => log.withError(error).warn(`could not delete the voice ${path} of pack ${id}`))
  }

  /**
   * Gives a line a new voice: gets its sound, checks it, analyzes it, writes it and its track into the pack, and lets
   * the old one go. The line is busy from the start, while a TTS server still speaks it.
   *
   * @throws VoiceError when the sound is refused or cannot be written; whatever `source` throws.
   */
  async function attach(trigger: ReactionTrigger, line: PackLine, source: () => Promise<Uint8Array>) {
    busy.add(line)
    try {
      const bytes = await source()
      if (bytes.byteLength > PACK_MAX_VOICE_BYTES)
        throw new VoiceError('too-large')
      const extension = voiceExtensionOf(bytes)
      if (!extension)
        throw new VoiceError('unknown-format')
      const buffer = await decodeVoice(bytes).catch((error) => {
        throw new VoiceError('unknown-format', error)
      })
      if (buffer.duration > PACK_MAX_VOICE_SECONDS)
        throw new VoiceError('too-long')
      const track = await analyzeVoice(buffer)
      const id = options.packId.value
      const path = newVoicePath(trigger, extension)
      try {
        await writeFile({ id, path, data: bytes })
        await writeFile({ id, path: lipsyncPathOf(path), data: new TextEncoder().encode(JSON.stringify(track)) })
      }
      catch (error) {
        throw new VoiceError('write-failed', error)
      }
      const old = line.voice
      voices.set(path, { duration: buffer.duration, track })
      line.voice = path
      void release(old)
    }
    finally {
      busy.delete(line)
    }
  }

  /** Takes the voice away from a line. */
  function detach(line: PackLine) {
    const old = line.voice
    delete line.voice
    void release(old)
  }

  return { voices, busy, attach, detach, release }
}
