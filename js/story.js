// 인형 이야기. 메모지에 담은 뜻을 찾는 사람에게만 조용히 건넨다.
//   인형을 한 번 누르면 폴짝 뛰고 한마디를 건넨다. 첫마디는 '언제나 함께, 임마누엘'이고, 부활절과 성탄절에는 그날의 한마디가 먼저 나온다.
//   인형을 연달아 세 번 누르면(STORY.taps, 사흘 만의 부활) 인형 이야기 카드가 열린다. 설정 창의 '예수님 인형 이야기'로도 열린다.
//   어린 양을 누르면 선한 목자의 한마디를 건넨다. 언덕 위 십자가의 말씀은 art.js가 맡는다.
// 글귀는 js/text.js의 TEXT.doll, TEXT.lamb와 index.html의 '인형 이야기'에 있다.

import { FEATURES, STORY, TIMING } from './config.js';
import { TEXT } from './text.js';
import { el, activeEl } from './dom.js';
import { parseKey, todayKey, feastOf } from './dates.js';
import { ui } from './state.js';
import { showToast, hideToast } from './toast.js';
import { setBehind } from './reminder.js';

/* ───────── 한마디 ───────── */
// 날마다 다른 줄에서 시작하고, 같은 날 다시 누르면 다음 줄로 넘어간다(십자가의 말씀과 같은 방식)
const dayNumber = () => Math.floor(parseKey(todayKey()).getTime() / 864e5);
const lineOf = (v) => TEXT.cross.line(v.text, v.ref, v.own);
let dollTurn = 0, lambTurn = 0;
function sayDoll() {
  const feast = TEXT.doll.feast[feastOf(todayKey())], lines = TEXT.doll.lines;
  // 차례: (절기의 한마디) → 첫마디 → 한마디들 → 다시 첫마디…
  const first = feast ? [lineOf(feast), TEXT.doll.motto] : [TEXT.doll.motto];
  const n = dollTurn % (first.length + lines.length);
  dollTurn += 1;
  const text = n < first.length ? first[n] : lineOf(lines[(dayNumber() + n - first.length) % lines.length]);
  showToast(text, null, TIMING.verse);
}
export function tapLamb() {
  const lines = TEXT.lamb.lines;
  if (!FEATURES.story || !lines.length) return;
  showToast(lineOf(lines[(dayNumber() + lambTurn) % lines.length]), null, TIMING.verse);
  lambTurn += 1;
}

/* ───────── 인형 누르기 ───────── */
function hop() { el.dollWrap.classList.remove('bounce'); void el.dollWrap.offsetWidth; el.dollWrap.classList.add('bounce'); }
let dollTaps = 0, dollTimer = 0;
// 누를 때마다 뛴다. TIMING.dollTap 안에 다시 누르지 않으면 한마디를 건네고, 그 안에 STORY.taps번을 채우면 이야기 카드를 연다
export function tapDoll() {
  hop();
  if (!FEATURES.story) return;
  clearTimeout(dollTimer);
  dollTaps += 1;
  if (dollTaps >= STORY.taps) { dollTaps = 0; openStory(); return; }
  dollTimer = setTimeout(() => { dollTaps = 0; if (!ui.story) sayDoll(); }, TIMING.dollTap);
}

/* ───────── 이야기 카드 ───────── */
let storyFrom = null;  // 카드를 열기 전에 포커스가 있던 곳. 닫으면 돌려준다
export function openStory() {
  if (!FEATURES.story || ui.story) return;
  ui.story = true;
  storyFrom = activeEl();
  hideToast();
  el.storyLink.hidden = !STORY.link;
  if (STORY.link) el.storyLink.href = STORY.link;
  el.story.hidden = false; setBehind(true);
  el.story.focus();  // 카드 자체에 포커스를 둔다. Tab을 누르면 닫기 버튼으로 간다
}
export function closeStory(refocus) {
  if (!ui.story) return;
  ui.story = false;
  el.story.hidden = true; setBehind(ui.reminder);  // 지난 할 일 알림 위에 열렸던 것이면 아래는 계속 막아 둔다
  if (refocus && storyFrom && storyFrom.isConnected && typeof storyFrom.focus === 'function') storyFrom.focus();
  storyFrom = null;
}
