import type { App } from 'vue'

import { settingsSearch } from '@proj-airi/stage-ui/libs/settings-search'

import en from './locales/en'
import vi from './locales/vi'

import { i18n } from '../modules/i18n'

/**
 * Starts the renderer side of lunari, the custom features this fork keeps apart from upstream AIRI.
 *
 * Upstream code calls only this function, once per window, before the app mounts. Every window runs it, because the
 * settings window shows lunari pages too.
 */
export function installLunari(_app: App) {
  i18n.global.mergeLocaleMessage('en', { lunari: en })
  i18n.global.mergeLocaleMessage('vi', { lunari: vi })
  // Search lists only routes that a module holds, so the lunari pages need a module of their own.
  settingsSearch.provide('lunari', () => import('./settings.search'))
}
