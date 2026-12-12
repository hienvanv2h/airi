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
    'hint': 'Faites-la glisser par une main, le ventre, la tête ou les hanches. Cliquez sur elle pour afficher les commandes quelques secondes.',
    'gravity': {
      title: 'Tomber une fois lâchée',
      description: 'Elle tombe sur la barre des tâches. Désactivé : elle reste là où vous la lâchez.',
    },
    'scale': {
      title: 'Échelle',
      description: 'Sa taille selon la hauteur réelle du modèle. À 100 %, un personnage de 1,6 m mesure 300 px.',
    },
    'foot-sink': {
      title: 'Enfoncement des pieds',
      description: 'De combien ses semelles s’enfoncent sous le sol où elle se tient, pour que la barre des tâches en cache un peu. Suit l’échelle.',
    },
    'throw-strength': {
      title: 'Force du lancer',
      description: 'Jusqu’où elle s’envole si vous la lâchez en plein mouvement. 0 ne la lance jamais.',
    },
    'sway-strength': {
      title: 'Force du balancement',
      description: 'À quel point elle se balance quand vous la tenez. 0 la garde immobile.',
    },
    'speech-bubble': {
      title: 'Bulle de dialogue',
      description: 'Affiche ce qu’elle dit dans une bulle au-dessus de sa tête.',
    },
    'reaction-volume': {
      title: 'Volume de la voix de réaction',
      description: 'Le volume des voix de ses répliques de réaction, à part de la voix de l’IA.',
    },
    'pack': {
      'title': 'Pack de scénario',
      'description': 'Ce qu’elle dit quand on la saisit, la lance ou quand elle atterrit.',
      'built-in': 'Intégré (texte seul)',
      'missing': 'Pack introuvable : {id}',
    },
    'line-language': {
      'title': 'Langue des répliques',
      'description': 'La langue de ses propres répliques, indépendante de celle de l’application. Les réponses de l’IA gardent leur langue.',
      'app': 'Comme l’application',
      'follows-pack': 'Fixée par le pack de scénario utilisé.',
    },
    'bubble-ai-replies': {
      title: 'Réponses de l’IA dans la bulle',
      description: 'La bulle affiche aussi les réponses de l’IA, phrase par phrase.',
    },
    'reset': {
      title: 'Rétablir les valeurs par défaut',
      description: 'Remet toutes les options de cette page à leur valeur initiale. L’interrupteur du module ne change pas.',
      button: 'Rétablir',
      confirm: 'Rétablir',
      cancel: 'Annuler',
    },
    'show-zones': {
      title: 'Afficher les zones de prise',
      description: 'Dessine les boîtes par lesquelles vous pouvez l’attraper, pour les comparer au modèle.',
    },
  },
} satisfies typeof en
