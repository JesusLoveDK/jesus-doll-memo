// 알림 띠. 종이 아래쪽에 잠깐 뜨는 한 줄이고, 되돌리기 같은 버튼 하나를 달 수 있다.

import { TIMING } from './config.js';
import { el } from './dom.js';

let toastTimer = 0, toastFn = null;

// showToast('할 일을 지웠어요', { label: '되돌리기', fn: () => … })
export function showToast(text, action, ms) {
  clearTimeout(toastTimer);
  el.toastText.textContent = text;
  toastFn = action ? action.fn : null;
  el.toastAct.hidden = !action; el.toast.classList.toggle('plain', !action);
  if (action) el.toastAct.textContent = action.label;
  el.toast.hidden = false;
  toastTimer = setTimeout(hideToast, ms || TIMING.toast);
}
export function hideToast() { clearTimeout(toastTimer); el.toast.hidden = true; toastFn = null; }
export const toastOpen = () => !el.toast.hidden;
// 알림 띠의 버튼을 눌렀을 때
export function runToastAction() { const fn = toastFn; hideToast(); if (fn) fn(); }
