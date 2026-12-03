// 할 일 순서 바꾸기. 줄을 꾹 눌러(마우스는 누른 채 움직여) 끌어 옮기거나, 줄의 버튼에 포커스를 두고 Alt+↑↓로 한 칸씩 옮긴다.
// '아직 하지 않음', '보류', '완료'는 각자 묶음 안에서만 움직인다(store.js의 listOrder, groupOf).
// 옮긴 뒤에는 그 항목의 순서 값만 고친다(store.js의 placeItem).
//
// 손가락: DRAG.hold만큼 꾹 누르면 줄이 떠오르고, 그 뒤로는 목록이 넘어가지 않고 줄이 손가락을 따라간다.
//         그 전에 DRAG.slop보다 많이 움직이면 목록 넘기기로 보고 그만둔다.
// 마우스: 누른 채 DRAG.slop보다 많이 움직이면 바로 끈다.
// 끌었다 놓은 것은 그 줄을 누른 것(완료)으로 치지 않는다.

import { FEATURES, DRAG } from './config.js';
import { el } from './dom.js';
import { itemsOf, listOrder, groupOf, findItem, placeItem } from './store.js';
import { ui } from './state.js';
import { renderTodo, settleList } from './todo.js';

let dragPress = null;  // 누르고 있는 것. { id, li, pid, x0, y0, y, mouse, timer, active, ids, rows, from, to, … }

const rowById = (id) => el.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
// id와 같은 묶음에 든 항목 id들(목록에 보이는 순서)
function groupIds(id) {
  const it = findItem(ui.day, id); if (!it) return [];
  const g = groupOf(it);
  return listOrder(itemsOf(ui.day)).filter((x) => groupOf(x) === g).map((x) => x.id);
}
// 묶음 안에서 to번째 자리(옮기는 항목을 뺀 순서로 센다)에 둔다
function placeAt(id, ids, to) {
  const rest = ids.filter((x) => x !== id);
  placeItem(ui.day, id, rest[to - 1] || null, rest[to] || null);
}

/* ───────── 자판: Alt+↑↓ ─────────
   옮겼거나 묶음 끝이라 옮기지 못했으면 true를 돌려준다(화살표의 다른 동작을 막는다) */
export function moveByKey(target, step) {
  const li = target && target.closest ? target.closest('.row') : null;
  if (!FEATURES.reorder || !li || ui.editing || ui.dragging || !el.list.contains(li)) return false;
  const id = li.dataset.id, ids = groupIds(id), from = ids.indexOf(id), to = from + step;
  if (from < 0) return false;
  if (to >= 0 && to < ids.length) { placeAt(id, ids, to); renderTodo(); }  // renderTodo가 포커스를 옮긴 줄에 돌려놓는다
  return true;
}

/* ───────── 끌기 ───────── */
export function initReorder(list) {
  list.addEventListener('pointerdown', onDragDown);
  list.addEventListener('pointermove', onDragMove);
  list.addEventListener('pointerup', (e) => { if (dragPress && e.pointerId === dragPress.pid) dragFinish(true); });
  list.addEventListener('pointercancel', (e) => { if (dragPress && e.pointerId === dragPress.pid) dragFinish(false); });
  // 끄는 중에는 목록이 넘어가지 않게 한다(손가락). 꾹 누르는 동안 뜨는 길게 누르기 메뉴도 막는다
  list.addEventListener('touchmove', (e) => { if (dragPress && dragPress.active) e.preventDefault(); }, { passive: false });
  list.addEventListener('contextmenu', (e) => { if (dragPress) e.preventDefault(); });
}
export const cancelDrag = () => dragFinish(false);

function onDragDown(e) {
  if (!FEATURES.reorder || dragPress || ui.editing || !e.isPrimary || e.button !== 0) return;
  if (e.target.closest('.ico, .hold-chip, .txt-edit')) return;  // 고치기·지우기·보류 버튼은 누르기만 한다
  const li = e.target.closest('.row'); if (!li || !el.list.contains(li)) return;
  dragPress = { id: li.dataset.id, li, pid: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, mouse: e.pointerType === 'mouse', timer: 0, active: false };
  if (!dragPress.mouse) dragPress.timer = setTimeout(dragStart, DRAG.hold);
}
function onDragMove(e) {
  const p = dragPress; if (!p || e.pointerId !== p.pid) return;
  p.y = e.clientY;
  if (!p.active) {
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > DRAG.slop) { if (p.mouse) dragStart(); else dragFinish(false); }
    return;
  }
  e.preventDefault();
  dragUpdate();
}
function dragStart() {
  const p = dragPress; if (!p || p.active) return;
  clearTimeout(p.timer);
  settleList();  // 아래로 내려가기를 기다리는 완료한 줄이 있으면 먼저 제자리로 보낸다
  const li = rowById(p.id), ids = groupIds(p.id);
  if (!li || ids.length < 2) { dragPress = null; return; }  // 묶음에 혼자면 옮길 곳이 없다
  p.active = true; ui.dragging = true;
  p.li = li; p.ids = ids; p.rows = ids.map(rowById); p.from = p.to = ids.indexOf(p.id);
  try { li.setPointerCapture(p.pid); } catch (err) { /* 이미 손을 뗐으면 놓을 때 끝난다 */ }
  const st = el.list.scrollTop, box = li.getBoundingClientRect();
  p.scroll0 = st; p.h = box.height; p.mid0 = box.top + box.height / 2 + st;
  p.mids = p.rows.map((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 + st; });  // 목록 안의 자리
  const first = p.rows[0].getBoundingClientRect(), last = p.rows[p.rows.length - 1].getBoundingClientRect();
  p.min = first.top - box.top; p.max = last.bottom - box.bottom;  // 묶음 밖으로는 끌리지 않는다
  el.list.classList.add('sorting'); li.classList.add('dragging');
  if (DRAG.buzz && !p.mouse && navigator.vibrate) { try { navigator.vibrate(DRAG.buzz); } catch (err) { /* 떨기를 막은 기기 */ } }
  p.raf = requestAnimationFrame(dragTick);
}
// 끄는 줄을 손가락 자리로 옮기고, 지나친 줄들을 한 칸씩 비켜 세운다
function dragUpdate() {
  const p = dragPress;
  const dy = Math.min(p.max, Math.max(p.min, p.y - p.y0 + (el.list.scrollTop - p.scroll0)));
  p.li.style.transform = `translateY(${dy}px)`;
  const mid = p.mid0 + dy;
  let to = p.from;
  // 끄는 줄의 가운데가 다른 줄의 가운데를 넘거나 닿으면 그 자리로 간다(묶음 끝에 막혀 멈춘 자리가 꼭 가운데다)
  p.mids.forEach((m, k) => { if (k < p.from && mid <= m) to -= 1; else if (k > p.from && mid >= m) to += 1; });
  p.to = to;
  p.rows.forEach((r, k) => {
    if (k === p.from) return;
    const shift = k >= to && k < p.from ? p.h : k <= to && k > p.from ? -p.h : 0;
    r.style.transform = shift ? `translateY(${shift}px)` : '';
  });
}
// 손가락이 목록의 위아래 끝에 가 있으면 목록을 굴린다
function dragTick() {
  const p = dragPress; if (!p || !p.active) return;
  const r = el.list.getBoundingClientRect();
  const s = p.y < r.top + DRAG.edge ? -DRAG.scroll : p.y > r.bottom - DRAG.edge ? DRAG.scroll : 0;
  if (s) { const was = el.list.scrollTop; el.list.scrollTop = was + s; if (el.list.scrollTop !== was) dragUpdate(); }
  p.raf = requestAnimationFrame(dragTick);
}
// 놓기(save) 또는 그만두기. 끌던 중이었으면 뒤따르는 클릭 한 번을 먹어서 줄을 누른 것으로 치지 않는다
function dragFinish(save) {
  const p = dragPress; dragPress = null; if (!p) return;
  clearTimeout(p.timer);
  if (!p.active) return;
  cancelAnimationFrame(p.raf);
  el.list.classList.remove('sorting'); p.li.classList.remove('dragging');
  for (const r of p.rows) if (r) r.style.transform = '';
  try { p.li.releasePointerCapture(p.pid); } catch (err) { /* 이미 풀렸다 */ }
  ui.dragging = false;
  const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
  const stopEating = () => el.list.removeEventListener('click', eat, true);
  el.list.addEventListener('click', eat, { capture: true, once: true });
  el.list.addEventListener('pointerdown', stopEating, { capture: true, once: true });  // 다음에 새로 누르면 그 클릭은 받는다
  setTimeout(stopEating, DRAG.clickGuard);
  if (save && p.to !== p.from) placeAt(p.id, p.ids, p.to);
  renderTodo();  // 끄는 동안 미뤄 둔 다시 그리기도 여기서 한다
}
