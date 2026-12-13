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
    'scenarios': {
      'title': '劇本包',
      'description': '角色被抓住、被丟出或落地時說的話。編輯會自動儲存，正在使用的劇本包會立即重新載入。',
      'open': '編輯劇本包',
      'editing': '劇本包',
      'use': '使用此劇本包',
      'in-use': '使用中',
      'duplicate': '複製',
      'create': '新增',
      'copy-name': '{name}（副本）',
      'new-name': '新劇本包',
      'name': '名稱',
      'language': '台詞語言',
      'cooldown': '間隔 (ms)',
      'cooldown-help': '角色在這個情況下說話後，會在這段時間內保持安靜，這樣反覆抓取時不會每次都重複台詞。表情仍會變化。0 表示每次都說。',
      'line-placeholder': '角色說的話',
      'weight': '權重：權重越高的台詞越常出現',
      'preview': '在角色身上試聽',
      'delete-line': '刪除台詞',
      'add-line': '新增台詞',
      'no-lines': '沒有台詞：角色在這裡不說話。',
      'remove': { button: '刪除', confirm: '刪除', cancel: '取消' },
      'read-only': { title: '內建劇本包為唯讀', description: '先複製成自己的劇本包，再編輯副本。' },
      'save': { saved: '已全部儲存。', pending: '即將儲存…', saving: '正在儲存…', error: '無法儲存：{error}' },
      'warning': { 'empty': '空台詞不會儲存。', 'too-long': '超過 300 個字元：不會儲存。' },
      'triggers': {
        'grab-hand': { title: '抓住手或身體', description: '被抓著手臂、手或身體提起。' },
        'grab-head': { title: '抓住頭', description: '被抓著頭提起。' },
        'grab-hips-shy': { title: '抓住腰（害羞）', description: '被抓著腰提起。前幾次最常見。' },
        'grab-hips-angry': { title: '抓住腰（不耐煩）', description: '又被抓著腰提起。次數越多越常見，一分鐘沒被抓腰後重置。' },
        'grab-spam': { title: '被抓太多次', description: '20 秒內第五次被抓：角色真的生氣了。' },
        'grab-spam-short': { title: '生氣時被抓', description: '之後 5 秒內的每次抓取。適合短台詞。' },
        'throw': { title: '被丟出', description: '指標仍在快速移動時被放開。' },
        'land-soft': { title: '被丟後輕輕落地', description: '被輕輕丟出後落地。台詞說完前無法抓取。' },
        'land-hard': { title: '被丟後重重落地', description: '被用力丟出後落地。台詞說完前無法抓取。' },
      },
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
