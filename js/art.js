// 그림. 인형과 어린 양을 js/config.js의 IMAGES에 적은 그림 파일로 바꾸고, 화면의 인형으로 앱 아이콘을 그린다.
// 위쪽 그림의 십자가를 누르면 말씀 한 줄을 띄운다.
// 기본 그림은 index.html에 SVG로 그려져 있다.

import { FEATURES, IMAGES, ICON, ICON_SHAPE, TIMING } from './config.js';
import { TEXT } from './text.js';
import { parseKey, todayKey } from './dates.js';
import { showToast } from './toast.js';
import { app, desk, el, h } from './dom.js';
import { prefs } from './state.js';

const dollSvg = el.dollWrap.querySelector('svg.doll'), lambSvg = app.querySelector('svg.lamb');

/* ───────── 내 그림으로 바꾸기 ───────── */
// IMAGES의 값이 경로 하나면 그대로, 테마별 묶음이면 지금 테마의 것(없으면 meadow 것)을 고른다
const artFor = (v, theme) => (v && typeof v === 'object' ? v[theme] || v.meadow || '' : typeof v === 'string' ? v : '');
// 기본 그림(svg) 앞에 내 그림(img)을 두고 기본 그림을 숨긴다. 그림 파일을 못 읽으면 기본 그림으로 돌아간다
function setArt(svg, cls, src, flag) {
  const host = svg.parentNode; let img = host.querySelector('img.' + cls.split(' ')[0]);
  const back = () => { if (img) img.remove(); svg.style.display = ''; if (flag) desk.classList.remove(flag); };
  if (!src) { back(); return; }
  if (!img) { img = h('img', { class: cls, alt: '', draggable: 'false' }); img.addEventListener('error', back); host.insertBefore(img, svg); }
  if (img.getAttribute('src') !== src) img.setAttribute('src', src);
  svg.style.display = 'none'; if (flag) desk.classList.add(flag);
}
// 시작할 때와 테마를 바꿀 때 부른다
export function applyArt() {
  setArt(dollSvg, 'doll-custom', artFor(IMAGES.doll, prefs.theme), 'custom-doll');
  setArt(lambSvg, 'lamb-custom sticker', artFor(IMAGES.lamb, prefs.theme), '');
  const myLamb = lambSvg.parentNode.querySelector('img.lamb-custom'); if (myLamb) myLamb.dataset.act = 'lamb';  // 내 그림도 누르면 한마디를 건넨다(js/story.js)
  desk.classList.toggle('no-lamb', !FEATURES.lamb);
  desk.classList.toggle('no-cross', !FEATURES.cross);
}

/* ───────── 언덕 위의 십자가 ─────────
   위쪽 그림의 십자가를 누르면 대속을 말하는 말씀 한 줄을 알림 띠에 띄운다(TEXT.cross).
   날마다 다른 말씀에서 시작하고, 같은 날 다시 누르면 다음 말씀으로 넘어간다. */
let verseTurn = 0;
export function showVerse() {
  const list = TEXT.cross.verses;
  if (!FEATURES.cross || !list.length) return;
  const day = Math.floor(parseKey(todayKey()).getTime() / 864e5);
  const v = list[(day + verseTurn) % list.length];
  verseTurn += 1;
  showToast(TEXT.cross.line(v.text, v.ref, v.own), null, TIMING.verse);
}

/* ───────── 아이콘 그리기 ─────────
   설치한 Claude 앱의 Dock 아이콘에 쓴다. 사이트판의 아이콘은 icons/ 폴더의 PNG이고 tools/icon-maker.html로 만든다. */
// 아이콘 원본 그림. icons/source.svg와 같은 구도를 화면의 인형 그림으로 다시 만든다
function iconArt() {
  const doll = dollSvg.cloneNode(true); doll.querySelectorAll('.acc-snow').forEach((n) => n.remove());
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
    + '<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9D8F2"/><stop offset="1" stop-color="#E1F2EE"/></linearGradient>'
    + '<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFEFA"/><stop offset="1" stop-color="#FAF1DE"/></linearGradient></defs>'
    + '<rect width="1024" height="1024" fill="url(#a)"/><ellipse cx="512" cy="812" rx="262" ry="26" fill="#1E1810" opacity=".10"/>'
    + '<g transform="translate(155 140.6) scale(5.1)">' + doll.innerHTML + '</g>'
    + '<rect x="-40" y="806" width="1104" height="300" fill="url(#b)"/><path d="M-40 806h1104" stroke="#1E1810" stroke-opacity=".10" stroke-width="5"/>'
    + '<path d="M44 852h936" fill="none" stroke="#DCCBAE" stroke-width="9" stroke-dasharray="30 24" stroke-linecap="round"/>'
    + '<g fill="#F7E7CE" stroke="#E2CDAA" stroke-width="5"><ellipse cx="303" cy="802" rx="44" ry="39"/><ellipse cx="721" cy="802" rx="44" ry="39"/></g></svg>';
}
// PNG(data URL)로 끝나는 약속을 돌려준다. shape는 ICON_SHAPE 값
export function drawIcon(size, shape) {
  size = size || ICON.size; shape = shape || ICON_SHAPE.MAC;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = size;
        const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
        const box = (x, y, w, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + w, r); ctx.arcTo(x + w, y + w, x, y + w, r); ctx.arcTo(x, y + w, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
        if (shape === ICON_SHAPE.FULL) ctx.drawImage(img, 0, 0, size, size);
        else if (shape === ICON_SHAPE.TILE) { box(0, 0, size, size * ICON.tileRadius); ctx.clip(); ctx.drawImage(img, 0, 0, size, size); }
        else {  // 맥 틀: 가운데에 둥근 사각형을 놓고 아래로 옅은 그림자를 둔다
          const t = size * ICON.macTile / ICON.base, o = (size - t) / 2, r = size * ICON.macRadius / ICON.base;
          ctx.save(); ctx.shadowColor = 'rgba(0, 0, 0, .30)'; ctx.shadowBlur = size * ICON.macShadowBlur / ICON.base; ctx.shadowOffsetY = size * ICON.macShadowDrop / ICON.base;
          box(o, o, t, r); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.restore();
          box(o, o, t, r); ctx.clip(); ctx.drawImage(img, o, o, t, t);
        }
        resolve(c.toDataURL('image/png'));
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconArt());
  });
}
