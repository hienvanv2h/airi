/**
 * Readies the voices of the pack she plays as soon as it loads, so a reaction speaks without delay: each file is read
 * from the pack, decoded, and paired with its lip sync track. A voice without a track, as in a pack from elsewhere, is
 * analyzed here; the editor and the import write tracks, so that stays rare.
 */
import type { Ref } from 'vue'

import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { PreparedVoice } from './use-pet-voice'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { watch } from 'vue'

import { DEFAULT_PACK_ID, desktopPetPacksReadFile, lipsyncPathOf } from '../../../shared/lunari/desktop-pet-pack'
import { analyzeVoice, decodeVoice } from './lipsync-analyze'
import { parseTrack } from './lipsync-track'

export function usePackVoices(pack: Ref<ScenarioPack>) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const readFile = useElectronEventaInvoke(desktopPetPacksReadFile)
  let ready = new Map<string, PreparedVoice>()
  /** Each pack load counts, so voices of a pack left behind are dropped. */
  let loads = 0

  async function prepare(packId: string, path: string): Promise<PreparedVoice> {
    const buffer = await decodeVoice(await readFile({ id: packId, path }))
    const stored = await readFile({ id: packId, path: lipsyncPathOf(path) })
      .then(bytes => parseTrack(JSON.parse(new TextDecoder().decode(bytes))))
      .catch(() => undefined)
    return { buffer, track: stored ?? await analyzeVoice(buffer) }
  }

  watch(pack, async (next) => {
    const load = ++loads
    ready = new Map()
    if (next.id === DEFAULT_PACK_ID)
      return
    const paths = new Set(Object.values(next.triggers).flatMap(trigger => trigger?.lines ?? []).flatMap(line => line.voice ? [line.voice] : []))
    // One at a time, so a large pack does not take the audio of the window at once.
    for (const path of paths) {
      try {
        const voice = await prepare(next.id, path)
        if (load !== loads)
          return
        ready.set(path, voice)
      }
      catch (error) {
        log.withError(error).warn(`could not ready the voice ${path} of pack ${next.id}; its line shows without it`)
      }
    }
  }, { immediate: true })

  return {
    /** The voice of a file of the pack, once it is ready. */
    get: (path: string) => ready.get(path),
  }
}
