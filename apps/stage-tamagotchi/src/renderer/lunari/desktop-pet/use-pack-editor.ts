/**
 * The state of the scenario editor in Settings: the packs on disk, the one being edited, and its saving.
 *
 * Every edit saves itself half a second later; a line being typed is left out until it is fine (see `pack-editor.ts`).
 * Once a pack is written the window she stands in hears of it and reads it again.
 */
import type { Ref } from 'vue'

import type { PackLine, PackLook, PackSummary, ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { LineLanguage } from './default-pack'
import type { PetChannelMessage } from './pet-channel'

import { useLogg } from '@guiiai/logg'
import { errorMessageFrom } from '@moeru/std'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useBroadcastChannel, watchDebounced } from '@vueuse/core'
import { computed, ref, shallowRef, watch } from 'vue'

import {
  DEFAULT_PACK_ID,
  desktopPetPacksCreate,
  desktopPetPacksDuplicate,
  desktopPetPacksExport,
  desktopPetPacksImportCommit,
  desktopPetPacksImportPick,
  desktopPetPacksList,
  desktopPetPacksRead,
  desktopPetPacksRemove,
  desktopPetPacksRename,
  desktopPetPacksSave,
} from '../../../shared/lunari/desktop-pet-pack'
import { defaultPack } from './default-pack'
import { emptyScenario, savableScenario } from './pack-editor'
import { PET_CHANNEL } from './pet-channel'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error'

export interface PackEditorOptions {
  activePack: Ref<string>
  /** The language the built-in pack shows in, as she would speak it now. */
  builtInLanguage: () => LineLanguage
}

/** Vue proxies cannot cross IPC or a BroadcastChannel; a JSON copy can. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function usePackEditor(options: PackEditorOptions) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const listPacks = useElectronEventaInvoke(desktopPetPacksList)
  const readPack = useElectronEventaInvoke(desktopPetPacksRead)
  const savePack = useElectronEventaInvoke(desktopPetPacksSave)
  const createPack = useElectronEventaInvoke(desktopPetPacksCreate)
  const duplicatePack = useElectronEventaInvoke(desktopPetPacksDuplicate)
  const removePack = useElectronEventaInvoke(desktopPetPacksRemove)
  const renamePack = useElectronEventaInvoke(desktopPetPacksRename)
  const exportArchive = useElectronEventaInvoke(desktopPetPacksExport)
  const pickArchive = useElectronEventaInvoke(desktopPetPacksImportPick)
  const commitArchive = useElectronEventaInvoke(desktopPetPacksImportCommit)
  const { post } = useBroadcastChannel<PetChannelMessage, PetChannelMessage>({ name: PET_CHANNEL })

  const packs = shallowRef<PackSummary[]>([])
  const editingId = ref(DEFAULT_PACK_ID)
  const draft = ref<ScenarioPack>()
  const readOnly = computed(() => editingId.value === DEFAULT_PACK_ID)
  const saveState = ref<SaveState>('saved')
  const saveError = ref<string>()
  /** The JSON last written, so an edit that changes nothing saved writes nothing. */
  let lastSaved = ''

  async function refresh() {
    packs.value = await listPacks().catch((error) => {
      log.withError(error).warn('could not list the scenario packs')
      return []
    })
  }

  async function save() {
    const current = draft.value
    if (!current || readOnly.value)
      return
    const scenario = savableScenario(plain(current))
    const json = JSON.stringify(scenario)
    if (json === lastSaved) {
      saveState.value = 'saved'
      return
    }
    saveState.value = 'saving'
    try {
      await savePack({ scenario })
      lastSaved = json
      saveState.value = 'saved'
      saveError.value = undefined
      post({ type: 'pack-saved', id: scenario.id })
      if (packs.value.find(pack => pack.id === scenario.id)?.name !== scenario.name)
        await refresh()
    }
    catch (error) {
      saveState.value = 'error'
      saveError.value = errorMessageFrom(error) ?? String(error)
      log.withError(error).warn(`could not save the scenario pack ${scenario.id}`)
    }
  }

  /** Opens a pack for editing, after the edits of the one open are saved. */
  async function open(id: string) {
    await save()
    let next: ScenarioPack
    try {
      next = id === DEFAULT_PACK_ID ? defaultPack(options.builtInLanguage()) : await readPack({ id })
    }
    catch (error) {
      log.withError(error).warn(`could not open the scenario pack ${id}`)
      next = defaultPack(options.builtInLanguage())
      id = DEFAULT_PACK_ID
    }
    editingId.value = id
    lastSaved = id === DEFAULT_PACK_ID ? '' : JSON.stringify(savableScenario(plain(next)))
    draft.value = next
    saveState.value = 'saved'
    saveError.value = undefined
  }

  watchDebounced(draft, () => void save(), { deep: true, debounce: 500 })
  // Shown at once, so the page never claims "saved" with an edit still waiting.
  watch(draft, () => {
    if (!readOnly.value && draft.value && JSON.stringify(savableScenario(plain(draft.value))) !== lastSaved)
      saveState.value = 'pending'
  }, { deep: true })

  async function create(name: string, language: string) {
    await save()
    const id = await createPack({ idBase: name, scenario: emptyScenario(name, language) })
    await refresh()
    await open(id)
  }

  /** Copies the pack open under a new name; a copy of the built-in pack is the only way to edit it. */
  async function duplicate(name: string) {
    await save()
    let id: string
    if (readOnly.value && draft.value) {
      const { id: _builtIn, ...scenario } = plain(draft.value)
      id = await createPack({ idBase: name, scenario: { ...scenario, name } })
    }
    else {
      id = await duplicatePack({ id: editingId.value, name })
    }
    await refresh()
    await open(id)
  }

  /** Gives the pack open another id; the pack in use follows it. */
  async function renameId(newId: string) {
    const id = editingId.value
    if (readOnly.value || newId === id)
      return
    await save()
    await renamePack({ id, newId })
    // The draft names the old id: it must not be saved again.
    draft.value = undefined
    lastSaved = ''
    if (options.activePack.value === id)
      options.activePack.value = newId
    await refresh()
    await open(newId)
  }

  async function remove() {
    if (readOnly.value)
      return
    const id = editingId.value
    await removePack({ id })
    // Nothing of it is left to save.
    draft.value = undefined
    lastSaved = ''
    if (options.activePack.value === id)
      options.activePack.value = DEFAULT_PACK_ID
    await refresh()
    await open(options.activePack.value)
  }

  /** Saves the pack open as a pack file, where the user picks. */
  async function exportPack() {
    await save()
    return exportArchive({ id: editingId.value })
  }

  /** Lets the user pick a pack file and checks it; nothing is written until `importPack`. */
  async function pickImport() {
    await save()
    return pickArchive()
  }

  /**
   * Writes the pack file picked last, over the pack of the same id or as a copy, and opens it. A window that plays the
   * pack it replaces reloads it.
   */
  async function importPack(token: string, mode: 'replace' | 'copy') {
    await save()
    const id = await commitArchive({ token, mode })
    if (!id)
      return
    if (id === editingId.value) {
      // The draft open is the pack just replaced: it must not be saved over the import.
      draft.value = undefined
      lastSaved = ''
    }
    post({ type: 'pack-saved', id })
    await refresh()
    await open(id)
  }

  async function dropImport(token: string) {
    await commitArchive({ token, mode: 'drop' }).catch(() => undefined)
  }

  /** Plays a line of the pack open on her, as it stands in the editor. */
  function preview(line: PackLine | undefined, look?: PackLook, trigger?: ReactionTrigger) {
    post({
      type: 'preview-line',
      packId: editingId.value,
      line: line ? { ...plain(line), text: line.text.trim() } : undefined,
      look: look ? plain(look) : undefined,
      trigger,
    })
  }

  /** Shows a body motion of the pack open on her, for one of its states; without one, the built-in motion. */
  function previewMotion(state: 'hang' | 'fall' | 'land', motion?: string) {
    post({ type: 'preview-motion', packId: editingId.value, state, motion })
  }

  return { packs, editingId, draft, readOnly, saveState, saveError, refresh, open, save, create, duplicate, remove, renameId, preview, previewMotion, exportPack, pickImport, importPack, dropImport }
}
