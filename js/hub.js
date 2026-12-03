// 모듈 사이의 알림. "데이터가 바뀌었다", "다시 그려 달라" 같은 일을 서로 직접 부르지 않고 전한다.
// 알리는 쪽은 emit, 듣는 쪽은 on을 쓴다. 듣는 함수는 emit이 불린 그 자리에서 바로 실행된다.

export const EVT = Object.freeze({
  DATA: 'data',      // 할 일이나 메모가 바뀌었다 { key, pushDelay? } → persist.js가 저장하고 sync.js가 계정에 보낸다
  RENDER: 'render',  // 화면을 다시 그려 달라 { only? } → nav.js
  SAVED: 'saved',    // 이 기기에 저장을 해 보았다 (성공 여부) → memo.js가 '자동 저장됨'을 적고, 실패하기 시작하면 알림 띠로 알린다
  SYNC: 'sync',      // 계정 저장의 상태가 바뀌었다 { firstReady? } → settings.js가 안내 글을 고친다
});

const listeners = {};
export function on(name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); }
export function emit(name, detail) { for (const fn of listeners[name] || []) fn(detail); }
