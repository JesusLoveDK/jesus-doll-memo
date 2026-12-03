// 데이터. 날짜별 할 일과 메모 한 장을 store 하나에 담고, 고치는 함수와 두 사본을 합치는 규칙을 둔다.
// 화면도 저장도 모른다. 바뀌면 EVT.DATA로 알리기만 하고, 저장은 persist.js, 계정에 보내기는 sync.js가 한다.
//
//   store.days['2026-12-02'] = {
//     items: [{ id, text, state, c, t }],  // state: ITEM_STATE 값, c: 순서 값(처음은 만든 시각, 순서를 바꾸면 사이 값), t: 마지막으로 고친 시각
//     del: { 항목 id: 지운 시각 },          // 합칠 때 지운 항목이 되살아나지 않게 남겨 두는 기록
//     u: 이 날을 마지막으로 고친 시각,
//   }
//   store.memo = { text, u }

import { FEATURES, ITEM_STATE, LIMITS, TIMING } from './config.js';
import { EVT, emit } from './hub.js';
import { now, addDays } from './dates.js';

export const store = { days: {}, memo: { text: '', u: 0 } };

const STATES = Object.values(ITEM_STATE);
const uid = () => now().toString(36) + Math.random().toString(36).slice(2, 8);
const byOrder = (a, b) => a.c - b.c || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/* ───────── 읽어 온 것 정리하기 ─────────
   저장소, 백업 파일, 계정에서 읽은 값은 그대로 믿지 않고 모양을 확인한 뒤에 쓴다. */
export function cleanItem(x) {
  if (!x || typeof x !== 'object') return null;
  const id = typeof x.id === 'string' && x.id ? x.id.slice(0, LIMITS.idLength) : '';
  const text = typeof x.text === 'string' ? x.text.slice(0, LIMITS.itemTextStored) : '';
  if (!id || !text.trim()) return null;
  const c = Number.isFinite(x.c) ? x.c : 0;
  // 예전 판은 state 없이 done(true/false)만 적었다. 그런 항목은 done을 보고 상태를 정한다
  const state = STATES.includes(x.state) ? x.state : x.done === true ? ITEM_STATE.DONE : ITEM_STATE.TODO;
  return { id, text, state, c, t: Number.isFinite(x.t) ? x.t : c };
}
export function cleanDay(x) {
  const out = { items: [], del: {}, u: 0 };
  if (!x || typeof x !== 'object') return out;
  if (Array.isArray(x.items)) for (const it of x.items.slice(0, LIMITS.itemsPerDayStored)) { const c = cleanItem(it); if (c) out.items.push(c); }
  if (x.del && typeof x.del === 'object') {
    for (const [id, t] of Object.entries(x.del).slice(0, LIMITS.deletesPerDay)) if (Number.isFinite(t)) out.del[String(id).slice(0, LIMITS.idLength)] = t;
  }
  out.u = Number.isFinite(x.u) ? x.u : 0;
  return out;
}

/* ───────── 두 사본 합치기 ─────────
   같은 날의 두 사본을 하나로 만든다. 항목마다 나중에 고친 쪽이 이기고, 지운 기록이 그보다 나중이면 항목을 뺀다.
   이 기기의 내용과 백업 파일, 이 기기의 내용과 계정의 내용을 합칠 때 쓴다. */
export function mergeDay(a, b) {
  a = a || { items: [], del: {}, u: 0 }; b = b || { items: [], del: {}, u: 0 };
  const del = { ...a.del };
  for (const [id, t] of Object.entries(b.del)) del[id] = Math.max(del[id] || 0, t);
  const map = new Map();
  for (const it of [...a.items, ...b.items]) {
    const cur = map.get(it.id);
    if (!cur || it.t > cur.t || (it.t === cur.t && JSON.stringify(it) > JSON.stringify(cur))) map.set(it.id, it);
  }
  const items = [...map.values()].filter((it) => !(del[it.id] >= it.t)).map((it) => ({ ...it })).sort(byOrder);
  return { items, del, u: Math.max(a.u || 0, b.u || 0) };
}
// 하루치의 내용이 같은지 견줄 때 쓰는 지문
export const sig = (d) => JSON.stringify([d.items.map((i) => [i.id, i.text, i.state, i.c, i.t]), Object.keys(d.del).sort().map((k) => [k, d.del[k]])]);
export const hasContent = (d) => d.items.length > 0 || Object.keys(d.del).length > 0;

/* ───────── 찾기 ───────── */
export const findItem = (key, id) => { const d = store.days[key]; return d ? d.items.find((x) => x.id === id) : undefined; };
export const itemsOf = (key) => { const d = store.days[key]; return d ? d.items : []; };
export const countState = (items, state) => items.filter((i) => i.state === state).length;
// 그날에 더 적을 수 있는 수. 0이면 가득 찼다. 직접 적기와 오늘로 옮기기가 넣기 전에 묻는다.
// 읽을 때 받아 주는 수(LIMITS.itemsPerDayStored)보다 적게 넣어야 다시 열었을 때 잘려 나가는 것이 없다
export const roomIn = (key) => Math.max(0, LIMITS.itemsPerDay - itemsOf(key).length);

// 목록에 보이는 순서. '아직 하지 않음 → 보류 → 완료' 묶음으로 나누고(FEATURES.doneLast), 묶음 안에서는 순서 값을 따른다.
// 순서 값은 상태와 따로 두므로 완료를 풀면 묶음 안의 원래 자리로 돌아간다
const GROUP = { [ITEM_STATE.TODO]: 0, [ITEM_STATE.HOLD]: 1, [ITEM_STATE.DONE]: 2 };
export const groupOf = (it) => (FEATURES.doneLast ? GROUP[it.state] || 0 : 0);
export const listOrder = (items) => [...items].sort((a, b) => groupOf(a) - groupOf(b) || byOrder(a, b));

// 지난 할 일: 오늘보다 앞선 날의 '아직 하지 않음' 항목. [날짜 키, 항목]의 목록이고 오래된 날이 먼저다.
// 완료와 보류는 들어가지 않는다. LIMITS.overdueDays보다 오래된 날은 살피지 않는다
export function overdueItems(today) {
  const out = [], floor = addDays(today, -LIMITS.overdueDays);
  for (const [k, d] of Object.entries(store.days)) {
    if (k >= today || k < floor) continue;
    for (const it of d.items) if (it.state === ITEM_STATE.TODO) out.push([k, it]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : byOrder(a[1], b[1])));
}

/* ───────── 고치기 ─────────
   모두 같은 틀이다. 값을 고치고, 고친 시각을 올리고, 바뀌었다고 알린다. */
function dayOf(key) { return store.days[key] || (store.days[key] = { items: [], del: {}, u: 0 }); }
function touch(key) {
  const d = store.days[key];
  d.u = Math.max(now(), d.u + 1);
  emit(EVT.DATA, { key: 'd_' + key });
}
export function addItem(key, text, order) {
  const d = dayOf(key), t = now();
  const it = { id: uid(), text, state: ITEM_STATE.TODO, c: order == null ? t : order, t };
  d.items.push(it); d.items.sort(byOrder); touch(key);
  return it;
}
export function setState(key, id, state) {
  const it = findItem(key, id); if (!it || it.state === state) return;
  it.state = state; it.t = Math.max(now(), it.t + 1); touch(key);
}
export function setText(key, id, text) {
  const it = findItem(key, id); if (!it) return;
  it.text = text; it.t = Math.max(now(), it.t + 1); touch(key);
}
export function removeItem(key, id) {  // 지운 항목을 돌려준다. 되돌리기에 쓴다
  const d = store.days[key]; if (!d) return null;
  const i = d.items.findIndex((x) => x.id === id); if (i < 0) return null;
  const [it] = d.items.splice(i, 1);
  d.del[id] = Math.max(now(), it.t + 1); touch(key);
  return it;
}
export function restoreItem(key, it) {  // removeItem이 돌려준 항목을 다시 넣는다
  const d = dayOf(key);
  if (d.items.some((x) => x.id === it.id)) return;
  d.items.push({ ...it, t: Math.max(now(), (d.del[it.id] || 0) + 1) });
  d.items.sort(byOrder); touch(key);
}
// 순서 바꾸기. id 항목을 prevId 항목 뒤, nextId 항목 앞에 둔다(맨 앞이면 prevId, 맨 뒤면 nextId가 null).
// 옮긴 항목의 순서 값만 두 이웃의 사이 값으로 고친다. 그래야 다른 기기에서 다른 항목을 고친 것과 합칠 때 부딪히지 않는다.
// 사이 값이 없으면(두 이웃의 순서 값이 같거나 너무 잘게 쪼갰으면) 그날의 순서 값을 0, 1, 2…로 다시 매긴 뒤에 넣는다
export function placeItem(key, id, prevId, nextId) {
  const d = store.days[key], it = findItem(key, id); if (!d || !it || (!prevId && !nextId)) return;
  const between = () => {
    const p = prevId && findItem(key, prevId), n = nextId && findItem(key, nextId);
    const lo = p ? p.c : n.c - 2, hi = n ? n.c : p.c + 2, mid = (lo + hi) / 2;
    return lo < mid && mid < hi ? mid : null;
  };
  let c = between();
  if (c === null) {
    d.items.sort(byOrder).forEach((x, i) => { if (x.c !== i) { x.c = i; x.t = Math.max(now(), x.t + 1); } });
    c = between();
  }
  if (c === null) return;
  it.c = c; it.t = Math.max(now(), it.t + 1);
  d.items.sort(byOrder); touch(key);
}
export function moveItem(fromKey, id, toKey, order) {  // 다른 날로 옮긴다. { from: 지운 항목, to: 새 항목 }을 돌려준다
  const from = removeItem(fromKey, id); if (!from) return null;
  return { from, to: addItem(toKey, from.text, order) };
}
export function setMemo(text) {
  store.memo = { text, u: Math.max(now(), store.memo.u + 1) };
  emit(EVT.DATA, { key: 'memo', pushDelay: TIMING.pushMemo });
}

/* ───────── 합친 결과 넣기(백업 불러오기) ───────── */
// 하루치를 지금 내용과 합친다. 달라진 것이 있으면 true
export function mergeIntoDay(key, incoming) {
  const cur = store.days[key], merged = mergeDay(cur, mergeDay(cleanDay(incoming), null));
  if (!hasContent(merged) || (cur && sig(merged) === sig(cur))) return false;
  merged.u = Math.max(now(), merged.u + 1); store.days[key] = merged;
  emit(EVT.DATA, { key: 'd_' + key });
  return true;
}
// 메모가 지금 것보다 나중에 쓴 것이면 바꾼다. 바꿨으면 true
export function takeNewerMemo(m) {
  if (!m || typeof m.text !== 'string' || !Number.isFinite(m.u) || m.u <= store.memo.u) return false;
  store.memo = { text: m.text.slice(0, LIMITS.memoText), u: m.u };
  emit(EVT.DATA, { key: 'memo' });
  return true;
}
