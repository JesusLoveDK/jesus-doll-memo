// 윤곽만 보이는 창 점검(크롬 엔진). 설치한 Claude 앱에서 고정하면 창이 틀도 바탕도 없는 투명한 창으로 바뀌고 메모지의 윤곽만 보여야 한다.
//
// Claude 아티팩트판을 묶어(tools/make-single.mjs) 열고, 설치한 Claude 앱이 주는 창 기능(claude.use('desktop'))을 흉내 낸 가짜를 붙인다.
// 가짜는 Claude의 desktop 기능 설명서에 적힌 규칙을 따른다: 모르는 옵션은 거절(EINVAL), transparent는 frame: false와 함께,
// frame: false일 때 dragHeight는 0만, 권한(overlay)이 없으면 거절(EPERM), 옵션이 달라지면 창을 다시 만들고 페이지를 다시 연다.
// 투명한 창은 바탕 없이 찍은 스크린샷(omitBackground)으로 본다. 메모지의 둥근 사각형 밖은 모두 비어 있고 안은 모두 차 있어야 한다.
// 진짜 Claude 앱, 윈도우와 맥의 실제 창은 여기서 확인하지 못한다. tests/README.md의 '윤곽만 보이는 창'에 직접 볼 것을 적었다.
//
// 쓰는 법: node tests/pin-shape-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-pin-shape'));
const CLOSE_WAIT = Number(fs.readFileSync(path.resolve(__dirname, '..', 'js', 'config.js'), 'utf8').match(/closeWait:\s*(\d+)/)[1]);  // 닫기를 누른 뒤 창 내리기로 바꾸기까지(TIMING.closeWait)
fs.mkdirSync(OUT, { recursive: true });
const W = 384, H = 676, RADIUS = 24;   // css/tokens.css의 --float-w, --float-h, --pad-radius
const TITLE_BAR = 28;                  // 틀이 있는 창에서 제목 표시줄이 차지하는 높이(흉내)
const SHAPE = { frame: false, transparent: true, alwaysOnTop: true, dragHeight: 0, hasShadow: false, resizable: false, maximizable: false, fullscreenable: false, width: W, height: H };

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const sorted = (o) => JSON.stringify(Object.entries(o || {}).sort());

/* ───────── 가짜 Claude 데스크톱 창. 페이지의 스크립트보다 먼저 돈다 ───────── */
function fakeDesktop() {
  const KEY = '__fake_desktop';
  let st;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { return; }  // 저장소가 없는 빈 페이지
  st = st || { applied: {}, saved: {}, bounds: { x: 900, y: 80, width: 600, height: 720 }, perm: 'prompt', answer: 'allow', oldHost: false, log: [], loads: 0, shapeAtUse: [] };
  st.loads += 1;
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));
  save();
  const log = (name, arg) => { st.log.push([name, arg === undefined ? null : arg]); save(); };
  const fail = (code, msg) => Promise.reject(new Error(`${code}: ${msg}`));
  const NAMES = ['titleBarStyle', 'trafficLightPosition', 'dragHeight', 'frame', 'transparent', 'alwaysOnTop', 'vibrancy', 'visualEffectState', 'movable', 'resizable',
    'minimizable', 'maximizable', 'fullscreenable', 'hasShadow', 'roundedCorners', 'backgroundColor', 'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'];
  const refuse = (o) => {
    const names = st.oldHost ? NAMES.filter((n) => !['dragHeight', 'hasShadow', 'roundedCorners'].includes(n)) : NAMES;  // 예전 앱: 몇 가지 옵션을 모른다
    for (const k of Object.keys(o)) if (!names.includes(k)) return 'unknown option ' + k;
    const hiddenBar = o.titleBarStyle === 'hidden' || o.titleBarStyle === 'hiddenInset';
    if (o.transparent && o.frame !== false) return 'transparent needs frame: false';
    if ('dragHeight' in o && !(hiddenBar || (o.frame === false && o.dragHeight === 0))) return 'dragHeight';
    if ('trafficLightPosition' in o && !hiddenBar) return 'trafficLightPosition';
    if (o.alwaysOnTop && hiddenBar) return 'alwaysOnTop with a hidden title bar';
    if ('visualEffectState' in o && !o.vibrancy) return 'visualEffectState';
    if ('backgroundColor' in o && !/^#[0-9a-f]{6}$/i.test(o.backgroundColor)) return 'backgroundColor';
    return '';
  };
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const win = {
    async getOptions() { return { options: { ...st.saved }, applied: { ...st.applied } }; },
    setOptions(o) {
      log('setOptions', o);
      const bad = refuse(o); if (bad) return fail('EINVAL', bad);
      if (o.frame === false || o.transparent || o.alwaysOnTop) {  // overlay 권한이 필요한 옵션
        if (st.perm === 'prompt') { st.perm = st.answer === 'allow' ? 'granted' : 'denied'; save(); }
        if (st.perm !== 'granted') return fail('EPERM', 'overlay');
      }
      if (same(o, st.applied)) return Promise.resolve({ applied: 'now', reloading: false, options: { ...o } });
      st.saved = { ...o }; st.applied = { ...o };
      st.bounds = { x: 120, y: 120, width: o.width || 800, height: o.height || 600 };  // 새로 만든 창은 처음 자리에 뜬다
      save();
      setTimeout(() => location.reload(), 30);  // 창을 다시 만들며 페이지를 다시 연다
      return Promise.resolve({ applied: 'now', reloading: true, options: { ...o } });
    },
    async getBounds() { return { ...st.bounds }; },
    async setBounds(b) { log('setBounds', b); Object.assign(st.bounds, b); save(); },
    async place(p) { log('place', p); if (p.width) st.bounds.width = p.width; if (p.height) st.bounds.height = p.height; save(); return { width: st.bounds.width, height: st.bounds.height }; },
    async show() { log('show'); },
    async hide() { log('hide'); },
  };
  const desktop = {
    install: { state: async () => 'installed' },
    permissions: { state: async (n) => (n ? (n === 'overlay' ? st.perm : 'unavailable') : { overlay: st.perm }), request: async () => ({ overlay: st.perm }), manage: async () => { log('manage'); } },
    window: win,
    app: { dock: { setIcon: async () => ({ written: true }), setBadge: async () => true } },
  };
  window.claude = { use: async (name) => {
    if (name !== 'desktop') return null;  // 계정 저장소 없이 기기 저장으로 돈다
    st.shapeAtUse.push(document.documentElement.hasAttribute('data-shape')); save();  // pin.js가 창의 상태를 알기 전에 표시가 붙어 있었는지
    return Object.freeze(desktop);
  } };
}

// 창의 어디가 끄는 자리인지를 크롬이 하는 대로 계산한다(페이지 안에서 돈다). 문서에 적힌 차례로, app-region이 drag인 상자는 더하고
// no-drag인 상자는 뺀다. 값은 안에 든 요소로 물려지고, SVG 안의 도형에는 상자가 없다. 진짜 창에서의 확인은 tests/pin-shape-electron이 한다.
// points: { 이름: [x, y] 또는 요소를 고르는 글 } → { 이름: 끄는 자리이면 true }
function dragMap(points) {
  const w = innerWidth, h = innerHeight, grid = new Uint8Array(w * h);
  for (const el of document.querySelectorAll('body *')) {
    if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
    const c = getComputedStyle(el), v = c.getPropertyValue('app-region') || c.getPropertyValue('-webkit-app-region');
    if ((v !== 'drag' && v !== 'no-drag') || c.display === 'none') continue;
    const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue;
    const x0 = Math.max(0, Math.round(b.left)), x1 = Math.min(w, Math.round(b.right)), y0 = Math.max(0, Math.round(b.top)), y1 = Math.min(h, Math.round(b.bottom));
    for (let y = y0; y < y1; y++) grid.fill(v === 'drag' ? 1 : 0, y * w + x0, y * w + x1);
  }
  const out = {};
  for (const [name, p] of Object.entries(points)) {
    let x, y;
    if (Array.isArray(p)) [x, y] = p; else { const b = document.querySelector(p).getBoundingClientRect(); x = b.left + b.width / 2; y = b.top + b.height / 2; }
    out[name] = grid[Math.floor(y) * w + Math.floor(x)] === 1;
  }
  return out;
}

(async () => {
  // Claude 아티팩트판을 묶어 임시 폴더에 두고 내어 준다
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-artifact-'));
  execFileSync('node', [path.join(ROOT, 'tools', 'make-single.mjs'), 'artifact', path.join(dir, 'index.html')], { stdio: 'ignore' });
  const server = await serve(8137, dir);
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true });
  const tool = await (await browser.newContext()).newPage();  // 스크린샷의 투명한 곳을 세는 데 쓰는 빈 페이지

  const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(350); };
  const fake = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('__fake_desktop')));
  const setFake = (page, patch) => page.evaluate((patch) => { const s = JSON.parse(localStorage.getItem('__fake_desktop')); Object.assign(s, patch); localStorage.setItem('__fake_desktop', JSON.stringify(s)); }, patch);
  // 가짜 창의 크기에 화면을 맞춘다. 틀이 있는 창은 제목 표시줄만큼 낮다
  const fit = async (page) => { const f = await fake(page); await page.setViewportSize({ width: f.bounds.width, height: f.bounds.height - (f.applied.frame === false ? 0 : TITLE_BAR) }); await page.waitForTimeout(150); return f; };
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 600, height: 720 - TITLE_BAR }, reducedMotion: 'reduce', ...opts });
    await ctx.addInitScript(fakeDesktop);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
    await page.goto(server.url); await boot(page);
    return { ctx, page };
  };
  // 고정 버튼을 누르고, 창이 다시 만들어지면(페이지가 다시 열리면) 끝나기를 기다린다
  const pressPin = async (page) => {
    const before = (await fake(page)).loads;
    await page.click('#pin-btn');
    await page.waitForTimeout(400);
    if ((await fake(page)).loads > before) await boot(page);
    await page.waitForTimeout(300);
    return fit(page);
  };
  const state = (page) => page.evaluate(() => ({
    shape: document.documentElement.hasAttribute('data-shape'), pressed: document.getElementById('pin-btn').getAttribute('aria-pressed'), label: document.getElementById('pin-label').textContent,
    hide: !document.getElementById('hide-btn').hidden, close: !document.getElementById('close-btn').hidden, body: getComputedStyle(document.body).backgroundColor, desk: getComputedStyle(document.getElementById('desk')).backgroundColor,
    toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast-text').textContent,
  }));
  // 바탕 없이 찍어, 둥근 사각형 밖에 칠해진 점과 안에 비어 있는 점을 센다
  const outline = async (page, scale = 1) => {
    const shot = (await page.screenshot({ omitBackground: true })).toString('base64');
    return tool.evaluate(async ([b64, R]) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const { data } = g.getImageData(0, 0, img.width, img.height), w = img.width, h = img.height;
      let outsidePainted = 0, insideEmpty = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        const cx = x < R ? R : x >= w - R ? w - R : null, cy = y < R ? R : y >= h - R ? h - R : null;
        const d = cx !== null && cy !== null ? Math.hypot(x + 0.5 - cx, y + 0.5 - cy) : 0;
        if (d > R + 1) { if (a !== 0) outsidePainted++; } else if (d < R - 1) { if (a !== 255) insideEmpty++; }
      }
      const at = (x, y) => data[(y * w + x) * 4 + 3];
      return { w, h, outsidePainted, insideEmpty, corners: [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)] };
    }, [shot, RADIUS * scale]);
  };
  const clean = (o, scale = 1) => o.w === W * scale && o.h === H * scale && o.outsidePainted === 0 && o.insideEmpty === 0 && o.corners.every((a) => a === 0);
  // 투명한 창을 화면 위에 올린 모습을 그려 둔다(눈으로 볼 것): 왼쪽은 바탕 화면, 오른쪽은 밝은 웹 페이지
  const overDesktop = async (page, file) => {
    const shot = (await page.screenshot({ omitBackground: true })).toString('base64');
    const url = await tool.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = new OffscreenCanvas(img.width + 160, img.height + 80), g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, c.width / 2, c.height); grad.addColorStop(0, '#31507a'); grad.addColorStop(1, '#6c8fb8');
      g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#ffffff'; g.fillRect(c.width / 2, 0, c.width / 2, c.height);
      g.fillStyle = '#e9edf2'; for (let y = 24; y < c.height; y += 46) g.fillRect(c.width / 2 + 16, y, c.width / 2 - 32, 28);
      g.drawImage(img, 80, 40);
      const blob = await c.convertToBlob({ type: 'image/png' });
      return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    }, shot);
    fs.writeFileSync(path.join(OUT, file), Buffer.from(url.split(',')[1], 'base64'));
  };

  /* ── 1. 고정하지 않은 창: 틀이 있는 보통 창 ── */
  const { ctx, page } = await open();
  await setFake(page, { bounds: { x: 900, y: 80, width: 600, height: 720 } });  // 사람이 창을 키워 둔 상태에서 시작한다
  await page.reload(); await boot(page);
  let f = await fit(page), s = await state(page);
  await page.screenshot({ path: `${OUT}/framed-wide.png` });
  check('처음에는 보통 창', !s.shape && s.pressed === 'false' && !s.hide && !s.close && s.body !== 'rgba(0, 0, 0, 0)', JSON.stringify(s));
  check('열 때 창 옵션을 건드리지 않는다', f.log.filter((l) => l[0] === 'setOptions').length === 0);

  /* ── 2. 고정: 윤곽만 보이는 창 ── */
  await page.fill('#todo-input', '쓰던 글'); await page.click('#tab-cal');
  f = await pressPin(page); s = await state(page);
  const calls = f.log.filter((l) => l[0] === 'setOptions');
  check('고정하면 윤곽 창 옵션을 한 번 보낸다', calls.length === 1 && sorted(calls[0][1]) === sorted(SHAPE), JSON.stringify(calls.map((c) => c[1])));
  check('가짜 앱이 옵션을 받아들였다(설명서의 규칙)', sorted(f.applied) === sorted(SHAPE) && f.perm === 'granted');
  check('창이 한 번 다시 만들어졌다', f.loads === 3, 'loads ' + f.loads);
  check('다시 열린 뒤 윤곽 창으로 그린다', s.shape && s.pressed === 'true' && s.label === '고정 켜짐' && s.hide && s.close, JSON.stringify(s));
  check('바탕을 칠하지 않는다', s.body === 'rgba(0, 0, 0, 0)' && s.desk === 'rgba(0, 0, 0, 0)', `${s.body} ${s.desk}`);
  check('끄는 법을 알려 준다', s.toast === '위쪽 그림을 끌면 창이 움직여요', s.toast);
  check('창의 실제 상태를 알기 전부터 표시가 붙어 있다', f.shapeAtUse[2] === true && f.shapeAtUse[1] === false, JSON.stringify(f.shapeAtUse));
  check('오른쪽 위 모서리를 그 자리에 두고 메모지 크기로', f.bounds.x === 900 + 600 - W && f.bounds.y === 80 && f.bounds.width === W && f.bounds.height === H, JSON.stringify(f.bounds));
  check('보던 탭과 쓰던 글이 남는다', await page.evaluate(() => document.getElementById('tab-cal').getAttribute('aria-selected') === 'true' && document.getElementById('todo-input').value === '쓰던 글'));
  await page.waitForTimeout(1500);
  f = await fake(page);
  check('옵션을 되풀이해 보내지 않는다(다시 열기 반복 없음)', f.loads === 3 && f.log.filter((l) => l[0] === 'setOptions').length === 1, `loads ${f.loads}`);

  /* ── 3. 윤곽: 둥근 사각형 밖은 비어 있고 안은 차 있다 ── */
  await page.click('#tab-todo');
  await page.evaluate(() => { const fn = window.__jdm.fn, T = fn.keyOf(new Date()); let n = Date.now(); for (const t of ['말씀 읽기', '장보기', '안부 전화']) fn.addItem(T, t, n++); fn.addItem(fn.addDays(T, -1), '어제 못 한 일', n++); fn.render(); document.getElementById('toast').hidden = true; });
  for (const theme of ['meadow', 'snow', 'xmas']) {
    await page.evaluate((t) => window.__jdm.fn.setTheme(t), theme); await page.waitForTimeout(250);
    const o = await outline(page);
    check(`${theme}: 윤곽만 보인다`, clean(o), JSON.stringify(o));
    await overDesktop(page, `shape-${theme}.png`);
  }
  await page.click('#set-btn'); await page.waitForTimeout(250);
  let o = await outline(page); check('설정 창을 열어도 윤곽 밖으로 나가지 않는다', clean(o), JSON.stringify(o));
  await overDesktop(page, 'shape-settings.png');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__jdm.fn.setTheme('meadow'); }); await page.waitForTimeout(150);
  await page.click('#carry-btn'); await page.waitForTimeout(250);
  o = await outline(page); check('지난 할 일 알림을 열어도 윤곽 밖으로 나가지 않는다', clean(o), JSON.stringify(o));
  await page.click('#remind .remind-foot [data-act="remind-close"]'); await page.waitForTimeout(150);
  await page.locator('#todo-list .row', { hasText: '장보기' }).locator('.del').click(); await page.waitForTimeout(250);
  o = await outline(page); check('알림 띠가 떠도 윤곽 밖으로 나가지 않는다', clean(o), JSON.stringify(o));

  /* ── 4. 끄는 자리와 누르는 자리 ── */
  const regions = await page.evaluate(() => {
    const r = (el) => { const c = getComputedStyle(el); return c.getPropertyValue('app-region') || c.getPropertyValue('-webkit-app-region') || c.webkitAppRegion || ''; };
    const q = (sel) => document.querySelector(sel);
    const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10); };
    const hit = [...document.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0);
    return { scene: r(q('.scene')), ctrls: r(q('.ctrls')), doll: r(q('#doll-wrap')), pop: r(q('#pop')), remind: r(q('#remind')), toast: r(q('#toast')), guard: q('.cross-guard') ? r(q('.cross-guard')) : 'none',
      paper: r(q('.paper')), guardBox: q('.cross-guard') ? box(q('.cross-guard')) : null, hitBox: box(hit), guardEvents: q('.cross-guard') ? getComputedStyle(q('.cross-guard')).pointerEvents : '' };
  });
  check('위쪽 그림이 창을 끄는 자리다', regions.scene === 'drag', JSON.stringify(regions));
  check('버튼, 인형, 겹쳐 뜨는 것은 끄는 자리에서 뺀다', ['ctrls', 'doll', 'pop', 'remind', 'toast', 'guard'].every((k) => regions[k] === 'no-drag'), JSON.stringify(regions));
  // 끄는 자리를 계산해, 끌려야 할 곳과 눌려야 할 곳을 본다. 인형과 손 그림의 상자는 종이의 할 일 탭 위까지 내려와 겹친다
  const spots = await page.evaluate(() => { const b = document.getElementById('tab-todo').getBoundingClientRect(), d = document.getElementById('doll-wrap').getBoundingClientRect(), c = document.querySelector('.cross-guard').getBoundingClientRect();
    return { sky: [215, 50], skyLeft: [30, 14], pin: '#pin-btn', set: '#set-btn', hide: '#hide-btn', close: '#close-btn', doll: '#doll-wrap', dollFeet: [d.left + d.width / 2, d.bottom - 4], cross: [c.left + c.width / 2, c.top + c.height / 2],
      tabCorner: [b.left + 8, b.top + 5], tabCal: '#tab-cal', row: '#todo-list .row .chk', input: '#todo-input', title: '#todo-title' }; });
  const dragAt = await page.evaluate(dragMap, spots);
  check('하늘을 끌면 창이 움직인다(끄는 자리 계산)', dragAt.sky && dragAt.skyLeft, JSON.stringify(dragAt));
  check('누르는 것은 모두 끄는 자리 밖이다(끄는 자리 계산)', Object.entries(dragAt).every(([k, v]) => k.startsWith('sky') || !v), JSON.stringify(dragAt));
  await page.click('#set-btn'); await page.waitForTimeout(200);
  const popAt = await page.evaluate(dragMap, { theme: '.theme-opt[data-theme-id="snow"]', sky: [120, 14] });
  check('설정 창이 그림 위로 겹친 곳은 끄는 자리가 아니다', !popAt.theme && popAt.sky, JSON.stringify(popAt));
  await page.keyboard.press('Escape');
  const near = (a, b) => !!a && !!b && a.every((n, i) => Math.abs(n - b[i]) <= 0.5);  // 반 화소 안에서 같으면 된다
  check('십자가 자리를 끄는 자리에서 뺀다', near(regions.guardBox, regions.hitBox) && regions.guardEvents === 'none', `${regions.guardBox} / ${regions.hitBox}`);
  for (const theme of ['snow', 'xmas']) {
    await page.evaluate((t) => window.__jdm.fn.setTheme(t), theme); await page.waitForTimeout(200);
    const g = await page.evaluate(() => { const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10); };
      return [box(document.querySelector('.cross-guard')), box([...document.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0))]; });
    check(`${theme}: 테마를 바꾸면 십자가 자리도 따라간다`, near(g[0], g[1]), g.join(' / '));
  }
  await page.evaluate(() => { window.__jdm.fn.setTheme('meadow'); document.getElementById('toast').hidden = true; }); await page.waitForTimeout(200);
  const cross = await page.evaluate(() => { const b = [...document.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  await page.mouse.click(cross[0], cross[1]); await page.waitForTimeout(250);
  s = await state(page);
  check('십자가를 누르면 말씀이 뜬다(상자가 누르기를 막지 않는다)', s.toast.length > 10 && s.toast !== '위쪽 그림을 끌면 창이 움직여요', s.toast);

  /* ── 5. 창 내리기 버튼 ── */
  await page.click('#hide-btn'); await page.waitForTimeout(150);
  f = await fake(page);
  check('창 내리기 버튼이 창을 내린다', f.log.filter((l) => l[0] === 'hide').length === 1);
  // 창 닫기 버튼: 웹의 window.close()를 부르고, 그래도 창이 남아 있으면(여기서는 닫기를 가로챘다) 잠시 뒤 창을 내린다
  await page.evaluate(() => { window.__closeAsked = 0; window.close = () => { window.__closeAsked += 1; }; });
  await page.click('#close-btn'); await page.waitForTimeout(120);
  f = await fake(page);
  check('창 닫기 버튼이 창을 닫으려 한다', (await page.evaluate(() => window.__closeAsked)) === 1 && f.log.filter((l) => l[0] === 'hide').length === 1, String(await page.evaluate(() => window.__closeAsked)));
  await page.waitForTimeout(CLOSE_WAIT + 250);
  f = await fake(page);
  check('닫히지 않는 곳에서는 잠시 뒤 창을 내린다', f.log.filter((l) => l[0] === 'hide').length === 2, String(f.log.filter((l) => l[0] === 'hide').length));
  check('버튼 네 개가 인형, 어린 양과 겹치지 않는다', await page.evaluate(() => {
    const c = document.querySelector('.ctrls').getBoundingClientRect(), hit = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && !(b.right <= c.left || b.left >= c.right || b.bottom <= c.top || b.top >= c.bottom); };
    return ![document.getElementById('doll-wrap'), ...document.querySelectorAll('.lamb, .lamb-custom, .cross-guard')].some(hit);
  }));
  await page.screenshot({ path: `${OUT}/shape-controls.png`, clip: { x: 0, y: 0, width: W, height: 140 } });

  /* ── 6. 새로 열어도 그대로(옵션을 다시 보내지 않는다) ── */
  await page.reload(); await boot(page); await page.waitForTimeout(600);
  f = await fit(page); s = await state(page);
  check('새로 열어도 윤곽 창', s.shape && s.pressed === 'true' && f.log.filter((l) => l[0] === 'setOptions').length === 1 && clean(await outline(page)), JSON.stringify(s));

  /* ── 7. 고정 풀기: 보통 창으로 ── */
  f = await pressPin(page); s = await state(page);
  const last = f.log.filter((l) => l[0] === 'setOptions').pop();
  check('고정을 풀면 옵션을 비운다', sorted(last[1]) === sorted({}) && sorted(f.applied) === sorted({}));
  check('풀면 보통 창으로 그린다', !s.shape && s.pressed === 'false' && !s.hide && !s.close && s.body !== 'rgba(0, 0, 0, 0)', JSON.stringify(s));
  check('풀어도 창은 그 자리, 그 크기', f.bounds.x === 900 + 600 - W && f.bounds.y === 80 && f.bounds.width === W && f.bounds.height === H, JSON.stringify(f.bounds));
  check('보통 창에는 십자가 상자가 없다', await page.evaluate(() => !document.querySelector('.cross-guard')));
  await page.screenshot({ path: `${OUT}/framed.png` });
  await ctx.close();

  /* ── 8. 맥의 레티나 화면(배율 2): 윤곽이 같다 ── */
  {
    const { ctx, page } = await open({ deviceScaleFactor: 2 });
    await pressPin(page);
    await page.evaluate(() => { document.getElementById('toast').hidden = true; });
    const o2 = await outline(page, 2);
    check('배율 2에서도 윤곽만 보인다', clean(o2, 2), JSON.stringify(o2));
    await ctx.close();
  }

  /* ── 9. 권한을 거절했을 때 ── */
  {
    const { ctx, page } = await open();
    await setFake(page, { answer: 'deny' });
    await page.reload(); await boot(page);
    const f9 = await pressPin(page), s9 = await state(page);
    check('권한을 거절하면 보통 창에 남는다', !s9.shape && s9.pressed === 'false' && f9.loads === 2 && s9.toast === '고정 권한이 꺼져 있어요', JSON.stringify(s9));
    check('거절한 뒤에는 고정해 둔 것으로 적지 않는다', await page.evaluate(() => JSON.parse(localStorage.getItem('jdm:ui:v1')).pin === false));
    await page.click('#toast-act'); await page.waitForTimeout(100);
    check('권한 열기 버튼', (await fake(page)).log.some((l) => l[0] === 'manage'));
    await ctx.close();
  }

  /* ── 10. 윤곽 창 옵션을 모르는 예전 Claude 앱: 틀이 있는 채로 항상 위에만 둔다 ── */
  {
    const { ctx, page } = await open();
    await setFake(page, { oldHost: true });
    await page.reload(); await boot(page);
    const f10 = await pressPin(page), s10 = await state(page);
    const sent = f10.log.filter((l) => l[0] === 'setOptions').map((l) => sorted(l[1]));
    check('예전 앱에서는 항상 위만 켠다', sent.length === 2 && sent[1] === sorted({ alwaysOnTop: true }) && sorted(f10.applied) === sorted({ alwaysOnTop: true }), JSON.stringify(sent));
    check('예전 앱에서는 보통 창 모양으로 고정', !s10.shape && s10.pressed === 'true' && !s10.hide && s10.body !== 'rgba(0, 0, 0, 0)', JSON.stringify(s10));
    await page.waitForTimeout(1200);
    check('예전 앱에서도 다시 열기를 되풀이하지 않는다', (await fake(page)).loads === f10.loads);
    await ctx.close();
  }

  /* ── 11. 고정해 둔 것으로 적혀 있지만 창은 보통 창(새 판이 올라와 권한을 다시 물어야 할 때) ── */
  {
    const { ctx, page } = await open();
    await pressPin(page);
    await setFake(page, { applied: {}, saved: {}, perm: 'prompt' });
    await page.reload(); await boot(page); await page.waitForTimeout(500);
    const f11 = await fit(page), s11 = await state(page);
    check('창이 보통 창이면 표시를 거둔다', !s11.shape && s11.pressed === 'false' && s11.body !== 'rgba(0, 0, 0, 0)', JSON.stringify(s11));
    check('묻지 않고 고정하려 들지 않는다', f11.log.filter((l) => l[0] === 'setOptions').length === 1 && f11.perm === 'prompt');
    await ctx.close();
  }

  /* ── 12. 사이트판(크롬·엣지): 떠 있는 작은 창은 메모지가 가득 채운다. 창이 커도 둘레에 바탕이 남지 않는다 ──
     화면 크기를 흉내 내면(1000×760) 작은 창도 그 크기로 열린다. 사람이 작은 창을 크게 키운 것과 같은 상태다.
     크롬이 작은 창을 청한 크기(384×676)로 여는 것은 진짜 화면에서 따로 확인했다(tests/README.md) */
  {
    const site = await serve(8142);
    const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1000, height: 760 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
    await page.goto(site.url); await boot(page);
    check('사이트판은 윤곽 창 표시를 붙이지 않는다', !(await page.evaluate(() => document.documentElement.hasAttribute('data-shape'))));
    const wide = await page.evaluate(() => Math.round(document.getElementById('app').getBoundingClientRect().width));
    await page.click('#pin-btn'); await page.waitForTimeout(700);
    const pip = await page.evaluate(() => { const w = window.documentPictureInPicture.window, d = w.document, pad = d.getElementById('app').getBoundingClientRect(), c = w.getComputedStyle(d.getElementById('app'));
      return { inner: [w.innerWidth, w.innerHeight], pad: [pad.left, pad.top, pad.width, pad.height].map(Math.round), radius: c.borderTopLeftRadius, fill: d.documentElement.hasAttribute('data-fill') }; });
    check('큰 창에서도 떠 있는 메모지가 창을 가득 채운다', pip.fill && pip.inner[0] > 480 && sorted(pip.pad) === sorted([0, 0, pip.inner[0], pip.inner[1]]) && pip.radius === '0px', JSON.stringify(pip));
    await page.evaluate(() => window.documentPictureInPicture.window.close()); await page.waitForTimeout(500);
    const back = await page.evaluate(() => { const pad = document.getElementById('app').getBoundingClientRect(); return { w: Math.round(pad.width), fill: document.documentElement.hasAttribute('data-fill'), holder: document.getElementById('pip-holder').hidden }; });
    check('창을 닫으면 원래 화면으로 돌아온다', back.w === wide && wide === 400 && !back.fill && back.holder, JSON.stringify(back));
    await ctx.close(); await site.close();
  }

  /* ── 13. 저장소의 글자가 서로 맞는지 ── */
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), config = fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8');
  const key = (config.match(/ui:\s*'([^']+)'/) || [])[1];
  check('index.html의 미리 표시하는 스크립트가 KEYS.ui를 읽는다', !!key && html.includes(`localStorage.getItem('${key}')`), key);
  check('권한 목록에 overlay가 있다', /id="claude-artifacts-manifest">\{"permissions": \["overlay"\]\}/.test(html));
  const built = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  check('아티팩트판에 미리 표시하는 스크립트와 권한 목록이 들어 있다', built.includes(`localStorage.getItem('${key}')`) && built.includes('claude-artifacts-manifest') && !built.includes('__JDM_STANDALONE__ = true'));

  await browser.close(); await server.close();
  console.log(problems.length ? `\n어긋남 ${problems.length}개\n${problems.join('\n')}` : '\n모두 통과');
  console.log('스크린샷:', OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
