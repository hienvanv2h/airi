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
    'hint': 'Drag her by a hand, the body, the head or the hips. Click her to show the controls for a few seconds.',
    'gravity': {
      title: 'Fall when released',
      description: 'She drops onto the taskbar. Off: she stays where you let her go.',
    },
    'scale': {
      title: 'Scale',
      description: 'Her size against the real height of the model. At 100 %, a 1.6 m character stands 300 px tall.',
    },
    'foot-sink': {
      title: 'Foot sink',
      description: 'How far her soles sink below the floor she stands on, so the taskbar covers a little of them. It grows with the scale.',
    },
    'throw-strength': {
      title: 'Throw strength',
      description: 'How far she flies when you let go mid-swing. 0 never throws.',
    },
    'sway-strength': {
      title: 'Sway strength',
      description: 'How much she swings while you hold her. 0 keeps her still.',
    },
    'speech-bubble': {
      title: 'Speech bubble',
      description: 'Shows what she says in a bubble over her head.',
    },
    'reaction-volume': {
      title: 'Reaction voice volume',
      description: 'How loud the voices of her reaction lines play, apart from the voice of the AI.',
    },
    'pack': {
      'title': 'Scenario pack',
      'description': 'What she says when she is grabbed, thrown or lands.',
      'built-in': 'Built-in (text only)',
      'missing': 'Missing pack: {id}',
    },
    'line-language': {
      'title': 'Line language',
      'description': 'The language of her own lines, apart from the language of the app. AI replies keep their own language.',
      'app': 'Same as the app',
      'follows-pack': 'Set by the scenario pack in use.',
    },
    'bubble-ai-replies': {
      title: 'AI replies in the bubble',
      description: 'The bubble also shows the replies of the AI, one sentence at a time.',
    },
    'reset': {
      title: 'Restore defaults',
      description: 'Puts every option on this page back as it first was. The switch of the module stays as it is.',
      button: 'Restore defaults',
      confirm: 'Restore',
      cancel: 'Cancel',
    },
    'show-zones': {
      title: 'Show grab zones',
      description: 'Draws the boxes you can grab her by, to check them against the model.',
    },
  },
}
