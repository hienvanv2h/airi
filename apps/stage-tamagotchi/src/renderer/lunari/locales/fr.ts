import type en from './en'

/** French strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Paramètres Lunari',
    description: 'Fonctionnalités personnalisées de cette version d’AIRI',
    modules: {
      title: 'Modules',
      description: 'Chaque module est désactivé au départ. Un module désactivé n’exécute rien.',
      configure: 'Configurer',
    },
    data: {
      'title': 'Dossier de données',
      'description': 'Lunari conserve ici ses propres fichiers, comme les sons de réaction.',
      'open': 'Ouvrir le dossier',
      'open-error': 'Impossible d’ouvrir le dossier de données de Lunari.',
    },
  },
  'desktop-pet': {
    'title': 'Compagnon de bureau',
    'description': 'Attrapez le personnage par une main, le ventre, la tête ou les hanches, lancez-le et regardez-le atterrir sur la barre des tâches.',
    'coming-soon': 'Les options de ce module arriveront avec sa première phase. Pour l’instant, seul l’interrupteur est là.',
  },
} satisfies typeof en
