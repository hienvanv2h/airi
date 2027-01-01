import type { ShortcutAccelerator, ShortcutFailureReason } from '@proj-airi/stage-shared/global-shortcut'

import type { LunariChatShortcut, LunariChatShortcutChange } from '../../shared/lunari/core'
import type { GlobalShortcutService } from '../services/electron/global-shortcut'
import type { ChatWindowManager } from '../windows/chat'

import { useLogg } from '@guiiai/logg'
import { ShortcutFailureReasons } from '@proj-airi/stage-shared/global-shortcut'
import { BrowserWindow } from 'electron'
import { array, boolean, object, optional, picklist, string } from 'valibot'

import { isSafeSpotlightAccelerator } from '../../shared/spotlight-shortcut'
import { createConfig } from '../libs/electron/persistence'

const SHORTCUT_ID = 'lunari:chat'
/** Not Ctrl+Shift+C: terminals copy with it, and browsers open their developer tools. */
const DEFAULT_ACCELERATOR: ShortcutAccelerator = { modifiers: ['ctrl', 'alt'], key: 'KeyC' }
/** Windows sends the press again and again while the keys are held, the first time after up to this long, in milliseconds. */
const REPEATS_WITHIN = 600

const configSchema = object({
  enabled: optional(boolean()),
  accelerator: optional(object({
    modifiers: array(picklist(['cmd-or-ctrl', 'cmd', 'ctrl', 'alt', 'shift', 'super'])),
    key: string(),
  })),
})

/**
 * The global shortcut that opens the full chat window. The companion hides the buttons of AIRI, so without it the chat
 * takes a click on her first.
 *
 * It brings the chat to the front from any app. Pressed while the user is in the chat, it does what the chat button
 * does, which folds the floating chat.
 */
export function setupChatShortcut(params: {
  chatWindow: Pick<ChatWindowManager, 'open' | 'toggle' | 'owns'>
  globalShortcut: Pick<GlobalShortcutService, 'registerMainShortcut' | 'unregisterMainShortcut'>
}) {
  const log = useLogg('lunari:chat-shortcut').useGlobalConfig()
  const config = createConfig('lunari-core', 'chat-shortcut.json', configSchema)
  config.setup()

  let taken = false
  let lastPress = Number.NEGATIVE_INFINITY

  async function openOrFold() {
    const focused = BrowserWindow.getFocusedWindow()
    // `toggle` alone would fold a chat that lies behind another window, which the user wants to see.
    if (focused && params.chatWindow.owns(focused))
      await params.chatWindow.toggle()
    else
      await params.chatWindow.open()
  }

  function handlePress() {
    const now = performance.now()
    const held = now - lastPress < REPEATS_WITHIN
    lastPress = now
    if (!held)
      openOrFold().catch(error => log.withError(error).warn('Failed to open the chat'))
  }

  function get(): LunariChatShortcut {
    const { enabled = true, accelerator = DEFAULT_ACCELERATOR } = config.get() ?? {}
    return { enabled, accelerator, taken }
  }

  function register(accelerator: ShortcutAccelerator) {
    return params.globalShortcut.registerMainShortcut({
      binding: { id: SHORTCUT_ID, accelerator, scope: 'global', description: 'Chat' },
      onTriggered: handlePress,
    })
  }

  function set(change: LunariChatShortcutChange): LunariChatShortcut & { failure?: ShortcutFailureReason } {
    const now = get()
    const enabled = change.enabled ?? now.enabled
    // Only keys the user chose are saved, so a later default reaches everyone else.
    const chosen = change.accelerator === undefined ? config.get()?.accelerator : change.accelerator ?? undefined
    const accelerator = chosen ?? DEFAULT_ACCELERATOR
    if (!isSafeSpotlightAccelerator(accelerator))
      return { ...now, failure: ShortcutFailureReasons.Invalid }

    if (enabled) {
      const result = register(accelerator)
      // The keys from before still work: the service lets go of them only once it holds the new ones.
      if (!result.ok && change.accelerator !== undefined)
        return { ...now, failure: result.reason }
      taken = !result.ok
    }
    else {
      params.globalShortcut.unregisterMainShortcut(SHORTCUT_ID)
      taken = false
    }
    config.update(chosen ? { enabled, accelerator: chosen } : { enabled })
    return get()
  }

  const atStart = get()
  if (atStart.enabled) {
    taken = !register(atStart.accelerator).ok
    if (taken)
      log.warn('The keys of the chat shortcut are held by another app or shortcut')
  }

  return { get, set }
}
