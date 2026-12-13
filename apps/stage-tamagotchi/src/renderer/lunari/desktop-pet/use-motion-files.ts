/**
 * The `.vrma` files of the pack open in the scenario editor. A file the user adds is checked to be a VRM animation
 * before it goes into the pack; a file nothing in the pack uses any more is deleted, as a voice is.
 */
import type { Ref } from 'vue'

import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { loadVRMAnimation } from '@proj-airi/stage-ui-three/composables/vrm'
import { ref } from 'vue'

import {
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

  /** A file is being checked and written now. */
  const adding = ref(false)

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
      const used = new Set(options.draft.value ? motionFilesOf(options.draft.value) : [])
      const path = newMotionPath(file.name, candidate => used.has(candidate))
      try {
        await writeFile({ id: options.packId.value, path, data: bytes })
      }
      catch (error) {
        throw new MotionError('write-failed', error)
      }
      return path
    }
    finally {
      adding.value = false
    }
  }

  /** Deletes a motion file once nothing in the pack uses it; a clip of the model is left alone. */
  async function release(motion: string | undefined) {
    const draft = options.draft.value
    if (!motion || !isPackMotionFile(motion) || !draft || motionUses(draft, motion) > 0)
      return
    const id = options.packId.value
    await removeFile({ id, path: motion })
      .catch(error => log.withError(error).warn(`could not delete the motion ${motion} of pack ${id}`))
  }

  return { adding, add, release }
}
