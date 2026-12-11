import type en from './en'

/** Korean strings of lunari. `satisfies` keeps the keys in step with English. */
export default {
  'settings': {
    title: 'Lunari 설정',
    description: '이 AIRI 빌드의 사용자 지정 기능',
    modules: {
      title: '모듈',
      description: '모든 모듈은 처음에 꺼져 있습니다. 꺼진 모듈은 아무것도 실행하지 않습니다.',
      configure: '구성',
    },
    data: {
      'title': '데이터 폴더',
      'description': 'Lunari는 반응 사운드 같은 자체 파일을 여기에 보관합니다.',
      'open': '폴더 열기',
      'open-error': 'Lunari 데이터 폴더를 열 수 없습니다.',
    },
  },
  'desktop-pet': {
    'title': '데스크톱 컴패니언',
    'description': '캐릭터의 손, 배, 머리, 엉덩이를 잡아 끌거나 던지면 작업 표시줄에 착지합니다.',
    'coming-soon': '이 모듈의 옵션은 첫 번째 단계에서 추가됩니다. 지금은 스위치만 있습니다.',
  },
} satisfies typeof en
