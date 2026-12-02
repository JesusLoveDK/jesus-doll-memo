// 의견 보내기(VoC). 설정 창의 '의견 보내기' 칸과 보내는 일.
// 앱에는 서버가 없어서 구글 폼으로 보내고, 폼에 연결한 구글 시트에 쌓인다. 폼 주소와 칸 번호는 js/config.js의 VOC에 있다.
// 인터넷이 없을 때 보낸 의견은 이 기기에 모아 두었다가(KEYS.voc) 인터넷이 돌아오거나 다음에 열 때 보낸다.
// Claude 아티팩트판은 다른 주소로 보낼 수 없어서, 기기 정보를 미리 채운 구글 폼을 새 창으로 여는 링크만 보인다.

import { FEATURES, VOC, LIMITS, KEYS } from './config.js';
import { TEXT } from './text.js';
import { el, h } from './dom.js';
import { LS } from './storage.js';
import { env } from './state.js';
import { showToast } from './toast.js';
import { diagLine } from './diag.js';

// 폼이 정해져 있는지. 정해지지 않았으면 설정 창에 칸을 두지 않는다
export const vocReady = () => FEATURES.voc && /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform/.test(VOC.form) && /^entry\.\d+$/.test(VOC.fields.text);
const formPost = () => VOC.form.replace(/\/viewform.*$/, '/formResponse');

let vocKind = TEXT.voc.kinds[0];

export function buildVoc() {
  const sec = h('section', null, h('h3', { text: TEXT.voc.title }));
  if (!env.standalone) {  // Claude 아티팩트판: 기기 정보를 미리 채운 폼을 새 창으로 연다
    const q = new URLSearchParams({ usp: 'pp_url' });
    if (VOC.fields.info) q.set(VOC.fields.info, diagLine());
    sec.append(h('p', { text: TEXT.voc.openNote }), h('a', { class: 'btn', href: `${VOC.form}?${q}`, target: '_blank', rel: 'noopener', text: TEXT.voc.open }));
    return sec;
  }
  const kinds = h('div', { class: 'voc-kinds', role: 'radiogroup', 'aria-label': TEXT.voc.kindLabel });
  for (const k of TEXT.voc.kinds) kinds.append(h('button', { type: 'button', class: 'voc-kind', role: 'radio', 'aria-checked': String(k === vocKind), 'data-act': 'voc-kind', 'data-kind': k, text: k }));
  const info = h('input', { type: 'checkbox', id: 'voc-info', checked: true });
  sec.append(kinds,
    h('textarea', { id: 'voc-text', class: 'voc-field', rows: '3', maxlength: String(LIMITS.vocText), placeholder: TEXT.voc.text, 'aria-label': TEXT.voc.text }),
    h('input', { id: 'voc-contact', class: 'voc-field', type: 'text', maxlength: String(LIMITS.vocContact), placeholder: TEXT.voc.contact, 'aria-label': TEXT.voc.contact }),
    h('label', { class: 'voc-check' }, info, h('span', { text: TEXT.voc.withInfo })),
    h('p', { class: 'fine voc-line', text: diagLine() }),
    h('button', { type: 'button', class: 'btn', 'data-act': 'voc-send', text: TEXT.voc.send }),
    h('p', { class: 'fine', text: TEXT.voc.note }));
  return sec;
}
export function pickVocKind(btn) {
  vocKind = btn.dataset.kind;
  for (const b of el.pop.querySelectorAll('.voc-kind')) b.setAttribute('aria-checked', String(b === btn));
}

// 한 건을 보낸다. no-cors라 폼의 답은 볼 수 없고, 닿지 못했을 때만 실패로 안다
async function postVoc(entry) {
  const f = VOC.fields, body = new URLSearchParams();
  body.set(f.text, entry.text);
  if (f.kind) body.set(f.kind, entry.kind);
  if (f.contact && entry.contact) body.set(f.contact, entry.contact);
  if (f.info && entry.info) body.set(f.info, entry.info);
  try { await fetch(formPost(), { method: 'POST', mode: 'no-cors', body }); return true; } catch { return false; }
}
const readVocQueue = () => { const q = LS.json(KEYS.voc); return Array.isArray(q) ? q.filter((x) => x && typeof x.text === 'string' && x.text) : []; };
const writeVocQueue = (q) => { if (q.length) LS.set(KEYS.voc, JSON.stringify(q)); else LS.del(KEYS.voc); };

export async function sendVoc(btn) {
  const textEl = el.pop.querySelector('#voc-text');
  if (!textEl || (btn && btn.disabled)) return;
  const text = textEl.value.trim();
  if (!text) { showToast(TEXT.voc.empty); textEl.focus(); return; }
  const contactEl = el.pop.querySelector('#voc-contact'), infoEl = el.pop.querySelector('#voc-info');
  const entry = {
    kind: vocKind, text: text.slice(0, LIMITS.vocText), contact: contactEl.value.trim().slice(0, LIMITS.vocContact),
    info: infoEl.checked ? diagLine() : '', t: Date.now(),
  };
  if (btn) btn.disabled = true;
  const sent = navigator.onLine !== false && await postVoc(entry);
  if (btn) btn.disabled = false;
  if (!sent) {
    const q = readVocQueue();
    if (q.length >= LIMITS.vocQueue) { showToast(TEXT.voc.full); return; }  // 적은 글은 칸에 그대로 둔다
    q.push(entry); writeVocQueue(q);
  }
  textEl.value = ''; contactEl.value = '';
  showToast(sent ? TEXT.voc.sent : TEXT.voc.queued);
}

// 모아 둔 의견을 보낸다. 시작할 때와 인터넷이 돌아왔을 때 부른다
let vocFlushing = false;
export async function flushVoc() {
  if (vocFlushing || !vocReady() || !env.standalone || navigator.onLine === false) return;
  const q = readVocQueue();
  if (!q.length) return;
  vocFlushing = true;
  const left = [];
  for (const entry of q) if (!(await postVoc(entry))) left.push(entry);
  writeVocQueue(left);
  vocFlushing = false;
  if (q.length > left.length) showToast(TEXT.voc.flushed(q.length - left.length));
}
