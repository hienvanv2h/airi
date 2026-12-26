/**
 * The `.vrma` files of the pack open in the scenario editor. A file the user adds is checked to be a VRM animation
 * before it goes into the pack. A file nothing in the pack uses any more is deleted only when the user says so: it may
 * be an animation they want to keep, so a kept one stays in the pack, unused, for later.
 */
import type { Ref } from 'vue'

import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { loadVRMAnimation } from '@proj-airi/stage-ui-three/composables/vrm'
import { computed, ref, watch } from 'vue'

import {
  DEFAULT_PACK_ID,
  desktopPetPacksListFiles,
  desktopPetPacksRemoveFile,
  desktopPetPacksWriteFile,
  isPackMotionFile,
  PACK_MAX_MOTION_BYTES,
} from '../../../shared/lunari/desktop-pet-pack'
import { motionFilesOf, motionUses, newMotionPath } from './motion-file'

/** Why a motion file was refused; the editor words each one. */
export type MotionProblem = 'too-large' | 'not-vrma' | 'write-failed'

export class MotionError extends Error {
  override name = 'MotionError'
  constructor(readonly problem: MotionProblem, cause?: unknown) {
    super(problem, { cause })
  }
}

export interface MotionFilesOptions {
  packId: Ref<string>
  draft: Ref<ScenarioPack | undefined>
}

/** Whether some bytes hold a VRM animation: read the way the window she stands in reads them. */
async function isVrmAnimation(bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'model/gltf-binary' }))
  try {
    return !!await loadVRMAnimation(url)
  }
  catch {
    return false
  }
  finally {
    URL.revokeObjectURL(url)
  }
}

export function useMotionFiles(options: MotionFilesOptions) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const writeFile = useElectronEventaInvoke(desktopPetPacksWriteFile)
  const removeFile = useElectronEventaInvoke(desktopPetPacksRemoveFile)
  const listFiles = useElectronEventaInvoke(desktopPetPacksListFiles)

  /** A file is being checked and written now. */
  const adding = ref(false)
  /** The `.vrma` files on disk in the pack open, used or not. */
  const files = ref<string[]>([])
  /** Files nothing uses any more, each waiting for the user to delete or keep it. */
  const unused = ref<string[]>([])
  /** The file the user is asked about now. */
  const asking = computed(() => unused.value[0])

  async function refresh() {
    const id = options.packId.value
    // The built-in pack has no folder on disk.
    const list = id === DEFAULT_PACK_ID
      ? []
      : await listFiles({ id, folder: 'motions' }).catch((error) => {
          log.withError(error).warn(`could not list the motions of pack ${id}`)
          return []
        })
    if (id === options.packId.value)
      files.value = list
  }

  watch(options.packId, () => {
    // A question about the pack left behind goes: its files stay, since nobody said to delete them.
    unused.value = []
    void refresh()
  }, { immediate: true })

  /**
   * Checks a file the user picked and writes it into the pack.
   *
   * @returns Its path in the pack, for the caller to put where it was asked for.
   * @throws MotionError when the file is refused or cannot be written.
   */
  async function add(file: File): Promise<string> {
    adding.value = true
    try {
      if (file.size > PACK_MAX_MOTION_BYTES)
        throw new MotionError('too-large')
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (!await isVrmAnimation(bytes))
        throw new MotionError('not-vrma')
      // A kept file nothing uses still holds its name.
      const used = new Set([...files.value, ...(options.draft.value ? motionFilesOf(options.draft.value) : [])])
      const path = newMotionPath(file.name, candidate => used.has(candidate))
      try {
        await writeFile({ id: options.packId.value, path, data: bytes })
      }
      catch (error) {
        throw new MotionError('write-failed', error)
      }
      await refresh()
      return path
    }
    finally {
      adding.value = false
    }
  }

  const isUnused = (motion: string) => !!options.draft.value && motionUses(options.draft.value, motion) === 0

  /** Asks the user about a motion file once nothing in the pack uses it; a clip of the model is left alone. */
  function release(motion: string | undefined) {
    if (motion && isPackMotionFile(motion) && isUnused(motion) && !unused.value.includes(motion))
      unused.value = [...unused.value, motion]
  }

  /** Deletes the file asked about, unless something took it up again meanwhile. */
  async function deleteAsked() {
    const [motion, ...rest] = unused.value
    unused.value = rest
    if (!motion || !isUnused(motion))
      return
    const id = options.packId.value
    await removeFile({ id, path: motion })
      .catch(error => log.withError(error).warn(`could not delete the motion ${motion} of pack ${id}`))
    await refresh()
  }

  /** Keeps the file asked about in the pack, unused. */
  function keepAsked() {
    unused.value = unused.value.slice(1)
  }

  return { adding, files, asking, add, release, deleteAsked, keepAsked }
}
