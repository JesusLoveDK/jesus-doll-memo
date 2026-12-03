// 기기 모사 점검(크롬 엔진). Playwright에 들어 있는 기기 목록(화면 크기, 배율, 터치, 브라우저 이름표)으로 기기를 흉내 내어
// 같은 사용 흐름을 기기마다 돌린다: 적기 → 완료(아래로 내려감) → 고치기 → 지우고 되돌리기 → 달력에서 날 고르기 → 메모 → 테마 → 다시 열기.
// 터치 기기는 손가락 누르기(tap)로, 컴퓨터는 마우스로 누른다. 기기마다 스크린샷을 남긴다.
// 엔진은 모두 크롬이다. 아이폰·아이패드·맥 사파리는 화면과 이름표만 흉내 낸 것이고, 사파리 엔진은 platforms-webkit.py가 본다.
//
// 쓰는 법: node tests/devices-chrome.cjs [결과 폴더] [이름에 든 글자로 고르기, 예: iPhone]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-devices'));
const ONLY = process.argv[3] || '';
fs.mkdirSync(OUT, { recursive: true });
const config = fs.readFileSync(path.resolve(__dirname, '..', 'js', 'config.js'), 'utf8');
const num = (name) => Number(config.match(new RegExp(name + ':\\s*(\\d+)'))[1]);
const SAVE_WAIT = num('saveDelay') + 400, SINK = num('doneSink') + 1300;

// [부르는 이름, Playwright 기기 이름]
const LIST = [
  ['윈도우 크롬', 'Desktop Chrome'], ['윈도우 엣지', 'Desktop Edge'], ['맥 크롬(고해상도)', 'Desktop Chrome HiDPI'], ['맥 사파리(이름표만)', 'Desktop Safari'], ['파이어폭스(이름표만)', 'Desktop Firefox'],
  ['아이폰 SE 3세대', 'iPhone SE (3rd gen)'], ['아이폰 13 미니', 'iPhone 13 Mini'], ['아이폰 15', 'iPhone 15'], ['아이폰 16', 'iPhone 16'], ['아이폰 16 프로 맥스', 'iPhone 16 Pro Max'], ['아이폰 16 눕힘', 'iPhone 16 landscape'],
  ['아이패드 미니', 'iPad Mini'], ['아이패드 11세대', 'iPad (gen 11)'], ['아이패드 프로 11', 'iPad Pro 11'], ['아이패드 프로 11 눕힘', 'iPad Pro 11 landscape'],
  ['갤럭시 S24', 'Galaxy S24'], ['갤럭시 A55', 'Galaxy A55'], ['픽셀 9', 'Pixel 9'], ['갤럭시 Z 플립 7', 'Galaxy Z Flip 7'], ['갤럭시 Z 플립 7 겉화면', 'Galaxy Z Flip 7 Cover'],
  ['갤럭시 Z 폴드 7 겉화면', 'Galaxy Z Fold 7 Cover'], ['갤럭시 Z 폴드 7 펼침', 'Galaxy Z Fold 7'], ['갤럭시 탭 S9', 'Galaxy Tab S9'], ['갤럭시 S24 눕힘', 'Galaxy S24 landscape'], ['갤럭시 탭 S9 눕힘', 'Galaxy Tab S9 landscape'],
].filter(([n, d]) => !ONLY || n.includes(ONLY) || d.includes(ONLY));

const problems = [];
let passed = 0;
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };

(async () => {
  const server = await serve(8140);
  const table = [];
  for (const [name, key] of LIST) {
    const d = devices[key];
    if (!d) { problems.push(`${name}: Playwright에 '${key}' 기기가 없다`); continue; }
    const touch = !!d.hasTouch;
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-dev-')), {
      executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
      viewport: d.viewport, userAgent: d.userAgent, deviceScaleFactor: d.deviceScaleFactor, isMobile: !!d.isMobile, hasTouch: touch,
    });
    const page = ctx.pages()[0] || await ctx.newPage();
    page.setDefaultTimeout(6000);  // 누를 것을 찾지 못하면 오래 기다리지 않고 어긋남으로 적는다
    const bad = [];
    const check = (what, ok, detail = '') => { if (ok) passed += 1; else { bad.push(what + (detail ? ' ' + detail : '')); problems.push(`${name}: ${what} ${detail}`); } };
    page.on('pageerror', (e) => { bad.push('스크립트 오류 ' + e.message); problems.push(`${name}: 스크립트 오류 ${e.message}`); });
    const hit = (loc) => (touch ? loc.tap({ force: !touch }) : loc.click({ force: true }));
    const rows = () => page.evaluate(() => [...document.querySelectorAll('#todo-list .row')].map((r) => r.querySelector('.txt').textContent + (r.classList.contains('done') ? '✓' : '')).join(' | '));
    const fits = () => page.evaluate(() => { const s = document.scrollingElement, p = document.querySelector('.pad').getBoundingClientRect(); return s.scrollWidth <= innerWidth && s.scrollHeight <= innerHeight && p.left >= -0.5 && p.top >= -0.5 && p.right <= innerWidth + 0.5 && p.bottom <= innerHeight + 0.5; });
    try {
      await page.goto(server.url); await boot(page);
      await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
      check('열리고 화면 안에 들어온다', await fits());
      // 적기: 두 줄은 Enter로, 한 줄은 추가 버튼으로
      for (const t of ['말씀 읽기', '장보기']) { await page.locator('#todo-input').fill(t); await page.locator('#todo-input').press('Enter'); await page.waitForTimeout(120); }
      await page.locator('#todo-input').fill('안부 전화'); await hit(page.locator('[data-act="add"]')); await page.waitForTimeout(150);
      check('세 줄이 적힌다', (await rows()) === '말씀 읽기 | 장보기 | 안부 전화', await rows());
      // 완료: 도장이 찍히고 아래로 내려간다
      await hit(page.locator('#todo-list .row', { hasText: '장보기' }).locator('.chk')); await page.waitForTimeout(SINK);
      check('완료한 줄이 아래로 내려간다', (await rows()) === '말씀 읽기 | 안부 전화 | 장보기✓', await rows());
      // 고치기·지우기 버튼은 어느 기기에서나, 줄을 누르거나 마우스를 올리지 않아도 늘 보여야 한다.
      // 마우스가 있는 기기에서 줄에 올렸을 때만 보이게 했던 때에는, 터치 화면이면서 올릴 수 있다고 알리는 기기에서
      // 줄을 눌러야 버튼이 나타났고 그 누르기가 완료 표시를 바꿨다. 그런 기기는 여기서 흉내 낼 수 없어서,
      // 같은 조건(hover: hover)인 컴퓨터에서 마우스를 줄 밖에 둔 채로 본다
      if (!touch) { await page.mouse.move(1, 1); await page.waitForTimeout(80); }
      const shown = await page.evaluate(() => [...document.querySelectorAll('#todo-list .row .ico')].map((b) => { const c = getComputedStyle(b), r = b.getBoundingClientRect(); return { act: b.dataset.act, ok: Number(c.opacity) > 0.5 && c.visibility === 'visible' && c.display !== 'none' && r.width >= 24 && r.height >= 24, opacity: c.opacity }; }));
      check('고치기·지우기 버튼이 누르거나 올리지 않아도 보인다', shown.length === 6 && shown.every((b) => b.ok), shown.filter((b) => !b.ok).map((b) => `${b.act} ${b.opacity}`).join(', ') || `버튼 ${shown.length}개`);
      await hit(page.locator('#todo-list .row', { hasText: '안부 전화' }).locator('[data-act="edit"]')); await page.waitForTimeout(150);
      await page.locator('.txt-edit').fill('안부 전화하기'); await page.locator('.txt-edit').press('Enter'); await page.waitForTimeout(200);
      check('고친 글이 남는다', (await rows()) === '말씀 읽기 | 안부 전화하기 | 장보기✓', await rows());
      await hit(page.locator('#todo-list .row', { hasText: '말씀 읽기' }).locator('[data-act="del"]')); await page.waitForTimeout(200);
      const gone = await rows();
      await hit(page.locator('#toast-act')); await page.waitForTimeout(250);
      check('지우고 되돌린다', gone === '안부 전화하기 | 장보기✓' && (await rows()) === '말씀 읽기 | 안부 전화하기 | 장보기✓', `${gone} → ${await rows()}`);
      await page.evaluate(() => { document.getElementById('toast').hidden = true; });
      // 달력: 가려지는 날이 없고, 내일을 골라 그날의 할 일을 적는다
      await hit(page.locator('#tab-cal')); await page.waitForTimeout(200);
      const cal = await page.evaluate(() => { const top = (e) => { e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(), h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!h && (h === e || e.contains(h)); };
        const cells = [...document.querySelectorAll('#cal-grid button.cell')]; return { n: cells.length, hidden: cells.filter((c) => !top(c)).length, small: Math.round(Math.min(...cells.map((c) => Math.min(c.getBoundingClientRect().width, c.getBoundingClientRect().height)))) }; });
      check('달력의 모든 날을 누를 수 있다', cal.n >= 28 && cal.hidden === 0 && (await fits()), JSON.stringify(cal));
      const next = await page.evaluate(() => { const f = window.__jdm.fn, T = f.keyOf(new Date()), n = f.addDays(T, T.slice(8) === '28' ? -1 : 1); return n.slice(0, 7) === T.slice(0, 7) ? n : f.addDays(T, -1); });
      const cell = page.locator(`#cal-grid button.cell[data-day="${next}"]`); await cell.scrollIntoViewIfNeeded(); await hit(cell); await page.waitForTimeout(150);
      const open = page.locator('.sum button'); await open.scrollIntoViewIfNeeded(); await hit(open); await page.waitForTimeout(200);
      await page.locator('#todo-input').fill('다른 날의 일'); await page.locator('#todo-input').press('Enter'); await page.waitForTimeout(150);
      const other = await page.evaluate(() => ({ day: window.__jdm.ui.day, tab: window.__jdm.ui.tab, rows: document.querySelectorAll('#todo-list .row').length }));
      check('달력에서 고른 날에 적힌다', other.day === next && other.tab === 'todo' && other.rows === 1, JSON.stringify(other));
      await hit(page.locator('#panel-todo [data-act="day-today"]')); await page.waitForTimeout(150);
      check('오늘로 돌아온다', (await rows()) === '말씀 읽기 | 안부 전화하기 | 장보기✓', await rows());
      // 메모
      await hit(page.locator('#tab-memo')); await page.waitForTimeout(150);
      await page.locator('#memo-text').fill('주일 예배 뒤에 꽃 사기\n둘째 줄'); await page.waitForTimeout(SAVE_WAIT);
      check('메모가 저장된다', (await page.textContent('#memo-state')) === '자동 저장됨' && (await fits()), await page.textContent('#memo-state'));
      // 설정: 창이 화면 안에 뜨고 테마가 바뀐다
      await hit(page.locator('#set-btn')); await page.waitForTimeout(250);
      const pop = await page.evaluate(() => { const b = document.getElementById('pop').getBoundingClientRect(); return b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 && b.width > 150; });
      await hit(page.locator('.theme-opt[data-theme-id="snow"]')); await page.waitForTimeout(200);
      check('설정 창이 화면 안에 뜨고 테마가 바뀐다', pop && (await page.evaluate(() => document.getElementById('desk').dataset.theme)) === 'snow');
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      if (await page.evaluate(() => !document.getElementById('pop').hidden)) { await page.mouse.click(4, 4); await page.waitForTimeout(150); }
      await hit(page.locator('#tab-todo')); await page.waitForTimeout(SAVE_WAIT);
      await page.screenshot({ path: path.join(OUT, name.replace(/[^가-힣A-Za-z0-9]+/g, '-') + '.png') });
      // 다시 열기
      await page.reload(); await boot(page);
      const again = await page.evaluate(() => ({ theme: document.getElementById('desk').dataset.theme, memo: window.__jdm.store.memo.text, days: Object.keys(window.__jdm.store.days).length }));
      check('다시 열어도 할 일·메모·테마가 남는다', (await rows()) === '말씀 읽기 | 안부 전화하기 | 장보기✓' && again.theme === 'snow' && again.memo.startsWith('주일 예배') && again.days === 2 && (await fits()), `${await rows()} ${JSON.stringify(again)}`);
    } catch (e) { const where = String(e.message).split('\n').slice(0, 3).join(' ').slice(0, 220); bad.push('멈춤 ' + where); problems.push(`${name}: 멈춤 ${where}`); }
    table.push({ name, key, size: `${d.viewport.width}×${d.viewport.height}`, touch, bad });
    console.log(`${bad.length ? '어긋남' : '통과'}  ${name} (${key}, ${d.viewport.width}×${d.viewport.height}${touch ? ', 터치' : ''})${bad.length ? '  ' + bad.join(' ; ') : ''}`);
    await ctx.close();
  }
  await server.close();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(table, null, 1));
  console.log(`\n기기 ${table.length}가지, 통과한 확인 ${passed}개` + (problems.length ? `, 어긋남 ${problems.length}개\n- ` + problems.join('\n- ') : ', 모두 통과'));
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
