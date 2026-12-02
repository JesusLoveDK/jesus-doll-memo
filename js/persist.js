// 이 기기에 저장. store 전체를 브라우저 저장소(localStorage)의 한 키에 JSON으로 쓰고, 시작할 때 읽는다.
// 저장 이름(namespace)은 사이트판에서 늘 'local'이고, Claude 아티팩트판에서는 계정 id가 된다(sync.js가 바꾼다).

import { KEYS, LIMITS, TIMING } from './config.js';
import { EVT, on, emit } from './hub.js';
import { LS } from './storage.js';
import { isFirefox } from './device.js';
import { DAY_RE } from './dates.js';
import { store, cleanDay, mergeDay } from './store.js';

let namespace = LS.get(KEYS.namespace) || 'local';
export const getNamespace = () => namespace;
export function setNamespace(id) { namespace = id; }
const dataKey = (ns) => KEYS.data + ns;

// 저장된 것을 읽어 정리한 사본을 돌려준다. store에 넣는 것은 부른 쪽이 한다
export function loadLocal(ns) {
  const raw = LS.json(dataKey(ns)), out = { days: {}, memo: { text: '', u: 0 } };
  if (raw && typeof raw === 'object') {
    if (raw.days && typeof raw.days === 'object') {
      for (const [k, v] of Object.entries(raw.days)) if (DAY_RE.test(k)) out.days[k] = mergeDay(cleanDay(v), null);
    }
    if (raw.memo && typeof raw.memo.text === 'string') out.memo = { text: raw.memo.text.slice(0, LIMITS.memoText), u: Number(raw.memo.u) || 0 };
  }
  return out;
}
export function dropLocal(ns) { LS.del(dataKey(ns)); }

let saveTimer = 0;
export function saveLocalSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveLocal, TIMING.saveDelay); }
export function saveLocal() {
  clearTimeout(saveTimer); saveTimer = 0;
  const ok = LS.set(dataKey(namespace), JSON.stringify(store));
  LS.set(KEYS.namespace, namespace);
  emit(EVT.SAVED, ok);
}
// 창을 닫거나 가릴 때: 기다리던 저장이 있으면 바로 한다
export function saveIfPending() { if (saveTimer) saveLocal(); }

// 처음 적을 때 한 번, 브라우저에 이 사이트의 저장 내용을 오래 두라고 청한다(파이어폭스는 창을 띄워 물어서 뺀다)
export function askToKeep() {
  if (LS.get(KEYS.keep)) return;
  LS.set(KEYS.keep, '1');
  try { if (navigator.storage && navigator.storage.persist && !isFirefox()) navigator.storage.persist().catch(() => {}); } catch { /* 없는 브라우저 */ }
}

on(EVT.DATA, saveLocalSoon);  // 데이터가 바뀔 때마다 저장을 예약한다
