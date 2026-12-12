/**
 * The lines she says without a scenario. They are neutral: no names, no forms of address, so they suit any character.
 * A scenario pack replaces them (phase 1c-2), and this table becomes the default pack.
 */
import type { ReactionLine, ReactionTrigger } from './reactions'

type Lines = Record<ReactionTrigger, readonly ReactionLine[]>

const lines = (...texts: string[]) => texts.map(text => ({ text }))

const vi: Lines = {
  'grab-hand': lines('Ơ, đi đâu vậy?', 'Từ từ thôi!', 'Ê ê, nhẹ tay!'),
  'grab-head': lines('Đừng nắm đầu mà!', 'Rối tóc hết rồi!', 'Này, đau đó!'),
  'grab-hips-shy': lines('Ơ… làm gì vậy…', 'Đừng mà, kỳ lắm…', 'Thả xuống đi mà…'),
  'grab-hips-angry': lines('Này! Nắm chỗ khác đi!', 'Nắm đâu đấy hả?', 'Bỏ ra ngay!'),
  'grab-spam': lines('Chơi đủ chưa?', 'Giận rồi đấy!', 'Thôi, để yên đi!'),
  'grab-spam-short': lines('Hứ!', '…'),
  'throw': lines('Áaa!', 'Khoan đã!', 'Đừng ném mà!'),
  'land-soft': lines('Phù…', 'Hạ cánh an toàn.', 'Đứng vững rồi.'),
  'land-hard': lines('Ui da!', 'Đau quá…', 'Mạnh tay quá đó!'),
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
  'land-hard': lines('Ouch!', 'That hurt…', 'Too rough!'),
}

/** The languages the default lines come in. */
export const LINE_LANGUAGES = ['vi', 'en'] as const
export type LineLanguage = typeof LINE_LANGUAGES[number]
/** The language setting of her lines: one of them, or `app` to follow the language of the app. */
export type LineLanguageSetting = LineLanguage | 'app'

/**
 * The default lines in a language. `app` follows the language of the app: Vietnamese for `vi`, English for every
 * other language, as the lines come in no others.
 */
export function defaultLinesFor(setting: LineLanguageSetting, appLocale: string): Lines {
  const language = setting === 'app' ? (appLocale.toLowerCase().startsWith('vi') ? 'vi' : 'en') : setting
  return language === 'vi' ? vi : en
}
