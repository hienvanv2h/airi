import type { TurnBackSetting } from './carry-pose'
import type { LineLanguageSetting } from './default-pack'
import type { WalkFrequency } from './walk-schedule'

// NOTICE: AIRI keeps its own settings in IndexedDB since January 2027. The lunari settings stay in local storage, where the
// ones of the user already are; AIRI does not touch keys that are not its own.
// eslint-disable-next-line no-restricted-imports
import { useLocalStorage } from '@vueuse/core'

import { DEFAULT_PACK_ID } from '../../../shared/lunari/desktop-pet-pack'
import { lunariSettingKey } from '../shared/settings'

/** The value of each option before the user changes it, and after "restore defaults". */
export const DESKTOP_PET_DEFAULTS = {
  gravity: true,
  sitOnWindows: true,
  walkFrequency: 'normal' as WalkFrequency,
  seatMoveFrequency: 'normal' as WalkFrequency,
  throwStrength: 1,
  scale: 1,
  footSink: 4.5,
  swayStrength: 1,
  turnBack: 'body' as TurnBackSetting,
  speechBubble: true,
  reactionVolume: 0.8,
  activePack: DEFAULT_PACK_ID as string,
  lineLanguage: 'app' as LineLanguageSetting,
  bubbleAiReplies: true,
  showZones: false,
}

const key = (name: string) => lunariSettingKey('desktop-pet', name)

/** The options of the desktop companion. Like every lunari setting, they live in local storage, shared by all windows. */
export function useDesktopPetSettings() {
  const defaults = DESKTOP_PET_DEFAULTS
  const options = {
    /** She falls when released. Off: she stays where she was let go. */
    gravity: useLocalStorage(key('gravity'), defaults.gravity),
    /** Put down on the top edge of a window of another app, she sits on it. */
    sitOnWindows: useLocalStorage(key('sit-on-windows'), defaults.sitOnWindows),
    /** How often she walks along the taskbar by herself. */
    walkFrequency: useLocalStorage<WalkFrequency>(key('walk-frequency'), defaults.walkFrequency),
    /** How often she looks around, swings her legs or leans back while she sits on a window. */
    seatMoveFrequency: useLocalStorage<WalkFrequency>(key('seat-move-frequency'), defaults.seatMoveFrequency),
    /** Scales the speed of a throw. 0 never throws. */
    throwStrength: useLocalStorage(key('throw-strength'), defaults.throwStrength),
    /** The size of the companion against the real height of the model: at 1, a 1.6 m character stands 300 px tall. */
    scale: useLocalStorage(key('scale'), defaults.scale),
    /** How far her soles sink below the floor, in centimeters of the model: the taskbar covers that much of them. */
    footSink: useLocalStorage(key('foot-sink'), defaults.footSink),
    /** How much she swings while held: 1 as measured, 0 not at all. */
    swayStrength: useLocalStorage(key('sway-strength'), defaults.swayStrength),
    /** Whether she turns round when she is dragged back while carried by the body or the hips. */
    turnBack: useLocalStorage<TurnBackSetting>(key('turn-back'), defaults.turnBack),
    /** Shows what she says in a speech bubble over her head. */
    speechBubble: useLocalStorage(key('speech-bubble'), defaults.speechBubble),
    /** The volume of the voices of her reaction lines, 0 to 1, apart from the voice of the AI. */
    reactionVolume: useLocalStorage(key('reaction-volume'), defaults.reactionVolume),
    /** The scenario pack she plays, `default` for the built-in one. */
    activePack: useLocalStorage(key('active-pack'), defaults.activePack),
    /** The language of the built-in pack's lines, apart from the language of the app. A pack of the user's has its own. */
    lineLanguage: useLocalStorage<LineLanguageSetting>(key('line-language'), defaults.lineLanguage),
    /** The speech bubble also shows the replies of the AI. */
    bubbleAiReplies: useLocalStorage(key('bubble-ai-replies'), defaults.bubbleAiReplies),
    /** Draws the grab zones over the model. */
    showZones: useLocalStorage(key('show-zones'), defaults.showZones),
  }

  /** Puts the options back to their defaults. The switch of the module and the pack in use stay: they are choices, not tuning. */
  function reset() {
    for (const name of Object.keys(defaults) as (keyof typeof defaults)[]) {
      if (name !== 'activePack')
        (options[name] as { value: unknown }).value = defaults[name]
    }
  }

  return { ...options, reset }
}
