import type { BrowserWindow } from 'electron'

import { EventEmitter } from 'node:events'
import { env } from 'node:process'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { createStartBelow } from './start-below'

const { app, sendToBottom } = vi.hoisted(() => ({ app: { on: vi.fn(), off: vi.fn() }, sendToBottom: vi.fn() }))
vi.mock('electron', () => ({ app }))
vi.mock('./win32', () => ({ win32: async () => ({ sendToBottom }) }))

function windowTitled(title: string) {
  return Object.assign(new EventEmitter(), { getTitle: () => title, isDestroyed: () => false, setAlwaysOnTop: vi.fn() }) as unknown as BrowserWindow
}

describe('createStartBelow', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  it('leaves the app alone unless it was started for it', () => {
    vi.stubEnv('APP_IGNORE_FOCUS', undefined)
    for (const value of [undefined, '0']) {
      vi.stubEnv('LUNARI_START_BELOW', value)
      expect(createStartBelow().isPending()).toBe(false)
      expect(env.APP_IGNORE_FOCUS).toBeUndefined()
    }
    expect(app.on).not.toHaveBeenCalled()
  })

  it('lowers only the stage window as it shows, unpinned', async () => {
    vi.stubEnv('APP_IGNORE_FOCUS', undefined)
    vi.stubEnv('LUNARI_START_BELOW', '1')
    createStartBelow()
    const created = app.on.mock.calls[0][1]
    const [inlay, stage] = [windowTitled('Inlay'), windowTitled('AIRI')]
    created(undefined, inlay)
    created(undefined, stage)
    inlay.emit('show')
    stage.emit('show')
    await vi.waitFor(() => expect(sendToBottom).toHaveBeenCalledOnce())
    expect(sendToBottom).toHaveBeenCalledWith(stage)
    expect(stage.setAlwaysOnTop).toHaveBeenCalledWith(false)
  })

  it('waits for the page to lower it, then lets windows take the focus again', async () => {
    vi.stubEnv('APP_IGNORE_FOCUS', undefined)
    vi.stubEnv('LUNARI_START_BELOW', '1')
    const below = createStartBelow()
    // A page that Vite reloads halfway asks twice.
    expect([below.isPending(), below.isPending()]).toEqual([true, true])
    expect(env.APP_IGNORE_FOCUS).toBe('1')
    await below.lower(windowTitled('AIRI'))
    expect(below.isPending()).toBe(false)
    expect(env.APP_IGNORE_FOCUS).toBeUndefined()
  })
})
