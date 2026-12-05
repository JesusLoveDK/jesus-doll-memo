// 다크 모드 점검(크롬 엔진). 휴대폰이 다크 모드나 절전 모드일 때 브라우저가 화면을 제멋대로 어둡게 칠하지 않는지 본다.
//   페이지의 선언: index.html의 color-scheme 메타(light dark), css/tokens.css의 color-scheme: only light,
//                  @media (prefers-color-scheme: dark) 규칙. 메타가 Claude 아티팩트판에도 실리는 자리에 있는지
//   다크 모드인 기기에서 찍은 화면이 밝을 때와 같은지
//   크롬의 '사이트를 어둡게'(Auto Dark Theme)까지 켠 기기에서 찍은 화면이 밝을 때와 같은지
//     테마 세 가지 × 할 일, 달력, 메모지, 설정 창. 그리고 이야기 카드
//     '같다'는 색이 달라진 점이 하나도 없다는 뜻이다. 둥근 모서리를 그릴 때 생기는 잡음(색 값 NOISE 이하)은 넘긴다
//   흉내가 정말 켜졌는지: 선언을 뺀 페이지는 같은 조건에서 어둡게 칠해져야 한다(이게 어긋나면 위의 통과는 믿을 수 없다)
//
// 삼성 인터넷의 다크 모드는 여기서 띄울 수 없다. 크롬과 다른, 삼성 인터넷만의 어둡게 칠하기라서
// 이 선언들을 따르는지는 삼성 휴대폰에서만 알 수 있다. 여기서는 선언이 빠지지 않았는지만 본다.
//
// 쓰는 법: node tests/dark-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-dark'));
fs.mkdirSync(OUT, { recursive: true });

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
const THEMES = [['meadow', '풀밭'], ['snow', '눈 오는 날'], ['xmas', '성탄']];
const TABS = [['todo', '할 일'], ['cal', '달력'], ['memo', '메모지']];
const MODES = { light: '밝은 화면', dark: '다크 모드', auto: '다크 모드 + 사이트를 어둡게' };
const NOISE = 4;  // 같은 화면을 두 번 찍어도 격자무늬 위의 둥근 모서리에서 색 값이 1쯤 다를 때가 있다. 어둡게 칠해지면 수십에서 수백이 달라진다

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

// 한 가지 조건으로 열어 화면들을 찍는다. 돌려주는 것: { 화면 이름: PNG }
async function shoot(browser, base, mode, only) {
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 700 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, userAgent: ANDROID,
    locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: mode === 'light' ? 'light' : 'dark',
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  if (mode === 'auto') await (await ctx.newCDPSession(page)).send('Emulation.setAutoDarkModeOverride', { enabled: true });
  await page.goto(base);
  await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300);
  await page.evaluate(() => {
    const j = window.__jdm;
    ['말씀 읽기', '장보기: 우유, 사과', '안부 전화'].forEach((x, i) => j.fn.addItem(j.ui.day, x, 1700000000000 + i));
    j.fn.render();
  });
  await page.locator('#todo-list .row .chk').first().click(); await page.waitForTimeout(1600);  // 완료한 줄도 하나 둔다
  await page.locator('#memo-text').evaluate((n) => { n.value = '감사한 일 세 가지\n1. 아침 햇살'; n.dispatchEvent(new Event('input', { bubbles: true })); });
  const shots = {};
  const snap = async (name) => { shots[name] = await page.screenshot({ animations: 'disabled', caret: 'hide' }); fs.writeFileSync(path.join(OUT, `${mode}-${name}.png`), shots[name]); };
  for (const [theme, themeName] of only ? THEMES.slice(0, 1) : THEMES) {
    await page.evaluate((t) => window.__jdm.fn.setTheme(t), theme);
    for (const [tab, tabName] of only ? TABS.slice(0, 1) : TABS) {
      await page.evaluate((t) => window.__jdm.fn.setTab(t), tab); await page.waitForTimeout(250);
      await snap(`${themeName} ${tabName}`);
    }
    if (only) break;
    await page.evaluate(() => window.__jdm.fn.setTab('todo'));
    await page.locator('#set-btn').click(); await page.waitForTimeout(300);
    await snap(`${themeName} 설정 창`);
    if (theme === 'meadow') {
      await page.locator('#pop [data-act="story"]').click(); await page.waitForTimeout(400);
      await snap('이야기 카드');
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    }
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  const declared = await page.evaluate(() => {
    let media = false;
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }  // 다른 곳에서 온 글꼴 시트는 읽을 수 없다
      for (const r of rules) if (r.media && /prefers-color-scheme:\s*dark/.test(r.conditionText || r.media.mediaText)) media = true;
    }
    return { meta: document.querySelector('meta[name="color-scheme"]')?.content || '', root: getComputedStyle(document.documentElement).colorScheme, media, prefersDark: matchMedia('(prefers-color-scheme: dark)').matches };
  });
  await ctx.close();
  return { shots, declared };
}

// 두 그림에서 색이 달라진 점의 수. 그림은 브라우저가 풀어 준다(이 저장소에는 그림을 푸는 도구를 두지 않는다)
async function changed(tool, a, b) {
  if (!a || !b) return -1;
  if (a.equals(b)) return 0;
  return tool.evaluate(async ([x, y, noise]) => {
    const px = async (data) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data;
    };
    const p = await px(x), q = await px(y);
    if (p.length !== q.length) return -1;
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) > noise || Math.abs(p[i + 1] - q[i + 1]) > noise || Math.abs(p[i + 2] - q[i + 2]) > noise) n++;
    return n;
  }, [a.toString('base64'), b.toString('base64'), NOISE]);
}

(async () => {
  const server = await serve(8144);
  // 선언을 뺀 페이지(2026-12-04 이전의 모습): 메타가 없고 color-scheme이 light뿐이다
  const bare = await serve(8145, ROOT, {
    'index.html': (t) => t.replace(/<meta name="color-scheme"[^>]*>\n?/, ''),
    'css/tokens.css': (t) => t.replace(/color-scheme:\s*only light/g, 'color-scheme: light').replace(/@media \(prefers-color-scheme: dark\)\s*\{[^{}]*\{[^{}]*\}\s*\}/, ''),
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true });

  const tool = await (await browser.newContext()).newPage();  // 그림을 견주는 데만 쓰는 빈 쪽
  const light = await shoot(browser, server.url, 'light');
  const names = Object.keys(light.shots);

  // ── 페이지의 선언 ──
  const d = light.declared, words = d.meta.split(/\s+/);
  check('color-scheme 메타가 light와 dark를 함께 적는다', words.includes('light') && words.includes('dark'), `"${d.meta}"`);
  check('맨 위 요소의 color-scheme이 only light다', /\bonly\b/.test(d.root) && /\blight\b/.test(d.root) && !/\bdark\b/.test(d.root), `"${d.root}"`);
  check('스타일시트에 @media (prefers-color-scheme: dark) 규칙이 있다', d.media);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const at = html.indexOf('<meta name="color-scheme"'), s = html.indexOf('site-only:start'), e = html.indexOf('site-only:end');
  check('메타가 site-only 구간 밖에 있다(Claude 아티팩트판에도 실린다)', at > 0 && (at < s || at > e));

  // ── 다크 모드에서도 같은 화면 ──
  for (const mode of ['dark', 'auto']) {
    const got = await shoot(browser, server.url, mode);
    check(`${MODES[mode]}: 기기가 다크 모드라고 알린다`, got.declared.prefersDark);
    for (const name of names) {
      const n = await changed(tool, light.shots[name], got.shots[name]);
      check(`${MODES[mode]}: ${name} 화면이 밝을 때와 같다`, n === 0, n === 0 ? '' : `색이 달라진 점 ${n}개. ${mode}-${name}.png 와 light-${name}.png 를 견주어 본다`);
    }
  }

  // ── 흉내가 정말 켜졌는지 ──
  const first = names[0];
  const bareLight = await shoot(browser, bare.url, 'light', true), bareAuto = await shoot(browser, bare.url, 'auto', true);
  check('선언을 빼도 밝은 화면은 그대로다', (await changed(tool, light.shots[first], bareLight.shots[first])) === 0);
  const dimmed = await changed(tool, light.shots[first], bareAuto.shots[first]), all = 360 * 700;
  check('선언을 뺀 페이지는 "사이트를 어둡게"에서 어둡게 칠해진다(흉내가 켜져 있다)', dimmed > all / 2, `색이 달라진 점 ${dimmed}개 / ${all}개`);

  await browser.close(); await server.close(); await bare.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
