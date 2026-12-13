/**
 * The scenario packs on disk, one folder each under `packs/`. Every scenario that comes in or goes out is checked
 * against the schema, and every file path is kept inside its pack.
 */
import type { PackSummary, ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'

import { randomUUID } from 'node:crypto'
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'

import { is, safeParse } from 'valibot'

import { isPackFilePath, PACK_MAX_MOTION_BYTES, PACK_MAX_VOICE_BYTES, packFilesOf, packIdSchema, parseScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import { writeArchive } from './pack-archive'

const SCENARIO_FILE = 'scenario.json'

export class PackError extends Error {
  override name = 'PackError'
}

function requireId(id: string) {
  if (!is(packIdSchema, id))
    throw new PackError(`not a pack id: ${id}`)
  return id
}

/** Makes an id from a name: `Luna (mới)` gives `luna-moi`. */
export function slugOf(name: string) {
  const slug = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '')
  return safeParse(packIdSchema, slug).success ? slug : 'pack'
}

export function createPackStore(root: string) {
  const dirOf = (id: string) => join(root, requireId(id))

  /** The absolute path of a file of a pack, refused when the path is not one a pack may hold. */
  function fileOf(id: string, path: string) {
    if (!isPackFilePath(path))
      throw new PackError(`not a file a pack holds: ${path}`)
    const dir = resolve(dirOf(id))
    const file = resolve(dir, path)
    if (!file.startsWith(dir + sep))
      throw new PackError(`outside the pack: ${path}`)
    return file
  }

  async function exists(path: string) {
    return stat(path).then(() => true, () => false)
  }

  async function read(id: string): Promise<ScenarioPack> {
    const text = await readFile(join(dirOf(id), SCENARIO_FILE), 'utf8')
    const parsed = parseScenarioPack(JSON.parse(text))
    if ('issues' in parsed)
      throw new PackError(`pack ${id} is broken: ${parsed.issues.join('; ')}`)
    if (parsed.pack.id !== id)
      throw new PackError(`pack ${id} names itself ${parsed.pack.id}`)
    return parsed.pack
  }

  /** Writes the scenario of a pack through a temporary file, so a crash never leaves half of it. */
  async function save(input: unknown) {
    const parsed = parseScenarioPack(input)
    if ('issues' in parsed)
      throw new PackError(`not a valid scenario: ${parsed.issues.join('; ')}`)
    const dir = dirOf(parsed.pack.id)
    await mkdir(dir, { recursive: true })
    const temporary = join(dir, `${SCENARIO_FILE}.tmp`)
    await writeFile(temporary, `${JSON.stringify(parsed.pack, null, 2)}\n`, 'utf8')
    await rename(temporary, join(dir, SCENARIO_FILE))
  }

  /** An id made from a base that no pack has yet: `luna`, then `luna-2`, `luna-3`… */
  async function freeId(base: string) {
    const start = slugOf(base)
    for (let n = 1; n < 1000; n++) {
      const suffix = n === 1 ? '' : `-${n}`
      const id = `${start.slice(0, 40 - suffix.length)}${suffix}`
      if (!await exists(join(root, id)))
        return id
    }
    throw new PackError(`no free id for ${base}`)
  }

  return {
    read,
    save,
    freeId,

    async list(): Promise<PackSummary[]> {
      const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
      const summaries: PackSummary[] = []
      for (const entry of entries) {
        if (!entry.isDirectory() || !is(packIdSchema, entry.name))
          continue
        // A broken pack is left out of the list; reading it says why.
        const pack = await read(entry.name).catch(() => undefined)
        if (!pack)
          continue
        const lines = Object.values(pack.triggers).flatMap(trigger => trigger?.lines ?? [])
        summaries.push({
          id: pack.id,
          name: pack.name,
          language: pack.language,
          lines: lines.length,
          voices: lines.filter(line => line.voice).length,
        })
      }
      return summaries.sort((a, b) => a.name.localeCompare(b.name))
    },

    async create(idBase: string, scenario: Omit<ScenarioPack, 'id'>) {
      const id = await freeId(idBase)
      await save({ ...scenario, id })
      return id
    },

    async duplicate(id: string, name: string) {
      const pack = await read(id)
      const copy = await freeId(name)
      await cp(dirOf(id), dirOf(copy), { recursive: true })
      await save({ ...pack, id: copy, name })
      return copy
    },

    /** Moves a pack to another id. Its scenario is rewritten under the new id; a failure puts the folder back. */
    async rename(id: string, newId: string) {
      const pack = await read(id)
      if (newId === id)
        return
      if (await exists(dirOf(newId)))
        throw new PackError(`the id ${newId} is taken`)
      await rename(dirOf(id), dirOf(newId))
      try {
        await save({ ...pack, id: newId })
      }
      catch (error) {
        await rename(dirOf(newId), dirOf(id))
        throw error
      }
    },

    async remove(id: string) {
      await rm(dirOf(id), { recursive: true, force: true })
    },

    async readFile(id: string, path: string) {
      return new Uint8Array(await readFile(fileOf(id, path)))
    },

    async writeFile(id: string, path: string, data: Uint8Array) {
      const limit = path.startsWith('motions/') ? PACK_MAX_MOTION_BYTES : PACK_MAX_VOICE_BYTES
      if (data.byteLength > limit)
        throw new PackError(`${path} is larger than ${Math.round(limit / 1024 / 1024)} MB`)
      if (!await exists(join(dirOf(id), SCENARIO_FILE)))
        throw new PackError(`no pack ${id}`)
      const file = fileOf(id, path)
      await mkdir(resolve(file, '..'), { recursive: true })
      await writeFile(file, data)
    },

    /** The files a folder of a pack holds, used or not; a pack without the folder has none. */
    async listFiles(id: string, folder: 'voices' | 'motions') {
      const names = await readdir(join(dirOf(id), folder)).catch(() => [] as string[])
      return names.map(name => `${folder}/${name}`).filter(isPackFilePath).sort()
    },

    async removeFile(id: string, path: string) {
      await rm(fileOf(id, path), { force: true })
    },

    /**
     * A pack as a pack file. A voice or motion gone from the disk is left out, and so is what names it, so the file
     * always imports; a missing lip sync track is made again after the import.
     */
    async exportArchive(id: string) {
      const pack = structuredClone(await read(id))
      const files = new Map<string, Uint8Array>()
      for (const path of packFilesOf(pack)) {
        const data = await readFile(fileOf(id, path)).catch(() => undefined)
        if (data)
          files.set(path, new Uint8Array(data))
      }
      const present = (path: string | undefined) => !path || !isPackFilePath(path) || files.has(path)
      for (const trigger of Object.values(pack.triggers)) {
        for (const line of trigger?.lines ?? []) {
          if (!present(line.voice))
            delete line.voice
          if (!present(line.motion))
            delete line.motion
        }
      }
      for (const state of ['hang', 'fall', 'land'] as const) {
        if (!present(pack.states[state]))
          delete pack.states[state]
      }
      return writeArchive(pack, files)
    },

    /**
     * Writes a pack read from a pack file: over the pack of the same id, or as a copy under a free id. It is put
     * together in a folder of its own first, so a failure leaves the packs there untouched.
     *
     * @returns The id it got.
     */
    async importArchive(pack: ScenarioPack, files: Map<string, Uint8Array>, mode: 'replace' | 'copy') {
      const id = mode === 'replace' ? requireId(pack.id) : await freeId(pack.id)
      const staging = join(root, `.import-${randomUUID()}`)
      try {
        for (const [path, data] of files) {
          if (!isPackFilePath(path))
            throw new PackError(`not a file a pack holds: ${path}`)
          const file = join(staging, path)
          await mkdir(dirname(file), { recursive: true })
          await writeFile(file, data)
        }
        await mkdir(staging, { recursive: true })
        await writeFile(join(staging, SCENARIO_FILE), `${JSON.stringify({ ...pack, id }, null, 2)}\n`, 'utf8')
        await rm(dirOf(id), { recursive: true, force: true })
        await rename(staging, dirOf(id))
      }
      finally {
        await rm(staging, { recursive: true, force: true })
      }
      return id
    },
  }
}

export type PackStore = ReturnType<typeof createPackStore>
