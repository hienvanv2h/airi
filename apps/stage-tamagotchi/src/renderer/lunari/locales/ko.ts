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
    'scenarios': {
      'title': '시나리오 팩',
      'description': '캐릭터를 잡거나 던지거나 착지할 때 하는 말입니다. 편집은 자동 저장되며 사용 중인 팩은 바로 다시 불러옵니다.',
      'open': '시나리오 팩 편집',
      'editing': '팩',
      'use': '이 팩 사용',
      'in-use': '사용 중',
      'duplicate': '복제',
      'create': '새로 만들기',
      'copy-name': '{name} (사본)',
      'new-name': '새 팩',
      'name': '이름',
      'language': '대사 언어',
      'cooldown': '휴지 (ms)',
      'cooldown-help': '이 상황에서 말한 뒤 이 시간 동안은 여기서 조용히 있어, 계속 잡아도 매번 대사를 반복하지 않습니다. 표정은 그대로 바뀝니다. 0이면 매번 말합니다.',
      'line-placeholder': '캐릭터의 대사',
      'weight': '가중치: 가중치가 높은 대사가 더 자주 나옵니다',
      'preview': '캐릭터로 미리 보기',
      'delete-line': '대사 삭제',
      'add-line': '대사 추가',
      'no-lines': '대사 없음: 여기서는 캐릭터가 아무 말도 하지 않습니다.',
      'remove': { button: '삭제', confirm: '삭제', cancel: '취소' },
      'read-only': { title: '기본 팩은 읽기 전용입니다', description: '복제해서 나만의 팩을 만든 뒤 그 팩을 편집하세요.' },
      'save': { saved: '모두 저장됨.', pending: '곧 저장…', saving: '저장 중…', error: '저장하지 못했습니다: {error}' },
      'warning': { 'empty': '빈 대사는 저장되지 않습니다.', 'too-long': '300자를 넘습니다: 저장되지 않습니다.' },
      'triggers': {
        'grab-hand': { title: '손이나 몸을 잡힘', description: '팔, 손 또는 몸으로 들어 올려졌을 때.' },
        'grab-head': { title: '머리를 잡힘', description: '머리로 들어 올려졌을 때.' },
        'grab-hips-shy': { title: '허리를 잡힘 (부끄러움)', description: '허리로 들어 올려졌을 때. 처음 몇 번에 자주 나옵니다.' },
        'grab-hips-angry': { title: '허리를 잡힘 (짜증)', description: '또 허리로 들어 올려졌을 때. 횟수가 늘수록 잦아지고, 1분 동안 없으면 초기화됩니다.' },
        'grab-spam': { title: '너무 자주 잡힘', description: '20초 안에 다섯 번째로 잡힘: 정말로 화를 냅니다.' },
        'grab-spam-short': { title: '화난 상태에서 잡힘', description: '그 뒤 5초 안의 잡기마다. 짧은 대사가 좋습니다.' },
        'throw': { title: '던져짐', description: '포인터가 아직 빠르게 움직일 때 놓았을 때.' },
        'land-soft': { title: '던져진 뒤 가볍게 착지', description: '가볍게 던져져 착지했을 때. 대사가 끝날 때까지 잡을 수 없습니다.' },
        'land-hard': { title: '던져진 뒤 세게 착지', description: '세게 던져져 착지했을 때. 대사가 끝날 때까지 잡을 수 없습니다.' },
      },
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
