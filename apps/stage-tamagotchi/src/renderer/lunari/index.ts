import type { App } from 'vue'

import { settingsSearch } from '@proj-airi/stage-ui/libs/settings-search'

import en from './locales/en'
import es from './locales/es'
import fr from './locales/fr'
import ja from './locales/ja'
import ko from './locales/ko'
import ru from './locales/ru'
import th from './locales/th'
import vi from './locales/vi'
import zhHans from './locales/zh-Hans'
import zhHant from './locales/zh-Hant'

import { i18n } from '../modules/i18n'

/**
 * Starts the renderer side of lunari, the custom features this fork keeps apart from upstream AIRI.
 *
 * Upstream code calls only this function, once per window, before the app mounts. Every window runs it, because the
 * settings window shows lunari pages too.
 */
export function installLunari(_app: App) {
  // The same locales as `@proj-airi/i18n`. vue-i18n falls back to English for a locale missing here.
  const locales = { en, es, fr, ja, ko, ru, th, vi, 'zh-Hans': zhHans, 'zh-Hant': zhHant }
  for (const [locale, messages] of Object.entries(locales))
    i18n.global.mergeLocaleMessage(locale, { lunari: messages })
  // Search lists only routes that a module holds, so the lunari pages need a module of their own.
  settingsSearch.provide('lunari', () => import('./settings.search'))
}
