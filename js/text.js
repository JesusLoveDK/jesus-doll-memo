// 스크립트가 만드는 글귀. 처음부터 화면에 있는 글귀(탭 이름, 버튼 이름, 입력 칸의 안내)는 index.html에 있다.

export const WEEKDAYS = Object.freeze(['일', '월', '화', '수', '목', '금', '토']);

export const TEXT = Object.freeze({
  undo: '되돌리기',

  date: {
    day: (month, day, weekday) => `${month}월 ${day}일 ${weekday}요일`,
    month: (year, month) => `${year}년 ${month}월`,
  },

  todo: {
    count: (done, total, hold) => `완료 ${done} / ${total}` + (hold ? ` (보류 ${hold})` : ''),
    emptyToday: '오늘의 할 일을 적어보세요',
    emptyOther: '이 날의 할 일을 적어보세요',
    overdue: (n) => `지난 할 일 ${n}개 살펴보기`,        // 지난 할 일 알림을 여는 버튼
    carry: (n) => `지난 할 일 ${n}개 오늘로 가져오기`,   // 알림 기능을 껐을 때의 버튼
    carried: (n) => `지난 할 일 ${n}개를 오늘로 가져왔어요`,
    deleted: '할 일을 지웠어요',
    full: (n) => `하루에 ${n}개까지 적을 수 있어요`,   // 가득 찬 날에 더 적거나 옮기려 할 때
    hold: '보류',
    checkLabel: (text) => `${text} 완료 표시`,
    editLabel: (text) => `${text} 고치기`,
    deleteLabel: (text) => `${text} 지우기`,
    unholdLabel: (text) => `${text} 보류 풀기`,
    editField: '할 일 고치기',
  },

  cal: {
    today: '오늘',
    labelToday: ', 오늘',
    labelCount: (n) => `, 할 일 ${n}개`,
    none: '등록된 할 일이 없어요',
    left: (n, first) => `남은 할 일 ${n}개: ${first}`,
    held: (n) => `보류한 할 일 ${n}개가 있어요`,
    allDone: (n) => `할 일 ${n}개를 모두 마쳤어요`,
    substitute: '대체공휴일',  // 공휴일이 주말이나 다른 공휴일과 겹쳐 대신 쉬는 날
    labelOff: ', 쉬는 날',     // 화면 읽기 프로그램이 달력 칸을 읽을 때 붙인다
  },

  memo: {
    saving: '저장 중…',
    saved: '자동 저장됨',
    failed: '이 기기에 저장하지 못했어요',
  },

  remind: {
    title: (n) => `지난 할 일 ${n}개`,
    today: '오늘로',
    hold: '보류',
    doneLabel: (text) => `${text} 완료로 표시`,
    todayLabel: (text) => `${text} 오늘로 가져오기`,
    holdLabel: (text) => `${text} 보류`,
    markedDone: '완료로 표시했어요',
    movedToday: '오늘로 가져왔어요',
    held: '보류해 두었어요',
    none: '지난 할 일이 없어요',   // 설정 창의 '지난 할 일 보기'를 눌렀는데 남은 것이 없을 때
  },

  settings: {
    title: '설정',
    theme: '테마',
    remind: '지난 할 일',
    remindHint: '못 한 일을 다음 날 처음 열 때 한 장에 모아 보여 줘요.',
    remindAuto: '열 때 스스로 보여 주기',
    remindOn: '켜 두기',
    remindOff: '꺼 두기',
    remindOpen: '지난 할 일 보기',
    save: '저장',
    backupSave: '백업 저장',
    backupLoad: '백업 불러오기',
    backupFile: '백업 파일 고르기',
    backupNote: '불러오면 지금 내용과 합쳐져요.',
    safariPhone: '사파리는 일주일 넘게 열지 않은 사이트의 내용을 지울 수 있어요. 홈 화면에 추가해 두면 지워지지 않아요.',
    safariDesktop: '사파리는 일주일 넘게 열지 않은 사이트의 내용을 지울 수 있어요. 가끔 백업을 저장해 두세요.',
    install: '앱으로 설치',
    installPhone: '홈 화면에서 앱처럼 열 수 있어요.',
    installDesktop: '주소창 없는 작은 창으로 열 수 있어요.',
    installPhoneButton: '홈 화면에 추가',
    installDesktopButton: '이 컴퓨터에 설치',
    iosTitle: '홈 화면에 추가',
    iosHow: "공유 버튼을 누르고 '홈 화면에 추가'를 고르면 앱처럼 열 수 있어요.",
    iosNote: '홈 화면 앱은 사파리와 따로 저장해요. 쓰던 내용은 백업 저장과 불러오기로 옮겨요.',
    shortcuts: '단축키',
    shortcutList: [  // [누르는 키들, 하는 일]. 동작은 js/keys.js에 있다
      [['Enter'], '할 일 추가'],
      [['←', '→'], '하루 앞뒤로'],
      [['1', '2', '3'], '탭 바꾸기'],
      [['T'], '오늘로'],
      [['N'], '할 일 입력 칸으로'],
      [['Alt', '↑', '↓'], '고른 할 일의 순서 바꾸기'],
    ],
  },

  sync: {  // 설정 창의 '저장' 안내. 키는 js/config.js의 SYNC_MODE 값이다
    synced: 'Claude 계정에 저장돼요. 다른 기기에서 열어도 같은 내용이 보여요.',
    stalled: '계정 저장소에 닿지 못하고 있어요. 지금은 이 기기에 저장하고, 연결되면 맞춰 둘게요.',
    connecting: '계정 저장소에 연결하는 중이에요.',
    waiting: '계정 저장소에 아직 닿지 못했어요. 지금은 이 기기에 저장하고, 연결되면 맞춰 둘게요.',
    readonly: '계정 저장소를 쓸 수 없어서 지금은 이 브라우저에만 저장돼요.',
    full: '계정 저장소가 가득 찼어요. 지금은 이 브라우저에만 저장돼요.',
    local: '이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 함께 지워져요.',
  },

  backup: {
    shareTitle: (app) => `${app} 백업`,
    fileName: (app, day) => `${app.replace(/\s+/g, '-')}-백업-${day}.json`,
    shared: '백업 파일을 내보냈어요',
    saved: '백업 파일을 저장했어요',
    unreadable: '파일을 읽지 못했어요',
    notBackup: '메모지 백업 파일이 아니에요',
    merged: '백업을 불러와 합쳤어요',
    same: '백업과 지금 내용이 같아요',
  },

  pin: {
    on: '고정 켜짐',
    off: '고정 꺼짐',
    helpLabel: '고정 안내',
    helpTitle: '창을 항상 맨 위에 두기',
    helpBrowser: '이 브라우저에서는 고정을 쓸 수 없어요. 크롬이나 엣지에서 열면 메모지가 작은 창으로 떠서 다른 창 위에 있어요.',
    helpInstall: '고정은 설치한 앱에서 쓸 수 있어요. 앱으로 설치하면 윈도우와 맥에서 작은 창으로 띄워 둘 수 있어요.',
    helpInstalled: '이 컴퓨터에 앱이 설치돼 있어요. 설치한 앱에서 고정 버튼을 눌러 주세요.',
    helpClaude: '고정은 설치한 앱에서 쓸 수 있어요. Claude 데스크톱 앱에서 이 페이지를 열고 메뉴의 앱으로 설치(Install as app)를 누르면 돼요.',
    install: '앱으로 설치',
    open: '앱 열기',
    nextOpen: '앱을 다시 열면 적용돼요',
    dragHint: '위쪽 그림을 끌면 창이 움직여요',   // 윤곽만 보이는 창으로 바뀐 직후
    denied: '고정 권한이 꺼져 있어요',
    unavailable: '이 창에서는 고정을 쓸 수 없어요',
    permission: '권한 열기',
    installStarted: '앱 설치를 시작했어요',
    installFailed: '지금은 설치할 수 없어요',
  },

  update: {
    ready: '새 판이 준비됐어요',
    reload: '새로 고침',
  },

  voc: {
    title: '의견 보내기',
    kinds: ['불편해요', '바라는 점', '좋아요'],  // 종류. 고른 글자 그대로 시트에 적힌다
    kindLabel: '의견 종류',
    text: '불편한 점이나 바라는 점을 적어 주세요',
    contact: '연락처(적지 않아도 돼요)',
    withInfo: '기기·판 정보 함께 보내기',
    send: '보내기',
    note: '보낸 내용은 메모지를 만든 사람의 구글 시트에 저장돼요. 적어 둔 할 일과 메모는 보내지 않아요.',
    open: '의견 남기기(새 창)',
    openNote: '이 화면에서는 바로 보낼 수 없어 구글 폼을 새 창으로 열어요.',
    empty: '보낼 내용을 적어 주세요',
    sent: '의견을 보냈어요. 고마워요',
    queued: '인터넷이 연결되면 보낼게요',
    flushed: (n) => `미뤄 둔 의견 ${n}건을 보냈어요`,
    full: '보내지 못한 의견이 많아 더 모아 둘 수 없어요',
  },

  cross: {  // 위쪽 그림의 십자가를 누르면 뜨는 말씀(새번역). 날마다 다른 말씀에서 시작하고 누를 때마다 다음 말씀으로 넘어간다
    verses: [
      { text: '그가 찔린 것은 우리의 허물 때문이고, 그가 상처를 받은 것은 우리의 악함 때문이다.', ref: '이사야 53:5' },
      { text: '그는 우리 죄를 자기의 몸에 몸소 지시고서, 나무에 달리셨습니다.', ref: '베드로전서 2:24' },
      { text: '우리가 아직 죄인이었을 때에, 그리스도께서 우리를 위하여 죽으셨습니다.', ref: '로마서 5:8' },
    ],
    line: (text, ref) => `${text} (${ref})`,
  },

  diag: {
    version: (v) => `판 ${v}`,
    versionLabel: (v) => `판 ${v}. 빠르게 다섯 번 누르면 진단 정보가 열려요`,
    title: '진단 정보',
    copy: '복사',
    copied: '진단 정보를 복사했어요',
    copyFailed: '복사하지 못했어요',
    update: '새 판 확인',
    updateAsked: '새 판이 있는지 확인했어요',
    updateNone: '이 화면에서는 새 판을 확인할 수 없어요',
    back: '설정으로',
    rows: {  // 진단 정보의 항목 이름
      version: '판', device: '기기', browser: '브라우저', place: '여는 곳', screen: '화면', theme: '테마', lang: '언어',
      save: '저장', items: '할 일', memo: '메모', usage: '저장 용량', keep: '오래 보관', sw: '서비스 워커', caches: '받아 둔 파일',
      voc: '못 보낸 의견', online: '인터넷',
    },
    place: { claude: 'Claude 아티팩트', app: '설치한 앱', home: '홈 화면 앱', file: '파일로 연 판', site: '브라우저' },
    yes: '예', no: '아니요', unknown: '알 수 없음', none: '없음',
    items: (days, items, done) => `${days}일, ${items}개(완료 ${done})`,
    chars: (n) => `${n}자`,
    usage: (used, quota) => `${used} / ${quota}`,
    swOn: '맡고 있음', swOff: '없음',
    caches: (names, files) => `${names} (${files}개)`,
    count: (n) => `${n}건`,
  },
});
