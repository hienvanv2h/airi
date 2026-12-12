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
