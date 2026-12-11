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
    'hint': 'Arrástrala por una mano, el vientre, la cabeza o la cadera. Arrastrar sus piernas o su pelo sigue girando la cámara.',
    'gravity': {
      title: 'Caer al soltarla',
      description: 'Cae sobre la barra de tareas. Desactivado: se queda donde la sueltes.',
    },
    'throw-strength': {
      title: 'Fuerza de lanzamiento',
      description: 'Qué tan lejos vuela si la sueltas en pleno movimiento. 0 nunca la lanza.',
    },
    'show-zones': {
      title: 'Mostrar zonas de agarre',
      description: 'Dibuja las cajas por las que puedes agarrarla, para compararlas con el modelo.',
    },
  },
} satisfies typeof en
