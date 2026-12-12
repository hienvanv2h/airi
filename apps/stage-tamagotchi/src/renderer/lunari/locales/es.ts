import type en from './en'

/** Spanish strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Ajustes de Lunari',
    description: 'Funciones personalizadas de esta versión de AIRI',
    modules: {
      title: 'Módulos',
      description: 'Cada módulo empieza desactivado. Un módulo desactivado no ejecuta nada.',
      configure: 'Configurar',
    },
    data: {
      'title': 'Carpeta de datos',
      'description': 'Lunari guarda aquí sus propios archivos, como los sonidos de reacción.',
      'open': 'Abrir carpeta',
      'open-error': 'No se pudo abrir la carpeta de datos de Lunari.',
    },
  },
  'desktop-pet': {
    'title': 'Compañera de escritorio',
    'description': 'Agarra al personaje por una mano, el vientre, la cabeza o la cadera, lánzalo y míralo aterrizar en la barra de tareas.',
    'hint': 'Arrástrala por una mano, el vientre, la cabeza o la cadera. Haz clic en ella para mostrar los controles unos segundos.',
    'gravity': {
      title: 'Caer al soltarla',
      description: 'Cae sobre la barra de tareas. Desactivado: se queda donde la sueltes.',
    },
    'scale': {
      title: 'Escala',
      description: 'Su tamaño según la altura real del modelo. Al 100 %, un personaje de 1,6 m mide 300 px.',
    },
    'foot-sink': {
      title: 'Hundimiento de los pies',
      description: 'Cuánto se hunden sus suelas bajo el suelo donde está, para que la barra de tareas las tape un poco. Crece con la escala.',
    },
    'throw-strength': {
      title: 'Fuerza de lanzamiento',
      description: 'Qué tan lejos vuela si la sueltas en pleno movimiento. 0 nunca la lanza.',
    },
    'sway-strength': {
      title: 'Fuerza del balanceo',
      description: 'Cuánto se balancea mientras la sostienes. 0 la mantiene quieta.',
    },
    'speech-bubble': {
      title: 'Bocadillo de diálogo',
      description: 'Muestra lo que dice en un bocadillo sobre su cabeza.',
    },
    'reaction-volume': {
      title: 'Volumen de la voz de reacción',
      description: 'El volumen de las voces de sus frases de reacción, aparte de la voz de la IA.',
    },
    'pack': {
      'title': 'Paquete de escenario',
      'description': 'Lo que dice cuando la agarran, la lanzan o aterriza.',
      'built-in': 'Integrado (solo texto)',
      'missing': 'Paquete ausente: {id}',
    },
    'line-language': {
      'title': 'Idioma de las frases',
      'description': 'El idioma de sus propias frases, aparte del idioma de la aplicación. Las respuestas de la IA mantienen su idioma.',
      'app': 'Igual que la aplicación',
      'follows-pack': 'Lo fija el paquete de escenario en uso.',
    },
    'bubble-ai-replies': {
      title: 'Respuestas de la IA en el bocadillo',
      description: 'El bocadillo también muestra las respuestas de la IA, frase a frase.',
    },
    'reset': {
      title: 'Restablecer valores',
      description: 'Devuelve todas las opciones de esta página a sus valores iniciales. El interruptor del módulo no cambia.',
      button: 'Restablecer',
      confirm: 'Restablecer',
      cancel: 'Cancelar',
    },
    'show-zones': {
      title: 'Mostrar zonas de agarre',
      description: 'Dibuja las cajas por las que puedes agarrarla, para compararlas con el modelo.',
    },
  },
} satisfies typeof en
