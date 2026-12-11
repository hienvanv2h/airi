/**
 * English strings of lunari, under the `lunari.` prefix.
 *
 * They live here and not in `@proj-airi/i18n`, so upstream changes to its locale files never conflict with them.
 * `installLunari` merges them into the app's i18n at startup. A locale of the app without a lunari file falls back to English, as AIRI does for its own keys.
 */
export default {
  'settings': {
    title: 'Lunari Settings',
    description: 'Custom features of this AIRI build',
    modules: {
      title: 'Modules',
      description: 'Each module starts turned off. A module that is off runs nothing.',
      configure: 'Configure',
    },
    data: {
      'title': 'Data folder',
      'description': 'Lunari keeps its own files here, such as reaction sounds.',
      'open': 'Open folder',
      'open-error': 'Could not open the lunari data folder.',
    },
  },
  'desktop-pet': {
    'title': 'Desktop companion',
    'description': 'Grab the character by a hand, the body, the head or the hips, throw her, and watch her land on the taskbar.',
    'coming-soon': 'The options of this module arrive with its first phase. For now, only the switch is here.',
  },
}
