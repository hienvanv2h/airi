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
    'hint': '抓住手、肚子、头或腰来拖动她。点击她可以显示控制栏几秒钟。',
    'gravity': {
      title: '松开后掉落',
      description: '她会落到任务栏上。关闭后，在哪里松开她就停在哪里。',
    },
    'scale': {
      title: '缩放',
      description: '相对于模型真实身高的大小。100 % 时，身高 1.6 米的角色高 300 px。',
    },
    'foot-sink': {
      title: '脚部下沉',
      description: '鞋底沉到所站地面以下多少，让任务栏遮住一点鞋底。随缩放变化。',
    },
    'throw-strength': {
      title: '投掷力度',
      description: '挥动途中松开时她飞出的距离。0 表示不投掷。',
    },
    'sway-strength': {
      title: '摇摆强度',
      description: '被拎起时摇摆的幅度。0 表示不摇摆。',
    },
    'speech-bubble': {
      title: '对话气泡',
      description: '在头顶的气泡中显示她说的话。',
    },
    'reaction-volume': {
      title: '反应语音音量',
      description: '她反应台词语音的音量，与 AI 语音分开。',
    },
    'pack': {
      'title': '剧本包',
      'description': '她被抓起、被扔出或落地时说的话。',
      'built-in': '内置(仅文字)',
      'missing': '缺失的剧本包: {id}',
    },
    'line-language': {
      'title': '台词语言',
      'description': '她自己台词的语言，与应用语言分开设置。AI 回复保持原有语言。',
      'app': '跟随应用',
      'follows-pack': '由当前使用的剧本包决定。',
    },
    'bubble-ai-replies': {
      title: '气泡显示 AI 回复',
      description: '气泡也会逐句显示 AI 的回复。',
    },
    'reset': {
      title: '恢复默认设置',
      description: '将本页所有选项恢复为初始值。模块开关保持不变。',
      button: '恢复默认',
      confirm: '恢复',
      cancel: '取消',
    },
    'show-zones': {
      title: '显示可抓取区域',
      description: '在模型上画出可以抓取的方框，方便检查位置。',
    },
  },
} satisfies typeof en
