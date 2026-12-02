// 고정. 메모지를 다른 창 위에 띄워 둔다. 브라우저 탭은 스스로 항상 위에 있을 수 없어서 여는 곳마다 방법이 다르다.
//
//   사이트판, 크롬·엣지     Document Picture-in-Picture 창으로 메모지를 옮긴다 (openFloat)
//   설치한 Claude 앱        창 옵션 alwaysOnTop을 켠다 (applyPin)
//   그 밖의 브라우저        쓸 수 없다. 누르면 되는 곳을 안내한다 (settings.js의 고정 안내)
//   손가락만 쓰는 기기      버튼을 숨긴다 (main.js가 no-pin 클래스를 붙인다)

import { POP, INSTALL, ICON, ICON_SHAPE, KEYS, TIMING, PLACEMENT } from './config.js';
import { TEXT } from './text.js';
import { desk, app, holder, el, cssPx } from './dom.js';
import { LS } from './storage.js';
import { isMac, inAppWindow } from './device.js';
import { now } from './dates.js';
import { use } from './claude.js';
import { prefs, savePrefs, ui, env } from './state.js';
import { showToast } from './toast.js';
import { closePop, togglePop } from './settings.js';
import { drawIcon } from './art.js';
import { onKey } from './keys.js';

export function renderPin() {
  const on = env.inApp ? env.pinned : !!env.pip;
  el.pinBtn.setAttribute('aria-pressed', String(on));
  el.pinLabel.textContent = on ? TEXT.pin.on : TEXT.pin.off;
}
export async function onPin() {  // 고정 버튼을 눌렀을 때
  if (env.inApp) { prefs.pin = !env.pinned; savePrefs(); await applyPin(prefs.pin); return; }
  if (env.pip) { env.pip.close(); return; }
  if (canFloat()) { try { await openFloat(); return; } catch { /* 열지 못하면 아래의 안내로 */ } }
  togglePop(POP.PIN);
}

/* ───────── 떠 있는 작은 창(사이트판, 크롬·엣지) ─────────
   새 페이지를 여는 것이 아니다. 지금 페이지의 desk 요소를 통째로 작은 창의 문서로 옮기고, 창이 닫히면 되돌린다.
   그래서 적던 내용과 화면 상태가 그대로 따라간다. */
const canFloat = () => { try { return !env.inApp && 'documentPictureInPicture' in window && window.top === window.self; } catch { return false; } };
// 규칙을 읽을 수 있는 스타일은 글자로 옮기고(바로 적용된다), 다른 출처라 읽을 수 없는 글꼴 스타일은 링크로 넣는다
function copyStyles(pd) {
  for (const sheet of document.styleSheets) {
    try {
      const st = pd.createElement('style');
      st.textContent = [...sheet.cssRules].map((r) => r.cssText).join('\n');
      pd.head.append(st);
    } catch {
      if (sheet.href) { const link = pd.createElement('link'); link.rel = 'stylesheet'; link.href = sheet.href; pd.head.append(link); }
    }
  }
}
async function openFloat() {
  const pip = await window.documentPictureInPicture.requestWindow({ width: cssPx('--float-w'), height: cssPx('--float-h') });
  const pd = pip.document;
  pd.documentElement.lang = 'ko'; pd.title = document.title;
  copyStyles(pd);
  pd.addEventListener('keydown', onKey);
  holder.hidden = false; pd.body.append(desk);
  env.pip = pip; renderPin();
  pip.addEventListener('pagehide', () => {
    document.body.insertBefore(desk, holder); holder.hidden = true; env.pip = null; renderPin();
  }, { once: true });
}
export function closeFloat() { if (env.pip) env.pip.close(); }

/* ───────── 설치한 Claude 앱 ───────── */
async function applyPin(on) {
  const w = env.desktop.window;
  // 옵션을 바꾸면 창이 다시 만들어지기도 한다. 그때 보던 자리로 돌아가도록 적어 둔다
  LS.set(KEYS.resume, JSON.stringify({ day: ui.day, tab: ui.tab, draft: el.input.value, t: now() }));
  try { const b = await w.getBounds(); if (b) LS.set(KEYS.bounds, JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, t: now() })); } catch { /* 위치는 없어도 된다 */ }
  try {
    const res = await w.setOptions(on ? { alwaysOnTop: true } : {});
    if (res && res.reloading) return;  // 창이 다시 만들어지고 이 페이지가 다시 열린다
    if (res && res.applied === 'next_open') showToast(TEXT.pin.nextOpen);
    env.pinned = on && !(res && res.applied === 'next_open');
  } catch (e) {
    prefs.pin = false; savePrefs(); env.pinned = false;
    const denied = String((e && e.message) || '').startsWith('EPERM');
    showToast(denied ? TEXT.pin.denied : TEXT.pin.unavailable,
      denied ? { label: TEXT.pin.permission, fn: () => { env.desktop.permissions.manage().catch(() => {}); } } : null);
  }
  LS.del(KEYS.resume); LS.del(KEYS.bounds);
  renderPin();
}
// 시작할 때: Claude 데스크톱 앱의 창 기능이 있는지 보고, 있으면 아이콘·고정·창 위치를 맞춘다
export async function initDesktop() {
  const d = await use('desktop');
  env.desktop = d;
  if (d && d.window) {
    env.inApp = true;
    drawIcon(ICON.size, isMac() ? ICON_SHAPE.MAC : ICON_SHAPE.TILE).then((png) => { if (png && d.app && d.app.dock) d.app.dock.setIcon(png).catch(() => {}); });
    const w = d.window;
    try { const o = await w.getOptions(); env.pinned = !!((o.applied && o.applied.alwaysOnTop) || (!o.applied && o.options && o.options.alwaysOnTop)); } catch { env.pinned = false; }
    const saved = LS.json(KEYS.bounds); LS.del(KEYS.bounds);
    if (saved && now() - saved.t < TIMING.resumeWindow) w.setBounds({ x: saved.x, y: saved.y, width: saved.width, height: saved.height }).catch(() => {});
    const retry = LS.get(KEYS.pinTry); LS.del(KEYS.pinTry);
    if (prefs.pin && !env.pinned) {
      let perm = 'prompt';
      try { perm = await d.permissions.state('overlay'); } catch { perm = 'prompt'; }
      if (perm === 'granted' && !retry) { LS.set(KEYS.pinTry, '1'); await applyPin(true); }  // 조용히 한 번만 다시 해 본다. 되풀이하지 않는다
      else { prefs.pin = false; savePrefs(); }
    }
    if (!LS.get(KEYS.placed)) {  // 처음 열 때 화면 오른쪽 위에 놓는다
      const place = () => w.place({ anchor: PLACEMENT.anchor, margin: PLACEMENT.margin, width: cssPx('--float-w'), height: cssPx('--float-h') }).then(() => LS.set(KEYS.placed, '1'));
      place().catch(() => app.addEventListener('pointerdown', () => { place().catch(() => {}); }, { once: true }));
    }
  } else if (d && d.install) {
    try { env.install = await d.install.state(); } catch { env.install = INSTALL.UNAVAILABLE; }
  }
  renderPin();
}
// 고정 안내의 '앱으로 설치'를 눌렀을 때
export function requestClaudeInstall() {
  env.desktop.install.request().then((r) => {
    if (r === 'installed') { env.install = INSTALL.INSTALLED; closePop(); showToast(TEXT.pin.installStarted); }
    else if (r !== 'cancelled') showToast(TEXT.pin.installFailed);
  }, () => showToast(TEXT.pin.installFailed));
}

/* ───────── 브라우저에서 설치한 앱(사이트판) ───────── */
// 처음 열 때 한 번, 창을 메모지 크기로 맞춘다
export function fitAppWindowOnce() {
  if (window.__JDM_STANDALONE__ !== true || LS.get(KEYS.sized)) return;
  try { if (inAppWindow()) { window.resizeTo(cssPx('--app-w'), cssPx('--app-h')); LS.set(KEYS.sized, '1'); } } catch { /* 크기를 바꿀 수 없는 창 */ }
}
