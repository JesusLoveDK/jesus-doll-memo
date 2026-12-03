// 메모지 탭. 한 장짜리 메모이고, 치는 대로 저장한다.
// 이 기기에 저장해 본 결과(EVT.SAVED)를 화면에 알리는 일도 여기서 한다. 할 일을 고쳤을 때의 저장도 같은 알림을 거친다.

import { TEXT } from './text.js';
import { EVT, on } from './hub.js';
import { el, activeEl } from './dom.js';
import { now } from './dates.js';
import { store, setMemo } from './store.js';
import { ui, env } from './state.js';
import { showToast } from './toast.js';

// 데이터의 메모를 입력 칸에 옮긴다(다른 기기에서 바뀌었거나 백업을 불러왔을 때). 커서 자리는 지킨다
export function syncMemoField() {
  if (el.memo.value === store.memo.text) return;
  const active = activeEl() === el.memo, a = el.memo.selectionStart, b = el.memo.selectionEnd;
  el.memo.value = store.memo.text;
  if (active) { try { el.memo.setSelectionRange(a, b); } catch { /* 커서를 되돌릴 수 없는 경우 */ } }
}
export function onMemoInput() {
  ui.memoTypedAt = now();
  el.memoState.textContent = TEXT.memo.saving;
  setMemo(el.memo.value);
}

// 저장해 본 결과를 메모지 탭의 상태 줄에 적는다. 사이트판은 이 기기의 사본이 하나뿐이라, 저장이 실패하기 시작하면
// 어느 탭에 있든 알림 띠로 한 번 알린다(브라우저 저장소가 가득 찼거나 막힌 경우). 다시 저장되면 다음 실패 때 또 알린다
let saveWarned = false;
on(EVT.SAVED, (ok) => {
  el.memoState.textContent = ok ? TEXT.memo.saved : TEXT.memo.failed;
  if (ok) saveWarned = false;
  else if (!saveWarned && env.standalone) { saveWarned = true; showToast(TEXT.memo.failed); }
});
