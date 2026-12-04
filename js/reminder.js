// 지난 할 일 알림. 날짜가 지났는데 아직 하지 않은 할 일을 종이 위에 한 장으로 덮어 보여 주고,
// 항목마다 완료 / 오늘로 / 보류 가운데 하나를 고르게 한다.
//
//   완료    그 날의 항목을 완료(ITEM_STATE.DONE)로 바꾼다
//   오늘로  그 날에서 지우고 같은 글로 오늘에 새로 넣는다
//   보류    보류(ITEM_STATE.HOLD)로 바꾼다. 그 날의 목록에는 남고, 알림에는 다시 나오지 않는다
//
// 스스로 뜨는 것은 하루에 한 번이다(prefs.remindedOn). 그 뒤에는 할 일 탭의 '지난 할 일 N개 살펴보기'나 설정 창의 '지난 할 일 보기'로 연다.
// 설정 창에서 '꺼 두기'를 고르면(prefs.autoRemind) 스스로 뜨지 않고, 두 버튼으로만 연다.

import { FEATURES, ITEM_STATE, LIMITS } from './config.js';
import { TEXT } from './text.js';
import { EVT, emit } from './hub.js';
import { el, h, icon, isTyping, focusInput } from './dom.js';
import { now, fmtDay } from './dates.js';
import { overdueItems, roomIn, setState, moveItem, addItem, removeItem, restoreItem } from './store.js';
import { prefs, savePrefs, ui } from './state.js';
import { showToast } from './toast.js';

/* ───────── 열고 닫기 ───────── */
// 알림이 덮고 있는 동안 아래의 탭과 목록은 누를 수 없게 한다
export function setBehind(inert) { for (const n of [el.tabList, ...Object.values(el.panels)]) n.inert = inert; }

export function openReminder() {
  if (ui.reminder) return;
  ui.reminder = true;
  el.remind.hidden = false; setBehind(true);
  renderReminder();
  if (ui.reminder) el.remind.focus();  // 알림 장 자체에 포커스를 둔다. Tab을 누르면 첫 버튼으로 간다
}
export function closeReminder(refocus) {
  if (!ui.reminder) return;
  ui.reminder = false;
  prefs.remindedOn = ui.today; savePrefs();  // 오늘은 보았다. 닫은 뒤에는 오늘 다시 스스로 뜨지 않는다
  el.remind.hidden = true; setBehind(false);
  if (refocus) { if (el.carry.hidden) focusInput(); else el.carry.focus(); }
}
// 시작할 때, 날짜가 바뀔 때, 계정의 내용을 처음 받았을 때 부른다. 지난 할 일이 있고 오늘 아직 알리지 않았으면 연다
export function maybeRemind() {
  if (!FEATURES.reminder || !prefs.autoRemind || ui.reminder || ui.remindChecked === ui.today) return;
  if (ui.editing || ui.pop || ui.story || isTyping()) return;  // 쓰는 중이거나 다른 것을 보는 중에는 끼어들지 않는다. 다음 확인 때 다시 본다
  ui.remindChecked = ui.today;
  if (prefs.remindedOn !== ui.today && overdueItems(ui.today).length) openReminder();
}

// 설정 창의 '지난 할 일 보기'. 지난 할 일이 있으면 before(할 일 탭으로 가기)를 부른 뒤 연다. 없으면 알림 띠로 알린다
export function openReminderNow(before) {
  if (!overdueItems(ui.today).length) { showToast(TEXT.remind.none); return; }
  if (before) before();
  openReminder();
}

/* ───────── 그리기 ───────── */
function remindRowEl(day, it) {
  return h('li', { class: 'row remind-row', 'data-day': day, 'data-id': it.id },
    h('button', { type: 'button', class: 'chk', 'data-act': 'remind-done', 'aria-label': TEXT.remind.doneLabel(it.text) }, icon('#st-' + prefs.theme, 'chk-stamp')),
    h('span', { class: 'txt', text: it.text }),
    h('button', { type: 'button', class: 'mini', 'data-act': 'remind-today', 'aria-label': TEXT.remind.todayLabel(it.text), text: TEXT.remind.today }),
    h('button', { type: 'button', class: 'mini', 'data-act': 'remind-hold', 'aria-label': TEXT.remind.holdLabel(it.text), text: TEXT.remind.hold }));
}
// 가까운 날이 위에 오게, 날마다 날짜 줄 하나와 그 날의 항목을 그린다. 남은 것이 없으면 닫는다
export function renderReminder() {
  if (!ui.reminder) return;
  const list = overdueItems(ui.today);
  if (!list.length) { closeReminder(true); return; }
  el.remindTitle.textContent = TEXT.remind.title(list.length);
  const days = [...new Set(list.map(([day]) => day))].reverse(), rows = [];
  for (const day of days) {
    rows.push(h('li', { class: 'remind-day', text: fmtDay(day) }));
    for (const [d, it] of list) if (d === day) rows.push(remindRowEl(day, it));
  }
  const at = el.remindList.scrollTop;
  el.remindList.replaceChildren(...rows);
  el.remindList.scrollTop = at;
}

/* ───────── 고르기 ─────────
   고른 뒤에는 전체를 다시 그리고(남은 수, 달력의 점이 함께 바뀐다), 알림 띠에 되돌리기를 단다. */
function afterChoice(li, text, undo) {
  const rows = [...el.remindList.querySelectorAll('.remind-row')], at = rows.indexOf(li);
  emit(EVT.RENDER);
  showToast(text, { label: TEXT.undo, fn: () => { undo(); emit(EVT.RENDER); } });
  if (!ui.reminder) return;
  const left = [...el.remindList.querySelectorAll('.remind-row')], next = left[Math.min(at, left.length - 1)];
  if (next) next.querySelector('button').focus();
}
export function remindDone(li) {
  const { day, id } = li.dataset;
  setState(day, id, ITEM_STATE.DONE);
  afterChoice(li, TEXT.remind.markedDone, () => setState(day, id, ITEM_STATE.TODO));
}
export function remindHold(li) {
  const { day, id } = li.dataset;
  setState(day, id, ITEM_STATE.HOLD);
  afterChoice(li, TEXT.remind.held, () => setState(day, id, ITEM_STATE.TODO));
}
export function remindToday(li) {
  const { day, id } = li.dataset, to = ui.today;
  if (!roomIn(to)) { showToast(TEXT.todo.full(LIMITS.itemsPerDay)); return; }  // 오늘이 가득 찼다. 옮기지 않고 그 날에 둔다
  const moved = moveItem(day, id, to); if (!moved) return;
  afterChoice(li, TEXT.remind.movedToday, () => { removeItem(to, moved.to.id); restoreItem(day, moved.from); });
}
// 지난 할 일을 모두 오늘로 옮긴다. 알림 기능을 껐을 때는 할 일 탭의 버튼이 바로 이 함수를 부른다.
// 오늘에 남은 자리만큼만 옮기고(오래된 날부터), 나머지는 지난 할 일로 그 날에 남는다
export function carryAllToToday() {
  const all = overdueItems(ui.today); if (!all.length) return;
  const to = ui.today, list = all.slice(0, roomIn(to)), moved = []; let order = now();
  if (!list.length) { showToast(TEXT.todo.full(LIMITS.itemsPerDay)); return; }
  for (const [day, it] of list) { removeItem(day, it.id); moved.push([day, it, addItem(to, it.text, order++).id]); }
  emit(EVT.RENDER);
  showToast(TEXT.todo.carried(list.length), {
    label: TEXT.undo,
    fn: () => { for (const [day, it, newId] of moved) { removeItem(to, newId); restoreItem(day, it); } emit(EVT.RENDER); },
  });
}
