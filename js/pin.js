// 고정. 메모지를 다른 창 위에 띄워 둔다. 브라우저 탭은 스스로 항상 위에 있을 수 없어서 여는 곳마다 방법이 다르다.
//
//   사이트판, 크롬·엣지     Document Picture-in-Picture 창으로 메모지를 옮긴다 (openFloat). 브라우저가 그리는 제목 표시줄은 없앨 수 없다
//   설치한 Claude 앱        창을 틀도 바탕도 없는 투명한 창으로 바꾸고 항상 위에 둔다. 메모지의 윤곽만 보인다 (applyPin)
//   그 밖의 브라우저        쓸 수 없다. 누르면 되는 곳을 안내한다 (settings.js의 고정 안내)
//   손가락만 쓰는 기기      버튼을 숨긴다 (main.js가 no-pin 클래스를 붙인다)

import { POP, INSTALL, ICON, ICON_SHAPE, KEYS, TIMING, PLACEMENT, PIN_WINDOW } from './config.js';
import { TEXT } from './text.js';
import { desk, app, holder, el, h, cssPx } from './dom.js';
import { LS } from './storage.js';
import { isMac, inAppWindow } from './device.js';
import { now } from './dates.js';
import { use } from './claude.js';
import { saveIfPending } from './persist.js';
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
  pd.documentElement.setAttribute('data-fill', '');  // 작은 창은 메모지가 가득 채운다. 창을 키워도 둘레에 바탕이 남지 않는다(css/app.css)
  copyStyles(pd);
  pd.addEventListener('keydown', onKey);
  holder.hidden = false; pd.body.append(desk);
  env.pip = pip; renderPin();
  pip.addEventListener('pagehide', () => {
    document.body.insertBefore(desk, holder); holder.hidden = true; env.pip = null; renderPin();
  }, { once: true });
}
export function closeFloat() { if (env.pip) env.pip.close(); }

/* ───────── 설치한 Claude 앱 ─────────
   고정하면 창을 '윤곽만 보이는 창'으로 바꾼다. 틀(제목 표시줄)과 바탕이 없는 투명한 창이고, 메모지가 창을 가득 채운다.
   창 옵션을 바꾸면 Claude 앱이 창을 다시 만들고 이 페이지를 다시 연다. 다시 열린 뒤 initDesktop이 창의 실제 상태를 읽어 화면을 맞춘다. */
const shapeOptions = () => ({ ...PIN_WINDOW, width: cssPx('--float-w'), height: cssPx('--float-h') });
const isShaped = (o) => !!o && o.frame === false && o.transparent === true;
const isDenied = (e) => String((e && e.message) || '').startsWith('EPERM');

async function applyPin(on) {
  const w = env.desktop.window;
  // 창이 다시 만들어진 뒤 보던 자리로 돌아가도록 적어 둔다
  LS.set(KEYS.resume, JSON.stringify({ day: ui.day, tab: ui.tab, draft: el.input.value, pin: on, t: now() }));
  // 창의 자리. 고정하면 메모지 크기로 줄이되 오른쪽 위 모서리는 그 자리에 둔다. 풀면 있던 자리와 크기 그대로
  let target = null;
  try {
    const b = await w.getBounds();
    if (b) {
      const W = cssPx('--float-w'), H = cssPx('--float-h');
      target = on ? { x: b.x + b.width - W, y: b.y, width: W, height: H } : { x: b.x, y: b.y, width: b.width, height: b.height };
      LS.set(KEYS.bounds, JSON.stringify({ ...target, t: now() }));
    }
  } catch { /* 위치는 없어도 된다 */ }
  try {
    let res;
    if (!on) res = await w.setOptions({});
    else {
      try { res = await w.setOptions(shapeOptions()); }
      catch (e) {  // 윤곽만 보이는 창을 만들 수 없는 Claude 앱(옵션을 모르는 예전 판): 틀이 있는 채로 항상 위에만 둔다
        if (isDenied(e)) throw e;
        res = await w.setOptions({ alwaysOnTop: true });
      }
    }
    if (res && res.reloading) return;  // 창이 다시 만들어지고 이 페이지가 다시 열린다
    if (res && res.applied === 'next_open') showToast(TEXT.pin.nextOpen);
    const live = !(res && res.applied === 'next_open');
    env.pinned = on && live;
    env.shaped = env.pinned && isShaped(res && res.options);
    if (live && target) w.setBounds(target).catch(() => {});
  } catch (e) {
    prefs.pin = false; savePrefs(); env.pinned = false; env.shaped = false;
    const denied = isDenied(e);
    showToast(denied ? TEXT.pin.denied : TEXT.pin.unavailable,
      denied ? { label: TEXT.pin.permission, fn: () => { env.desktop.permissions.manage().catch(() => {}); } } : null);
  }
  LS.del(KEYS.resume); LS.del(KEYS.bounds);
  syncShape(); renderPin();
  if (env.shaped) showToast(TEXT.pin.dragHint);
}
// 창에 틀과 바탕이 없으면(env.shaped) 메모지의 윤곽만 보이게 그린다. 표시는 <html data-shape>이고 모양은 css/app.css의 '윤곽만 보이는 창'에 있다.
// index.html의 머리에 있는 스크립트가 고정 여부(prefs.pin)로 미리 붙여 두기도 한다. 여기서 창의 실제 상태로 다시 맞춘다
function syncShape() {
  document.documentElement.toggleAttribute('data-shape', env.shaped);
  el.hideBtn.hidden = el.closeBtn.hidden = !env.shaped;  // 제목 표시줄이 없으니 창을 내리는 버튼과 닫는 버튼을 보인다
  placeCrossGuard();
}
// 윤곽만 보이는 창에서는 위쪽 그림이 창을 끄는 자리다. 끄는 자리에서는 누르기가 페이지에 오지 않으므로 십자가 자리는 빼 두어야 하는데,
// SVG 안의 도형에는 끄는 자리 표시(app-region)가 듣지 않는다. 그래서 십자가와 같은 자리에 빈 상자를 올려 그 상자를 뺀다. 누르기는 상자를 지나 십자가에 닿는다
const crossGuard = h('div', { class: 'cross-guard', 'aria-hidden': 'true' });
function placeCrossGuard() {
  const hit = env.shaped ? [...app.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0) : null;
  if (!hit) { crossGuard.remove(); return; }
  const scene = app.querySelector('.scene'), a = hit.getBoundingClientRect(), s = scene.getBoundingClientRect();
  const k = s.width / scene.offsetWidth || 1;  // 메모지를 키워 보이는 기기(--pad-zoom)에서는 화면의 길이를 그만큼 줄여 적는다
  Object.assign(crossGuard.style, { left: `${(a.left - s.left) / k}px`, top: `${(a.top - s.top) / k}px`, width: `${a.width / k}px`, height: `${a.height / k}px` });
  if (crossGuard.parentNode !== scene) scene.append(crossGuard);
}
// 창 내리기 버튼. 윈도우에서는 작업 표시줄로 내려가고, 맥에서는 숨는다(Dock의 아이콘을 누르면 다시 나온다)
export function hideWindow() {
  if (env.desktop && env.desktop.window) env.desktop.window.hide().catch(() => {});
}
// 창 닫기 버튼. Claude의 창 기능에는 창을 닫는 부름이 없어서 웹의 window.close()로 닫는다(Electron은 창의 페이지가 부른 닫기를 받아 준다).
// 페이지가 다른 틀 안에 들어 있으면 맨 바깥 창에도 청한다. 앱이 받아 주지 않아 TIMING.closeWait 뒤에도 창이 그대로면 창을 내린다.
// 닫기 전에 기다리던 저장을 마친다
export function closeWindow() {
  saveIfPending();
  try { window.close(); if (window.top !== window) window.top.close(); } catch { /* 닫기를 받아 주지 않는 곳 */ }
  setTimeout(hideWindow, TIMING.closeWait);
}
// 시작할 때: Claude 데스크톱 앱의 창 기능이 있는지 보고, 있으면 아이콘·고정·창 위치를 맞춘다
export async function initDesktop() {
  const d = await use('desktop');
  env.desktop = d;
  if (d && d.window) {
    env.inApp = true;
    drawIcon(ICON.size, isMac() ? ICON_SHAPE.MAC : ICON_SHAPE.TILE).then((png) => { if (png && d.app && d.app.dock) d.app.dock.setIcon(png).catch(() => {}); });
    const w = d.window;
    // 창이 지금 실제로 가진 옵션(applied)으로 고정 여부와 윤곽만 보이는 창인지를 안다
    try { const o = await w.getOptions(), cur = o.applied || o.options || {}; env.pinned = !!cur.alwaysOnTop; env.shaped = isShaped(cur); } catch { env.pinned = false; env.shaped = false; }
    syncShape(); renderPin();  // 아래의 일들을 기다리지 않고 화면부터 맞춘다
    // 테마를 바꾸거나 창 크기가 달라지면 십자가의 자리가 달라진다
    new MutationObserver(placeCrossGuard).observe(desk, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    window.addEventListener('resize', placeCrossGuard);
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
    if (env.justPinned && env.shaped) showToast(TEXT.pin.dragHint);
  } else if (d && d.install) {
    try { env.install = await d.install.state(); } catch { env.install = INSTALL.UNAVAILABLE; }
  }
  syncShape(); renderPin();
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
