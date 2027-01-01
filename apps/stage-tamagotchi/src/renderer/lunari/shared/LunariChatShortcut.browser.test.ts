import type { LunariChatShortcutChange, LunariChatShortcut as Shortcut } from '../../../shared/lunari/core'

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { createI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'

import LunariChatShortcut from './LunariChatShortcut.vue'

const WORDS = 'tamagotchi.settings.pages.system.window-shortcuts'
const AT_FIRST: Shortcut = { enabled: true, accelerator: { modifiers: ['ctrl', 'alt'], key: 'KeyC' }, taken: false }

/** The main process, which keeps the shortcut: asked without a change, it answers with the shortcut as it is. */
const main = vi.hoisted(() => vi.fn<(change?: LunariChatShortcutChange) => Promise<Shortcut & { failure?: string }>>())

vi.mock('@proj-airi/electron-vueuse', () => ({ useElectronEventaInvoke: () => main }))

beforeEach(() => {
  main.mockResolvedValue(AT_FIRST)
})

afterEach(() => {
  vi.restoreAllMocks()
  main.mockReset()
})

function renderRecorder() {
  const view = render(LunariChatShortcut, { global: { plugins: [createI18n({ legacy: false, locale: 'en', missingWarn: false, fallbackWarn: false })] } })
  onTestFinished(() => view.unmount())
  return { view, showError: vi.spyOn(toast, 'error') }
}

describe('chat shortcut recorder', () => {
  it('sends the keys the user presses, and shows them once they are held', async () => {
    const { view } = renderRecorder()
    await view.getByRole('button', { name: 'Ctrl + Alt + C' }).click()
    main.mockResolvedValue({ ...AT_FIRST, accelerator: { modifiers: ['ctrl', 'shift'], key: 'KeyK' } })
    await userEvent.keyboard('{Control>}{Shift>}{KeyK}{/Shift}{/Control}')

    await expect.element(view.getByRole('button', { name: 'Ctrl + Shift + K' })).toBeVisible()
    expect(main).toHaveBeenLastCalledWith({ accelerator: { modifiers: ['ctrl', 'shift'], key: 'KeyK' } })
  })

  it('keeps the old keys and says why when the new ones are refused', async () => {
    const { view, showError } = renderRecorder()
    await view.getByRole('button', { name: 'Ctrl + Alt + C' }).click()
    main.mockResolvedValue({ ...AT_FIRST, failure: 'conflict' })
    await userEvent.keyboard('{Control>}{Shift>}{KeyA}{/Shift}{/Control}')

    await vi.waitFor(() => expect(showError).toHaveBeenCalledWith(`${WORDS}.errors.conflict`))
    await expect.element(view.getByRole('button', { name: 'Ctrl + Alt + C' })).toBeVisible()
  })

  it('leaves the keys alone on Escape, and goes back to the default ones on reset', async () => {
    const { view } = renderRecorder()
    await view.getByRole('button', { name: 'Ctrl + Alt + C' }).click()
    await userEvent.keyboard('{Escape}')
    await expect.element(view.getByRole('button', { name: 'Ctrl + Alt + C' })).toBeVisible()
    expect(main).toHaveBeenCalledTimes(1)

    await view.getByRole('button', { name: `${WORDS}.actions.reset` }).click()
    expect(main).toHaveBeenLastCalledWith({ accelerator: null })
  })

  it('turns off, and hides the keys then', async () => {
    const { view } = renderRecorder()
    await expect.element(view.getByRole('button', { name: 'Ctrl + Alt + C' })).toBeVisible()
    main.mockResolvedValue({ ...AT_FIRST, enabled: false })
    await view.getByRole('switch').click()

    await expect.element(view.getByRole('button', { name: 'Ctrl + Alt + C' })).not.toBeInTheDocument()
    expect(main).toHaveBeenLastCalledWith({ enabled: false })
  })

  it('says so when another app holds the keys', async () => {
    main.mockResolvedValue({ ...AT_FIRST, taken: true })
    const { view } = renderRecorder()
    await expect.element(view.getByRole('alert')).toHaveTextContent(`${WORDS}.errors.conflict`)
  })
})
