// 그리기와 이동. 전체를 다시 그리는 render와, 탭·날짜·달·테마를 바꾸는 함수가 있다.

import { TAB } from './config.js';
import { EVT, on } from './hub.js';
import { desk, el } from './dom.js';
import { todayKey, pad2 } from './dates.js';
import { prefs, savePrefs, ui } from './state.js';
import { renderTodo, finishEdit } from './todo.js';
import { renderCal } from './calendar.js';
import { syncMemoField } from './memo.js';
import { renderReminder, maybeRemind } from './reminder.js';
import { markTheme } from './settings.js';
import { applyArt } from './art.js';

// 데이터에서 화면 전체를 다시 만든다. 무엇이 바뀌었는지 따지지 않고 세 탭과 알림을 모두 그린다
export function render() { renderTodo(); renderCal(); syncMemoField(); renderReminder(); }
on(EVT.RENDER, (d) => { if (d && d.only === 'memo') syncMemoField(); else render(); });
on(EVT.SYNC, (d) => { if (d && d.firstReady) { ui.remindChecked = ''; maybeRemind(); } });  // 계정의 내용을 처음 받은 뒤 지난 할 일을 다시 살핀다

export function setTab(tab, focus) {
  if (ui.editing) finishEdit(true);
  ui.tab = tab; prefs.tab = tab; savePrefs();
  for (const b of el.tabs) {
    const on = b.dataset.tab === tab;
    b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  }
  for (const [k, p] of Object.entries(el.panels)) p.hidden = k !== tab;
  if (tab === TAB.CAL) { ui.month = ui.day.slice(0, 7); renderCal(); }
  if (tab === TAB.MEMO) syncMemoField();
}
export function gotoDay(key) {
  if (ui.editing) finishEdit(true);
  ui.day = key; ui.month = key.slice(0, 7);
  render();
}
export function shiftMonth(n) {
  const [y, m] = ui.month.split('-').map(Number), d = new Date(y, m - 1 + n, 1);
  ui.month = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  renderCal();
}
export function setTheme(id) {
  prefs.theme = id; desk.dataset.theme = id; savePrefs();
  applyArt();
  renderTodo(); renderReminder();  // 완료 도장이 테마마다 다르다
  markTheme(id);
}
// 메모지는 며칠씩 켜 둔다. 자정이 지나면 오늘을 바꾸고, 오늘을 보고 있었으면 새 오늘로 따라간다
export function tick() {
  const t = todayKey();
  if (t !== ui.today) {
    const was = ui.today; ui.today = t;
    if (ui.day === was && !ui.editing) { ui.day = t; ui.month = t.slice(0, 7); }
    render();
  }
  maybeRemind();
}
