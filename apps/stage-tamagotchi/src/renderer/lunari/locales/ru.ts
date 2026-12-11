import type en from './en'

/** Russian strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Настройки Lunari',
    description: 'Собственные функции этой сборки AIRI',
    modules: {
      title: 'Модули',
      description: 'Все модули по умолчанию выключены. Выключенный модуль ничего не запускает.',
      configure: 'Настроить',
    },
    data: {
      'title': 'Папка данных',
      'description': 'Lunari хранит здесь свои файлы, например звуки реакций.',
      'open': 'Открыть папку',
      'open-error': 'Не удалось открыть папку данных Lunari.',
    },
  },
  'desktop-pet': {
    'title': 'Компаньон на рабочем столе',
    'description': 'Хватайте персонажа за руку, живот, голову или бёдра, бросайте и смотрите, как она приземляется на панель задач.',
    'coming-soon': 'Настройки этого модуля появятся на его первом этапе. Пока здесь только переключатель.',
  },
} satisfies typeof en
