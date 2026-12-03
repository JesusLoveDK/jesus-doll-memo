// 이 기기에 저장. store 전체를 브라우저 저장소(localStorage)의 한 키에 JSON으로 쓰고, 시작할 때 읽는다.
// 저장 이름(namespace)은 사이트판에서 늘 'local'이고, Claude 아티팩트판에서는 계정 id가 된다(sync.js가 바꾼다).
// 같은 브라우저에서 창을 여럿 열 수 있다(탭 둘, 탭과 설치한 앱). 창마다 store를 따로 들고 있으므로, 쓰기 전과 다른 창이 저장했을 때
// 저장소의 사본을 합친다. 그러지 않으면 나중에 저장하는 창이 먼저 저장한 창의 내용을 지운다.

import { KEYS, LIMITS, TIMING } from './config.js';
import { EVT, on, emit } from './hub.js';
import { LS } from './storage.js';
import { isFirefox } from './device.js';
import { DAY_RE } from './dates.js';
import { store, cleanDay, mergeDay, mergeIntoDay, takeNewerMemo } from './store.js';
import { ui } from './state.js';

let namespace = LS.get(KEYS.namespace) || 'local';
export const getNamespace = () => namespace;
export function setNamespace(id) { namespace = id; }
const dataKey = (ns) => KEYS.data + ns;

// 이 창이 마지막으로 읽거나 쓴 저장 내용(글자 그대로). 저장소의 것이 이와 같으면 다른 창이 고친 것이 없으니 다시 풀어 보지 않는다
let seenRaw = null;
// 저장된 것을 읽어 정리한 사본을 돌려준다. store에 넣는 것은 부른 쪽이 한다
export function loadLocal(ns) {
  const text = LS.get(dataKey(ns)); if (ns === namespace) seenRaw = text;
  let raw = null; try { raw = text ? JSON.parse(text) : null; } catch { raw = null; }
  const out = { days: {}, memo: { text: '', u: 0 } };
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
  const taken = takeStored();  // 쓰기 전에, 다른 창이 그사이 저장한 것을 합친다
  clearTimeout(saveTimer); saveTimer = 0;  // 합치면서 예약된 저장은 지금 쓰는 것으로 갈음한다
  const text = JSON.stringify(store), ok = LS.set(dataKey(namespace), text);
  if (ok) seenRaw = text;
  LS.set(KEYS.namespace, namespace);
  emit(EVT.SAVED, ok);
  if (taken) showTaken();
}
// 저장소에 있는 사본을 지금 내용에 합친다. 날마다 항목별로 나중에 고친 쪽이 이기고 지운 기록도 함께 합치며(store.js의 mergeDay),
// 메모는 나중에 쓴 쪽을 쓴다. 달라진 것이 있으면 true
function takeStored() {
  if (LS.get(dataKey(namespace)) === seenRaw) return false;  // 이 창이 마지막으로 본 그대로다
  const other = loadLocal(namespace); let changed = false;
  for (const [k, d] of Object.entries(other.days)) if (mergeIntoDay(k, d)) changed = true;
  if (takeNewerMemo(other.memo)) changed = true;
  return changed;
}
// 합쳐서 달라진 내용을 화면에 옮긴다. 할 일을 고치는 중이면 입력 칸이 사라지지 않게 미룬다(sync.js가 계정의 내용을 받을 때와 같다)
function showTaken() { if (ui.editing) ui.listDirty = true; else emit(EVT.RENDER); }
// 다른 창이 저장하면 브라우저가 알려 준다(저장한 창 자신에게는 오지 않는다). 가려져 있어 놓친 것은 다음에 저장할 때 합쳐진다
window.addEventListener('storage', (e) => { if (e.key === dataKey(namespace) && takeStored()) showTaken(); });
// 창을 닫거나 가릴 때: 기다리던 저장이 있으면 바로 한다
export function saveIfPending() { if (saveTimer) saveLocal(); }

// 처음 적을 때 한 번, 브라우저에 이 사이트의 저장 내용을 오래 두라고 청한다(파이어폭스는 창을 띄워 물어서 뺀다)
export function askToKeep() {
  if (LS.get(KEYS.keep)) return;
  LS.set(KEYS.keep, '1');
  try { if (navigator.storage && navigator.storage.persist && !isFirefox()) navigator.storage.persist().catch(() => {}); } catch { /* 없는 브라우저 */ }
}

on(EVT.DATA, saveLocalSoon);  // 데이터가 바뀔 때마다 저장을 예약한다
