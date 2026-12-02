// 계정에 저장. Claude 아티팩트판에서만 돈다. 사이트판에서는 initSync가 바로 끝나고 아무 일도 하지 않는다.
// 계정 저장소에는 하루치마다 문서 하나('d_2026-12-02'), 메모에 문서 하나('memo')를 둔다.
// 다른 기기에서 바뀐 내용을 받으면 store.js의 mergeDay로 합치고, 합친 결과가 받은 것과 다르면 되돌려 보낸다.

import { SYNC_MODE, TIMING, LIMITS } from './config.js';
import { EVT, on, emit } from './hub.js';
import { now, DAY_RE } from './dates.js';
import { el, activeEl } from './dom.js';
import { store, cleanDay, mergeDay, sig, hasContent } from './store.js';
import { loadLocal, dropLocal, saveLocal, saveLocalSoon, getNamespace, setNamespace } from './persist.js';
import { ui } from './state.js';
import { runtimeReady, use } from './claude.js';

export const sync = {
  mode: SYNC_MODE.LOCAL,  // SYNC_MODE 값
  col: null,              // 계정 저장소에서 이 사용자의 문서 모음
  ready: false,           // 계정의 내용을 한 번이라도 받았는지
  stalled: false,         // 보내기가 거듭 실패했는지
  retries: 0,             // 끊긴 연결을 다시 연 횟수
  waitTimer: 0,
  get ns() { return getNamespace(); },
};
const canPush = () => !!sync.col && sync.mode !== SYNC_MODE.READONLY && sync.mode !== SYNC_MODE.FULL;

/* ───────── 보내기 ─────────
   문서마다 따로 예약한다. 연달아 고치면 마지막 내용만 보낸다. */
export const pushState = {};  // 문서 키 → { timer, busy, dirty, tries }
function queuePush(key, delay) {
  if (!canPush()) return;
  const st = pushState[key] || (pushState[key] = { timer: 0, busy: false, dirty: false, tries: 0 });
  st.dirty = true; st.tries = 0;
  clearTimeout(st.timer);
  st.timer = setTimeout(() => flushPush(key), delay == null ? TIMING.push : delay);
}
async function flushPush(key) {
  const st = pushState[key];
  if (!st || st.busy || !st.dirty || !canPush()) return;
  st.dirty = false; st.busy = true;
  let ok = false, code = '';
  try {
    let body = null;
    if (key === 'memo') body = { v: 1, text: store.memo.text, u: store.memo.u };
    else { const d = store.days[key.slice(2)]; if (d) body = { v: 1, items: d.items.map((i) => ({ ...i })), del: { ...d.del }, u: d.u }; }
    if (body) await sync.col.doc(key).set(body);
    ok = true;
  } catch (e) { code = (e && e.code) || 'unavailable'; }
  st.busy = false;
  if (ok) {
    st.tries = 0; sync.stalled = false;
    if (st.dirty) st.timer = setTimeout(() => flushPush(key), TIMING.pushAgain);
  } else if (code === 'quota_exceeded') {
    sync.mode = SYNC_MODE.FULL;
  } else if (code === 'unavailable' || code === 'resource_exhausted') {
    st.dirty = true; st.tries += 1;
    if (st.tries <= TIMING.pushRetries) st.timer = setTimeout(() => flushPush(key), TIMING.pushRetry * st.tries + Math.random() * TIMING.pushRetryJitter);
    else sync.stalled = true;
  } else {
    sync.mode = SYNC_MODE.READONLY;  // 계정 저장소가 이 사용자의 쓰기를 거절했다. 이 기기에만 저장하며 계속 쓴다
  }
  emit(EVT.SYNC);
}
// 인터넷이 돌아왔을 때 밀린 것을 보낸다
export function retryPushes() { for (const k of Object.keys(pushState)) if (pushState[k].dirty) queuePush(k, TIMING.pushOnline); }

/* ───────── 받기 ───────── */
function applyRemoteDay(k, data) {
  const remote = mergeDay(cleanDay(data), null), local = store.days[k];
  const merged = mergeDay(local, remote), sm = sig(merged);
  let changed = false;
  if (!local || sm !== sig(local)) { store.days[k] = merged; changed = true; }
  if (sm !== sig(remote)) { merged.u = Math.max(now(), merged.u + 1); store.days[k] = merged; queuePush('d_' + k, TIMING.pushRemote); }
  return changed;
}
let memoLater = 0;
function applyRemoteMemo(data) {
  const r = { text: typeof data.text === 'string' ? data.text.slice(0, LIMITS.memoText) : '', u: Number.isFinite(data.u) ? data.u : 0 };
  if (r.u > store.memo.u) {
    const wait = activeEl() === el.memo ? TIMING.memoQuiet - (now() - ui.memoTypedAt) : 0;
    if (wait > 0) {  // 여기서 메모를 치는 중이다. 손을 멈춘 뒤에 다시 본다. 치는 칸이 손 밑에서 바뀌지 않게 한다
      clearTimeout(memoLater);
      memoLater = setTimeout(() => {
        if (r.u > store.memo.u) { store.memo = r; saveLocalSoon(); emit(EVT.RENDER, { only: 'memo' }); } else queuePush('memo', TIMING.pushMissing);
      }, wait + 60);
      return false;
    }
    store.memo = r; return true;
  }
  if (r.u < store.memo.u) queuePush('memo', TIMING.pushRemote);
  return false;
}
function onSnap(snap) {
  let changed = false; const seen = new Set(), wasReady = sync.ready;
  for (const doc of snap.docs) {
    const data = doc.exists === false ? null : doc.data();
    if (!data) continue;
    seen.add(doc.id);
    if (doc.id === 'memo') changed = applyRemoteMemo(data) || changed;
    else if (doc.id.startsWith('d_') && DAY_RE.test(doc.id.slice(2))) changed = applyRemoteDay(doc.id.slice(2), data) || changed;
  }
  if (!(snap.metadata && snap.metadata.fromCache)) {
    clearTimeout(sync.waitTimer);
    // 계정에 아직 없는 날과 메모를 보낸다
    for (const [k, d] of Object.entries(store.days)) if (!seen.has('d_' + k) && hasContent(d)) queuePush('d_' + k, TIMING.pushMissing);
    if (!seen.has('memo') && store.memo.u) queuePush('memo', TIMING.pushMissing);
    sync.ready = true; sync.retries = 0;
    if (sync.mode === SYNC_MODE.CONNECTING || sync.mode === SYNC_MODE.WAITING) sync.mode = SYNC_MODE.SYNCED;
  }
  if (changed) { saveLocalSoon(); if (ui.editing) ui.listDirty = true; else emit(EVT.RENDER); }
  emit(EVT.SYNC, { firstReady: sync.ready && !wasReady });
}

/* ───────── 연결 ───────── */
// 계정을 알게 되면 저장 이름을 계정 id로 바꾼다. 그 전에 'local'에 적어 둔 내용은 함께 가져간다
function adoptNamespace(id) {
  const cur = getNamespace();
  if (cur === id) return;
  const mine = loadLocal(id);
  if (cur === 'local') {
    for (const [k, d] of Object.entries(store.days)) mine.days[k] = mergeDay(mine.days[k], d);
    if (store.memo.u > mine.memo.u) mine.memo = store.memo;
    dropLocal('local');
  }
  setNamespace(id); store.days = mine.days; store.memo = mine.memo;
  saveLocal(); emit(EVT.RENDER);
}
function listen() {
  sync.col.onSnapshot(onSnap, (e) => {
    clearTimeout(sync.waitTimer);
    if (e && e.code === 'unavailable' && sync.retries < TIMING.listenRetries) {  // 잠깐 끊긴 것이면 몇 번까지 다시 연다
      sync.retries += 1; sync.mode = SYNC_MODE.WAITING; emit(EVT.SYNC);
      setTimeout(() => { if (sync.col) { try { listen(); } catch { sync.col = null; sync.mode = SYNC_MODE.READONLY; emit(EVT.SYNC); } } }, TIMING.listenRetry * sync.retries);
      return;
    }
    sync.col = null; sync.mode = SYNC_MODE.READONLY; emit(EVT.SYNC);
  });
}
export async function initSync() {
  if (!(await runtimeReady)) return;
  sync.mode = SYNC_MODE.CONNECTING; emit(EVT.SYNC);
  const [db, user] = await Promise.all([use('db'), use('user')]);
  let id = null;
  try { id = user && typeof user.id === 'function' ? await user.id() : null; } catch { id = null; }
  if (!db || typeof id !== 'string' || !id) { sync.mode = SYNC_MODE.LOCAL; emit(EVT.SYNC); return; }
  adoptNamespace(id);
  try {
    sync.col = db.collection('data/users/' + id);
    sync.waitTimer = setTimeout(() => { if (!sync.ready && sync.mode === SYNC_MODE.CONNECTING) { sync.mode = SYNC_MODE.WAITING; emit(EVT.SYNC); } }, TIMING.syncWait);
    listen();
  } catch { sync.col = null; sync.mode = SYNC_MODE.LOCAL; emit(EVT.SYNC); }
}

on(EVT.DATA, (d) => queuePush(d.key, d.pushDelay));  // 데이터가 바뀔 때마다 계정에 보내기를 예약한다
