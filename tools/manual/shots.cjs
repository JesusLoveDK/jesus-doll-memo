// 안내서와 인스타 카드에 넣을 앱 스크린샷을 찍는다. make.cjs가 부른다.
// 저장소를 배포 주소와 같은 경로로 띄운 앱(tests/serve.cjs)에 보기 글을 넣고, 아이폰 크기와 컴퓨터 크롬 창 크기로 찍는다.
// 앱의 웹 글꼴(Jua, Gowun Dodum)은 인터넷이 막힌 곳에서도 같게 나오도록 npm의 fontsource 파일로 대신 내어 준다.
// 찍은 뒤 표시를 올릴 자리(화면 비율 %)를 rects.json에 적는다. build.py가 이 값으로 번호 표시를 그린다. 자리를 못 찾으면 make.cjs가 멈춘다.
const fs = require('fs');
const path = require('path');

// 찍는 날. 보기 글(성탄 칸타타, 주일 예배)이 12월에 맞춰져 있어서 날짜를 고정한다. 바꾸면 seed()의 글도 함께 고친다.
const SHOT_TIME = '2026-12-02T10:00:00+09:00';
const TIMEZONE = 'Asia/Seoul';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

function fontRoutes(fontDir) {
  const css = ['jua', 'gowun-dodum'].map((f) => fs.readFileSync(path.join(fontDir, f, 'index.css'), 'utf8')
    .replace(/url\(\.\/files\/([^)]+)\)/g, (m, file) => `url(https://fonts.gstatic.com/fs/${f}/${file})`)).join('\n');
  return async (ctx) => {
    await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/css', body: css }));
    await ctx.route('https://fonts.gstatic.com/fs/**', (r) => {
      const [, fam, file] = new URL(r.request().url()).pathname.match(/^\/fs\/([^/]+)\/(.+)$/);
      r.fulfill({ status: 200, contentType: file.endsWith('woff2') ? 'font/woff2' : 'font/woff', body: fs.readFileSync(path.join(fontDir, fam, 'files', file)) });
    });
  };
}

async function newPage(browser, routeFonts, errors, opts) {
  // 움직임 줄이기: 인형의 눈 깜빡임 같은 움직임을 멈춰 찍을 때마다 같은 그림이 나오게 한다
  const ctx = await browser.newContext({ locale: 'ko-KR', timezoneId: TIMEZONE, reducedMotion: 'reduce', ...opts });
  await ctx.clock.install({ time: new Date(SHOT_TIME) });  // 시각은 이때부터 그대로 흐른다
  await routeFonts(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page };
}
const boot = (page) => page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot'));
const fonts = (page) => page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px Jua') && document.fonts.check('16px "Gowun Dodum"')));

// 보기 글. 오늘 할 일 다섯(하나는 완료, 하나는 보류), 어제 남긴 할 일 둘(지난 할 일 알림용), 이달의 일정.
// 한 번에 넣으면 만든 시각이 같아져 순서가 무작위 id로 정해지므로, 순서 값을 하나씩 늘려 적은 순서대로 보이게 한다
async function seed(page) {
  await page.evaluate(() => {
    const f = window.__jdm.fn, T = f.keyOf(new Date()), Y = f.addDays(T, -1);
    let order = Date.now();
    const add = (key, text) => f.addItem(key, text, order++);
    const a = add(T, '새벽기도 다녀오기'); f.setDone(T, a.id, true);
    add(T, '요한복음 3장 읽기');
    add(T, '장보기: 우유, 사과, 식빵');
    add(T, '엄마께 안부 전화');
    const h = add(T, '구역 모임 자료 정리'); f.setState(T, h.id, 'hold');
    add(Y, '감사 편지 쓰기'); add(Y, '도서관 책 반납');
    const ym = T.slice(0, 8);
    for (const [d, t] of [['03', '성가대 연습'], ['06', '주일 예배'], ['13', '주일 예배'], ['20', '성탄 칸타타 연습'], ['24', '성탄 전야 예배'], ['25', '성탄절 예배']]) add(ym + d, t);
    window.__jdm.store.memo.text = '';
    f.render();
  });
  await page.waitForTimeout(700);
}

// 여러 요소를 감싸는 사각형(화면 비율 %). '.row'가 든 선택자는 첫 줄만 본다
async function boxOf(page, sels) {
  return page.evaluate((sels) => {
    const rs = sels.flatMap((s) => [...document.querySelectorAll(s)].filter((n) => n.getBoundingClientRect().width > 0).slice(0, s.includes('.row') ? 1 : 99).map((n) => n.getBoundingClientRect()));
    if (!rs.length) return null;
    const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top)), r = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom));
    return { x: l / innerWidth * 100, y: t / innerHeight * 100, w: (r - l) / innerWidth * 100, h: (b - t) / innerHeight * 100 };
  }, sels);
}

// browser: playwright의 브라우저, appUrl: 띄운 앱의 주소, out: 저장할 폴더, height: 휴대폰 화면 높이(안내서 844, 인스타 카드 700)
async function takeShots(browser, { appUrl, out, height, fontDir }) {
  fs.mkdirSync(out, { recursive: true });
  const routeFonts = fontRoutes(fontDir);
  const errors = [];
  const fontOk = [];
  const rects = {};
  const W = 390;

  // 휴대폰(아이폰 크기, 사파리 이름)
  {
    const { ctx, page } = await newPage(browser, routeFonts, errors, { viewport: { width: W, height }, deviceScaleFactor: 2, userAgent: IPHONE, isMobile: true, hasTouch: true });
    await page.goto(appUrl); await boot(page); fontOk.push(await fonts(page));
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    await seed(page);
    await page.evaluate(() => { window.__jdm.fn.setTab('todo'); }); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/todo.png` });
    rects.todo = {};
    for (const [k, sel] of Object.entries({
      doll: ['#doll-wrap'], lamb: ['svg.lamb', 'img.lamb-custom'], cross: ['.scene-meadow .cross-hit'], settings: ['#set-btn'], tabs: ['#tab-todo', '#tab-memo'],
      day: ['[data-act="day-prev"]', '[data-act="day-next"]'], prog: ['#todo-prog'], carry: ['#carry-btn'],
      check: ['#todo-list .row .chk'], edit: ['#todo-list .row .edit'], del: ['#todo-list .row .del'], hold: ['#todo-list .hold-chip'], input: ['#todo-input', '[data-act="add"]'],
    })) rects.todo[k] = await boxOf(page, sel);
    // 달력: 이달 25일(성탄절)을 고른 모습
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.keyOf(new Date()).slice(0, 8) + '25'); f.setTab('cal'); }); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/cal.png` });
    rects.cal = {
      nav: await boxOf(page, ['[data-act="month-prev"]', '[data-act="month-next"]']), red: await boxOf(page, ['#cal-grid .cell.sel']),
      star: await boxOf(page, ['#cal-grid .cell .feast']), dot: await boxOf(page, ['#cal-grid .cell.has .num']), sum: await boxOf(page, ['.sum']),
    };
    // 메모지: 탭을 연 뒤에 적어야 화면에 나온다
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.keyOf(new Date())); f.setTab('memo'); }); await page.waitForTimeout(300);
    await page.fill('#memo-text', '기도 제목\n· 가족의 건강\n· 성탄 칸타타 준비\n· 새해 계획\n\n이번 주에 읽을 말씀: 요한복음 3장\n토요일 오후 3시 성가대 연습');
    await page.waitForTimeout(800); await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/memo.png` });
    // 십자가를 누른 모습
    await page.evaluate(() => window.__jdm.fn.setTab('todo')); await page.waitForTimeout(200);
    const c = await boxOf(page, ['.scene-meadow .cross-wood']);
    await page.mouse.click((c.x + c.w / 2) / 100 * W, (c.y + c.h / 2) / 100 * height); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/verse.png` });
    await page.evaluate(() => { document.getElementById('toast').hidden = true; });
    // 인형을 한 번 누른 모습: 잠시 뒤 첫마디를 건넨다(TIMING.dollTap이 지난 뒤)
    const d = await boxOf(page, ['#doll-wrap']);
    await page.mouse.click((d.x + d.w / 2) / 100 * W, (d.y + d.h / 2) / 100 * height); await page.waitForTimeout(1000);
    await page.screenshot({ path: `${out}/doll.png` });
    rects.doll = { say: await boxOf(page, ['#toast']) };
    await page.evaluate(() => { document.getElementById('toast').hidden = true; });
    // 테마 세 가지(위쪽 그림만)
    for (const t of ['meadow', 'snow', 'xmas']) {
      await page.evaluate((t) => window.__jdm.fn.setTheme(t), t); await page.waitForTimeout(200);
      await page.screenshot({ path: `${out}/theme-${t}.png`, clip: { x: 0, y: 0, width: W, height: 300 } });
    }
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    // 인형 이야기 카드: 설정 창의 '이야기 보기'로 연다(인형을 연달아 세 번 눌러도 열린다)
    await page.click('#set-btn'); await page.waitForTimeout(300);
    await page.click('#pop [data-act="story"]'); await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/story.png` });
    rects.story = { card: await boxOf(page, ['#story']) };
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    // 설정(아이폰): 위쪽과 아래쪽
    await page.click('#set-btn'); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/settings-top.png` });
    rects.settings = { theme: await boxOf(page, ['.themes']), backup: await boxOf(page, ['[data-act="backup-save"]', '[data-act="backup-load"]']) };
    await page.evaluate(() => { const p = document.getElementById('pop'); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/settings-bottom.png` });
    rects.settingsBottom = { voc: await boxOf(page, ['#voc-text', '[data-act="voc-send"]']), ver: await boxOf(page, ['.ver']) };
    await page.keyboard.press('Escape');
    // 지난 할 일 알림: 새로 열면 뜬다
    await page.waitForTimeout(500);
    await page.reload(); await boot(page); fontOk.push(await fonts(page)); await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/remind.png` });
    rects.remind = { list: await boxOf(page, ['#remind-list']), foot: await boxOf(page, ['#remind .remind-foot']) };
    await ctx.close();
  }
  // 컴퓨터(윈도우의 크롬 창). 설정의 '이 컴퓨터에 설치'와 진단 정보가 컴퓨터 쪽으로 나오게 브라우저 이름을 바꾼다
  {
    const { ctx, page } = await newPage(browser, routeFonts, errors, { viewport: { width: 440, height: 752 }, deviceScaleFactor: 2 });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: WINDOWS, platform: 'Win32',
      userAgentMetadata: { brands: [{ brand: 'Google Chrome', version: '142' }], fullVersionList: [{ brand: 'Google Chrome', version: '142.0.0.0' }], platform: 'Windows', platformVersion: '15.0.0', architecture: 'x86', model: '', mobile: false } });
    await page.goto(appUrl); await boot(page); fontOk.push(await fonts(page));
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    await seed(page);
    await page.click('#set-btn'); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/desk-settings.png` });
    await page.evaluate(() => { const p = document.getElementById('pop'); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/desk-settings-bottom.png` });
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, 'rects.json'), JSON.stringify(rects, null, 1));
  const missing = Object.entries(rects).flatMap(([g, o]) => Object.entries(o).filter(([, v]) => !v).map(([k]) => `${g}.${k}`));
  return { errors, fontsOk: fontOk.every(Boolean), missing };
}

module.exports = { takeShots, SHOT_TIME };
