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
    'scenarios': {
      'title': 'Paquetes de guion',
      'description': 'Lo que dice el personaje al agarrarlo, lanzarlo o al aterrizar. Los cambios se guardan solos y el paquete en uso se recarga al momento.',
      'open': 'Editar paquetes de guion',
      'editing': 'Paquete',
      'use': 'Usar este paquete',
      'in-use': 'En uso',
      'duplicate': 'Duplicar',
      'create': 'Nuevo',
      'copy-name': '{name} (copia)',
      'new-name': 'Paquete nuevo',
      'name': 'Nombre',
      'language': 'Idioma de las frases',
      'cooldown': 'Pausa (ms)',
      'cooldown-help': 'Después de hablar en esta situación, el personaje calla aquí durante este tiempo, para que agarrarlo una y otra vez no repita una frase cada vez. La cara sigue cambiando. 0 habla siempre.',
      'line-placeholder': 'Lo que dice el personaje',
      'weight': 'Peso: una frase con más peso sale más a menudo',
      'preview': 'Probar en el personaje',
      'delete-line': 'Eliminar la frase',
      'add-line': 'Añadir una frase',
      'no-lines': 'Sin frases: el personaje no dice nada aquí.',
      'remove': { button: 'Eliminar', confirm: 'Eliminar', cancel: 'Cancelar' },
      'read-only': { title: 'El paquete integrado es de solo lectura', description: 'Duplícalo para tener un paquete propio y edita ese.' },
      'save': { saved: 'Todo guardado.', pending: 'Se guardará en breve…', saving: 'Guardando…', error: 'No se pudo guardar: {error}' },
      'warning': { 'empty': 'Una frase vacía no se guarda.', 'too-long': 'Más de 300 caracteres: no se guarda.' },
      'triggers': {
        'grab-hand': { title: 'Agarrado por una mano o el cuerpo', description: 'Levantado por un brazo, una mano o el cuerpo.' },
        'grab-head': { title: 'Agarrado por la cabeza', description: 'Levantado por la cabeza.' },
        'grab-hips-shy': { title: 'Agarrado por la cadera, con vergüenza', description: 'Levantado por la cadera. Lo más probable las primeras veces.' },
        'grab-hips-angry': { title: 'Agarrado por la cadera, molesto', description: 'Levantado otra vez por la cadera. Más probable cada vez, hasta pasar un minuto sin ello.' },
        'grab-spam': { title: 'Agarrado demasiadas veces', description: 'El quinto agarre en 20 segundos: el personaje se enfada de verdad.' },
        'grab-spam-short': { title: 'Agarrado estando enfadado', description: 'Cada agarre en los 5 segundos siguientes. Mejor una frase corta.' },
        'throw': { title: 'Lanzado', description: 'Soltado mientras el puntero aún se mueve rápido.' },
        'land-soft': { title: 'Aterriza suave tras un lanzamiento', description: 'Aterriza tras un lanzamiento suave. No se puede agarrar hasta que termine la frase.' },
        'land-hard': { title: 'Aterriza fuerte tras un lanzamiento', description: 'Aterriza tras un lanzamiento fuerte. No se puede agarrar hasta que termine la frase.' },
      },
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
