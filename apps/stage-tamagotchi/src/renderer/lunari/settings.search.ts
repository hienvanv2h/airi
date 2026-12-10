import type { SettingsSearchModule } from '@proj-airi/stage-ui/libs/settings-search'

/**
 * The lunari settings pages in the settings search.
 *
 * Search lists only routes that a module holds. Holding `/settings/lunari` also holds the module pages below it, so a
 * new lunari module needs no entry here unless its page lists runtime items.
 */
export default {
  routes: ['/settings/lunari'],
} satisfies SettingsSearchModule
