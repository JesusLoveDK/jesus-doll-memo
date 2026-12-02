// 메모지 탭. 한 장짜리 메모이고, 치는 대로 저장한다.

import { TEXT } from './text.js';
import { EVT, on } from './hub.js';
import { el, activeEl } from './dom.js';
import { now } from './dates.js';
import { store, setMemo } from './store.js';
import { ui } from './state.js';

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

on(EVT.SAVED, (ok) => { el.memoState.textContent = ok ? TEXT.memo.saved : TEXT.memo.failed; });
