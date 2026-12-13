/**
 * A pack file (`.lunari-pack`): a zip of `scenario.json` and the files the scenario uses. Reading one checks it in
 * full before anything is written: the schema, the path of every entry, what each may be and how large, and that every
 * file the scenario names is there.
 */
import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import JSZip from 'jszip'

import {
  isPackFilePath,
  PACK_LIPSYNC_SUFFIX,
  PACK_MAX_ARCHIVE_BYTES,
  PACK_MAX_ARCHIVE_FILES,
  PACK_MAX_MOTION_BYTES,
  PACK_MAX_VOICE_BYTES,
  packFilesOf,
  parseScenarioPack,
} from '../../../shared/lunari/desktop-pet-pack'

const SCENARIO_FILE = 'scenario.json'
/** A scenario is text: 50 lines in each of 9 situations stay far below this. */
const MAX_SCENARIO_BYTES = 1024 * 1024

export type ArchiveRead
  = | { pack: ScenarioPack, files: Map<string, Uint8Array> }
    | { issues: string[] }

function limitOf(path: string) {
  if (path === SCENARIO_FILE)
    return MAX_SCENARIO_BYTES
  return path.startsWith('motions/') ? PACK_MAX_MOTION_BYTES : PACK_MAX_VOICE_BYTES
}

/**
 * The size an entry says it unpacks to, from its zip header.
 *
 * NOTICE: JSZip has no public field for it; `_data.uncompressedSize` is the header's. It lets a zip bomb be refused
 * before it is unpacked. The header can lie, so the unpacked size is checked again.
 */
function declaredSize(entry: JSZip.JSZipObject): number {
  const data: unknown = Reflect.get(entry, '_data')
  const size: unknown = data && typeof data === 'object' ? Reflect.get(data, 'uncompressedSize') : undefined
  return typeof size === 'number' ? size : 0
}

const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`

/** Zips a scenario and its files. */
export async function writeArchive(pack: ScenarioPack, files: Map<string, Uint8Array>): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file(SCENARIO_FILE, `${JSON.stringify(pack, null, 2)}\n`)
  for (const [path, data] of files)
    zip.file(path, data)
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } })
}

/**
 * Reads and checks a pack file. Any entry that is not `scenario.json` or a file a pack may hold refuses the whole file,
 * as does any size past its limit.
 */
export async function readArchive(bytes: Uint8Array): Promise<ArchiveRead> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes)
  }
  catch {
    return { issues: ['not a pack file (not a zip)'] }
  }

  const entries = Object.values(zip.files).filter(entry => !entry.dir)
  if (entries.length > PACK_MAX_ARCHIVE_FILES)
    return { issues: [`more than ${PACK_MAX_ARCHIVE_FILES} files`] }

  const issues: string[] = []
  let declared = 0
  for (const entry of entries) {
    if (entry.name !== SCENARIO_FILE && !isPackFilePath(entry.name))
      issues.push(`not a file a pack holds: ${entry.name}`)
    const size = declaredSize(entry)
    declared += size
    if (size > limitOf(entry.name))
      issues.push(`${entry.name} is larger than ${megabytes(limitOf(entry.name))}`)
  }
  if (declared > PACK_MAX_ARCHIVE_BYTES)
    issues.push(`unpacks to more than ${megabytes(PACK_MAX_ARCHIVE_BYTES)}`)
  if (!zip.files[SCENARIO_FILE])
    issues.push(`no ${SCENARIO_FILE}`)
  if (issues.length)
    return { issues }

  const files = new Map<string, Uint8Array>()
  let total = 0
  for (const entry of entries) {
    const data = await entry.async('uint8array')
    total += data.byteLength
    if (data.byteLength > limitOf(entry.name) || total > PACK_MAX_ARCHIVE_BYTES)
      return { issues: [`${entry.name} unpacks larger than its zip header says`] }
    files.set(entry.name, data)
  }

  let input: unknown
  try {
    input = JSON.parse(new TextDecoder().decode(files.get(SCENARIO_FILE)))
  }
  catch {
    return { issues: [`${SCENARIO_FILE} is not JSON`] }
  }
  files.delete(SCENARIO_FILE)
  const parsed = parseScenarioPack(input)
  if ('issues' in parsed)
    return { issues: parsed.issues.map(issue => `${SCENARIO_FILE}: ${issue}`) }

  // A lip sync track can be made again from its voice; any other file the scenario names cannot.
  const missing = packFilesOf(parsed.pack).filter(path => !files.has(path) && !path.endsWith(PACK_LIPSYNC_SUFFIX))
  if (missing.length)
    return { issues: missing.map(path => `missing ${path}`) }
  return { pack: parsed.pack, files }
}
