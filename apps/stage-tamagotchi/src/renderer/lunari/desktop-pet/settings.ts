import type { LineLanguageSetting } from './default-lines'

import { useLocalStorage } from '@vueuse/core'

import { lunariSettingKey } from '../shared/settings'

/** The options of the desktop companion. Like every lunari setting, they live in local storage, shared by all windows. */
export function useDesktopPetSettings() {
  return {
    /** She falls when released. Off: she stays where she was let go. */
    gravity: useLocalStorage(lunariSettingKey('desktop-pet', 'gravity'), true),
    /** Scales the speed of a throw. 0 never throws. */
    throwStrength: useLocalStorage(lunariSettingKey('desktop-pet', 'throw-strength'), 1),
    /** The size of the companion against the real height of the model: at 1, a 1.6 m character stands 300 px tall. */
    scale: useLocalStorage(lunariSettingKey('desktop-pet', 'scale'), 1),
    /** How far her soles sink below the floor, in centimeters of the model: the taskbar covers that much of them. */
    footSink: useLocalStorage(lunariSettingKey('desktop-pet', 'foot-sink'), 4.5),
    /** How much she swings while held: 1 as measured, 0 not at all. */
    swayStrength: useLocalStorage(lunariSettingKey('desktop-pet', 'sway-strength'), 1),
    /** Shows what she says in a speech bubble over her head. */
    speechBubble: useLocalStorage(lunariSettingKey('desktop-pet', 'speech-bubble'), true),
    /** The language of her own lines, apart from the language of the app. */
    lineLanguage: useLocalStorage<LineLanguageSetting>(lunariSettingKey('desktop-pet', 'line-language'), 'app'),
    /** The speech bubble also shows the replies of the AI. */
    bubbleAiReplies: useLocalStorage(lunariSettingKey('desktop-pet', 'bubble-ai-replies'), true),
    /** Draws the grab zones over the model. */
    showZones: useLocalStorage(lunariSettingKey('desktop-pet', 'show-zones'), false),
  }
}
