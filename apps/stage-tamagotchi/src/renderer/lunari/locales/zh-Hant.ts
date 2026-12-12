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
    'hint': '抓住手、肚子、頭或腰來拖動她。點擊她可以顯示控制列幾秒鐘。',
    'gravity': {
      title: '放開後掉落',
      description: '她會落到工作列上。關閉後，在哪裡放開她就停在哪裡。',
    },
    'scale': {
      title: '縮放',
      description: '相對於模型真實身高的大小。100 % 時，身高 1.6 公尺的角色高 300 px。',
    },
    'foot-sink': {
      title: '腳部下沉',
      description: '鞋底沉到所站地面以下多少，讓工作列遮住一點鞋底。隨縮放變化。',
    },
    'throw-strength': {
      title: '投擲力道',
      description: '揮動途中放開時她飛出的距離。0 表示不投擲。',
    },
    'sway-strength': {
      title: '搖擺強度',
      description: '被拎起時搖擺的幅度。0 表示不搖擺。',
    },
    'speech-bubble': {
      title: '對話氣泡',
      description: '在頭頂的氣泡中顯示她說的話。',
    },
    'reaction-volume': {
      title: '反應語音音量',
      description: '她反應台詞語音的音量，與 AI 語音分開。',
    },
    'pack': {
      'title': '劇本包',
      'description': '她被抓起、被丟出或落地時說的話。',
      'built-in': '內建(僅文字)',
      'missing': '遺失的劇本包: {id}',
    },
    'line-language': {
      'title': '台詞語言',
      'description': '她自己台詞的語言，與應用程式語言分開設定。AI 回覆保持原有語言。',
      'app': '跟隨應用程式',
      'follows-pack': '由目前使用的劇本包決定。',
    },
    'bubble-ai-replies': {
      title: '氣泡顯示 AI 回覆',
      description: '氣泡也會逐句顯示 AI 的回覆。',
    },
    'reset': {
      title: '恢復預設設定',
      description: '將本頁所有選項恢復為初始值。模組開關保持不變。',
      button: '恢復預設',
      confirm: '恢復',
      cancel: '取消',
    },
    'show-zones': {
      title: '顯示可抓取區域',
      description: '在模型上畫出可以抓取的方框，方便檢查位置。',
    },
  },
} satisfies typeof en
