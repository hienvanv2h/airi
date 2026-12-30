/**
 * The scenario pack she plays: the built-in pack in the language of the setting, or a pack of the user's from disk.
 * A pack that cannot be read leaves her with the built-in one, so she never goes quiet by mistake.
 */
import type { Ref } from 'vue'

import type { ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { LineLanguageSetting } from './default-pack'
import type { PetChannelMessage } from './pet-channel'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useBroadcastChannel } from '@vueuse/core'
import { shallowRef, watch } from 'vue'

import { DEFAULT_PACK_ID, desktopPetPacksRead } from '../../../shared/lunari/desktop-pet-pack'
import { defaultPack, defaultPackLanguage } from './default-pack'
import { delayOf, lookOf } from './pack-editor'
import { PET_CHANNEL } from './pet-channel'
import { REACTION_RULES } from './reactions'

export interface ScenarioPackOptions {
  /** The id of the pack to play, `default` for the built-in one. */
  activePack: Ref<string>
  /** The language of the built-in pack. A pack of the user's speaks its own language. */
  lineLanguage: Ref<LineLanguageSetting>
  appLocale: Ref<string>
}

export function useScenarioPack(options: ScenarioPackOptions) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const readPack = useElectronEventaInvoke(desktopPetPacksRead)
  const builtIn = () => defaultPack(defaultPackLanguage(options.lineLanguage.value, options.appLocale.value))

  const pack = shallowRef<ScenarioPack>(builtIn())
  /** Each load counts, so a slow read never replaces a later one. */
  let loads = 0

  async function load() {
    const id = options.activePack.value
    const load = ++loads
    if (id === DEFAULT_PACK_ID) {
      pack.value = builtIn()
      return
    }
    try {
      const next = await readPack({ id })
      if (load === loads)
        pack.value = next
    }
    catch (error) {
      log.withError(error).warn(`could not read the scenario pack ${id}; the built-in pack plays instead`)
      if (load === loads)
        pack.value = builtIn()
    }
  }

  watch([options.activePack, options.lineLanguage, options.appLocale], () => void load(), { immediate: true })

  const { data: message } = useBroadcastChannel<PetChannelMessage, PetChannelMessage>({ name: PET_CHANNEL })
  watch(message, (event) => {
    if (event?.type === 'pack-saved' && event.id === options.activePack.value)
      void load()
  })

  return {
    pack,
    /** The lines of a situation in the pack, none when it has no lines for it. */
    linesOf: (trigger: ReactionTrigger) => pack.value.triggers[trigger]?.lines ?? [],
    cooldownOf: (trigger: ReactionTrigger) => pack.value.triggers[trigger]?.cooldownMs ?? REACTION_RULES.cooldownMs,
    delayOf: (trigger: ReactionTrigger) => delayOf(pack.value, trigger),
    /** How she looks in a situation: as the pack says, or as in the built-in pack when it says nothing. */
    lookOf: (trigger: ReactionTrigger) => lookOf(pack.value, trigger),
    /** Whether the pack gives a situation a look of its own. */
    hasLook: (trigger: ReactionTrigger) => !!pack.value.triggers[trigger]?.look,
  }
}
