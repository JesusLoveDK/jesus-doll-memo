// 진단 정보. 의견에 붙여 보내는 한 줄과, 설정 창 맨 아래의 판 번호를 빠르게 여러 번 누르면 열리는 진단 정보 창.
// 적어 둔 할 일과 메모의 내용은 담지 않는다. 개수와 글자 수만 센다.

import { APP, ITEM_STATE, THEMES, LIMITS, TIMING, KEYS } from './config.js';
import { TEXT } from './text.js';
import { app, h } from './dom.js';
import { LS } from './storage.js';
import { deviceSummary, inAppWindow, onHomeScreen, openedFromFile } from './device.js';
import { now } from './dates.js';
import { store } from './store.js';
import { sync } from './sync.js';
import { prefs, env } from './state.js';
import { showToast } from './toast.js';

// 어디에서 열었는지
function placeName() {
  const p = TEXT.diag.place;
  if (!env.standalone) return p.claude;
  if (openedFromFile()) return p.file;
  if (inAppWindow()) return p.app;
  return onHomeScreen() ? p.home : p.site;
}
const themeName = () => (THEMES.find((t) => t.id === prefs.theme) || {}).name || prefs.theme;
const screenText = () => `${innerWidth}×${innerHeight} @${devicePixelRatio}x zoom ${getComputedStyle(app).zoom || 1}`;

// 의견에 붙이는 한 줄. 사람이 시트에서 바로 읽을 수 있게 ' | '로 잇는다
export function diagLine() {
  const { os, browser } = deviceSummary();
  return [TEXT.diag.version(APP.version), os, browser, placeName(), screenText(), themeName(), navigator.language, 'sync:' + sync.mode].filter(Boolean).join(' | ');
}

function countItems() {
  let days = 0, items = 0, done = 0;
  for (const d of Object.values(store.days)) {
    if (!d || !d.items || !d.items.length) continue;
    days += 1; items += d.items.length; done += d.items.filter((it) => it.state === ITEM_STATE.DONE).length;
  }
  return { days, items, done };
}
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.round(n / 1024) + 'KB');
async function tryOr(fn, fallback) { try { return await fn(); } catch { return fallback; } }

// 진단 정보 창의 줄들. [이름, 값]
export async function diagRows() {
  const r = TEXT.diag.rows, t = TEXT.diag, { os, browser } = deviceSummary(), c = countItems();
  const usage = await tryOr(async () => { const e = await navigator.storage.estimate(); return t.usage(size(e.usage || 0), size(e.quota || 0)); }, t.unknown);
  const keep = await tryOr(async () => ((await navigator.storage.persisted()) ? t.yes : t.no), t.unknown);
  const cached = await tryOr(async () => {
    const names = await caches.keys(); let files = 0;
    for (const n of names) files += (await (await caches.open(n)).keys()).length;
    return names.length ? t.caches(names.join(', '), files) : t.none;
  }, t.none);
  const queued = (() => { const q = LS.json(KEYS.voc); return Array.isArray(q) ? q.length : 0; })();
  return [
    [r.version, APP.version], [r.device, os || t.unknown], [r.browser, browser || t.unknown], [r.place, placeName()],
    [r.screen, screenText()], [r.theme, themeName()], [r.lang, navigator.language || t.unknown], [r.save, sync.mode],
    [r.items, t.items(c.days, c.items, c.done)], [r.memo, t.chars((store.memo && store.memo.text || '').length)],
    [r.usage, usage], [r.keep, keep],
    [r.sw, navigator.serviceWorker && navigator.serviceWorker.controller ? t.swOn : t.swOff], [r.caches, cached],
    [r.voc, t.count(queued)], [r.online, navigator.onLine === false ? t.no : t.yes],
  ];
}

// 진단 정보 창. 줄은 열자마자 비워 두고, 다 모으면 채운다(저장 용량 등은 브라우저에 물어봐야 한다)
let diagCopyText = '';
export function buildDiag() {
  const list = h('dl', { class: 'keys diag-list' });
  diagCopyText = diagLine();
  diagRows().then((rows) => {
    list.replaceChildren(...rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
    diagCopyText = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  });
  return h('section', null, h('h3', { text: TEXT.diag.title }), list,
    h('div', { class: 'pair' },
      h('button', { type: 'button', class: 'btn2', 'data-act': 'diag-copy', text: TEXT.diag.copy }),
      h('button', { type: 'button', class: 'btn2', 'data-act': 'diag-update', text: TEXT.diag.update })),
    h('div', { class: 'pair' }, h('button', { type: 'button', class: 'btn2', 'data-act': 'settings', text: TEXT.diag.back })));
}
export function copyDiag() {  // 누른 그 자리에서 바로 복사한다. 기다린 뒤에 복사하면 사파리가 막는다
  try { navigator.clipboard.writeText(diagCopyText).then(() => showToast(TEXT.diag.copied), () => showToast(TEXT.diag.copyFailed)); }
  catch { showToast(TEXT.diag.copyFailed); }
}
export function checkUpdate() {  // 서비스 워커에게 새 sw.js가 있는지 지금 물어보게 한다. 새 파일은 다음에 열 때 받는다
  if (!env.standalone || !('serviceWorker' in navigator)) { showToast(TEXT.diag.updateNone); return; }
  navigator.serviceWorker.getRegistration().then((reg) => { if (reg) reg.update().catch(() => {}); showToast(reg ? TEXT.diag.updateAsked : TEXT.diag.updateNone); }, () => showToast(TEXT.diag.updateNone));
}

// 판 번호를 TIMING.diagTapWindow 안에 LIMITS.diagTaps번 누르면 true
let versionTaps = [];
export function tapVersion() {
  const t = now();
  versionTaps = versionTaps.filter((x) => t - x < TIMING.diagTapWindow).concat(t);
  if (versionTaps.length < LIMITS.diagTaps) return false;
  versionTaps = [];
  return true;
}
