// 이사 안내 점검(크롬 엔진). 메모지의 주소를 옮겼을 때 옛 주소에 적어 둔 내용을 새 주소로 가져갈 수 있는지 본다.
//   새 주소가 정해지지 않았을 때(js/config.js의 MOVE.to가 비어 있을 때): 옛 주소에서 열어도 안내가 뜨지 않는지
//   새 주소가 정해졌을 때: 옛 주소에서 열면 이사 안내가 먼저 뜨는지, 새 주소로 가는 링크가 맞는지,
//                          '백업 저장'을 눌러도 안내가 닫히지 않고 파일에 적어 둔 할 일이 들어 있는지,
//                          안내가 떠 있는 동안 지난 할 일 알림이 끼어들지 않다가 닫으면 뜨는지, 설정 창 맨 위에도 안내가 있는지
//   새 주소와 그 밖의 주소(localhost): 안내가 없는지. 옛 주소에서 받은 백업 파일을 '백업 불러오기'로 넣으면 할 일이 그대로 보이는지
//   안내 창이 휴대폰, 작은 휴대폰, 컴퓨터의 작은 창에서 화면 밖으로 나가지 않고 두 버튼이 나란한지(테마 세 가지 화면도 찍는다)
//
// 옛 주소와 새 주소는 진짜로 열지 않는다. 그 주소로 가는 요청을 이 저장소의 파일로 돌려 준다(브라우저는 그 주소라고 여긴다).
// 새 주소가 아직 정해지지 않았으면 점검에서만 쓰는 주소(TEST_TO)를 넣어 본다. 저장소의 파일은 바꾸지 않는다.
//
// 쓰는 법: node tests/move-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-move'));
fs.mkdirSync(OUT, { recursive: true });

// js/config.js의 MOVE 한 줄을 읽는다. 점검은 그 줄의 to만 바꿔서 내어 준다
const MOVE_LINE = /(export const MOVE = Object\.freeze\(\{ from: ')([^']*)(', to: ')([^']*)(' \}\);)/;
const config = fs.readFileSync(path.resolve(__dirname, '..', 'js', 'config.js'), 'utf8');
const found = config.match(MOVE_LINE);
if (!found) { console.error('js/config.js에서 MOVE 줄을 찾지 못했다'); process.exit(1); }
const FROM = found[2];                                              // 옛 주소의 호스트
const TEST_TO = 'https://new-home.example/jesus-doll-memo/';        // 점검에서만 쓰는 새 주소
const TO = found[4] || TEST_TO;                                     // 정해진 새 주소가 있으면 그것으로 본다
const withTo = (to) => ({ 'js/config.js': (text) => text.replace(MOVE_LINE, (m, a, from, c, old, e) => a + from + c + to + e) });
const OLD_URL = `https://${FROM}/jesus-doll-memo/`;
const DAY_CHECK = 20000;  // js/config.js의 TIMING.dayCheck. 지난 할 일 알림을 다시 살피는 간격

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };

// host로 가는 요청을 server의 파일로 돌려 준다(server.url은 http://localhost:포트/jesus-doll-memo/)
const mount = (ctx, host, server) => ctx.route((u) => u.hostname === host, async (route) => {
  const u = new URL(route.request().url());
  const local = server.url + u.pathname.replace(/^\/[^/]+\//, '') + u.search;  // 주소의 첫 폴더 이름(옛 주소와 새 주소가 다르다)을 점검용 서버의 것으로 바꾼다
  try { await route.fulfill({ response: await route.fetch({ url: local }) }); } catch { await route.abort(); }
});
const open = async (browser, opts, mounts) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', acceptDownloads: true, ...opts });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  for (const [host, server] of mounts) await mount(ctx, host, server);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  await page.clock.install({ time: new Date('2026-12-08T10:00:00+09:00') });
  return { ctx, page };
};
// 지금 떠 있는 작은 창의 모습
const pop = (page) => page.evaluate(() => {
  const p = document.getElementById('pop'), move = p.querySelector('.move'), a = move && move.querySelector('a'), save = move && move.querySelector('[data-act="move-save"]');
  const box = (n) => { const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height) }; };
  return {
    open: !p.hidden, label: p.getAttribute('aria-label'), sections: p.querySelectorAll('section').length, moveFirst: !!move && p.querySelector('section') === move,
    title: move ? move.querySelector('h3').textContent : '', text: move ? move.textContent : '',
    addr: move ? move.querySelector('.move-addr').textContent : '', addrLines: move ? Math.round(move.querySelector('.move-addr').getBoundingClientRect().height / parseFloat(getComputedStyle(move.querySelector('.move-addr')).lineHeight)) : 0,
    addrFits: move ? move.querySelector('.move-addr').scrollWidth <= move.querySelector('.move-addr').clientWidth + 1 : false,
    href: a ? a.href : '', target: a ? a.target : '', rel: a ? a.rel : '', focus: document.activeElement === save,
    remind: !document.getElementById('remind').hidden, toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast-text').textContent,
    box: !p.hidden ? box(p) : null, save: save ? box(save) : null, link: a ? box(a) : null, view: { w: window.innerWidth, h: window.innerHeight },
  };
});
const rows = (page) => page.evaluate(() => [...document.querySelectorAll('#todo-list .row .txt')].map((n) => n.textContent));
const add = async (page, text) => { await page.fill('#todo-input', text); await page.press('#todo-input', 'Enter'); await page.waitForTimeout(120); };

(async () => {
  const moved = await serve(8148, undefined, withTo(TO));    // 새 주소가 정해진 판
  const still = await serve(8149, undefined, withTo(''));    // 새 주소가 비어 있는 판
  // 글자 설정(LANG)이 UTF-8이 아닌 곳에서는 크롬이 한글 파일 이름을 'download'로 바꾼다. 실제 기기처럼 UTF-8로 띄운다
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const NEW_HOST = new URL(TO).hostname;
  let backupFile = '';

  /* ── 새 주소가 비어 있으면 옛 주소에서도 아무 일도 없다 ── */
  {
    const { ctx, page } = await open(browser, {}, [[FROM, still]]);
    await page.goto(OLD_URL); await boot(page);
    const a = await pop(page);
    await page.click('#set-btn'); await page.waitForTimeout(150);
    const b = await pop(page);
    check('새 주소가 비어 있으면 옛 주소에서 열어도 이사 안내가 뜨지 않는다', !a.open && b.open && b.label === '설정' && !b.title, JSON.stringify({ open: a.open, label: b.label, title: b.title }));
    await ctx.close();
  }

  /* ── 옛 주소: 이사 안내 ── */
  {
    const { ctx, page } = await open(browser, {}, [[FROM, moved]]);
    await page.goto(OLD_URL); await boot(page);
    const first = await pop(page);
    check('옛 주소에서 열면 이사 안내가 먼저 뜬다', first.open && first.label === '메모지가 이사했어요' && first.title === '메모지가 이사했어요' && first.sections === 1, JSON.stringify({ open: first.open, label: first.label, sections: first.sections }));
    check("'새 주소 열기'가 새 주소를 새 창으로 연다", first.href === TO && first.target === '_blank' && /noopener/.test(first.rel), JSON.stringify({ href: first.href, target: first.target, rel: first.rel }));
    check('안내에 새 주소가 https:// 없이 한 줄로 적혀 있다', first.addr === TO.replace(/^https:\/\//, '').replace(/\/$/, '') && !first.text.includes('https://') && first.addrLines === 1, JSON.stringify({ addr: first.addr, lines: first.addrLines }));
    check("포커스가 '백업 저장'에 있다", first.focus);

    // 어제와 오늘에 하나씩 적는다
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    check('Esc로 안내를 닫을 수 있다', !(await pop(page)).open);
    await page.click('[data-act="day-prev"]'); await add(page, '어제 못 한 일');
    await page.click('#todo-today'); await add(page, '오늘 할 일');
    await page.waitForTimeout(500);  // 저장을 기다린다

    // 다시 열면 안내가 또 뜬다. 지난 할 일이 있어도 알림은 안내 위로 끼어들지 않는다
    await page.reload(); await boot(page);
    const again = await pop(page);
    check('열 때마다 안내가 다시 뜬다', again.open && again.label === '메모지가 이사했어요');
    check('안내가 떠 있는 동안 지난 할 일 알림은 끼어들지 않는다', !again.remind);

    // 백업 저장: 안내가 닫히지 않고, 파일에 적어 둔 할 일이 들어 있다
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="move-save"]')]);
    backupFile = path.join(OUT, 'backup.json');
    await download.saveAs(backupFile); await page.waitForTimeout(150);
    const saved = await pop(page);
    let body = null; try { body = JSON.parse(fs.readFileSync(backupFile, 'utf8')); } catch { body = null; }
    const texts = body && body.days ? Object.values(body.days).flatMap((d) => (d.items || []).map((it) => it.text)) : [];
    check("'백업 저장'을 누른 뒤에도 안내가 열려 있고 저장했다고 알린다", saved.open && saved.label === '메모지가 이사했어요' && saved.toast === '백업 파일을 저장했어요', JSON.stringify({ open: saved.open, toast: saved.toast }));
    check('백업 파일에 적어 둔 할 일이 들어 있다', !!body && body.app === 'jesus-doll-memo' && texts.includes('어제 못 한 일') && texts.includes('오늘 할 일'), JSON.stringify(texts));
    check('백업 파일의 이름에 앱 이름과 날짜가 있다', download.suggestedFilename() === '예수님-인형-메모지-백업-2026-12-08.json', download.suggestedFilename());

    // 안내를 닫으면 다음 확인 때 지난 할 일 알림이 뜬다
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    await page.clock.runFor(DAY_CHECK + 1000); await page.waitForTimeout(150);
    const later = await pop(page);
    check('안내를 닫은 뒤에는 지난 할 일 알림이 뜬다', !later.open && later.remind, JSON.stringify({ open: later.open, remind: later.remind }));
    await page.click('#remind .btn[data-act="remind-close"]'); await page.waitForTimeout(100);

    // 설정 창 맨 위에도 안내가 있고, 설정의 나머지도 그대로 있다
    await page.click('#set-btn'); await page.waitForTimeout(150);
    const set = await pop(page);
    check('설정 창 맨 위에 이사 안내가 있다', set.open && set.label === '설정' && set.moveFirst && set.sections > 3 && set.href === TO, JSON.stringify({ label: set.label, moveFirst: set.moveFirst, sections: set.sections }));
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);

    // 옛 주소에서도 메모지는 그대로 쓸 수 있다
    await add(page, '옛 주소에서 더 적은 일');
    check('옛 주소에서도 메모지를 그대로 쓸 수 있다', (await rows(page)).includes('옛 주소에서 더 적은 일'), JSON.stringify(await rows(page)));
    await ctx.close();
  }

  /* ── 새 주소: 안내가 없고, 옛 주소의 백업을 불러오면 그대로 보인다 ── */
  {
    const { ctx, page } = await open(browser, {}, [[NEW_HOST, moved]]);
    await page.goto(TO); await boot(page);
    const a = await pop(page);
    check('새 주소에서는 이사 안내가 뜨지 않는다', !a.open && !a.remind && (await rows(page)).length === 0, JSON.stringify({ open: a.open, rows: await rows(page) }));
    await page.click('#set-btn'); await page.waitForTimeout(150);
    const set = await pop(page);
    check('새 주소의 설정 창에는 이사 안내가 없다', set.open && !set.title && !set.href);
    await page.setInputFiles('#backup-file', backupFile); await page.waitForTimeout(400);
    const after = await pop(page), today = await rows(page);
    await page.click('[data-act="day-prev"]'); await page.waitForTimeout(150);
    const yesterday = await rows(page);
    check('옛 주소에서 받은 백업을 새 주소에서 불러오면 할 일이 그대로 보인다', after.toast === '백업을 불러와 합쳤어요' && today.includes('오늘 할 일') && yesterday.includes('어제 못 한 일'), JSON.stringify({ toast: after.toast, today, yesterday }));
    // 새로 고쳐도 남아 있다(새 주소의 저장소에 들어갔다)
    await page.waitForTimeout(400); await page.reload(); await boot(page);
    if (!(await page.evaluate(() => document.getElementById('remind').hidden))) await page.click('#remind .btn[data-act="remind-close"]');
    check('불러온 내용이 새 주소에 저장되어 새로 고쳐도 남는다', (await rows(page)).includes('오늘 할 일'), JSON.stringify(await rows(page)));
    await ctx.close();
  }

  /* ── 그 밖의 주소(localhost) ── */
  {
    const { ctx, page } = await open(browser, {}, []);
    await page.goto(moved.url); await boot(page);
    const a = await pop(page);
    await page.click('#set-btn'); await page.waitForTimeout(150);
    const set = await pop(page);
    check('옛 주소가 아닌 곳(localhost)에서는 이사 안내가 없다', !a.open && set.open && !set.title);
    await ctx.close();
  }

  /* ── 안내 창의 모양: 휴대폰, 작은 휴대폰, 컴퓨터의 작은 창 ── */
  for (const [name, opts] of [
    ['휴대폰 390×844', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
    ['작은 휴대폰 360×640', { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }],
    ['컴퓨터의 작은 창 384×470', { viewport: { width: 384, height: 470 } }],
  ]) {
    const { ctx, page } = await open(browser, { deviceScaleFactor: 2, ...opts }, [[FROM, moved]]);
    await page.goto(OLD_URL); await boot(page);
    const m = await pop(page);
    const inside = m.open && m.box.left >= 0 && m.box.right <= m.view.w && m.box.top >= 0 && m.box.bottom <= m.view.h;
    const level = m.save && m.link && m.save.top === m.link.top && m.save.height === m.link.height && m.link.left > m.save.right;
    check(`${name}: 새 주소가 한 줄에 다 들어간다`, m.addrLines === 1 && m.addrFits, JSON.stringify({ lines: m.addrLines, fits: m.addrFits }));
    check(`${name}: 안내 창이 화면 안에 있고 두 버튼이 나란하다`, inside && level, JSON.stringify({ box: m.box, save: m.save, link: m.link, view: m.view }));
    const file = name.replace(/[^\w가-힣]+/g, '-');
    await page.screenshot({ path: path.join(OUT, `move-${file}.png`), animations: 'disabled', caret: 'hide' });
    if (opts.viewport.width === 390) for (const theme of ['meadow', 'snow']) {  // 테마를 바꿔 다시 연다(12월에 처음 뜨는 테마는 성탄이다)
      await page.keyboard.press('Escape'); await page.click('#set-btn'); await page.waitForTimeout(150);
      await page.click(`.theme-opt[data-theme-id="${theme}"]`); await page.waitForTimeout(400);
      await page.reload(); await boot(page);
      await page.screenshot({ path: path.join(OUT, `move-${file}-${theme}.png`), animations: 'disabled', caret: 'hide' });
    }
    await ctx.close();
  }

  await browser.close(); await moved.close(); await still.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
