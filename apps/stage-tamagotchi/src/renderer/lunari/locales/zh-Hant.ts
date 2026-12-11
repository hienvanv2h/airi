import type en from './en'

/** Traditional Chinese strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Lunari 設定',
    description: '此 AIRI 版本的自訂功能',
    modules: {
      title: '模組',
      description: '每個模組預設關閉。關閉的模組不會執行任何內容。',
      configure: '設定',
    },
    data: {
      'title': 'Lunari 資料夾',
      'description': 'Lunari 會把自己的檔案（例如反應音效）存放在這裡。',
      'open': '開啟資料夾',
      'open-error': '無法開啟 Lunari 資料夾。',
    },
  },
  'desktop-pet': {
    'title': '桌面夥伴',
    'description': '抓住角色的手、肚子、頭或腰來拖動、丟出去，看她落在工作列上。',
    'coming-soon': '此模組的選項會在它的第一階段加入。目前只有開關。',
  },
} satisfies typeof en
