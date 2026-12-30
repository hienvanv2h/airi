/**
 * The built-in scenario pack: text only, in Vietnamese and English. Its lines are neutral, with no names and no forms
 * of address, so they suit any character. It lives in code, never on disk, and cannot be edited; the editor copies it
 * into a pack of the user's own.
 */
import type { PackFace, PackLine, PackLook, ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { DEFAULT_PACK_ID } from '../../../shared/lunari/desktop-pet-pack'

type Lines = Record<ReactionTrigger, PackLine[]>

const lines = (...texts: string[]): PackLine[] => texts.map(text => ({ text, weight: 1 }))

const vi: Lines = {
  'grab-hand': lines('Ơ, đi đâu vậy?', 'Từ từ thôi!', 'Ê ê, nhẹ tay!'),
  'grab-head': lines('Đừng nắm đầu mà!', 'Rối tóc hết rồi!', 'Này, đau đó!'),
  'grab-hips-shy': lines('Ơ… làm gì vậy…', 'Đừng mà, kỳ lắm…', 'Thả xuống đi mà…'),
  'grab-hips-angry': lines('Này! Nắm chỗ khác đi!', 'Nắm đâu đấy hả?', 'Bỏ ra ngay!'),
  'grab-spam': lines('Chơi đủ chưa?', 'Giận rồi đấy!', 'Thôi, để yên đi!'),
  'grab-spam-short': lines('Hứ!', '…'),
  'throw': lines('Áaa!', 'Khoan đã!', 'Đừng ném mà!'),
  'land-soft': lines('Phù…', 'Hạ cánh an toàn.', 'Đứng vững rồi.'),
  'land-hard': lines('Ui da!', 'Đau quá…', 'Á, đau!'),
  'get-up': lines('Mạnh tay quá đó!', 'Lần sau nhẹ tay thôi!', 'Ném gì mà mạnh vậy…'),
}

const en: Lines = {
  'grab-hand': lines('Whoa, where are we going?', 'Easy there!', 'Gently, please!'),
  'grab-head': lines('Not the head!', 'My hair!', 'Hey, that hurts!'),
  'grab-hips-shy': lines('Um… what are you doing…', 'Hey, that\'s awkward…', 'Put me down, please…'),
  'grab-hips-angry': lines('Hey! Grab somewhere else!', 'Where do you think you\'re grabbing?', 'Let go!'),
  'grab-spam': lines('Had enough yet?', 'Now I\'m mad!', 'Just leave me be!'),
  'grab-spam-short': lines('Hmph!', '…'),
  'throw': lines('Aaah!', 'Wait!', 'Don\'t throw me!'),
  'land-soft': lines('Phew…', 'Safe landing.', 'Steady now.'),
  'land-hard': lines('Ouch!', 'That hurt…', 'Ow, ow…'),
  'get-up': lines('Too rough!', 'Be gentler next time!', 'What was that for…'),
}

/** The cheerful faces only: a smug grin after a drag would read as mockery. */
const HAPPY: PackFace = { emotion: 'happy', variants: ['happy', 'happy_b', 'laugh'] }
const POUT: PackFace = { emotion: 'angry', variants: ['pout'] }
const ANGRY: PackFace = { emotion: 'angry', variants: ['angry'] }

/** How she looks in each situation in the built-in pack, and in a pack that gives a situation no look of its own. */
export const BUILT_IN_LOOKS: Record<ReactionTrigger, PackLook> = {
  'grab-hand': { startle: { emotion: 'surprised', ms: 1_000 }, held: HAPPY, after: HAPPY },
  'grab-head': { held: POUT, after: POUT },
  'grab-hips-shy': { held: { emotion: 'embarrassed' }, after: { emotion: 'embarrassed', motion: true } },
  'grab-hips-angry': { held: ANGRY, after: { ...ANGRY, motion: true } },
  'grab-spam': { held: ANGRY, after: { ...ANGRY, motion: true } },
  'grab-spam-short': { held: ANGRY, after: { ...ANGRY, motion: true } },
  'throw': { held: { emotion: 'surprised' } },
  'land-soft': { after: { emotion: 'relaxed' } },
  'land-hard': { after: { emotion: 'sad', motion: true } },
  'get-up': { after: { emotion: 'sad', motion: true } },
}

/** How long she holds back her line in a situation that says nothing of it, in ms: the pain comes after the blow. */
export const BUILT_IN_DELAYS: Partial<Record<ReactionTrigger, number>> = { 'land-hard': 500 }

/** The languages the default lines come in. */
export const LINE_LANGUAGES = ['vi', 'en'] as const
export type LineLanguage = typeof LINE_LANGUAGES[number]
/** The language setting of her lines: one of them, or `app` to follow the language of the app. */
export type LineLanguageSetting = LineLanguage | 'app'

/** The language of the default lines for a setting. `app` follows the app: Vietnamese for `vi`, else English. */
export function defaultPackLanguage(setting: LineLanguageSetting, appLocale: string): LineLanguage {
  return setting === 'app' ? (appLocale.toLowerCase().startsWith('vi') ? 'vi' : 'en') : setting
}

/** The built-in pack in a language. */
export function defaultPack(language: LineLanguage): ScenarioPack {
  const table = language === 'vi' ? vi : en
  return {
    version: 1,
    id: DEFAULT_PACK_ID,
    name: language === 'vi' ? 'Mặc định' : 'Default',
    language,
    states: {},
    triggers: Object.fromEntries(Object.entries(table).map(([trigger, lines]) => [
      trigger,
      { cooldownMs: 1_500, look: structuredClone(BUILT_IN_LOOKS[trigger as ReactionTrigger]), lines },
    ])),
  }
}
