// 진짜 창으로 보는 윤곽 점검. Electron(Claude 데스크톱 앱과 같은 창 엔진)으로 가짜 Claude 앱을 띄우고, Claude 아티팩트판을 연다.
// 페이지가 고정을 켜며 보낸 옵션 그대로 BrowserWindow를 다시 만들고(틀 없음, 투명, 항상 위), 진짜 마우스(xdotool)로 누르고 끈다.
// 돌리는 법은 ../pin-shape-electron.sh와 tests/README.md에 있다. 리눅스의 가상 화면에서 도는 것이라 윈도우와 맥의 창 그리기까지 확인하지는 못한다.
const { app, BrowserWindow, ipcMain } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(process.env.JDM_OUT || '/tmp/jdm-pin-electron');
const DIR = process.env.JDM_ARTIFACT_DIR;   // 묶어 둔 아티팩트판(index.html)이 있는 폴더
const W = 384, H = 676;
fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'jdm-electron-')));
app.commandLine.appendSwitch('no-sandbox');

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const xdo = (...args) => execFileSync('xdotool', args.map(String));
const st = { applied: {}, saved: {}, log: [] };
let win = null, url = '';

// 페이지가 준 옵션으로 창을 만든다. 진짜 Claude 앱이 하는 일을 흉내 낸 것이다
function createWindow(bounds) {
  const o = st.applied;
  win = new BrowserWindow({
    x: bounds ? bounds.x : 420, y: bounds ? bounds.y : 60, width: o.width || (bounds ? bounds.width : 600), height: o.height || (bounds ? bounds.height : 720),
    frame: o.frame !== false, transparent: o.transparent === true, alwaysOnTop: o.alwaysOnTop === true,
    hasShadow: o.hasShadow !== false, resizable: o.resizable !== false, maximizable: o.maximizable !== false, fullscreenable: o.fullscreenable !== false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: false, sandbox: false },
  });
  win.setMenuBarVisibility(false);
  win.loadURL(url);
  return win;
}
ipcMain.handle('desk', async (e, name, arg) => {
  st.log.push([name, arg === undefined ? null : arg]);
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  if (name === 'getOptions') return { options: { ...st.saved }, applied: { ...st.applied } };
  if (name === 'setOptions') {
    if (arg.transparent && arg.frame !== false) return { __error: 'EINVAL: transparent needs frame: false' };
    if (same(arg, st.applied)) return { applied: 'now', reloading: false, options: arg };
    st.saved = { ...arg }; st.applied = { ...arg };
    const old = win;
    setTimeout(() => { createWindow(); old.destroy(); }, 50);  // 창을 다시 만들고 페이지를 다시 연다. 새 창은 처음 자리에 뜬다
    return { applied: 'now', reloading: true, options: arg };
  }
  if (name === 'getBounds') return win.getBounds();
  if (name === 'setBounds') { win.setBounds(arg); return null; }
  if (name === 'place') { const b = win.getBounds(); win.setBounds({ ...b, width: arg.width || b.width, height: arg.height || b.height }); return { width: win.getBounds().width, height: win.getBounds().height }; }
  if (name === 'hide') { win.minimize(); return null; }
  if (name === 'show') { win.show(); return null; }
  return null;
});

const js = (code) => win.webContents.executeJavaScript(code, true);
async function booted() {
  for (let i = 0; i < 100; i++) {
    try { if (!win.isDestroyed() && !win.webContents.isLoading() && await js(`!!document.getElementById('desk') && !document.getElementById('desk').hasAttribute('data-boot')`)) { await sleep(700); return; } } catch (e) { /* 창이 바뀌는 중 */ }
    await sleep(100);
  }
  throw new Error('페이지가 열리지 않았다');
}
// 페이지 안의 자리(요소의 가운데, 또는 [x, y])를 화면의 자리로
async function point(target) {
  const p = Array.isArray(target) ? target : await js(`(() => { const b = (${target}).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
  const c = win.getContentBounds();
  return [Math.round(c.x + p[0]), Math.round(c.y + p[1])];
}
async function click(target) { const [x, y] = await point(target); xdo('mousemove', x, y); await sleep(120); xdo('click', 1); await sleep(350); }
async function drag(target, dx, dy) {
  const [x, y] = await point(target);
  xdo('mousemove', x, y); await sleep(150); xdo('mousedown', 1); await sleep(150);
  for (let i = 1; i <= 8; i++) { xdo('mousemove', Math.round(x + dx * i / 8), Math.round(y + dy * i / 8)); await sleep(40); }
  await sleep(150); xdo('mouseup', 1); await sleep(400);
}
const shotRoot = (file) => { try { execFileSync('import', ['-window', 'root', path.join(OUT, file)]); } catch (e) { console.log('화면을 찍지 못했다:', e.message); } };
const cross = `[...document.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0)`;
const page = () => js(`({ shape: document.documentElement.hasAttribute('data-shape'), pressed: document.getElementById('pin-btn').getAttribute('aria-pressed'), theme: document.getElementById('desk').dataset.theme,
  toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast-text').textContent, pop: !document.getElementById('pop').hidden,
  body: getComputedStyle(document.body).backgroundColor, day: window.__jdm.ui.day === window.__jdm.ui.today })`);

app.whenReady().then(async () => {
  const server = await require(path.join(ROOT, 'tests', 'serve.cjs')).serve(8138, DIR);
  url = server.url;
  // 뒤에 깔아 둘 창: 밝은 웹 페이지. 메모지의 모서리 밖으로 이 창이 비쳐 보여야 한다
  const back = new BrowserWindow({ x: 150, y: 20, width: 1000, height: 820, title: '뒤에 있는 창' });
  back.setMenuBarVisibility(false);
  back.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<body style="margin:0;background:#fff;font:15px sans-serif;color:#555"><div style="padding:16px 24px">${'<p style="background:#e9edf2;height:26px;margin:0 0 20px"></p>'.repeat(18)}</div></body>`));
  createWindow({ x: 420, y: 60, width: 600, height: 720 });
  await booted();
  await js(`window.__jdm.fn.setTheme('meadow'); (() => { const f = window.__jdm.fn, T = f.keyOf(new Date()); let n = Date.now(); for (const t of ['말씀 읽기', '장보기', '안부 전화']) f.addItem(T, t, n++); f.render(); })()`);
  win.setBounds({ x: 420, y: 60, width: 600, height: 720 });  // 사람이 창을 키워 둔 상태에서 시작한다(처음 열 때 앱이 메모지 크기로 줄여 놓는다)
  await sleep(400);
  shotRoot('1-framed.png');

  /* ── 고정: 페이지의 버튼을 진짜 마우스로 누른다 ── */
  const first = win;
  await click(`document.getElementById('pin-btn')`);
  for (let i = 0; i < 50 && win === first; i++) await sleep(100);
  await booted();
  const sent = st.log.filter((l) => l[0] === 'setOptions').map((l) => l[1]);
  let p = await page(), b = win.getBounds();
  check('고정하면 틀 없는 투명한 창을 청한다', sent.length === 1 && sent[0].frame === false && sent[0].transparent === true && sent[0].alwaysOnTop === true, JSON.stringify(sent));
  check('창이 틀 없이 항상 위에, 메모지 크기로 다시 만들어졌다', win !== first && win.isAlwaysOnTop() && b.width === W && b.height === H && !win.isResizable(), JSON.stringify(b));
  check('창의 안쪽과 바깥 크기가 같다(틀이 없다)', JSON.stringify(win.getContentBounds()) === JSON.stringify(b), JSON.stringify(win.getContentBounds()));
  check('오른쪽 위 모서리가 고정하기 전 자리에 있다', Math.abs(b.x + b.width - (420 + 600)) <= 2 && Math.abs(b.y - 60) <= 40, JSON.stringify(b));
  check('페이지가 윤곽 창으로 그린다', p.shape && p.pressed === 'true' && p.body === 'rgba(0, 0, 0, 0)', JSON.stringify(p));
  await js(`document.getElementById('toast').hidden = true`);
  await sleep(300);

  /* ── 윤곽: 창이 그린 그림에서 네 모서리가 비어 있다 ── */
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, '2-window.png'), img.toPNG());
  const bmp = img.toBitmap(), size = img.getSize(), alpha = (x, y) => bmp[(y * size.width + x) * 4 + 3];
  const corners = [alpha(0, 0), alpha(size.width - 1, 0), alpha(0, size.height - 1), alpha(size.width - 1, size.height - 1)];
  check('창이 그린 그림의 네 모서리가 투명하다', corners.every((a) => a === 0) && alpha(size.width >> 1, size.height >> 1) === 255, JSON.stringify({ corners, size }));
  shotRoot('3-pinned.png');

  /* ── 끄는 자리: 위쪽 그림(하늘)을 끌면 창이 움직인다 ── */
  let before = win.getBounds();
  await drag([215, 50], 70, 45);
  let after = win.getBounds();
  // 창 관리자는 조금 움직인 뒤부터 끌기로 치므로 끈 만큼에서 몇 화소 모자란다
  check('위쪽 그림을 끌면 창이 움직인다', after.x - before.x >= 50 && after.x - before.x <= 72 && after.y - before.y >= 30 && after.y - before.y <= 47, `${before.x},${before.y} → ${after.x},${after.y}`);

  /* ── 누르는 자리: 끄는 자리 안에 있어도 누르기가 닿는다 ── */
  before = win.getBounds();
  await click(cross);
  p = await page();
  check('십자가를 누르면 말씀이 뜬다', p.toast.length > 10, p.toast);
  await js(`document.getElementById('toast').hidden = true`);
  await js(`window.__dollClicks = 0; document.getElementById('doll-wrap').addEventListener('click', () => { window.__dollClicks += 1; })`);
  await click(`document.getElementById('doll-wrap')`);
  check('인형이 눌린다', (await js('window.__dollClicks')) === 1);
  // 인형과 손 그림의 상자는 종이의 왼쪽 위(할 일 탭)까지 내려와 겹친다. 그 자리의 탭이 눌려야 한다
  await click(`document.getElementById('tab-cal')`);
  const tabCorner = await js(`(() => { const b = document.getElementById('tab-todo').getBoundingClientRect(); return [b.left + 8, b.top + 5]; })()`);
  await click(tabCorner);
  check('인형 상자와 겹친 자리의 탭이 눌린다', await js(`document.getElementById('tab-todo').getAttribute('aria-selected') === 'true'`), JSON.stringify(tabCorner));
  await click(`document.querySelector('#todo-list .row .chk')`);
  check('목록의 동그라미가 눌린다', await js(`document.querySelector('#todo-list .row').classList.contains('done')`));
  await click(`document.getElementById('set-btn')`);
  p = await page();
  check('설정 버튼이 눌린다', p.pop);
  shotRoot('4-settings.png');
  const snow = `document.querySelector('.theme-opt[data-theme-id="snow"]')`;
  const overScene = await js(`${snow}.getBoundingClientRect().top < document.querySelector('.scene').getBoundingClientRect().bottom`);
  await click(snow);
  p = await page();
  check('위쪽 그림 위로 겹친 설정 창의 버튼이 눌린다', p.theme === 'snow' && overScene, JSON.stringify({ theme: p.theme, overScene }));
  xdo('key', 'Escape'); await sleep(250);
  await click(cross);
  p = await page();
  check('테마를 바꾼 뒤에도 십자가가 눌린다', p.toast.length > 10, p.toast);
  await js(`document.getElementById('toast').hidden = true; window.__jdm.fn.setTheme('meadow')`);
  after = win.getBounds();
  check('누르기만 했을 때는 창이 움직이지 않는다', after.x === before.x && after.y === before.y, `${before.x},${before.y} → ${after.x},${after.y}`);
  await drag(`document.getElementById('todo-title')`, 60, 30);
  after = win.getBounds();
  check('종이를 끌어도 창이 움직이지 않는다', after.x === before.x && after.y === before.y, `${before.x},${before.y} → ${after.x},${after.y}`);
  await drag(`document.getElementById('doll-wrap')`, 50, 30);
  after = win.getBounds();
  check('인형을 끌어도 창이 움직이지 않는다', after.x === before.x && after.y === before.y, `${before.x},${before.y} → ${after.x},${after.y}`);

  /* ── 창 내리기, 고정 풀기 ── */
  await click(`document.getElementById('hide-btn')`);
  await sleep(400);
  check('창 내리기 버튼이 창을 내린다', win.isMinimized() || !win.isVisible());
  win.restore(); win.show(); await sleep(500);
  // 창 닫기 버튼: 페이지가 부른 window.close()가 틀 없는 창에 닿는지 본다. 닫기는 가로채 창을 남겨 두고, 그러면 페이지가 잠시 뒤 창을 내리는지도 본다
  let closeAsked = 0;
  win.once('close', (e) => { closeAsked += 1; e.preventDefault(); });
  await click(`document.getElementById('close-btn')`);
  await sleep(250);
  check('창 닫기 버튼이 창을 닫는다(창에 닫기가 닿는다)', closeAsked === 1, String(closeAsked));
  await sleep(700);
  check('닫히지 않으면 잠시 뒤 창을 내린다', win.isMinimized() || !win.isVisible());
  win.restore(); win.show(); await sleep(500);
  const shaped = win;
  await click(`document.getElementById('pin-btn')`);
  for (let i = 0; i < 50 && win === shaped; i++) await sleep(100);
  await booted();
  p = await page();
  check('고정을 풀면 틀이 있는 보통 창으로 돌아온다', win !== shaped && !win.isAlwaysOnTop() && win.isResizable() && !p.shape && p.pressed === 'false' && p.body !== 'rgba(0, 0, 0, 0)', JSON.stringify(p));
  shotRoot('5-unpinned.png');

  console.log(problems.length ? `\n어긋남 ${problems.length}개\n${problems.join('\n')}` : '\n모두 통과');
  console.log('스크린샷:', OUT);
  await server.close();
  app.exit(problems.length ? 1 : 0);
}).catch((e) => { console.error(e); app.exit(1); });
