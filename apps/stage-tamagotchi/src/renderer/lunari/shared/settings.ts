import type { RemovableRef } from '@vueuse/core'

import { useLocalStorage } from '@vueuse/core'

/** The lunari modules, by the id that names their folders, branch, routes and settings. */
export type LunariModuleId = 'desktop-pet'

/**
 * Builds the storage key of one lunari setting.
 *
 * Before:
 * - `'desktop-pet'`, `'enabled'`
 *
 * After:
 * - `'settings/lunari/desktop-pet/enabled'`
 */
export function lunariSettingKey(moduleId: LunariModuleId, key: string): string {
  return `settings/lunari/${moduleId}/${key}`
}

/**
 * Whether a lunari module is on. Every module starts off.
 *
 * The value lives in local storage, which all windows of the app share. A change in the settings window reaches the
 * stage window through the `storage` event.
 */
export function useLunariModuleEnabled(moduleId: LunariModuleId): RemovableRef<boolean> {
  return useLocalStorage(lunariSettingKey(moduleId, 'enabled'), false)
}
