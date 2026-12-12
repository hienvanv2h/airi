/**
 * The rules of the scenario editor, apart from its page: what of a draft is saved, what it warns about, and the languages
 * a pack can speak. Pure, so they are testable.
 */
import type { PackLine, ReactionTrigger, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { MAX_LINE_LENGTH, REACTION_TRIGGERS } from '../../../shared/lunari/desktop-pet-pack'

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
      lines: entry.lines
        .filter(line => !lineWarning(line))
        .map(line => ({ ...line, text: line.text.trim(), weight: Number.isFinite(line.weight) ? Math.max(0, line.weight) : 1 })),
    }
  }
  return { ...draft, name: draft.name.trim() || draft.id, triggers }
}

/** The trigger of a draft, made when it has none yet, so the editor can add lines to any of the nine. */
export function triggerOf(draft: ScenarioPack, trigger: ReactionTrigger) {
  draft.triggers[trigger] ??= { cooldownMs: 1_500, lines: [] }
  return draft.triggers[trigger]
}

/** A pack with no lines, for "New". */
export function emptyScenario(name: string, language: string): Omit<ScenarioPack, 'id'> {
  return { version: 1, name, language, states: {}, triggers: {} }
}
