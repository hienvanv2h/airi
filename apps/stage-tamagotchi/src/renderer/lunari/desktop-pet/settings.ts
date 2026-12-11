import { useLocalStorage } from '@vueuse/core'

import { lunariSettingKey } from '../shared/settings'

/** The options of the desktop companion. Like every lunari setting, they live in local storage, shared by all windows. */
export function useDesktopPetSettings() {
  return {
    /** She falls when released. Off: she stays where she was let go. */
    gravity: useLocalStorage(lunariSettingKey('desktop-pet', 'gravity'), true),
    /** Scales the speed of a throw. 0 never throws. */
    throwStrength: useLocalStorage(lunariSettingKey('desktop-pet', 'throw-strength'), 1),
    /** Draws the grab zones over the model. */
    showZones: useLocalStorage(lunariSettingKey('desktop-pet', 'show-zones'), false),
  }
}
