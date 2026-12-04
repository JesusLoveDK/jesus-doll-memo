// 화면 자판 점검(크롬 엔진). 휴대폰에서 자판이 올라왔을 때 목록과 입력 칸이 함께 보이는지, 자판이 사람이 칸을 눌렀을 때만 올라오게 되어 있는지 본다.
//   viewport에 interactive-widget=resizes-content가 적혀 있는지(안드로이드: 자판이 올라오면 창의 높이가 줄어든다)
//   자판이 올라온 만큼 창을 낮췄을 때: 위쪽 그림이 접히고, 목록이 두 줄 넘게 보이고, 입력 칸이 창 안에 있는지. 이어서 적을 수 있는지
//   쓰다가 완료 동그라미를 눌렀을 때 누르기가 빗나가지 않는지(누르는 도중에 그림이 돌아와 줄이 밀리면 빗나간다)
//   눕힌 휴대폰처럼 본디 낮은 화면에서는 글 칸에 커서가 있어도 그림과 설정 버튼이 그대로인지
//   자판이 내려간 만큼 창을 높였을 때: 글 칸에서 커서가 빠지고 그림이 돌아오는지. 주소창만큼 늘거나 화면을 돌렸을 때는 그대로인지
//   줄을 지운 뒤, 달력에서 날을 연 뒤, 지난 할 일 알림이 닫힌 뒤, 고치기를 마친 뒤에 입력 칸으로 커서가 가지 않는지(휴대폰), 가는지(컴퓨터)
//   앱을 떠나면 커서가 빠지는지, 휴대폰에서 고정 버튼이 숨는지(마우스가 있다고 알리는 휴대폰 포함), 컴퓨터의 낮은 창은 그대로인지
//
// 진짜 자판은 여기서 띄울 수 없다. 자판이 올라오고 내려가는 것은 창의 높이를 바꿔 흉내 낸다(안드로이드에서 resizes-content가 하는 일).
// 그 설정을 휴대폰의 브라우저가 따르는지, 아이폰에서 어떻게 보이는지는 진짜 기기에서만 알 수 있다.
//
// 쓰는 법: node tests/keyboard-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-keyboard'));
fs.mkdirSync(OUT, { recursive: true });
const config = fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8');
const KB_MIN = Number(config.match(/minHeight:\s*(\d+)/)[1]), TYPING_END = Number(config.match(/typingEnd:\s*(\d+)/)[1]);

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const W = 360, FULL = 640, KB = 361, KB_LOW = 300;  // 휴대폰의 폭, 자판이 없을 때의 높이, 자판이 올라왔을 때 남는 높이(2026-12-03 사용자의 동영상에서 잰 값: 1080×2340 화면, 삼성 인터넷)와 더 낮은 경우

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };

async function open(base, opts) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-kb-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...opts,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  await page.goto(base); await boot(page);
  await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
  return { ctx, page };
}
const size = async (page, w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); };
const seed = (page, texts, day) => page.evaluate(([list, d]) => { const j = window.__jdm; list.forEach((t, i) => j.fn.addItem(d || j.ui.day, t, Date.now() + i)); j.fn.render(); }, [texts, day || null]);
const active = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.classList.contains('txt-edit') ? 'txt-edit' : a.id || a.className || a.tagName) : ''; });
// 화면의 모습: 그림이 보이는지, 종이가 창 안에 있는지, 목록에 몇 줄이 보이는지, 입력 칸이 창 안에 있는지
const look = (page) => page.evaluate(() => {
  const box = (n) => n.getBoundingClientRect(), vis = (n) => !!n && getComputedStyle(n).display !== 'none' && box(n).height > 0;
  const scene = document.querySelector('.scene'), paper = document.querySelector('.paper'), list = document.getElementById('todo-list'), input = document.getElementById('todo-input');
  const row = list.querySelector('.row'), rowH = row ? box(row).height : 0;
  return { scene: vis(scene), paperTop: Math.round(box(paper).top), paperBottom: Math.round(box(paper).bottom), rows: rowH ? Math.round(box(list).height / rowH * 10) / 10 : 0,
    inputIn: box(input).top >= 0 && box(input).bottom <= innerHeight, tabs: vis(document.querySelector('.tabs')), h: innerHeight, scroll: document.scrollingElement.scrollTop + document.getElementById('app').scrollTop };
});
// 손가락으로 누른다. 목록 밖으로 굴러가 있는 줄이면 먼저 목록 안으로 굴린다
const tap = async (page, q) => { const l = page.locator(q).first(); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(150); };
const ITEMS = ['말씀 읽기', '장보기', '안부 전화', '빨래 돌리기', '운동', '일기 쓰기'];

(async () => {
  const server = await serve(8143);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const viewport = (html.match(/<meta name="viewport" content="([^"]*)"/) || [])[1] || '';
  check('viewport에 interactive-widget=resizes-content가 있다', /interactive-widget=resizes-content/.test(viewport), viewport);

  /* ── 1. 안드로이드 휴대폰 ── */
  {
    const { ctx, page } = await open(server.url, { viewport: { width: W, height: FULL }, userAgent: ANDROID, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
    check('처음 열면 글 칸에 커서가 없다(자판이 스스로 올라오지 않는다)', (await active(page)) !== 'todo-input', await active(page));
    check('휴대폰에서는 고정 버튼이 숨는다', await page.evaluate(() => getComputedStyle(document.getElementById('pin-btn')).display === 'none'));
    await seed(page, ITEMS);
    let v = await look(page);
    check('자판이 없을 때는 위쪽 그림이 보인다', v.scene && v.rows >= 4, JSON.stringify(v));

    // 입력 칸을 누르면 자판이 올라온다 → 창이 낮아진다
    await tap(page, '#todo-input');
    check('입력 칸을 누르면 커서가 들어간다', (await active(page)) === 'todo-input', await active(page));
    await size(page, W, KB); v = await look(page);
    check('자판이 올라오면 위쪽 그림이 접힌다', !v.scene, JSON.stringify(v));
    check('종이가 창 안에 온전히 들어온다', v.paperTop >= 0 && v.paperBottom <= v.h && v.scroll === 0, JSON.stringify(v));
    check('목록이 두 줄 넘게 보이고 입력 칸과 탭도 보인다', v.rows >= 2 && v.inputIn && v.tabs, JSON.stringify(v));
    await page.screenshot({ path: path.join(OUT, 'android-keyboard-meadow.png') });
    for (const t of ['snow', 'xmas']) { await page.evaluate((x) => window.__jdm.fn.setTheme(x), t); await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, `android-keyboard-${t}.png`) }); }
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    await size(page, W, KB_LOW); v = await look(page);
    check('더 낮은 창(자판이 큰 휴대폰)에서도 목록 한 줄 반과 입력 칸이 보인다', !v.scene && v.rows >= 1.5 && v.inputIn, JSON.stringify(v));
    await page.screenshot({ path: path.join(OUT, 'android-keyboard-low.png') });
    await size(page, W, KB);

    // 자판이 올라온 채로 이어서 적는다
    await page.keyboard.type('새 할 일'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    const added = await page.evaluate(() => [...document.querySelectorAll('#todo-list .row .txt')].some((n) => n.textContent === '새 할 일'));
    check('자판이 올라온 채로 적으면 추가되고 커서가 입력 칸에 남는다', added && (await active(page)) === 'todo-input', await active(page));

    // 쓰다가 완료 동그라미를 누른다. 누르는 도중에 커서가 빠지는데, 그때 그림이 돌아와 줄이 밀리면 누르기가 빗나간다
    const doneCount = () => page.evaluate(() => document.querySelectorAll('#todo-list .row.done').length);
    const sceneShown = () => page.evaluate(() => getComputedStyle(document.querySelector('.scene')).display !== 'none');
    await tap(page, '#todo-list .row .chk');
    check('쓰다가 완료 동그라미를 눌러도 빗나가지 않는다(누르는 동안 화면이 그대로다)', (await doneCount()) === 1 && !(await sceneShown()), `완료 ${await doneCount()}개, 그림 ${await sceneShown()}`);
    await page.waitForTimeout(TYPING_END + 250);
    check('커서가 빠지고 잠시 뒤에는 접어 둔 그림이 돌아온다', await sceneShown());
    await tap(page, '#todo-input');
    check('다시 입력 칸을 누르면 그림이 접힌다', !(await sceneShown()) && (await active(page)) === 'todo-input', await active(page));

    // 주소창이 펴진 만큼만 늘면 그대로, 자판이 내려간 만큼 늘면 커서를 뺀다
    await size(page, W, KB + 56);
    check('창이 조금(주소창만큼) 늘었을 때는 커서가 남는다', (await active(page)) === 'todo-input', await active(page));
    await size(page, W, KB);
    await size(page, W, FULL); v = await look(page);
    check(`자판이 내려가면(높이가 ${KB_MIN}px 넘게 늘면) 커서가 빠지고 그림이 돌아온다`, (await active(page)) !== 'todo-input' && v.scene, `${await active(page)} ${JSON.stringify(v)}`);

    // 화면을 돌렸을 때는 커서를 빼지 않는다. 눕힌 화면은 낮지만 자판 때문에 낮아진 것이 아니므로 그림과 설정 버튼을 그대로 둔다
    await tap(page, '#todo-input'); await size(page, FULL, W);
    const lying = await page.evaluate(() => ({ scene: getComputedStyle(document.querySelector('.scene')).display, set: document.getElementById('set-btn').getBoundingClientRect().height > 0, focus: document.activeElement.id, h: innerHeight }));
    check('눕힌 휴대폰에서는 글 칸에 커서가 있어도 그림과 설정 버튼이 그대로다', lying.scene !== 'none' && lying.set && lying.focus === 'todo-input', JSON.stringify(lying));
    await size(page, W, FULL);
    check('화면을 돌렸다 세웠을 때는 커서가 남는다', (await active(page)) === 'todo-input', await active(page));
    await page.evaluate(() => document.activeElement.blur());

    // 고치는 줄: 자판이 올라와 목록이 낮아져도 그 줄이 보이고, 자판을 내리면 저장된다
    await page.evaluate(() => { const l = document.getElementById('todo-list'); l.scrollTop = 0; });
    const lastId = await page.evaluate(() => [...document.querySelectorAll('#todo-list .row')].pop().dataset.id);
    await page.evaluate((id) => { document.querySelector(`#todo-list .row[data-id="${id}"]`).scrollIntoView({ block: 'nearest' }); }, lastId);
    await tap(page, `#todo-list .row[data-id="${lastId}"] [data-act="edit"]`);
    check('연필을 누르면 고치는 칸에 커서가 들어간다', /txt-edit/.test(await active(page)), await active(page));
    await size(page, W, KB);
    const editIn = await page.evaluate(() => { const r = document.activeElement.closest('.row').getBoundingClientRect(), b = document.getElementById('todo-list').getBoundingClientRect(); return { top: Math.round(r.top - b.top), bottom: Math.round(b.bottom - r.bottom), scene: getComputedStyle(document.querySelector('.scene')).display }; });
    check('자판이 올라와도 고치던 줄이 목록 안에 보인다', editIn.top >= -1 && editIn.bottom >= -1 && editIn.scene === 'none', JSON.stringify(editIn));
    await page.keyboard.press('End'); await page.keyboard.type(' 고침');
    await size(page, W, FULL);
    const saved = await page.evaluate((id) => ({ text: document.querySelector(`#todo-list .row[data-id="${id}"] .txt`)?.textContent, editing: window.__jdm.ui.editing }), lastId);
    check('자판을 내리면 고친 글이 저장된다', /고침$/.test(saved.text || '') && !saved.editing, JSON.stringify(saved));

    // 고치기를 Enter로 마쳤을 때: 입력 칸으로 커서를 보내지 않는다(자판이 내려간다)
    await tap(page, `#todo-list .row[data-id="${lastId}"] [data-act="edit"]`); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    check('고치기를 마친 뒤 입력 칸으로 커서가 가지 않는다', !/todo-input|txt-edit/.test(await active(page)), await active(page));

    // 메모지: 자판이 올라오면 그림이 접히고 글 칸이 창 안에 있다
    await page.evaluate(() => window.__jdm.fn.setTab('memo')); await page.waitForTimeout(200);
    await tap(page, '#memo-text'); await size(page, W, KB);
    const memo = await page.evaluate(() => { const b = document.getElementById('memo-text').getBoundingClientRect(); return { scene: getComputedStyle(document.querySelector('.scene')).display, top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight, focus: document.activeElement.id }; });
    check('메모지에서도 그림이 접히고 글 칸이 창 안에 들어온다', memo.scene === 'none' && memo.focus === 'memo-text' && memo.top >= 0 && memo.bottom <= memo.h && memo.bottom - memo.top >= 120, JSON.stringify(memo));
    await page.screenshot({ path: path.join(OUT, 'android-keyboard-memo.png') });
    await size(page, W, FULL);
    check('메모지에서도 자판을 내리면 커서가 빠진다', (await active(page)) !== 'memo-text', await active(page));
    await page.evaluate(() => window.__jdm.fn.setTab('todo')); await page.waitForTimeout(150);

    // 설정 창의 의견 칸은 종이 밖이다. 그림을 접지 않는다(설정 창이 그림의 버튼 아래에 붙어 있다)
    await page.locator('#set-btn').click(); await page.waitForTimeout(250);
    const hasVoc = await page.locator('#pop textarea').count();
    if (hasVoc) {
      await page.locator('#pop textarea').first().focus(); await size(page, W, KB);
      check('설정 창의 글 칸에서는 그림을 접지 않는다', await page.evaluate(() => getComputedStyle(document.querySelector('.scene')).display !== 'none'));
      await page.evaluate(() => document.activeElement.blur()); await size(page, W, FULL);
    }
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);

    // 앱을 떠나면 커서를 뺀다
    await tap(page, '#todo-input');
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    check('앱을 떠나면 글 칸에서 커서가 빠진다', (await active(page)) !== 'todo-input', await active(page));
    await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });

    // 줄을 지운 뒤, 달력에서 날을 연 뒤, 지난 할 일 알림이 닫힌 뒤: 입력 칸으로 커서가 가지 않는다
    const far = await page.evaluate(() => { const j = window.__jdm; const d = j.fn.addDays(j.ui.today, 9); j.fn.gotoDay(d); j.fn.addItem(d, '하나뿐인 일', Date.now()); j.fn.render(); return d; });
    await tap(page, '#todo-list .row [data-act="del"]'); await page.waitForTimeout(200);
    check('하나 남은 줄을 지운 뒤 입력 칸으로 커서가 가지 않는다', (await active(page)) !== 'todo-input' && (await page.locator('#todo-list .row').count()) === 0, await active(page));
    await page.evaluate(() => { document.getElementById('toast').hidden = true; window.__jdm.fn.setTab('cal'); }); await page.waitForTimeout(200);
    await tap(page, '[data-act="open-day"]');
    check('달력에서 날을 열면 할 일 탭으로 가되 커서는 가지 않는다', (await page.evaluate(() => window.__jdm.ui.tab)) === 'todo' && (await active(page)) !== 'todo-input', await active(page));
    await page.evaluate(() => { const j = window.__jdm; j.fn.gotoDay(j.ui.today); const y = j.fn.addDays(j.ui.today, -1); j.fn.addItem(y, '어제 못 한 일', Date.now()); j.fn.render(); });
    await page.waitForTimeout(200);
    if (await page.evaluate(() => document.getElementById('remind').hidden)) await tap(page, '#carry-btn');  // 스스로 뜨지 않았으면 '지난 할 일 살펴보기'로 연다
    await page.waitForTimeout(300);
    const remindUp = await page.evaluate(() => !document.getElementById('remind').hidden);
    if (remindUp) { await tap(page, '#remind [data-act="remind-done"]'); await page.waitForTimeout(300); }
    check('지난 할 일을 모두 살핀 뒤 알림이 닫혀도 입력 칸으로 커서가 가지 않는다', remindUp && (await page.evaluate(() => document.getElementById('remind').hidden)) && (await active(page)) !== 'todo-input', `알림 ${remindUp} ${await active(page)}`);
    void far;
    await ctx.close();
  }

  /* ── 2. 마우스가 있다고 알리는 안드로이드 휴대폰 ──
     터치 화면이면서 마우스(펜)가 있다고 알리는 휴대폰이 있다. 여기서는 터치와 마우스를 함께 흉내 낼 수 없어, 터치 없이 운영체제 이름만 안드로이드로 둔다.
     포인터 종류에 기대지 않고 운영체제로 가리는지를 본다 */
  {
    const { ctx, page } = await open(server.url, { viewport: { width: W, height: FULL }, userAgent: ANDROID, deviceScaleFactor: 3 });
    const mq = await page.evaluate(() => ({ fine: matchMedia('(pointer: fine)').matches, hover: matchMedia('(hover: hover)').matches }));
    check('이 흉내는 마우스가 있다고 알린다', mq.fine && mq.hover, JSON.stringify(mq));
    check('그런 휴대폰에서도 고정 버튼이 숨는다', await page.evaluate(() => getComputedStyle(document.getElementById('pin-btn')).display === 'none'));
    await seed(page, ITEMS); await page.locator('#todo-input').click(); await size(page, W, KB);
    const v = await look(page);
    check('그런 휴대폰에서도 자판이 올라오면 그림이 접히고 목록과 입력 칸이 보인다', !v.scene && v.rows >= 2 && v.inputIn, JSON.stringify(v));
    await size(page, W, FULL);
    check('그런 휴대폰에서도 자판이 내려가면 커서가 빠진다', (await active(page)) !== 'todo-input', await active(page));
    await ctx.close();
  }

  /* ── 3. 아이폰: 창의 높이는 바뀌지 않는다. 커서를 스스로 보내지 않는 것만 같다 ── */
  {
    const { ctx, page } = await open(server.url, { viewport: { width: 390, height: 664 }, userAgent: IPHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
    await seed(page, ['하나뿐인 일']);
    await tap(page, '#todo-list .row [data-act="del"]'); await page.waitForTimeout(200);
    check('아이폰에서도 줄을 지운 뒤 입력 칸으로 커서가 가지 않는다', (await active(page)) !== 'todo-input', await active(page));
    await tap(page, '#todo-input'); await page.keyboard.type('적기'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    check('아이폰에서도 적은 뒤에는 커서가 입력 칸에 남는다(이어서 적는다)', (await active(page)) === 'todo-input', await active(page));
    // 아이폰은 자판이 올라와도 창의 높이가 바뀌지 않는다. 눕혀서 낮은 화면에서도 그림을 접지 않는다(예전 그대로)
    await size(page, 734, 343);
    const lyingI = await page.evaluate(() => ({ scene: getComputedStyle(document.querySelector('.scene')).display, set: document.getElementById('set-btn').getBoundingClientRect().height > 0, focus: document.activeElement.id }));
    check('눕힌 아이폰에서도 그림과 설정 버튼이 그대로다', lyingI.scene !== 'none' && lyingI.set && lyingI.focus === 'todo-input', JSON.stringify(lyingI));
    await ctx.close();
  }

  /* ── 4. 컴퓨터: 예전 그대로 ── */
  {
    const { ctx, page } = await open(server.url, { viewport: { width: 440, height: FULL } });
    await seed(page, ['하나뿐인 일']);
    await page.locator('#todo-input').click(); await size(page, 440, KB);
    let v = await look(page);
    check('컴퓨터의 낮은 창에서는 글 칸에 커서가 있어도 그림을 접지 않는다', v.scene, JSON.stringify(v));
    await size(page, 440, FULL);
    check('컴퓨터에서는 창을 키워도 커서가 남는다', (await active(page)) === 'todo-input', await active(page));
    await page.locator('#todo-list .row [data-act="del"]').click(); await page.waitForTimeout(200);
    check('컴퓨터에서는 하나 남은 줄을 지우면 입력 칸으로 커서가 간다', (await active(page)) === 'todo-input', await active(page));
    check('컴퓨터에서는 고정 버튼이 보인다', await page.evaluate(() => getComputedStyle(document.getElementById('pin-btn')).display !== 'none'));
    await ctx.close();
  }

  await server.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
