// 위쪽 버튼 아래에 펼쳐지는 작은 창. 설정 창(테마, 저장 안내, 백업, 설치, 단축키, 의견 보내기, 판 번호), 고정 안내, 진단 정보 창의 세 가지가 있다.
// 창의 내용은 열 때마다 새로 만든다. 그래서 그때의 상태(설치할 수 있는지, 어떤 기기인지)가 그대로 반영된다.

import { APP, FEATURES, THEMES, POP, SYNC_MODE, INSTALL, MOVE } from './config.js';
import { TEXT } from './text.js';
import { EVT, on, emit } from './hub.js';
import { app, el, h } from './dom.js';
import { touchOnly, isIOS, isSafari, onHomeScreen, openedFromFile, atOldHome } from './device.js';
import { DAY_RE } from './dates.js';
import { store, mergeIntoDay, takeNewerMemo } from './store.js';
import { saveLocal } from './persist.js';
import { sync } from './sync.js';
import { prefs, savePrefs, ui, env } from './state.js';
import { showToast } from './toast.js';
import { buildVoc, vocReady } from './voc.js';
import { buildDiag } from './diag.js';

/* ───────── 열고 닫기 ───────── */
export function openPop(kind) {
  ui.pop = kind;
  const settings = kind === POP.SETTINGS, diag = kind === POP.DIAG, move = kind === POP.MOVE;
  el.pop.replaceChildren(settings ? buildSettings() : diag ? buildDiag() : move ? moveSection() : buildPinHelp());
  el.pop.setAttribute('aria-label', settings ? TEXT.settings.title : diag ? TEXT.diag.title : move ? TEXT.move.title : TEXT.pin.helpLabel);
  el.pop.hidden = false;
  el.setBtn.setAttribute('aria-expanded', String(settings || diag || move));
  const first = el.pop.querySelector(settings ? '[aria-checked="true"]' : 'button');
  if (first) first.focus();
}
export function closePop(refocus) {
  if (!ui.pop) return;
  const kind = ui.pop; ui.pop = null;
  el.pop.hidden = true; el.setBtn.setAttribute('aria-expanded', 'false');
  if (refocus) (kind === POP.PIN ? el.pinBtn : el.setBtn).focus();
}
export function togglePop(kind) { if (ui.pop === kind) closePop(); else openPop(kind); }
// 열려 있는 설정 창을 새 상태로 다시 만든다(설치할 수 있게 됐을 때)
export function refreshSettings() { if (ui.pop === POP.SETTINGS) openPop(POP.SETTINGS); }
// 테마를 바꾼 뒤 설정 창의 고른 표시를 맞춘다
// 지난 할 일 알림을 스스로 띄울지. 저장하고 두 버튼의 표시만 바꾼다(창을 다시 그리면 누른 버튼의 포커스를 잃는다)
export function setAutoRemind(on) {
  prefs.autoRemind = on; savePrefs();
  for (const b of el.pop.querySelectorAll('[data-act="remind-auto"]')) b.setAttribute('aria-checked', String((b.dataset.on === '1') === on));
}
export function markTheme(id) {
  for (const b of el.pop.querySelectorAll('.theme-opt')) b.setAttribute('aria-checked', String(b.dataset.themeId === id));
}

/* ───────── 설정 창 ───────── */
function syncText() {  // 지금 어디에 저장되는지
  if (sync.mode === SYNC_MODE.SYNCED) return sync.stalled ? TEXT.sync.stalled : TEXT.sync.synced;
  return TEXT.sync[sync.mode] || TEXT.sync.local;
}
on(EVT.SYNC, () => { const p = el.pop.querySelector('#sync-text'); if (p) p.textContent = syncText(); });

// 이사 안내(옛 주소에서만). 백업을 저장하고 새 주소를 열게 한다. 시작할 때 혼자 한 번 뜨고(js/main.js), 설정 창 맨 위에도 늘 있다.
// 여기의 '백업 저장'은 누른 뒤에도 창을 닫지 않는다. 바로 옆의 '새 주소 열기'를 이어서 누르게 하려는 것이다
function moveSection() {
  return h('section', { class: 'move' }, h('h3', { text: TEXT.move.title }), h('p', { text: TEXT.move.how }),
    h('div', { class: 'pair' },
      h('button', { type: 'button', class: 'btn2', 'data-act': 'move-save', text: TEXT.settings.backupSave }),
      h('a', { class: 'btn2', href: MOVE.to, target: '_blank', rel: 'noopener', text: TEXT.move.open })),
    h('p', { class: 'fine' }, TEXT.move.where, h('span', { class: 'move-addr', text: MOVE.to.replace(/^https?:\/\//, '').replace(/\/$/, '') })),  // 주소는 제 줄에, 중간에 끊기지 않게
    h('p', { class: 'fine', text: TEXT.move.after }));
}

function buildSettings() {
  const f = document.createDocumentFragment();
  if (atOldHome()) f.append(moveSection());

  // 테마
  const group = h('div', { class: 'themes', role: 'radiogroup', 'aria-label': TEXT.settings.theme });
  for (const { id, name } of THEMES) {
    group.append(h('button', { type: 'button', class: 'theme-opt', role: 'radio', 'aria-checked': String(prefs.theme === id), 'data-act': 'theme', 'data-theme-id': id },
      h('span', { class: 'swatch ' + id }), h('span', { text: name })));
  }
  f.append(h('section', null, h('h3', { text: TEXT.settings.theme }), group));

  // 지난 할 일: 다음 날 처음 열 때 스스로 띄울지, 그리고 지금 보기
  if (FEATURES.reminder) {
    const auto = h('div', { class: 'pair', role: 'radiogroup', 'aria-label': TEXT.settings.remindAuto });
    for (const [on, label] of [[true, TEXT.settings.remindOn], [false, TEXT.settings.remindOff]]) {
      auto.append(h('button', { type: 'button', class: 'choice', role: 'radio', 'aria-checked': String(prefs.autoRemind === on), 'data-act': 'remind-auto', 'data-on': on ? '1' : '0', text: label }));
    }
    f.append(h('section', null, h('h3', { text: TEXT.settings.remind }), h('p', { text: TEXT.settings.remindHint }), auto,
      h('button', { type: 'button', class: 'btn2 wide', 'data-act': 'remind-open', text: TEXT.settings.remindOpen })));
  }

  // 저장: 어디에 저장되는지, 그리고 사이트판이면 백업
  const save = h('section', null, h('h3', { text: TEXT.settings.save }), h('p', { id: 'sync-text', text: syncText() }));
  if (env.standalone && FEATURES.backup) {
    const file = h('input', { type: 'file', id: 'backup-file', class: 'sr', accept: 'application/json,.json', tabindex: '-1', 'aria-label': TEXT.settings.backupFile });
    file.addEventListener('change', () => { if (file.files && file.files[0]) importBackup(file.files[0]); file.value = ''; });
    save.append(h('div', { class: 'pair' },
      h('button', { type: 'button', class: 'btn2', 'data-act': 'backup-save', text: TEXT.settings.backupSave }),
      h('button', { type: 'button', class: 'btn2', 'data-act': 'backup-load', text: TEXT.settings.backupLoad })),
      file, h('p', { class: 'fine', text: TEXT.settings.backupNote }));
  }
  if (env.standalone && isSafari() && !onHomeScreen()) {  // 사파리는 일주일 넘게 쓰지 않은 사이트의 저장 내용을 지운다. 홈 화면 앱은 예외다
    save.append(h('p', { class: 'fine', text: isIOS() ? TEXT.settings.safariPhone : TEXT.settings.safariDesktop }));
  }
  f.append(save);

  // 설치(사이트판)
  if (env.standalone && FEATURES.install && env.installEvt) {  // 크롬·엣지: 브라우저가 설치할 수 있다고 알려 준 뒤에만 보인다
    const phone = touchOnly();
    f.append(h('section', null, h('h3', { text: TEXT.settings.install }), h('p', { text: phone ? TEXT.settings.installPhone : TEXT.settings.installDesktop }),
      h('button', { type: 'button', class: 'btn', 'data-act': 'pwa-install', text: phone ? TEXT.settings.installPhoneButton : TEXT.settings.installDesktopButton })));
  } else if (env.standalone && FEATURES.install && isIOS() && !onHomeScreen()) {  // 아이폰·아이패드는 설치 버튼을 만들 수 없어 방법을 적어 둔다
    f.append(h('section', null, h('h3', { text: TEXT.settings.iosTitle }),
      h('p', { text: TEXT.settings.iosHow }),
      h('p', { class: 'fine', text: TEXT.settings.iosNote })));
  }

  // 단축키(자판이 있는 기기)
  if (FEATURES.shortcuts && !touchOnly()) {
    const keys = h('dl', { class: 'keys' });
    for (const [names, what] of TEXT.settings.shortcutList) {
      const dt = h('dt'); names.forEach((x, i) => { if (i) dt.append(' '); dt.append(h('kbd', { text: x })); });
      keys.append(dt, h('dd', { text: what }));
    }
    f.append(h('section', null, h('h3', { text: TEXT.settings.shortcuts }), keys));
  }

  // 의견 보내기(구글 폼이 정해져 있을 때만)
  if (vocReady()) f.append(buildVoc());

  // 인형 이야기: 인형을 세 번 누르는 것을 모르는 사람도 여기서 열 수 있다(story.js)
  if (FEATURES.story) {
    f.append(h('section', null, h('h3', { text: TEXT.settings.story }), h('p', { text: TEXT.settings.storyHint }),
      h('button', { type: 'button', class: 'btn2 wide', 'data-act': 'story', text: TEXT.settings.storyOpen })));
  }

  // 판 번호. 빠르게 다섯 번 누르면 진단 정보 창이 열린다(main.js의 'ver')
  f.append(h('p', { class: 'ver-line' }, FEATURES.diag
    ? h('button', { type: 'button', class: 'ver', 'data-act': 'ver', 'aria-label': TEXT.diag.versionLabel(APP.version), text: TEXT.diag.version(APP.version) })
    : TEXT.diag.version(APP.version)));
  return f;
}

/* ───────── 고정 안내 ─────────
   고정을 쓸 수 없는 곳에서 고정 버튼을 눌렀을 때, 어디서 되는지 알려 준다. */
function buildPinHelp() {
  const sec = h('section', null, h('h3', { text: TEXT.pin.helpTitle }));
  if (env.standalone) {
    sec.append(h('p', { text: TEXT.pin.helpBrowser }));
  } else if (env.install === INSTALL.AVAILABLE) {
    sec.append(h('p', { text: TEXT.pin.helpInstall }), h('button', { type: 'button', class: 'btn', 'data-act': 'install', text: TEXT.pin.install }));
  } else if (env.install === INSTALL.INSTALLED) {
    sec.append(h('p', { text: TEXT.pin.helpInstalled }));
    if (env.desktop && env.desktop.install && env.desktop.install.open) sec.append(h('button', { type: 'button', class: 'btn', 'data-act': 'open-app', text: TEXT.pin.open }));
  } else {
    sec.append(h('p', { text: TEXT.pin.helpClaude }));
  }
  return sec;
}

/* ───────── 백업(사이트판) ─────────
   store 전체를 JSON 파일로 내보내고, 불러올 때는 덮어쓰지 않고 지금 내용과 합친다.
   keepPop: 저장한 뒤에도 작은 창을 열어 둔다(이사 안내에서 쓴다) */
export async function exportBackup(keepPop) {
  const body = JSON.stringify({ app: APP.id, v: APP.backupVersion, saved: new Date().toISOString(), days: store.days, memo: store.memo }, null, 1);
  const name = TEXT.backup.fileName(APP.name, ui.today);
  if (touchOnly() && navigator.canShare) {  // 휴대폰: 공유 창으로 보내 '파일에 저장'을 고르게 한다. 홈 화면 앱에서는 내려받기가 잘 안 된다
    try {
      const file = new File([body], name, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) { if (!keepPop) closePop(); await navigator.share({ files: [file], title: TEXT.backup.shareTitle(APP.name) }); showToast(TEXT.backup.shared); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; /* 공유가 안 되면 아래의 내려받기로 */ }
  }
  // 파일로 연 페이지에서는 브라우저가 blob 링크의 파일 이름을 무시한다. 그때는 data 링크를 쓴다
  const fromFile = openedFromFile();
  const url = fromFile ? 'data:application/json;charset=utf-8,' + encodeURIComponent(body) : URL.createObjectURL(new Blob([body], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  app.ownerDocument.body.append(a); a.click(); a.remove();
  if (!fromFile) setTimeout(() => URL.revokeObjectURL(url), 4000);
  if (!keepPop) closePop();
  showToast(TEXT.backup.saved);
}
function importBackup(file) {
  const reader = new FileReader();
  reader.onerror = () => showToast(TEXT.backup.unreadable);
  reader.onload = () => {
    let raw = null;
    try { raw = JSON.parse(String(reader.result)); } catch { raw = null; }
    if (!raw || typeof raw !== 'object' || !raw.days || typeof raw.days !== 'object') { showToast(TEXT.backup.notBackup); return; }
    let changed = 0;
    for (const [k, v] of Object.entries(raw.days)) if (DAY_RE.test(k) && mergeIntoDay(k, v)) changed += 1;
    if (takeNewerMemo(raw.memo)) changed += 1;
    saveLocal(); closePop(); emit(EVT.RENDER);
    showToast(changed ? TEXT.backup.merged : TEXT.backup.same);
  };
  reader.readAsText(file);
}
export function pickBackupFile() { const f = el.pop.querySelector('#backup-file'); if (f) f.click(); }
