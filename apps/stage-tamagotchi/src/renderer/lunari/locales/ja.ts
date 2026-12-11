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
    'coming-soon': 'このモジュールのオプションは最初のフェーズで追加されます。今はスイッチだけです。',
  },
} satisfies typeof en
