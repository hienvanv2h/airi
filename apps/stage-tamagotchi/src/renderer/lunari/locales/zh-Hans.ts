import type en from './en'

/** Simplified Chinese strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Lunari 设置',
    description: '此 AIRI 版本的自定义功能',
    modules: {
      title: '模块',
      description: '每个模块默认关闭。关闭的模块不会运行任何内容。',
      configure: '配置',
    },
    data: {
      'title': '数据文件夹',
      'description': 'Lunari 在这里存放自己的文件，例如反应音效。',
      'open': '打开文件夹',
      'open-error': '无法打开 Lunari 数据文件夹。',
    },
  },
  'desktop-pet': {
    'title': '桌面伙伴',
    'description': '抓住角色的手、肚子、头或腰来拖动、扔出去，看她落在任务栏上。',
    'coming-soon': '此模块的选项会在它的第一阶段加入。目前只有开关。',
  },
} satisfies typeof en
