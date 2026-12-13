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
    'scenarios': {
      'title': 'Scenario packs',
      'description': 'What the character says when grabbed, thrown or landing. Edits save themselves, and the pack in use reloads at once.',
      'open': 'Edit scenario packs',
      'editing': 'Pack',
      'use': 'Use this pack',
      'in-use': 'In use',
      'duplicate': 'Duplicate',
      'create': 'New',
      'copy-name': '{name} (copy)',
      'new-name': 'New pack',
      'name': 'Name',
      'language': 'Language of the lines',
      'cooldown': 'Quiet for (ms)',
      'cooldown-help': 'After the character speaks in this situation, it keeps quiet here for this long, so grabbing again and again does not repeat a line every time. The face still changes. 0 speaks every time.',
      'line-placeholder': 'What the character says',
      'weight': 'Weight: a line with more weight comes up more often',
      'preview': 'Play on the character',
      'delete-line': 'Delete the line',
      'add-line': 'Add a line',
      'no-lines': 'No lines: the character says nothing here.',
      'remove': { button: 'Delete', confirm: 'Delete', cancel: 'Cancel' },
      'read-only': { title: 'The built-in pack is read-only', description: 'Duplicate it to make a pack of your own, then edit that.' },
      'save': { saved: 'All edits saved.', pending: 'Saving soon…', saving: 'Saving…', error: 'Could not save: {error}' },
      'warning': { 'empty': 'An empty line is not saved.', 'too-long': 'Longer than 300 characters: not saved.' },
      'line-face': {
        title: 'Face while saying it',
        none: 'As the situation',
      },
      'voice': {
        'title': 'Voice',
        'none': 'None',
        'choose': 'Choose a file',
        'tts': 'Make with TTS ({voice})',
        'tts-none': 'No TTS voice',
        'remove': 'Remove the voice',
        'missing': 'cannot be read',
        'error': {
          'too-large': 'The file is larger than 5 MB.',
          'too-long': 'The voice is longer than 15 seconds.',
          'unknown-format': 'Not a sound this editor reads: use WAV, OGG or MP3.',
          'write-failed': 'Could not write the voice into the pack.',
          'tts-failed': 'TTS failed: {error}',
          'tts-unreachable': 'No answer from the TTS server {url}. Is it running?',
        },
      },
      'look': {
        'title': 'Face',
        'inherited': 'from the built-in pack',
        'startle': 'Startled, at the grab',
        'held': 'While held or flying',
        'after': 'Once standing again',
        'none': 'No face of its own',
        'any-variant': 'No variant chosen: any of them',
        'motion': 'with the model\'s own motion',
        'unknown': 'Turn on the desktop companion to pick from the faces of the model in use.',
        'preview': 'Play the face',
        'warning': { 'no-emotion': 'The model in use has no such emotion: this moment shows no face.', 'no-variant': 'The model in use has none of these variants: any variant shows.' },
      },
      'triggers': {
        'grab-hand': { title: 'Grabbed by a hand or the body', description: 'Picked up by an arm, a hand or the body.' },
        'grab-head': { title: 'Grabbed by the head', description: 'Picked up by the head.' },
        'grab-hips-shy': { title: 'Grabbed by the hips, shy', description: 'Picked up by the hips. Most likely the first times.' },
        'grab-hips-angry': { title: 'Grabbed by the hips, annoyed', description: 'Picked up by the hips again. Likelier each time, until a minute passes without it.' },
        'grab-spam': { title: 'Grabbed too often', description: 'The fifth grab within 20 seconds: the character gets angry for real.' },
        'grab-spam-short': { title: 'Grabbed while angry', description: 'Each grab in the 5 seconds after that. Best kept short.' },
        'throw': { title: 'Thrown', description: 'Let go while the pointer still moves fast.' },
        'land-soft': { title: 'Lands after a throw, softly', description: 'Lands after a gentle throw. No grab until the line is said.' },
        'land-hard': { title: 'Lands after a throw, hard', description: 'Lands after a strong throw. No grab until the line is said.' },
      },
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
