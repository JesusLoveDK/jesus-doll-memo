// 플랫폼별 점검(크롬 엔진). 크롬 한 개로 윈도우, 맥, 맥 사파리, 안드로이드, 아이폰, 아이패드, 낮은 창의 환경을 흉내 내어
// 앱의 기본 흐름과 설치 정보(어느 매니페스트를 받는지, 아이콘 파일, 설치 가능 여부, 태블릿 배율)를 보고 스크린샷을 남긴다.
// 진짜 기기가 아니다. 화면 크기, 터치, 브라우저 이름(userAgent, userAgentData, navigator.platform)만 바꾼 것이다.
//
// 쓰는 법: node tests/platforms-chrome.cjs [결과 폴더] [환경 이름,환경 이름]
//   playwright 패키지와 크롬이 있어야 한다. 크롬 경로는 CHROME 환경 변수로 바꾼다(기본 /usr/bin/google-chrome).
//   결과 폴더에 환경마다 스크린샷과 report.json이 생긴다. 하나라도 어긋나면 끝 코드가 1이다.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-platforms'));
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const PORT = 8124;
fs.mkdirSync(OUT, { recursive: true });

const V = '158.0.0.0';
const brands = [{ brand: 'Google Chrome', version: '158' }, { brand: 'Chromium', version: '158' }, { brand: 'Not.A/Brand', version: '99' }];
const meta = (platform, platformVersion, mobile, model = '') => ({ brands, fullVersionList: brands, platform, platformVersion, architecture: mobile ? 'arm' : 'x86', model, mobile, bitness: '64' });
const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';

// noUAData: 사파리처럼 navigator.userAgentData가 없게 한다. expect: 맞아야 하는 값
const PROFILES = {
  windows: {
    ctx: { viewport: { width: 440, height: 752 } },
    ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${V} Safari/537.36`, nav: 'Win32', meta: meta('Windows', '15.0.0', false),
    expect: { manifest: 'manifest.webmanifest', pinHidden: false, zoom: '1' }, themes: true, keyboard: true,
  },
  mac: {
    ctx: { viewport: { width: 440, height: 752 }, deviceScaleFactor: 2 },
    ua: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${V} Safari/537.36`, nav: 'MacIntel', meta: meta('macOS', '26.1.0', false),
    expect: { manifest: 'manifest.mac.webmanifest', pinHidden: false, zoom: '1' },
  },
  'mac-safari': {
    ctx: { viewport: { width: 440, height: 752 }, deviceScaleFactor: 2 }, ua: SAFARI_MAC, nav: 'MacIntel', noUAData: true,
    expect: { manifest: 'manifest.mac.webmanifest', pinHidden: false, zoom: '1' },
  },
  android: {
    ctx: { viewport: { width: 360, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    ua: `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${V} Mobile Safari/537.36`, nav: 'Linux armv81', meta: meta('Android', '16.0.0', true, 'SM-S921N'),
    expect: { manifest: 'manifest.webmanifest', pinHidden: true, zoom: '1' },
  },
  iphone: {
    ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, ua: SAFARI_IPHONE, nav: 'iPhone', noUAData: true,
    expect: { manifest: 'manifest.webmanifest', pinHidden: true, zoom: '1' }, settingsShot: true,
  },
  ipad: {  // 아이패드의 사파리는 맥과 같은 이름(Macintosh, MacIntel)을 쓴다. 터치 지점 수로 가린다
    ctx: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ua: SAFARI_MAC, nav: 'MacIntel', noUAData: true,
    expect: { manifest: 'manifest.webmanifest', pinHidden: true, zoom: '1.4' },
  },
  'ipad-landscape': {
    ctx: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ua: SAFARI_MAC, nav: 'MacIntel', noUAData: true,
    expect: { manifest: 'manifest.webmanifest', pinHidden: true, zoom: '1.4' },
  },
  low: {
    ctx: { viewport: { width: 340, height: 470 } },
    ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${V} Safari/537.36`, nav: 'Win32', meta: meta('Windows', '15.0.0', false),
    expect: { manifest: 'manifest.webmanifest', pinHidden: false, zoom: '1' },
  },
};

async function runProfile(name, p, base) {
  const r = { checks: {}, problems: [], notes: [] };
  const c = r.checks;
  const want = (k, got, exp) => { c[k] = got; if (exp !== undefined && JSON.stringify(got) !== JSON.stringify(exp)) r.problems.push(`${k}: ${JSON.stringify(got)} (맞는 값 ${JSON.stringify(exp)})`); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-' + name + '-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', userAgent: p.ua, ...p.ctx,
  });
  try {
    const page = ctx.pages()[0] || await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: p.ua, platform: p.nav, ...(p.meta ? { userAgentMetadata: p.meta } : {}) });
    if (p.ctx.hasTouch) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });  // 실제 휴대폰과 아이패드는 5
    if (p.noUAData) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined, configurable: true }));
    page.on('pageerror', (e) => r.problems.push('스크립트 오류: ' + e.message));
    page.on('response', (res) => { if (res.status() >= 400 && !/fonts\.(googleapis|gstatic)/.test(res.url())) r.problems.push(`HTTP ${res.status()} ${res.url()}`); });
    page.on('requestfailed', (q) => { if (/fonts\.(googleapis|gstatic)/.test(q.url())) r.notes.push('웹 글꼴을 받지 못함(이 환경의 인터넷 제한일 수 있음)'); });

    const boot = () => page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot'), null, { timeout: 15000 });
    // 위쪽 그림의 십자가: 그림 띠 안에 보이고, 다른 것에 가려지지 않고, 누르면 말씀 한 줄이 뜬다
    const checkCross = async (label) => {
      const x = await page.evaluate(() => {
        const g = [...document.querySelectorAll('.cross')].find((n) => n.getBoundingClientRect().width > 0);
        if (!g) return null;
        const b = [...g.querySelectorAll('.cross-wood')].map((v) => v.getBoundingClientRect());
        const l = Math.min(...b.map((v) => v.left)), rt = Math.max(...b.map((v) => v.right)), t = Math.min(...b.map((v) => v.top)), bt = Math.max(...b.map((v) => v.bottom));
        const cx = (l + rt) / 2, cy = (t + bt) / 2, s = document.querySelector('.scene').getBoundingClientRect(), hit = document.elementFromPoint(cx, cy);
        return { cx, cy, size: `${Math.round(rt - l)}x${Math.round(bt - t)}`, inScene: l >= s.left && rt <= s.right && t >= s.top && bt <= s.bottom, open: !!(hit && hit.closest('.cross')) };
      });
      c['cross-' + label] = x && x.size;
      if (!x || !x.inScene || !x.open) { r.problems.push(`십자가(${label}): ${JSON.stringify(x)}`); return; }
      await page.mouse.click(x.cx, x.cy); await page.waitForTimeout(200);
      const verse = await page.evaluate(() => !document.getElementById('toast').hidden && document.getElementById('toast-text').textContent);
      if (!verse || !/ \(.+ \d+:\d+(에서)?\)$/.test(verse)) r.problems.push(`십자가 말씀(${label}): ${verse}`);
      await page.evaluate(() => { document.getElementById('toast').hidden = true; });
    };
    await page.goto(base); await boot();
    await checkCross('처음 테마');

    const env = await page.evaluate(() => {
      const app = document.getElementById('app'), rect = app.getBoundingClientRect();
      return {
        manifest: document.querySelector('link[rel="manifest"]').getAttribute('href'),
        manifestLinks: document.querySelectorAll('link[rel="manifest"]').length,
        tabIcons: [...document.querySelectorAll('link[rel="icon"]')].map((l) => `${l.getAttribute('sizes')} ${l.getAttribute('href')}`),
        pinHidden: document.getElementById('desk').classList.contains('no-pin'),
        zoom: getComputedStyle(app).zoom, padOnScreen: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
        overflowX: document.documentElement.scrollWidth > innerWidth,
      };
    });
    want('manifest', env.manifest, p.expect.manifest); want('manifestLinks', env.manifestLinks, 1);
    want('pinHidden', env.pinHidden, p.expect.pinHidden); want('zoom', env.zoom, p.expect.zoom);
    want('overflowX', env.overflowX, false); c.tabIcons = env.tabIcons; c.padOnScreen = env.padOnScreen;

    // 크롬이 읽은 매니페스트와 아이콘, 설치 가능 여부, 앱 식별자
    await page.waitForTimeout(1200);
    const man = await cdp.send('Page.getAppManifest', {});
    want('manifestErrors', man.errors.map((e) => e.message), []);
    const parsed = JSON.parse(man.data || '{}');
    c.icons = await page.evaluate(async ({ icons, base }) => Promise.all(icons.map(async (i) => {
      const res = await fetch(new URL(i.src, base).href, { cache: 'no-store' });
      if (!res.ok) return `${i.src}: HTTP ${res.status}`;
      const bmp = await createImageBitmap(await res.blob());
      return `${i.src} ${bmp.width}x${bmp.height}${`${bmp.width}x${bmp.height}` === i.sizes ? '' : ` (적힌 크기 ${i.sizes}와 다름)`} ${i.purpose || 'any'}`;
    })), { icons: parsed.icons || [], base: man.url });
    for (const line of c.icons) if (/HTTP|다름/.test(line)) r.problems.push('아이콘: ' + line);
    want('installabilityErrors', (await cdp.send('Page.getInstallabilityErrors', {})).installabilityErrors.map((e) => e.errorId), []);
    c.appId = (await cdp.send('Page.getAppId', {})).appId;

    // 기본 흐름: 추가 → 완료 → 새로 고침 뒤 남는지 → 메모 → 달력 → 설정 → 인터넷 없이 다시 열기
    await page.fill('#todo-input', '플랫폼 점검 ' + name); await page.press('#todo-input', 'Enter');
    await page.fill('#todo-input', '두 번째 할 일'); await page.click('[data-act="add"]');
    want('rowsAfterAdd', await page.$$eval('#todo-list .row', (l) => l.length), 2);
    await page.click('#todo-list .row [data-act="toggle"]');
    want('progress', await page.textContent('#todo-count'), '완료 1 / 2');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}-todo.png` });
    await page.reload(); await boot();
    // 완료한 첫 번째 할 일은 아래 묶음으로 내려가 있다(FEATURES.doneLast)
    want('afterReload', await page.$$eval('#todo-list .row', (l) => l.map((li) => li.classList.contains('done'))), [false, true]);
    want('swControlling', await page.evaluate(() => !!navigator.serviceWorker.controller), true);
    await page.click('#tab-memo'); await page.fill('#memo-text', name + ' 메모'); await page.waitForTimeout(600);
    await page.reload(); await boot();
    want('memoAfterReload', await page.inputValue('#memo-text'), name + ' 메모');
    await page.click('#tab-cal'); await page.waitForTimeout(150);
    c.calCells = await page.$$eval('#cal-grid [data-act="pick"]', (l) => l.length);
    if (c.calCells < 28) r.problems.push('달력 칸이 모자람: ' + c.calCells);
    await page.click('#tab-todo');
    await page.click('#set-btn'); await page.waitForTimeout(250);
    c.settings = (await page.textContent('#pop')).replace(/\s+/g, ' ').trim().slice(0, 240);
    if (p.settingsShot) await page.screenshot({ path: `${OUT}/${name}-settings.png` });
    if (p.themes) {  // 테마 세 가지
      for (const id of ['meadow', 'snow', 'xmas']) {
        await page.click(`[data-act="theme"][data-theme-id="${id}"]`); await page.waitForTimeout(120);
        await page.keyboard.press('Escape'); await page.waitForTimeout(250);
        await page.screenshot({ path: `${OUT}/${name}-theme-${id}.png` });
        await checkCross(id);
        await page.click('#set-btn'); await page.waitForTimeout(200);
      }
    }
    await page.keyboard.press('Escape');
    if (p.keyboard) {  // 키보드만으로: N으로 입력 칸 → 쓰고 Enter → Esc → 2로 달력 → 3으로 메모지 → 1로 할 일
      await page.locator('body').focus(); await page.keyboard.press('Escape');
      await page.keyboard.press('KeyN'); await page.keyboard.type('키보드로 추가'); await page.keyboard.press('Enter');
      await page.keyboard.press('Escape'); await page.keyboard.press('Digit2');
      const t2 = await page.$eval('#tab-cal', (b) => b.getAttribute('aria-selected'));
      await page.keyboard.press('Digit3'); const t3 = await page.$eval('#tab-memo', (b) => b.getAttribute('aria-selected'));
      await page.keyboard.press('Digit1');
      const added = await page.$$eval('#todo-list .row', (l) => l.some((li) => li.textContent.includes('키보드로 추가')));
      want('keyboard', { added, cal: t2, memo: t3 }, { added: true, cal: 'true', memo: 'true' });
    }
    await ctx.setOffline(true);
    await page.reload(); await boot();
    want('offlineOpen', (await page.$$eval('#todo-list .row', (l) => l.length)) >= 2, true);
    await ctx.setOffline(false);
  } catch (e) {
    r.problems.push('멈춤: ' + e.message.split('\n')[0]);
  } finally {
    await ctx.close();
  }
  r.notes = [...new Set(r.notes)];
  return r;
}

(async () => {
  const server = await serve(PORT);
  const report = {};
  let bad = 0;
  for (const [name, p] of Object.entries(PROFILES)) {
    if (ONLY && !ONLY.includes(name)) continue;
    const r = await runProfile(name, p, server.url);
    report[name] = r; bad += r.problems.length;
    console.log(`${r.problems.length ? '어긋남' : '통과'}  ${name}  매니페스트 ${r.checks.manifest}, 배율 ${r.checks.zoom}, 메모지 ${r.checks.padOnScreen}${r.problems.length ? '\n    - ' + r.problems.join('\n    - ') : ''}`);
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  console.log(`\n결과: ${OUT}/report.json, 스크린샷 ${fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length}장`);
  await server.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
