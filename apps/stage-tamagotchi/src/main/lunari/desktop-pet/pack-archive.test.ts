import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import JSZip from 'jszip'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { PACK_MAX_ARCHIVE_FILES } from '../../../shared/lunari/desktop-pet-pack'
import { readArchive, writeArchive } from './pack-archive'
import { createPackStore } from './packs'

function scenario(id: string) {
  return {
    version: 1 as const,
    id,
    name: 'Luna',
    language: 'vi',
    states: {},
    triggers: {
      'grab-hand': { cooldownMs: 0, lines: [{ text: 'Ơ, đi đâu vậy?', weight: 1, voice: 'voices/a.wav' }, { text: 'Từ từ!', weight: 1 }] },
    },
  }
}

async function zipOf(entries: Record<string, string | Uint8Array>) {
  const zip = new JSZip()
  for (const [path, data] of Object.entries(entries))
    zip.file(path, data)
  return zip.generateAsync({ type: 'uint8array' })
}

async function issuesOf(bytes: Uint8Array) {
  const read = await readArchive(bytes)
  return 'issues' in read ? read.issues.join('\n') : ''
}

let root: string
let store: ReturnType<typeof createPackStore>

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'lunari-archive-'))
  store = createPackStore(root)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('readArchive', () => {
  it('reads back what writeArchive wrote', async () => {
    const files = new Map([['voices/a.wav', new Uint8Array([1, 2, 3])], ['voices/a.lipsync.json', new Uint8Array([123, 125])]])
    const read = await readArchive(await writeArchive(scenario('luna'), files))
    if ('issues' in read)
      throw new Error(read.issues.join('; '))
    expect(read.pack).toEqual(scenario('luna'))
    expect([...read.files.keys()].sort()).toEqual(['voices/a.lipsync.json', 'voices/a.wav'])
    expect([...read.files.get('voices/a.wav')!]).toEqual([1, 2, 3])
  })

  it('refuses entries a pack does not hold', async () => {
    const json = JSON.stringify(scenario('luna'))
    for (const name of ['../evil.wav', 'voices/../../evil.wav', 'voices/a.exe', 'notes.txt', 'voices/sub/a.wav'])
      expect(await issuesOf(await zipOf({ 'scenario.json': json, 'voices/a.wav': 'x', [name]: 'x' }))).toMatch(/not a file a pack holds/)
  })

  it('refuses a broken or missing scenario, and a voice it names but lacks', async () => {
    expect(await issuesOf(new Uint8Array([1, 2, 3]))).toMatch(/not a zip/)
    expect(await issuesOf(await zipOf({ 'voices/a.wav': 'x' }))).toMatch(/no scenario.json/)
    expect(await issuesOf(await zipOf({ 'scenario.json': '{' }))).toMatch(/not JSON/)
    expect(await issuesOf(await zipOf({ 'scenario.json': JSON.stringify({ ...scenario('luna'), version: 2 }) }))).toMatch(/version/)
    expect(await issuesOf(await zipOf({ 'scenario.json': JSON.stringify(scenario('luna')) }))).toMatch(/missing voices\/a.wav/)
  })

  it('refuses too many files and files too large', async () => {
    const many: Record<string, string> = { 'scenario.json': JSON.stringify(scenario('luna')), 'voices/a.wav': 'x' }
    for (let i = 0; i < PACK_MAX_ARCHIVE_FILES; i++)
      many[`voices/v${i}.wav`] = 'x'
    expect(await issuesOf(await zipOf(many))).toMatch(/more than 300 files/)
    const big = new Uint8Array(6 * 1024 * 1024)
    expect(await issuesOf(await zipOf({ 'scenario.json': JSON.stringify(scenario('luna')), 'voices/a.wav': big }))).toMatch(/larger than 5 MB/)
  })
})

describe('pack store export and import', () => {
  it('exports only the files the pack uses, and leaves out a voice gone from the disk', async () => {
    await store.save({ ...scenario('luna'), triggers: { 'grab-hand': { lines: [{ text: 'a', voice: 'voices/a.wav' }, { text: 'b', voice: 'voices/gone.wav' }] } } })
    await store.writeFile('luna', 'voices/a.wav', new Uint8Array([7]))
    await store.writeFile('luna', 'voices/unused.wav', new Uint8Array([8]))
    const read = await readArchive(await store.exportArchive('luna'))
    if ('issues' in read)
      throw new Error(read.issues.join('; '))
    expect([...read.files.keys()]).toEqual(['voices/a.wav'])
    expect(read.pack.triggers['grab-hand']?.lines.map(line => line.voice)).toEqual(['voices/a.wav', undefined])
  })

  it('imports over a pack, or as a copy beside it', async () => {
    await store.save(scenario('luna'))
    await store.writeFile('luna', 'voices/old.wav', new Uint8Array([1]))
    const files = new Map([['voices/a.wav', new Uint8Array([9])]])
    const incoming = { ...scenario('luna'), name: 'Luna mới' }

    expect(await store.importArchive(incoming, files, 'copy')).toBe('luna-2')
    expect((await store.read('luna')).name).toBe('Luna')
    expect((await store.read('luna-2')).name).toBe('Luna mới')

    expect(await store.importArchive(incoming, files, 'replace')).toBe('luna')
    expect((await store.read('luna')).name).toBe('Luna mới')
    // Replaced whole: a file of the old pack is gone.
    await expect(store.readFile('luna', 'voices/old.wav')).rejects.toThrow()
    expect([...await store.readFile('luna', 'voices/a.wav')]).toEqual([9])
    // No staging folder is left behind.
    expect((await readdir(root)).sort()).toEqual(['luna', 'luna-2'])
  })
})
