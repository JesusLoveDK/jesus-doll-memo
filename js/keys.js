// 자판. Esc로 닫기, 단축키, 탭과 달력에서의 화살표 이동을 한곳에서 받는다.
// 메모지가 작은 창으로 옮겨 가면 그 창의 문서에도 같은 함수를 붙인다(pin.js).

import { FEATURES, TAB } from './config.js';
import { app, el } from './dom.js';
import { addDays } from './dates.js';
import { ui } from './state.js';
import { hideToast, toastOpen } from './toast.js';
import { renderTodo } from './todo.js';
import { focusSelectedCell } from './calendar.js';
import { closeReminder } from './reminder.js';
import { closeStory } from './story.js';
import { closePop } from './settings.js';
import { setTab, gotoDay } from './nav.js';
import { moveByKey, cancelDrag } from './reorder.js';

const TAB_ORDER = [TAB.TODO, TAB.CAL, TAB.MEMO];

export function onKey(e) {
  const t = e.target, tag = (t && t.tagName) || '';
  if (!app.isConnected || (tag !== 'BODY' && tag !== 'HTML' && !app.contains(t))) return;
  if (e.key === 'Escape') {  // 열려 있는 것을 위에서부터 하나씩 닫는다
    if (ui.dragging) { cancelDrag(); e.preventDefault(); }
    else if (ui.pop) { closePop(true); e.preventDefault(); }
    else if (toastOpen()) hideToast();
    else if (ui.story) { closeStory(true); e.preventDefault(); }
    else if (ui.reminder) { closeReminder(true); e.preventDefault(); }
    else if (tag === 'INPUT' || tag === 'TEXTAREA') t.blur();
    return;
  }
  // Alt+↑↓: 포커스가 있는 할 일을 묶음 안에서 한 칸 옮긴다(reorder.js)
  if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && tag !== 'INPUT') {
    if (FEATURES.shortcuts && moveByKey(t, e.key === 'ArrowUp' ? -1 : 1)) e.preventDefault();
    return;
  }
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;  // 글을 치는 중에는 단축키를 받지 않는다
  if (t.getAttribute && t.getAttribute('role') === 'tab' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const i = TAB_ORDER.indexOf(ui.tab) + (e.key === 'ArrowRight' ? 1 : TAB_ORDER.length - 1);
    setTab(TAB_ORDER[i % TAB_ORDER.length], true); e.preventDefault(); return;
  }
  if (ui.pop || ui.reminder || !FEATURES.shortcuts) return;
  if (e.code === 'Digit1') { setTab(TAB.TODO); return; }
  if (e.code === 'Digit2') { setTab(TAB.CAL); return; }
  if (e.code === 'Digit3') { setTab(TAB.MEMO); return; }
  if (e.code === 'KeyT') { gotoDay(ui.today); return; }
  if (e.code === 'KeyN') { e.preventDefault(); if (ui.tab !== TAB.TODO) setTab(TAB.TODO); el.input.focus(); return; }
  if (ui.tab === TAB.MEMO) return;
  let step = 0;
  if (e.key === 'ArrowLeft') step = -1; else if (e.key === 'ArrowRight') step = 1;
  else if (ui.tab === TAB.CAL && e.key === 'ArrowUp') step = -7; else if (ui.tab === TAB.CAL && e.key === 'ArrowDown') step = 7;
  if (step) {
    e.preventDefault(); gotoDay(addDays(ui.day, step));
    if (ui.tab === TAB.CAL) focusSelectedCell();
  } else if (ui.tab === TAB.CAL && e.key === 'Enter' && t.classList && t.classList.contains('cell')) {
    e.preventDefault(); ui.day = t.dataset.day; setTab(TAB.TODO); renderTodo(); el.input.focus();
  }
}
