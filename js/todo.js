// 할 일 탭. 보고 있는 날(ui.day)의 목록을 그리고, 추가·완료·고치기·지우기·보류 풀기를 한다.
// 목록은 '아직 하지 않음 → 보류 → 완료' 묶음으로 보인다(store.js의 listOrder). 순서 바꾸기는 reorder.js가 한다.

import { FEATURES, ITEM_STATE, LIMITS, TIMING } from './config.js';
import { TEXT } from './text.js';
import { EVT, emit } from './hub.js';
import { app, el, h, icon } from './dom.js';
import { fmtDay } from './dates.js';
import { itemsOf, listOrder, findItem, countState, overdueItems, addItem, setState, setText, removeItem, restoreItem } from './store.js';
import { askToKeep } from './persist.js';
import { prefs, ui, env } from './state.js';
import { showToast } from './toast.js';

/* ───────── 그리기 ───────── */
// 할 일 한 줄. 버튼마다 data-act에 동작 이름을 적어 두고, 누르면 main.js가 그 이름으로 갈라 보낸다
function rowEl(it) {
  const done = it.state === ITEM_STATE.DONE, hold = it.state === ITEM_STATE.HOLD;
  const li = h('li', { class: 'row' + (done ? ' done' : hold ? ' hold' : ''), 'data-id': it.id });
  li.append(
    h('button', { type: 'button', class: 'chk', 'data-act': 'toggle', role: 'checkbox', 'aria-checked': String(done), 'aria-label': TEXT.todo.checkLabel(it.text) },
      icon('#st-' + prefs.theme, 'chk-stamp')),
    h('span', { class: 'txt', 'data-act': 'toggle', text: it.text }));
  if (hold) li.append(h('button', { type: 'button', class: 'hold-chip', 'data-act': 'unhold', 'aria-label': TEXT.todo.unholdLabel(it.text), text: TEXT.todo.hold }));
  li.append(
    h('button', { type: 'button', class: 'ico edit', 'data-act': 'edit', 'aria-label': TEXT.todo.editLabel(it.text) }, icon('#i-edit')),
    h('button', { type: 'button', class: 'ico del', 'data-act': 'del', 'aria-label': TEXT.todo.deleteLabel(it.text) }, icon('#i-x')));
  return li;
}
// 목록 위아래의 것: 날짜 제목, 진행 표시, 빈 화면 안내, 지난 할 일 버튼
export function renderTodoMeta() {
  const items = itemsOf(ui.day), done = countState(items, ITEM_STATE.DONE), hold = countState(items, ITEM_STATE.HOLD);
  el.todoTitle.textContent = fmtDay(ui.day);
  el.todoCount.textContent = TEXT.todo.count(done, items.length, hold);
  el.todoBar.style.width = items.length ? `${(done / items.length) * 100}%` : '0%';
  el.list.hidden = items.length === 0; el.empty.hidden = items.length > 0;
  el.emptyTitle.textContent = ui.day === ui.today ? TEXT.todo.emptyToday : TEXT.todo.emptyOther;
  const left = ui.day === ui.today ? overdueItems(ui.today).length : 0;
  el.carry.hidden = left === 0;
  if (left) el.carry.textContent = FEATURES.reminder ? TEXT.todo.overdue(left) : TEXT.todo.carry(left);
}
export function renderTodo() {
  if (ui.editing || ui.dragging) { ui.listDirty = true; return; }  // 고치거나 끄는 중이면 미룬다. 지금 그리면 입력 칸이나 끄는 줄이 사라진다
  ui.listDirty = false;
  clearTimeout(sinkTimer); sinkTimer = 0;
  // 목록 안의 버튼에 포커스가 있었으면 다시 그린 뒤 같은 항목의 같은 버튼으로 돌려놓는다(자판으로 쓰는 사람).
  // 고정한 작은 창으로 옮겨 가 있으면 그 창의 문서를 본다
  const active = el.list.ownerDocument.activeElement, f = el.list.contains(active) ? active : null;
  const fid = f && f.closest('.row') ? f.closest('.row').dataset.id : '', fcls = f ? f.classList[0] : '';
  const top = el.list.scrollTop;
  el.list.replaceChildren(...listOrder(itemsOf(ui.day)).map(rowEl));
  el.list.scrollTop = top;
  if (fid) { const r = rowOf(fid), b = r && (r.querySelector('.' + fcls) || r.querySelector('.chk')); if (b) b.focus({ preventScroll: true }); }
  renderTodoMeta();
}
// 다시 그리되, 자리를 옮긴 줄은 원래 자리에서 새 자리로 미끄러지게 한다(움직임 줄이기를 켠 기기에서는 바로 옮긴다)
export function renderTodoMoving() {
  const before = new Map([...el.list.children].map((r) => [r.dataset.id, r.getBoundingClientRect().top]));
  renderTodo();
  if (ui.listDirty) return;
  for (const r of el.list.children) {
    const was = before.get(r.dataset.id); if (was == null) continue;
    const dy = was - r.getBoundingClientRect().top; if (Math.abs(dy) < 1) continue;
    r.style.transform = `translateY(${dy}px)`; void r.offsetWidth;
    r.classList.add('moving'); r.style.transform = '';
    r.addEventListener('transitionend', () => r.classList.remove('moving'), { once: true });
  }
}
const rowOf = (id) => el.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
// 완료를 누른 줄은 TIMING.doneSink 뒤에 묶음 자리로 옮긴다. 그 사이에 또 누르면 마지막 것부터 다시 센다
let sinkTimer = 0;
function sinkSoon() { clearTimeout(sinkTimer); sinkTimer = setTimeout(() => { sinkTimer = 0; renderTodoMoving(); }, TIMING.doneSink); }
export function settleList() { if (sinkTimer) renderTodo(); }  // 옮기기를 기다리는 줄이 있으면 지금 제자리로 보낸다(reorder.js)

/* ───────── 추가 ───────── */
export function addFromInput() {
  const v = el.input.value.trim();
  if (!v) {  // 빈 칸이면 입력 칸을 살짝 흔든다
    el.input.focus(); el.input.classList.remove('nudge'); void el.input.offsetWidth; el.input.classList.add('nudge');
    return;
  }
  const it = addItem(ui.day, v.slice(0, LIMITS.itemText));
  if (env.standalone) askToKeep();
  el.input.value = '';
  renderTodo();
  const li = rowOf(it.id);
  if (li) { li.classList.add('in'); li.scrollIntoView({ block: 'nearest' }); }  // 새 줄은 '아직 하지 않음' 묶음의 끝. 아래에 보류·완료가 있을 수 있다
  el.input.focus();  // 이어서 쓸 수 있게 커서를 입력 칸에 남긴다
}

/* ───────── 완료, 보류 풀기 ───────── */
// 동그라미나 글을 누르면 완료와 '아직 하지 않음' 사이를 오간다. 보류한 것을 누르면 완료가 된다
export function toggleRow(li) {
  const it = findItem(ui.day, li.dataset.id); if (!it) return;
  const wasHold = it.state === ITEM_STATE.HOLD, done = it.state !== ITEM_STATE.DONE;
  setState(ui.day, it.id, done ? ITEM_STATE.DONE : ITEM_STATE.TODO);
  if (wasHold) renderTodoMoving();
  else {  // 줄을 새로 만들지 않고 그 자리에서 바꾼다. 도장이 찍히는 움직임이 보인 뒤에 묶음 자리로 옮긴다
    li.classList.toggle('done', done);
    li.querySelector('.chk').setAttribute('aria-checked', String(done));
    renderTodoMeta();
    if (FEATURES.doneLast) sinkSoon();
  }
  if (done) cheerIfAllDone();
}
export function unholdRow(li) {
  const id = li.dataset.id;
  setState(ui.day, id, ITEM_STATE.TODO);
  emit(EVT.RENDER);
  const again = rowOf(id); if (again) again.querySelector('.chk').focus();
}
let cheerTimer = 0;
function cheerIfAllDone() {  // 남은 할 일이 없으면 인형이 뛰고 하트가 뜬다
  const items = itemsOf(ui.day);
  if (!FEATURES.cheer || !items.length || countState(items, ITEM_STATE.DONE) === 0 || countState(items, ITEM_STATE.TODO) > 0) return;
  app.classList.remove('cheering'); void app.offsetWidth; app.classList.add('cheering');
  clearTimeout(cheerTimer); cheerTimer = setTimeout(() => app.classList.remove('cheering'), TIMING.cheer);
}

/* ───────── 지우기 ───────── */
// 확인 창을 띄우지 않고 지운 뒤, 알림 띠의 되돌리기로 받는다
export function deleteRow(li) {
  const key = ui.day, id = li.dataset.id;
  const at = [...el.list.children].findIndex((r) => r.dataset.id === id);
  const it = removeItem(key, id); if (!it) return;
  renderTodo();
  const next = el.list.children[Math.min(Math.max(at, 0), el.list.children.length - 1)];
  (next ? next.querySelector('.chk') : el.input).focus();
  showToast(TEXT.todo.deleted, { label: TEXT.undo, fn: () => { restoreItem(key, it); emit(EVT.RENDER); } });
}

/* ───────── 고치기 ───────── */
// 글을 입력 칸으로 바꿨다가 Enter를 누르거나 다른 곳을 누르면 저장한다. Esc는 그만두기
export function startEdit(row) {
  const id = row.dataset.id;
  if (ui.editing) finishEdit(true);
  const li = rowOf(id), it = findItem(ui.day, id); if (!li || !it) return;
  ui.editing = it.id; li.classList.add('editing');
  const inp = h('input', { class: 'txt-edit', type: 'text', maxlength: String(LIMITS.itemText), id: 'edit-' + it.id, 'aria-label': TEXT.todo.editField });
  inp.value = it.text;
  li.querySelector('.txt').replaceWith(inp);
  inp.focus(); inp.select();
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); finishEdit(true); el.input.focus(); }  // 한글을 조합하는 중의 Enter는 넘긴다
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishEdit(false); }
  });
  inp.addEventListener('blur', () => finishEdit(true));
}
export function finishEdit(save) {
  const id = ui.editing; if (!id) return;
  ui.editing = null;
  const li = rowOf(id), inp = li && li.querySelector('.txt-edit');
  if (save && inp) {
    const v = inp.value.trim(), it = findItem(ui.day, id);
    if (it && v && v !== it.text) setText(ui.day, id, v.slice(0, LIMITS.itemText));
  }
  emit(EVT.RENDER);
}
