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
    'hint': '手、お腹、頭、腰をつかんでドラッグします。脚や髪をドラッグすると、これまでどおりカメラが回転します。',
    'gravity': {
      title: '離すと落ちる',
      description: 'タスクバーの上に落ちます。オフにすると、離した場所にとどまります。',
    },
    'throw-strength': {
      title: '投げる強さ',
      description: '動かしている途中で離したときに飛ぶ距離です。0 にすると投げません。',
    },
    'show-zones': {
      title: 'つかめる範囲を表示',
      description: 'つかめるボックスをモデルの上に描いて、位置を確認できます。',
    },
  },
} satisfies typeof en
