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
    'hint': '손, 배, 머리, 엉덩이를 잡고 끌어 보세요. 캐릭터를 클릭하면 몇 초 동안 컨트롤이 표시됩니다.',
    'gravity': {
      title: '놓으면 떨어지기',
      description: '작업 표시줄 위로 떨어집니다. 끄면 놓은 자리에 그대로 있습니다.',
    },
    'scale': {
      title: '배율',
      description: '모델의 실제 키에 대한 크기입니다. 100 %에서 키 1.6 m인 캐릭터는 300 px가 됩니다.',
    },
    'foot-sink': {
      title: '발 가라앉음',
      description: '서 있는 바닥 아래로 신발 밑창이 얼마나 가라앉는지입니다. 작업 표시줄이 밑창을 조금 가립니다. 배율에 따라 커집니다.',
    },
    'throw-strength': {
      title: '던지는 힘',
      description: '움직이는 도중에 놓았을 때 날아가는 거리입니다. 0이면 던지지 않습니다.',
    },
    'sway-strength': {
      title: '흔들림 세기',
      description: '잡고 있는 동안 얼마나 흔들리는지 정합니다. 0이면 흔들리지 않습니다.',
    },
    'speech-bubble': {
      title: '말풍선',
      description: '캐릭터가 하는 말을 머리 위 말풍선에 표시합니다.',
    },
    'reaction-volume': {
      title: '반응 음성 볼륨',
      description: '반응 대사 음성의 크기로, AI 음성과 별도입니다.',
    },
    'pack': {
      'title': '시나리오 팩',
      'description': '잡히거나 던져지거나 착지할 때 하는 말입니다.',
      'built-in': '기본 제공(텍스트만)',
      'missing': '없는 팩: {id}',
    },
    'line-language': {
      'title': '대사 언어',
      'description': '캐릭터 자신의 대사 언어로, 앱 언어와 별도로 정할 수 있습니다. AI 답변은 원래 언어를 유지합니다.',
      'app': '앱과 같게',
      'follows-pack': '사용 중인 시나리오 팩을 따릅니다.',
    },
    'bubble-ai-replies': {
      title: '말풍선에 AI 답변',
      description: 'AI의 답변도 한 문장씩 말풍선에 표시합니다.',
    },
    'reset': {
      title: '기본값으로 복원',
      description: '이 페이지의 모든 옵션을 처음 값으로 되돌립니다. 모듈 스위치는 그대로입니다.',
      button: '기본값으로 복원',
      confirm: '복원',
      cancel: '취소',
    },
    'show-zones': {
      title: '잡을 수 있는 영역 표시',
      description: '잡을 수 있는 상자를 모델 위에 그려 위치를 확인합니다.',
    },
  },
} satisfies typeof en
