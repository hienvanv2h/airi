import type en from './en'

/** Japanese strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Lunari 設定',
    description: 'この AIRI ビルド独自のカスタム機能',
    modules: {
      title: 'モジュール',
      description: '各モジュールは最初はオフです。オフのモジュールは何も実行しません。',
      configure: '設定する',
    },
    data: {
      'title': 'データフォルダ',
      'description': 'Lunari は反応音などの独自のファイルをここに保存します。',
      'open': 'フォルダを開く',
      'open-error': 'Lunari のデータフォルダを開けませんでした。',
    },
  },
  'desktop-pet': {
    'title': 'デスクトップコンパニオン',
    'description': 'キャラクターの手、お腹、頭、腰をつかんで引っ張ったり投げたりすると、タスクバーに着地します。',
    'hint': '手、お腹、頭、腰をつかんでドラッグします。クリックすると、数秒間コントロールが表示されます。',
    'gravity': {
      title: '離すと落ちる',
      description: 'タスクバーの上に落ちます。オフにすると、離した場所にとどまります。',
    },
    'scale': {
      title: 'スケール',
      description: 'モデルの実際の身長に対する大きさです。100 % では、身長 1.6 m のキャラクターが 300 px になります。',
    },
    'foot-sink': {
      title: '足の沈み込み',
      description: '立っている床より靴底をどれだけ沈めるか。タスクバーが靴底を少し隠します。スケールに合わせて大きくなります。',
    },
    'throw-strength': {
      title: '投げる強さ',
      description: '動かしている途中で離したときに飛ぶ距離です。0 にすると投げません。',
    },
    'sway-strength': {
      title: '揺れの強さ',
      description: 'つかんでいる間にどれだけ揺れるか。0 で揺れません。',
    },
    'speech-bubble': {
      title: '吹き出し',
      description: 'キャラクターのセリフを頭の上の吹き出しに表示します。',
    },
    'reaction-volume': {
      title: 'リアクション音声の音量',
      description: 'リアクションのセリフ音声の音量です。AIの音声とは別です。',
    },
    'scenarios': {
      'title': 'シナリオパック',
      'description': 'つかまれたとき、投げられたとき、着地したときにキャラクターが話す内容です。編集は自動で保存され、使用中のパックはすぐに再読み込みされます。',
      'open': 'シナリオパックを編集',
      'editing': 'パック',
      'use': 'このパックを使う',
      'in-use': '使用中',
      'duplicate': '複製',
      'create': '新規',
      'copy-name': '{name}（コピー）',
      'new-name': '新しいパック',
      'name': '名前',
      'language': 'セリフの言語',
      'cooldown': '休止 (ms)',
      'cooldown-help': 'この状況で話したあと、この時間はここで黙ります。何度もつかんでも毎回セリフが繰り返されません。表情は変わります。0 なら毎回話します。',
      'line-placeholder': 'キャラクターのセリフ',
      'weight': '重み：重いセリフほど選ばれやすくなります',
      'preview': 'キャラクターで試す',
      'delete-line': 'セリフを削除',
      'add-line': 'セリフを追加',
      'no-lines': 'セリフなし：ここではキャラクターは何も話しません。',
      'remove': { button: '削除', confirm: '削除', cancel: 'キャンセル' },
      'read-only': { title: '組み込みパックは読み取り専用です', description: '複製して自分のパックを作り、そちらを編集してください。' },
      'save': { saved: 'すべて保存済み。', pending: 'まもなく保存…', saving: '保存中…', error: '保存できませんでした：{error}' },
      'warning': { 'empty': '空のセリフは保存されません。', 'too-long': '300文字を超えています：保存されません。' },
      'triggers': {
        'grab-hand': { title: '手か体をつかまれた', description: '腕、手、または体で持ち上げられたとき。' },
        'grab-head': { title: '頭をつかまれた', description: '頭で持ち上げられたとき。' },
        'grab-hips-shy': { title: '腰をつかまれた（照れ）', description: '腰で持ち上げられたとき。最初の数回に出やすい。' },
        'grab-hips-angry': { title: '腰をつかまれた（不機嫌）', description: 'また腰で持ち上げられたとき。回を重ねるほど出やすく、1分つかまれなければ元に戻ります。' },
        'grab-spam': { title: 'つかまれすぎ', description: '20秒以内に5回目のつかみ：本気で怒ります。' },
        'grab-spam-short': { title: '怒っているときにつかまれた', description: 'その後5秒以内のつかみごと。短いセリフ向き。' },
        'throw': { title: '投げられた', description: 'ポインターが速く動いているうちに離されたとき。' },
        'land-soft': { title: '投げられて軽く着地', description: '軽く投げられて着地したとき。セリフが終わるまでつかめません。' },
        'land-hard': { title: '投げられて強く着地', description: '強く投げられて着地したとき。セリフが終わるまでつかめません。' },
      },
    },
    'pack': {
      'title': 'シナリオパック',
      'description': 'つかまれた時、投げられた時、着地した時のセリフ。',
      'built-in': '内蔵(テキストのみ)',
      'missing': '見つからないパック: {id}',
    },
    'line-language': {
      'title': 'セリフの言語',
      'description': 'キャラクター自身のセリフの言語です。アプリの言語とは別に設定できます。AIの返答は元の言語のままです。',
      'app': 'アプリと同じ',
      'follows-pack': '使用中のシナリオパックで決まります。',
    },
    'bubble-ai-replies': {
      title: '吹き出しにAIの返答',
      description: 'AIの返答も一文ずつ吹き出しに表示します。',
    },
    'reset': {
      title: '既定値に戻す',
      description: 'このページの設定をすべて初期値に戻します。モジュールのオン/オフはそのままです。',
      button: '既定値に戻す',
      confirm: '戻す',
      cancel: 'キャンセル',
    },
    'show-zones': {
      title: 'つかめる範囲を表示',
      description: 'つかめるボックスをモデルの上に描いて、位置を確認できます。',
    },
  },
} satisfies typeof en
