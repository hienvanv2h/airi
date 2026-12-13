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
    'scenarios': {
      'title': '剧本包',
      'description': '角色被抓住、被扔出或落地时说的话。编辑会自动保存，正在使用的剧本包会立即重新加载。',
      'open': '编辑剧本包',
      'editing': '剧本包',
      'use': '使用此剧本包',
      'in-use': '使用中',
      'duplicate': '复制',
      'create': '新建',
      'copy-name': '{name}（副本）',
      'new-name': '新剧本包',
      'name': '名称',
      'language': '台词语言',
      'cooldown': '间隔 (ms)',
      'cooldown-help': '角色在这个情况下说话后，会在这段时间内保持安静，这样反复抓取时不会每次都重复台词。表情仍会变化。0 表示每次都说。',
      'line-placeholder': '角色说的话',
      'weight': '权重：权重越高的台词越常出现',
      'preview': '在角色身上试听',
      'delete-line': '删除台词',
      'add-line': '添加台词',
      'no-lines': '没有台词：角色在这里不说话。',
      'remove': { button: '删除', confirm: '删除', cancel: '取消' },
      'read-only': { title: '内置剧本包为只读', description: '先复制成自己的剧本包，再编辑副本。' },
      'save': { saved: '已全部保存。', pending: '即将保存…', saving: '正在保存…', error: '无法保存：{error}' },
      'warning': { 'empty': '空台词不会保存。', 'too-long': '超过 300 个字符：不会保存。' },
      'triggers': {
        'grab-hand': { title: '抓住手或身体', description: '被抓着手臂、手或身体提起。' },
        'grab-head': { title: '抓住头', description: '被抓着头提起。' },
        'grab-hips-shy': { title: '抓住腰（害羞）', description: '被抓着腰提起。前几次最常见。' },
        'grab-hips-angry': { title: '抓住腰（不耐烦）', description: '又被抓着腰提起。次数越多越常见，一分钟没被抓腰后重置。' },
        'grab-spam': { title: '被抓太多次', description: '20 秒内第五次被抓：角色真的生气了。' },
        'grab-spam-short': { title: '生气时被抓', description: '之后 5 秒内的每次抓取。适合短台词。' },
        'throw': { title: '被扔出', description: '指针仍在快速移动时被松开。' },
        'land-soft': { title: '被扔后轻轻落地', description: '被轻轻扔出后落地。台词说完前无法抓取。' },
        'land-hard': { title: '被扔后重重落地', description: '被用力扔出后落地。台词说完前无法抓取。' },
      },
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
