import type { ShortcutAccelerator } from '@proj-airi/stage-shared/global-shortcut'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setupChatShortcut } from './chat-shortcut'

const state = vi.hoisted(() => ({ saved: undefined as unknown, focused: undefined as unknown }))

vi.mock('electron', () => ({ BrowserWindow: { getFocusedWindow: () => state.focused } }))
vi.mock('../libs/electron/persistence', () => ({
  createConfig: () => ({ setup: () => {}, get: () => state.saved, update: (next: unknown) => state.saved = next }),
}))

const DEFAULT_KEYS: ShortcutAccelerator = { modifiers: ['ctrl', 'alt'], key: 'KeyC' }
const OTHER_KEYS: ShortcutAccelerator = { modifiers: ['ctrl', 'shift'], key: 'KeyK' }
const CHAT = { name: 'chat' }

/** The shortcut service, with the keys another app holds. */
function start(heldElsewhere: ShortcutAccelerator[] = []) {
  let active: { accelerator: ShortcutAccelerator, press: () => void } | undefined
  const chatWindow = { open: vi.fn(async () => {}), toggle: vi.fn(async () => {}), owns: (window: unknown) => window === CHAT }
  const shortcut = setupChatShortcut({
    chatWindow,
    globalShortcut: {
      registerMainShortcut: ({ binding, onTriggered }) => {
        if (heldElsewhere.some(held => JSON.stringify(held) === JSON.stringify(binding.accelerator)))
          return { id: binding.id, ok: false, reason: 'conflict' }
        active = { accelerator: binding.accelerator, press: onTriggered }
        return { id: binding.id, ok: true }
      },
      unregisterMainShortcut: () => active = undefined,
    },
  })
  return { shortcut, chatWindow, keys: () => active?.accelerator, press: () => active?.press() }
}

describe('setupChatShortcut', () => {
  beforeEach(() => {
    state.saved = undefined
    state.focused = undefined
    vi.useFakeTimers({ toFake: ['performance'] })
    return () => vi.useRealTimers()
  })

  it('is on from the first start, and remembers other keys and being off', () => {
    expect(start().keys()).toEqual(DEFAULT_KEYS)
    start().shortcut.set({ accelerator: OTHER_KEYS })
    expect(start().keys()).toEqual(OTHER_KEYS)

    const { shortcut, keys } = start()
    expect(shortcut.set({ enabled: false })).toEqual({ enabled: false, accelerator: OTHER_KEYS, taken: false })
    expect(keys()).toBeUndefined()
    expect(start().keys()).toBeUndefined()

    shortcut.set({ enabled: true, accelerator: null })
    expect(keys()).toEqual(DEFAULT_KEYS)
    expect(state.saved).toEqual({ enabled: true })
  })

  it('brings the chat to the front from elsewhere, and folds it from within', () => {
    const { chatWindow, press } = start()
    press()
    expect(chatWindow.open).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    state.focused = { name: 'another window' }
    press()
    expect(chatWindow.open).toHaveBeenCalledTimes(2)
    expect(chatWindow.toggle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    state.focused = CHAT
    press()
    expect(chatWindow.toggle).toHaveBeenCalledTimes(1)
  })

  it('acts once while the keys are held', () => {
    const { chatWindow, press } = start()
    press()
    state.focused = CHAT
    vi.advanceTimersByTime(500)
    for (let i = 0; i < 60; i++) {
      press()
      vi.advanceTimersByTime(33)
    }
    expect(chatWindow.open).toHaveBeenCalledTimes(1)
    expect(chatWindow.toggle).not.toHaveBeenCalled()
  })

  it('tells when another app holds the keys, and keeps the old ones when the new ones are refused', () => {
    expect(start([DEFAULT_KEYS]).shortcut.get().taken).toBe(true)

    const { shortcut, keys } = start([OTHER_KEYS])
    expect(shortcut.set({ accelerator: OTHER_KEYS })).toEqual({ enabled: true, accelerator: DEFAULT_KEYS, taken: false, failure: 'conflict' })
    expect(shortcut.set({ accelerator: { modifiers: ['shift'], key: 'KeyC' } }).failure).toBe('invalid')
    expect(keys()).toEqual(DEFAULT_KEYS)
    expect(state.saved).toBeUndefined()
  })
})
