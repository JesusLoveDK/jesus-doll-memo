// 시작점. 누르기와 자판 입력을 한곳에서 받아 맡은 모듈에 넘기고, 시작할 때 저장된 내용을 읽어 처음 그린다.
//
// 조작 하나가 지나는 길:
//   누르기 → 이 파일의 click 처리(data-act 값으로 가름) → 화면 모듈(todo.js 등)의 함수 → store.js의 고치는 함수
//   → EVT.DATA → persist.js가 저장을 예약, sync.js가 계정에 보내기를 예약
//   → 화면 모듈이 다시 그림(여러 곳이 바뀌면 EVT.RENDER → nav.js의 render)

import { FEATURES, ITEM_STATE, TAB, POP, KEYS, LIMITS, TIMING, KEYBOARD } from './config.js';
import { $, desk, app, el, focusInput } from './dom.js';
import { LS } from './storage.js';
import { touchOnly, isIOS, softKeyboard, openedFromFile, atOldHome } from './device.js';
import { now, DAY_RE, keyOf, addDays, fmtDay, easter, churchDays, feastOf, krDays } from './dates.js';
import { runtimeReady } from './claude.js';
import { store, cleanDay, mergeDay, sig, overdueItems, addItem, removeItem, restoreItem, setState, placeItem, listOrder } from './store.js';
import { loadLocal, getNamespace, saveIfPending } from './persist.js';
import { sync, pushState, initSync, retryPushes } from './sync.js';
import { prefs, ui, env } from './state.js';
import { runToastAction } from './toast.js';
import { renderTodo, addFromInput, toggleRow, unholdRow, deleteRow, startEdit } from './todo.js';
import { renderCal, focusSelectedCell } from './calendar.js';
import { onMemoInput } from './memo.js';
import { openReminder, openReminderNow, closeReminder, maybeRemind, remindDone, remindToday, remindHold, carryAllToToday } from './reminder.js';
import { openPop, closePop, togglePop, refreshSettings, exportBackup, pickBackupFile, setAutoRemind } from './settings.js';
import { pickVocKind, sendVoc, flushVoc } from './voc.js';
import { diagLine, copyDiag, checkUpdate, tapVersion } from './diag.js';
import { applyArt, drawIcon, showVerse } from './art.js';
import { tapDoll, tapLamb, openStory, closeStory } from './story.js';
import { render, setTab, gotoDay, shiftMonth, setTheme, tick } from './nav.js';
import { onKey } from './keys.js';
import { initReorder } from './reorder.js';
import { renderPin, onPin, closeFloat, initDesktop, requestClaudeInstall, fitAppWindowOnce, hideWindow, closeWindow } from './pin.js';
import { watchForUpdate } from './update.js';

/* ───────── 누르기 ─────────
   메모지 전체에서 한 번만 받는다. 눌린 곳에서 가장 가까운 data-act를 찾아 그 값으로 갈라 보낸다.
   버튼을 새로 만들 때마다 이벤트를 붙일 필요가 없고, 새 동작은 case 한 줄로 더한다. */
app.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]');
  if (!t || !app.contains(t)) return;
  const li = t.closest('.row');
  switch (t.dataset.act) {
    // 탭과 날짜 이동
    case 'tab': setTab(t.dataset.tab); break;
    case 'day-prev': gotoDay(addDays(ui.day, -1)); break;
    case 'day-next': gotoDay(addDays(ui.day, 1)); break;
    case 'day-today': gotoDay(ui.today); break;
    case 'month-prev': shiftMonth(-1); break;
    case 'month-next': shiftMonth(1); break;
    // 할 일
    case 'add': addFromInput(); break;
    case 'toggle': if (li && !ui.editing) toggleRow(li); break;
    case 'unhold': if (li) unholdRow(li); break;
    case 'edit': if (li) startEdit(li); break;
    case 'del': if (li) deleteRow(li); break;
    case 'carry': if (FEATURES.reminder) openReminder(); else carryAllToToday(); break;
    // 지난 할 일 알림
    case 'remind-done': if (li) remindDone(li); break;
    case 'remind-today': if (li) remindToday(li); break;
    case 'remind-hold': if (li) remindHold(li); break;
    case 'remind-all': carryAllToToday(); break;
    case 'remind-close': closeReminder(true); break;
    // 달력
    case 'pick': {  // 날짜를 고른다. 같은 날을 빠르게 두 번 누르면 그 날의 할 일로 간다
      const day = t.dataset.day, twice = ui.lastPick.day === day && now() - ui.lastPick.at < TIMING.doublePick;
      ui.lastPick = { day, at: now() };
      ui.day = day; renderCal(); renderTodo(); focusSelectedCell();
      if (twice) setTab(TAB.TODO);
      break;
    }
    case 'open-day': setTab(TAB.TODO); renderTodo(); focusInput(); break;
    // 알림 띠, 설정 창, 고정
    case 'toast-act': runToastAction(); break;
    case 'settings': togglePop(POP.SETTINGS); break;
    case 'theme': setTheme(t.dataset.themeId); break;
    case 'remind-auto': setAutoRemind(t.dataset.on === '1'); break;
    case 'remind-open': closePop(); openReminderNow(() => setTab(TAB.TODO)); break;
    case 'backup-save': exportBackup(); break;
    case 'move-save': exportBackup(true); break;  // 이사 안내의 '백업 저장'. 창을 닫지 않는다
    case 'backup-load': pickBackupFile(); break;
    case 'pwa-install': {  // 크롬·엣지의 설치 창을 띄운다
      const ev = env.installEvt; env.installEvt = null; closePop();
      if (ev) ev.prompt().catch(() => {});
      break;
    }
    case 'pin': onPin(); break;
    case 'win-hide': hideWindow(); break;
    case 'win-close': closeWindow(); break;
    case 'install': requestClaudeInstall(); break;
    case 'open-app': env.desktop.install.open().catch(() => {}); break;
    // 의견 보내기와 진단 정보
    case 'voc-kind': pickVocKind(t); break;
    case 'voc-send': sendVoc(t); break;
    case 'ver': if (FEATURES.diag && tapVersion()) openPop(POP.DIAG); break;
    case 'diag-copy': copyDiag(); break;
    case 'diag-update': checkUpdate(); break;
    // 위쪽 그림의 십자가를 누르면 말씀 한 줄이 뜬다
    case 'cross': showVerse(); break;
    // 인형을 누르면 뛰면서 한마디를 건네고, 연달아 세 번 누르면 인형 이야기가 열린다. 어린 양도 한마디를 건넨다(story.js)
    case 'doll': tapDoll(); break;
    case 'lamb': tapLamb(); break;
    case 'story': closePop(true); openStory(); break;  // 설정 창의 '이야기 보기'. 카드를 닫으면 설정 버튼으로 돌아온다
    case 'story-close': closeStory(true); break;
  }
});

/* ───────── 그 밖의 입력 ───────── */
desk.addEventListener('pointerdown', (e) => {
  ui.touched = true;
  // 작은 창(설정, 고정 안내)의 바깥을 누르면 닫는다
  if (ui.pop && !el.pop.contains(e.target) && !el.setBtn.contains(e.target) && !el.pinBtn.contains(e.target)) closePop();
});
el.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); addFromInput(); }  // 한글을 조합하는 중의 Enter는 넘긴다
});
el.memo.addEventListener('input', onMemoInput);
initReorder(el.list);  // 할 일을 꾹 눌러 끌어 순서 바꾸기
document.addEventListener('keydown', (e) => { ui.touched = true; onKey(e); });
$('pip-back').addEventListener('click', closeFloat);

/* ───────── 때가 되면 하는 일 ───────── */
setInterval(tick, TIMING.dayCheck);
window.addEventListener('focus', tick);
window.addEventListener('online', () => { retryPushes(); flushVoc(); });  // 밀린 계정 저장과 보내지 못한 의견
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); else saveIfPending(); });
window.addEventListener('pagehide', saveIfPending);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); env.installEvt = e; refreshSettings(); });  // 크롬·엣지: 설치할 수 있다고 알려 옴
window.addEventListener('appinstalled', () => { env.installEvt = null; });

/* ───────── 시작 ───────── */
desk.dataset.theme = prefs.theme;
applyArt();
desk.classList.toggle('no-pin', touchOnly() || softKeyboard());  // 휴대폰과 태블릿에는 '항상 위'가 없어 고정 버튼을 숨긴다. 마우스가 있다고 알리는 휴대폰도 운영체제로 가려낸다
if (isIOS()) {  // 아이폰: 자판이 내려간 뒤 화면이 밀려 올라간 채 남는 것을 되돌린다
  document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) window.scrollTo(0, 0); }, TIMING.iosScrollFix));
}
if (softKeyboard()) {  // 화면 자판을 쓰는 휴대폰과 태블릿
  const typingIn = () => { const a = document.activeElement; return a && a.matches && a.matches('input[type="text"], textarea') ? a : null; };
  // 종이 안의 글 칸에 커서가 있는 동안 .typing을 붙여 둔다. 자판이 올라와 창이 낮아지면 위쪽 그림을 접는 데 쓴다(css/app.css의 '화면 자판이 올라왔을 때').
  // 커서가 빠졌을 때는 바로 떼지 않고 누르기가 끝난 뒤에 뗀다
  const inPaper = (n) => !!n && !!n.matches && n.matches('.paper input[type="text"], .paper textarea');
  let typingTimer = 0;
  document.addEventListener('focusin', (e) => { if (inPaper(e.target)) { clearTimeout(typingTimer); desk.classList.add('typing'); } });
  document.addEventListener('focusout', (e) => { if (inPaper(e.target)) { clearTimeout(typingTimer); typingTimer = setTimeout(() => { if (!inPaper(document.activeElement)) desk.classList.remove('typing'); }, TIMING.typingEnd); } });
  // 자판이 오르내리면 창의 높이가 바뀐다(index.html의 interactive-widget=resizes-content). 아이폰은 창의 높이가 바뀌지 않아 여기에 걸리지 않는다.
  //   올라왔을 때: .kb-up을 붙인다. 고치던 줄이 낮아진 목록 밖으로 나갔으면 안으로 굴린다
  //   내려갔을 때: .kb-up을 떼고 글 칸에서 커서도 뺀다. 안드로이드는 자판만 내리고 커서를 남겨 두는데,
  //                그러면 알림 창을 닫거나 다른 앱에 다녀올 때마다 자판이 다시 올라온다
  let lastW = window.innerWidth, lastH = window.innerHeight, fullH = lastH;  // fullH: 이 방향에서 창이 가장 높았을 때(자판이 없을 때)
  window.addEventListener('resize', () => {
    const grew = window.innerHeight - lastH, turned = window.innerWidth !== lastW;  // 폭까지 바뀌었으면 화면을 돌린 것이다
    lastW = window.innerWidth; lastH = window.innerHeight;
    fullH = turned ? lastH : Math.max(fullH, lastH);
    desk.classList.toggle('kb-up', fullH - lastH >= KEYBOARD.minHeight);
    const a = typingIn(); if (!a || turned) return;
    if (grew >= KEYBOARD.minHeight) { a.blur(); return; }
    const row = grew < 0 && a.closest('.row');
    if (row) { const r = row.getBoundingClientRect(), b = el.list.getBoundingClientRect(); if (r.bottom > b.bottom) el.list.scrollTop += r.bottom - b.bottom; else if (r.top < b.top) el.list.scrollTop -= b.top - r.top; }
  });
  // 앱을 떠날 때도 커서를 뺀다. 돌아왔을 때 자판이 먼저 올라와 화면을 가리지 않게
  document.addEventListener('visibilitychange', () => { const a = document.visibilityState === 'hidden' && typingIn(); if (a) a.blur(); });
}
el.input.maxLength = LIMITS.itemText; el.memo.maxLength = LIMITS.memoText;  // 글자 수 제한은 js/config.js의 값을 따른다
Object.assign(store, loadLocal(getNamespace()));

// 설치한 Claude 앱이 창을 다시 만든 직후라면 보던 날, 탭, 쓰던 글로 돌아간다
const resume = LS.json(KEYS.resume); LS.del(KEYS.resume);
const resumed = !!resume && now() - resume.t < TIMING.resumeWindow;
if (resumed) {
  if (DAY_RE.test(resume.day)) { ui.day = resume.day; ui.month = resume.day.slice(0, 7); }
  if (resume.tab in el.panels) ui.tab = resume.tab;
  if (typeof resume.draft === 'string') el.input.value = resume.draft.slice(0, LIMITS.itemText);
  ui.remindChecked = ui.today;
  env.justPinned = resume.pin === true;
}

setTab(ui.tab);
render(); renderPin();
desk.removeAttribute('data-boot'); $('boot-fail').hidden = true;  // 준비가 끝났다. 화면을 보인다

runtimeReady.then((ok) => { env.standalone = !ok; flushVoc(); });
initDesktop();
initSync();
fitAppWindowOnce();
watchForUpdate();
if (atOldHome()) openPop(POP.MOVE);  // 옛 주소로 열었다. 이사 안내부터 보인다. 닫으면 지난 할 일 알림이 다음 확인 때 뜬다
maybeRemind();

// 점검용: 파일로 열었거나 localhost일 때만 안쪽을 내보인다
if (openedFromFile() || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.__jdm = { store, ui, prefs, env, sync, pushState, fn: { drawIcon, easter, churchDays, feastOf, krDays, mergeDay, cleanDay, sig, keyOf, addDays, fmtDay, overdueItems, render, gotoDay, setTheme, setTab, tick, maybeRemind, addItem, removeItem, restoreItem, setState, placeItem, listOrder,
    diagLine, flushVoc, pastUndone: () => overdueItems(ui.today), setDone: (key, id, done) => setState(key, id, done ? ITEM_STATE.DONE : ITEM_STATE.TODO) } };
}
