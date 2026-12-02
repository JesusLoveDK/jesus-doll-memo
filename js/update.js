// 새 판 받기(사이트판). 서비스 워커(sw.js)는 받아 둔 파일로 먼저 열고, 뒤에서 저장소의 새 파일과 견준다.
// 달라진 것이 있어 바꿔 두면 'jdm-updated'를 보내온다. 아직 아무것도 하지 않았으면 바로 새로 고치고,
// 쓰는 중이면 알림 띠로 알린다(누르지 않아도 다음에 열 때는 새 판이다).

import { KEYS, TIMING } from './config.js';
import { TEXT } from './text.js';
import { SS } from './storage.js';
import { isTyping } from './dom.js';
import { now } from './dates.js';
import { ui, env } from './state.js';
import { showToast } from './toast.js';

export function watchForUpdate() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (!e.data || e.data.type !== 'jdm-updated') return;
    const idle = !ui.touched && !ui.editing && !ui.pop && !env.pip && !isTyping();
    const lately = now() - (Number(SS.get(KEYS.reloaded)) || 0) < TIMING.updateQuiet;  // 방금 스스로 새로 고쳤으면 되풀이하지 않는다
    if (idle && !lately) { SS.set(KEYS.reloaded, String(now())); location.reload(); }
    else showToast(TEXT.update.ready, { label: TEXT.update.reload, fn: () => location.reload() });
  });
}
