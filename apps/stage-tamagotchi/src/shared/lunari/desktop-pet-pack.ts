/**
 * Scenario packs of the desktop companion: what she says and does in each situation she reacts to.
 *
 * A pack is a folder with a `scenario.json`, voices under `voices/` and motions under `motions/`. The situations are
 * fixed by code; a pack only fills them. The main process keeps the packs and checks them with the schema below; the
 * renderer plays them.
 */
import type { InferOutput } from 'valibot'

import { defineInvokeEventa } from '@moeru/eventa'
import { array, boolean, check, maxLength, maxValue, minLength, minValue, number, object, optional, picklist, pipe, record, regex, safeParse, string, trim } from 'valibot'

/** The situations she reacts to, in the order the editor shows them. */
export const REACTION_TRIGGERS = [
  'grab-hand',
  'grab-head',
  'grab-hips-shy',
  'grab-hips-angry',
  'grab-spam',
  /** A grab while she is still angry from a spam: a short sound or nothing. */
  'grab-spam-short',
  'throw',
  /** A landing after a throw. A plain drop lands without a word. */
  'land-soft',
  'land-hard',
  /** She stands again after a throw that had her fall flat. */
  'get-up',
] as const

export type ReactionTrigger = typeof REACTION_TRIGGERS[number]

/** The states of her body that a pack can give a motion. */
export const PACK_STATES = ['hang', 'fall', 'land'] as const

/** The id of the built-in pack, which lives in code and never on disk. */
export const DEFAULT_PACK_ID = 'default'

/** Folder names and file name endings that a pack may hold. */
export const PACK_VOICE_EXTENSIONS = ['.wav', '.ogg', '.mp3'] as const
export const PACK_LIPSYNC_SUFFIX = '.lipsync.json'
export const PACK_MOTION_EXTENSIONS = ['.vrma'] as const
/** The largest voice file a pack takes: reaction lines are short. */
export const PACK_MAX_VOICE_BYTES = 5 * 1024 * 1024
/** The longest voice a pack takes, in seconds. */
export const PACK_MAX_VOICE_SECONDS = 15
/** The largest motion file a pack takes. */
export const PACK_MAX_MOTION_BYTES = 10 * 1024 * 1024
/** The extension of a pack file to share: a zip of `scenario.json`, `voices/` and `motions/`. */
export const PACK_ARCHIVE_EXTENSION = 'lunari-pack'
/** The most a pack file may unpack to, and the most files it may hold. */
export const PACK_MAX_ARCHIVE_BYTES = 50 * 1024 * 1024
export const PACK_MAX_ARCHIVE_FILES = 300

const FILE_NAME = /^[\w\- .]{1,80}$/
/** The longest a situation may hold back its line, in milliseconds. */
export const MAX_DELAY_MS = 10_000
/** The most characters of a line. */
export const MAX_LINE_LENGTH = 300

/**
 * Whether a path names a file a pack may hold: a voice or its lip sync track under `voices/`, a motion under
 * `motions/`. Only these two folders, one level deep, with no way out of the pack.
 */
export function isPackFilePath(path: string): boolean {
  const parts = path.split('/')
  if (parts.length !== 2)
    return false
  const [folder, name] = parts
  if (!FILE_NAME.test(name) || name.startsWith('.') || name.includes('..'))
    return false
  const lower = name.toLowerCase()
  if (folder === 'voices')
    return PACK_VOICE_EXTENSIONS.some(extension => lower.endsWith(extension)) || lower.endsWith(PACK_LIPSYNC_SUFFIX)
  if (folder === 'motions')
    return PACK_MOTION_EXTENSIONS.some(extension => lower.endsWith(extension))
  return false
}

/** The lip sync track that goes with a voice file: `voices/a.wav` has `voices/a.lipsync.json`. */
export function lipsyncPathOf(voicePath: string): string {
  return voicePath.replace(/\.[^./]+$/, '') + PACK_LIPSYNC_SUFFIX
}

function packFile(folder: 'voices' | 'motions') {
  return pipe(
    string(),
    check(path => path.startsWith(`${folder}/`) && isPackFilePath(path) && !path.endsWith(PACK_LIPSYNC_SUFFIX), `a file under ${folder}/`),
  )
}

/** The name of a body clip the model carries, such as `happy_bounce`: no folder, so never a path. */
const MODEL_CLIP_NAME = /^[\w.-]{1,80}$/

/** Whether a motion names a `.vrma` file of the pack, rather than a clip of the model. */
export function isPackMotionFile(motion: string) {
  return motion.startsWith('motions/')
}

/** A body motion: a `.vrma` file of the pack under `motions/`, or the name of a clip of the model. */
export const packMotionSchema = pipe(
  string(),
  check(
    motion => isPackMotionFile(motion) ? isPackFilePath(motion) : MODEL_CLIP_NAME.test(motion),
    'a .vrma file under motions/ or the name of a clip of the model',
  ),
)

/** An id as a pack's folder and its pack files name it: `my-scenario-1`, `my_scenario_2`. `default` is the built-in pack's. */
export const PACK_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/

export const packIdSchema = pipe(
  string(),
  regex(PACK_ID_PATTERN, 'lowercase letters, digits, dashes and underscores'),
  check(id => id !== DEFAULT_PACK_ID, 'the id of the built-in pack'),
)

const faceEntries = {
  emotion: pipe(string(), minLength(1), maxLength(40)),
  /** The variants she picks from at random. None, or none the model has: any variant of the emotion. */
  variants: optional(pipe(array(pipe(string(), minLength(1), maxLength(40))), maxLength(12))),
}

/** A face of the model: an emotion, and some of its variants. */
export const packFaceSchema = object(faceEntries)

export const packLineSchema = object({
  text: pipe(string(), trim(), minLength(1), maxLength(MAX_LINE_LENGTH)),
  /** A voice file of the pack. */
  voice: optional(packFile('voices')),
  /**
   * The face while the line is said, in place of the main face of the situation: the one while she is held or flies,
   * or for a landing the one once she stands.
   */
  expression: optional(packFaceSchema),
  /**
   * A body motion while the line is said, in place of the pack's: a grab line holds it while she is held, a throw line
   * while she flies, a landing line plays it once as she stands, and a line for getting up once she is up.
   */
  motion: optional(packMotionSchema),
  weight: optional(pipe(number(), minValue(0)), 1),
})

/**
 * How she looks in a situation, in up to three moments. A moment left out shows no face of its own. A situation with
 * no look at all takes the look of the built-in pack.
 */
export const packLookSchema = object({
  /** Shown first, for `ms`, as she is grabbed; then `held`. */
  startle: optional(object({ ...faceEntries, ms: pipe(number(), minValue(100), maxValue(5_000)) })),
  /** Kept while she is held or flies. */
  held: optional(packFaceSchema),
  /** Shown for a while once she stands again; `motion` also plays the model's own clip for the emotion. */
  after: optional(object({ ...faceEntries, motion: optional(boolean()) })),
})

export const packTriggerSchema = object({
  cooldownMs: optional(pipe(number(), minValue(0)), 1_500),
  /** How long after the moment itself she says her line, so that it fits what she does. None: as the built-in pack. */
  delayMs: optional(pipe(number(), minValue(0), maxValue(MAX_DELAY_MS))),
  look: optional(packLookSchema),
  lines: pipe(array(packLineSchema), maxLength(50)),
})

export const scenarioPackSchema = object({
  version: picklist([1]),
  id: packIdSchema,
  name: pipe(string(), trim(), minLength(1), maxLength(60)),
  /** The language of its lines, such as `vi` or `en`. A pack speaks one language. */
  language: pipe(string(), regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/)),
  states: optional(object({
    /** Held while she is held. */
    hang: optional(packMotionSchema),
    /** Held while she falls or flies. */
    fall: optional(packMotionSchema),
    /** Played once as she lands, unless the landing line has a motion of its own. */
    land: optional(packMotionSchema),
  }), {}),
  triggers: optional(record(picklist(REACTION_TRIGGERS), packTriggerSchema), {}),
})

export type PackLine = InferOutput<typeof packLineSchema>
export type PackTrigger = InferOutput<typeof packTriggerSchema>
export type PackFace = InferOutput<typeof packFaceSchema>
export type PackLook = InferOutput<typeof packLookSchema>
export type ScenarioPack = InferOutput<typeof scenarioPackSchema>

/**
 * Checks a scenario against the schema.
 *
 * @returns The scenario with its defaults filled in, or the reasons it is wrong.
 */
export function parseScenarioPack(input: unknown): { pack: ScenarioPack } | { issues: string[] } {
  const result = safeParse(scenarioPackSchema, input)
  if (result.success)
    return { pack: result.output }
  return {
    issues: result.issues.map((issue) => {
      const where = issue.path?.map(item => String(item.key)).join('.')
      return where ? `${where}: ${issue.message}` : issue.message
    }),
  }
}

/** A pack as the list shows it. */
export interface PackSummary {
  id: string
  name: string
  language: string
  lines: number
  voices: number
}

export const desktopPetPacksList = defineInvokeEventa<PackSummary[]>('eventa:invoke:lunari:desktop-pet:packs:list')
/** Reads a scenario. Rejects for a pack that is missing or broken. */
export const desktopPetPacksRead = defineInvokeEventa<ScenarioPack, { id: string }>('eventa:invoke:lunari:desktop-pet:packs:read')
/** Writes a scenario, over the pack of the same id or as a new pack. */
export const desktopPetPacksSave = defineInvokeEventa<void, { scenario: ScenarioPack }>('eventa:invoke:lunari:desktop-pet:packs:save')
/** Makes a new pack from a scenario under an id free of others, made from `idBase`. Returns that id. */
export const desktopPetPacksCreate = defineInvokeEventa<string, { idBase: string, scenario: Omit<ScenarioPack, 'id'> }>('eventa:invoke:lunari:desktop-pet:packs:create')
/** Copies a pack and its files under a new id. Returns that id. */
export const desktopPetPacksDuplicate = defineInvokeEventa<string, { id: string, name: string }>('eventa:invoke:lunari:desktop-pet:packs:duplicate')
export const desktopPetPacksRemove = defineInvokeEventa<void, { id: string }>('eventa:invoke:lunari:desktop-pet:packs:remove')
/** Reads a file of a pack, such as a voice. */
export const desktopPetPacksReadFile = defineInvokeEventa<Uint8Array, { id: string, path: string }>('eventa:invoke:lunari:desktop-pet:packs:read-file')
/** Writes a file into a pack, such as a voice or its lip sync track. */
export const desktopPetPacksWriteFile = defineInvokeEventa<void, { id: string, path: string, data: Uint8Array }>('eventa:invoke:lunari:desktop-pet:packs:write-file')
/** Every file a pack uses: its voices with their lip sync tracks, and its motions. Each path once. */
export function packFilesOf(pack: ScenarioPack): string[] {
  const files = new Set<string>()
  for (const trigger of Object.values(pack.triggers)) {
    for (const line of trigger?.lines ?? []) {
      if (line.voice)
        files.add(line.voice).add(lipsyncPathOf(line.voice))
      if (line.motion && isPackMotionFile(line.motion))
        files.add(line.motion)
    }
  }
  for (const motion of Object.values(pack.states)) {
    if (motion && isPackMotionFile(motion))
      files.add(motion)
  }
  return [...files]
}

/** What a pack file holds, shown before it is imported. */
export interface PackImportPreview {
  /** Names this import until it is done or dropped. */
  token: string
  id: string
  name: string
  language: string
  lines: number
  voices: number
  /** A pack of this id is there already: replace it, or import a copy under a new id. */
  exists: boolean
}

export type PackImportPick
  = | { status: 'cancelled' }
    | { status: 'invalid', issues: string[] }
    | ({ status: 'ready' } & PackImportPreview)

/** Saves a pack as a pack file, where the user picks in a save dialog. */
export const desktopPetPacksExport = defineInvokeEventa<{ status: 'cancelled' } | { status: 'saved', path: string }, { id: string }>('eventa:invoke:lunari:desktop-pet:packs:export')
/** Opens a pack file the user picks and checks it; nothing is written yet. */
export const desktopPetPacksImportPick = defineInvokeEventa<PackImportPick>('eventa:invoke:lunari:desktop-pet:packs:import-pick')
/**
 * Writes the pack file picked last: over the pack of the same id, or as a copy under a new id. Returns the id it got.
 * `drop` forgets it.
 */
export const desktopPetPacksImportCommit = defineInvokeEventa<string | undefined, { token: string, mode: 'replace' | 'copy' | 'drop' }>('eventa:invoke:lunari:desktop-pet:packs:import-commit')
/** Gives a pack another id: its folder and its scenario follow. Refused when the id is taken. */
export const desktopPetPacksRename = defineInvokeEventa<void, { id: string, newId: string }>('eventa:invoke:lunari:desktop-pet:packs:rename')
/** The files in a folder of a pack, used or not, as paths such as `motions/a.vrma`. */
export const desktopPetPacksListFiles = defineInvokeEventa<string[], { id: string, folder: 'voices' | 'motions' }>('eventa:invoke:lunari:desktop-pet:packs:list-files')
/** Deletes a file of a pack; a file that is not there is fine. */
export const desktopPetPacksRemoveFile = defineInvokeEventa<void, { id: string, path: string }>('eventa:invoke:lunari:desktop-pet:packs:remove-file')
