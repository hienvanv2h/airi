/**
 * The rules of the scenario editor, apart from its page: what of a draft is saved, what it warns about, and the languages
 * a pack can speak. Pure, so they are testable.
 */
import type { PackFace, PackLine, PackLook, ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { MAX_DELAY_MS, MAX_LINE_LENGTH, REACTION_TRIGGERS } from '../../../shared/lunari/desktop-pet-pack'
import { BUILT_IN_DELAYS, BUILT_IN_LOOKS } from './default-pack'
import { LOOK_MOMENTS, withLineFace } from './reactions'

export { LOOK_MOMENTS, type LookMoment, withLineFace } from './reactions'

/** The languages a pack can speak: those of the app, each named in itself. */
export const PACK_LANGUAGES = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'ko', label: '한국어' },
  { value: 'zh-Hans', label: '简体中文' },
  { value: 'zh-Hant', label: '繁體中文' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'ru', label: 'Русский' },
  { value: 'th', label: 'ไทย' },
] as const

export type LineWarning = 'empty' | 'too-long'

/** What is wrong with a line as typed; such a line is left out of the saved pack until it is fixed. */
export function lineWarning(line: Pick<PackLine, 'text'>): LineWarning | undefined {
  const text = line.text.trim()
  if (text.length === 0)
    return 'empty'
  if (text.length > MAX_LINE_LENGTH)
    return 'too-long'
  return undefined
}

/**
 * The pack as it is saved: the draft without the lines it warns about, so a line being typed never blocks the rest.
 * Every trigger is kept, so its cooldown is not lost while it has no line.
 */
export function savableScenario(draft: ScenarioPack): ScenarioPack {
  const triggers: ScenarioPack['triggers'] = {}
  for (const trigger of REACTION_TRIGGERS) {
    const entry = draft.triggers[trigger]
    if (!entry)
      continue
    triggers[trigger] = {
      cooldownMs: Math.max(0, Math.round(Number.isFinite(entry.cooldownMs) ? entry.cooldownMs : 1_500)),
      ...(entry.delayMs !== undefined && Number.isFinite(entry.delayMs) ? { delayMs: Math.min(MAX_DELAY_MS, Math.max(0, Math.round(entry.delayMs))) } : {}),
      ...(entry.look ? { look: cleanLook(entry.look) } : {}),
      lines: entry.lines
        .filter(line => !lineWarning(line))
        .map(line => ({
          ...line,
          text: line.text.trim(),
          weight: Number.isFinite(line.weight) ? Math.max(0, line.weight) : 1,
          ...(line.expression ? { expression: cleanFace(line.expression) } : {}),
        })),
    }
  }
  return { ...draft, name: draft.name.trim() || draft.id, triggers }
}

/** The trigger of a draft, made when it has none yet, so the editor can add lines to any of them. */
export function triggerOf(draft: ScenarioPack, trigger: ReactionTrigger) {
  draft.triggers[trigger] ??= { cooldownMs: 1_500, lines: [] }
  return draft.triggers[trigger]
}

/** How long a startle shows when the editor first gives one, in milliseconds. */
export const DEFAULT_STARTLE_MS = 1_000

/**
 * The look of a situation as she plays it: its own, or the one of the built-in pack. Getting up without one goes on from
 * the look of the fall.
 */
export function lookOf(draft: ScenarioPack, trigger: ReactionTrigger): PackLook {
  const ofFall = trigger === 'get-up' ? draft.triggers['land-hard']?.look : undefined
  return draft.triggers[trigger]?.look ?? ofFall ?? BUILT_IN_LOOKS[trigger]
}

/** How long she holds back her line in a situation, in ms. */
export function delayOf(draft: ScenarioPack, trigger: ReactionTrigger) {
  return draft.triggers[trigger]?.delayMs ?? BUILT_IN_DELAYS[trigger] ?? 0
}

/**
 * The emotion she shows while she says a line: the face of the line, else the main face of the situation (while held
 * or flying, or after she stands up). A TTS voice made for the line takes its tone from it.
 */
export function lineEmotion(draft: ScenarioPack, trigger: ReactionTrigger, line: PackLine): string | undefined {
  const look = withLineFace(lookOf(draft, trigger), trigger, line.expression)
  return (LOOK_MOMENTS[trigger].includes('held') ? look.held : look.after)?.emotion
}

/** Gives a situation a look of its own; it starts from the one she plays now, so nothing changes until it is edited. */
export function setLook(draft: ScenarioPack, trigger: ReactionTrigger, look: PackLook) {
  triggerOf(draft, trigger).look = look
}

/** A face as the pack keeps it: each variant once, and no list when none is chosen. */
function cleanFace<Face extends PackFace>(face: Face): Face {
  const variants = [...new Set(face.variants ?? [])]
  const { variants: _variants, ...rest } = face
  return (variants.length > 0 ? { ...rest, variants } : rest) as Face
}

/** A look as the pack keeps it, with only the moments that have a face, in the order she shows them. */
export function cleanLook(look: PackLook): PackLook {
  const clean: PackLook = {}
  if (look.startle)
    clean.startle = cleanFace({ ...look.startle, ms: Math.min(5_000, Math.max(100, Math.round(look.startle.ms || DEFAULT_STARTLE_MS))) })
  if (look.held)
    clean.held = cleanFace(look.held)
  if (look.after)
    clean.after = cleanFace(look.after)
  return clean
}

export type FaceWarning = 'no-emotion' | 'no-variant'

/**
 * What the model on stage lacks of a face. Unknown faces, as before the stage answers, warn about nothing.
 *
 * @param face - The face the pack asks for.
 * @param faces - Each emotion of the model with its variants, none when it has one face.
 */
export function faceWarning(face: PackFace, faces: Record<string, string[]> | undefined): FaceWarning | undefined {
  if (!faces)
    return undefined
  const variants = faces[face.emotion]
  if (!variants)
    return 'no-emotion'
  // She falls back to any variant of the emotion, so only a choice the model wholly lacks is worth a word.
  if (face.variants?.length && !face.variants.some(variant => variants.includes(variant)))
    return 'no-variant'
  return undefined
}

/** A pack with no lines, for "New". */
export function emptyScenario(name: string, language: string): Omit<ScenarioPack, 'id'> {
  return { version: 1, name, language, states: {}, triggers: {} }
}
