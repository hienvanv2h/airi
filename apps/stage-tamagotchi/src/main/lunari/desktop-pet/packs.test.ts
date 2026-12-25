import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createPackStore, slugOf } from './packs'

function scenario(id: string) {
  return {
    version: 1 as const,
    id,
    name: 'Luna',
    language: 'vi',
    triggers: {
      'grab-hand': { lines: [{ text: 'Ơ, đi đâu vậy?', voice: 'voices/a.wav' }, { text: 'Từ từ!' }] },
    },
  }
}

let root: string
let store: ReturnType<typeof createPackStore>

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'lunari-packs-'))
  store = createPackStore(root)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('createPackStore', () => {
  it('renames a pack with its files, and refuses an id that is taken or malformed', async () => {
    await store.save(scenario('luna'))
    await store.save(scenario('other'))
    await store.writeFile('luna', 'voices/a.wav', new Uint8Array([5]))
    await store.rename('luna', 'my_scenario_2')
    expect((await store.read('my_scenario_2')).id).toBe('my_scenario_2')
    expect([...await store.readFile('my_scenario_2', 'voices/a.wav')]).toEqual([5])
    await expect(store.read('luna')).rejects.toThrow()
    await expect(store.rename('my_scenario_2', 'other')).rejects.toThrow(/taken/)
    for (const bad of ['My-Pack', '-pack', 'a b', 'default', '../x', 'x'.repeat(41)])
      await expect(store.rename('my_scenario_2', bad)).rejects.toThrow()
    expect((await store.list()).map(pack => pack.id).sort()).toEqual(['my_scenario_2', 'other'])
  })

  it('saves, reads and lists a pack, with the defaults filled in', async () => {
    await store.save(scenario('luna'))
    const pack = await store.read('luna')
    expect(pack.triggers['grab-hand']?.cooldownMs).toBe(1_500)
    expect(pack.triggers['grab-hand']?.lines[1].weight).toBe(1)
    expect(pack.states).toEqual({})
    expect(await store.list()).toEqual([{ id: 'luna', name: 'Luna', language: 'vi', lines: 2, voices: 1 }])
  })

  it('refuses a scenario that breaks the schema', async () => {
    await expect(store.save({ ...scenario('luna'), version: 2 })).rejects.toThrow(/version/)
    await expect(store.save({ ...scenario('luna'), triggers: { tap: { lines: [] } } })).rejects.toThrow()
    await expect(store.save({ ...scenario('luna'), triggers: { 'grab-hand': { lines: [{ text: '  ' }] } } })).rejects.toThrow(/text/)
    await expect(store.save(scenario('default'))).rejects.toThrow()
  })

  it('takes a motion as a .vrma file of the pack or a clip name of the model', async () => {
    const withMotion = (motion: string) => ({
      ...scenario('luna'),
      states: { hang: motion },
      triggers: { 'land-hard': { lines: [{ text: 'x', motion }] } },
    })
    for (const motion of ['motions/hang.vrma', 'happy_bounce', 'Idle.v2'])
      await expect(store.save(withMotion(motion))).resolves.toBeUndefined()
    for (const motion of ['motions/../x.vrma', 'motions/a.wav', 'voices/a.vrma', 'a/b', '', 'x'.repeat(81)])
      await expect(store.save(withMotion(motion))).rejects.toThrow()
  })

  it('refuses voice paths that leave the voices folder', async () => {
    for (const voice of ['../x.wav', 'voices/../x.wav', '/etc/x.wav', 'voices/a.exe', 'motions/a.vrma', 'voices/sub/a.wav'])
      await expect(store.save({ ...scenario('luna'), triggers: { 'grab-hand': { lines: [{ text: 'x', voice }] } } })).rejects.toThrow()
  })

  it('keeps files inside their pack and within their size', async () => {
    await store.save(scenario('luna'))
    await store.writeFile('luna', 'voices/a.wav', new Uint8Array([1, 2, 3]))
    expect([...await store.readFile('luna', 'voices/a.wav')]).toEqual([1, 2, 3])
    await expect(store.writeFile('luna', '../escape.wav', new Uint8Array(1))).rejects.toThrow()
    await expect(store.writeFile('luna', 'voices/a.txt', new Uint8Array(1))).rejects.toThrow()
    await expect(store.writeFile('luna', 'voices/big.wav', new Uint8Array(6 * 1024 * 1024))).rejects.toThrow(/MB/)
    await expect(store.writeFile('nobody', 'voices/a.wav', new Uint8Array(1))).rejects.toThrow(/no pack/)
    await store.writeFile('luna', 'motions/b.vrma', new Uint8Array([1]))
    expect(await store.listFiles('luna', 'voices')).toEqual(['voices/a.wav'])
    expect(await store.listFiles('luna', 'motions')).toEqual(['motions/b.vrma'])
    await store.removeFile('luna', 'voices/a.wav')
    expect(await store.listFiles('luna', 'voices')).toEqual([])
    await expect(store.readFile('luna', 'voices/a.wav')).rejects.toThrow()
    // A file that is gone already is fine; a path a pack cannot hold is not.
    await store.removeFile('luna', 'voices/a.wav')
    await expect(store.removeFile('luna', 'scenario.json')).rejects.toThrow()
  })

  it('creates and duplicates under free ids', async () => {
    const first = await store.create('Luna (mới)', { version: 1, name: 'Luna (mới)', language: 'vi', states: {}, triggers: {} })
    const second = await store.create('Luna (mới)', { version: 1, name: 'Luna (mới)', language: 'vi', states: {}, triggers: {} })
    expect([first, second]).toEqual(['luna-moi', 'luna-moi-2'])
    await store.writeFile(first, 'voices/a.wav', new Uint8Array([7]))
    const copy = await store.duplicate(first, 'Bản sao')
    expect(copy).toBe('ban-sao')
    expect((await store.read(copy)).name).toBe('Bản sao')
    expect([...await store.readFile(copy, 'voices/a.wav')]).toEqual([7])
  })

  it('leaves a broken pack out of the list, and says why on read', async () => {
    await store.save(scenario('luna'))
    await writeFile(join(root, 'luna', 'scenario.json'), '{"version":1,"id":"luna"}')
    expect(await store.list()).toEqual([])
    await expect(store.read('luna')).rejects.toThrow(/broken/)
  })

  it('removes a pack', async () => {
    await store.save(scenario('luna'))
    await store.remove('luna')
    expect(await store.list()).toEqual([])
    await expect(readFile(join(root, 'luna', 'scenario.json'))).rejects.toThrow()
  })
})

describe('slugOf', () => {
  it('makes an id from any name', () => {
    expect(slugOf('Đồ chơi của Luna')).toBe('do-choi-cua-luna')
    expect(slugOf('!!!')).toBe('pack')
    expect(slugOf('default')).toBe('pack')
  })
})
