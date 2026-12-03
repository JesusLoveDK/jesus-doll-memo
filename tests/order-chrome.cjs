// 할 일 목록의 순서 점검(크롬 엔진): 완료한 일은 아래로, 보류는 그 위로 모이는 것과, 꾹 눌러 끌기·마우스로 끌기·Alt+↑↓로 순서 바꾸기.
// 손가락은 크롬 개발자 도구(CDP)의 터치 이벤트로 흉내 낸다. 끄는 중과 놓은 뒤의 모습을 결과 폴더에 찍는다. 눈으로 본다.
//
// 쓰는 법: node tests/order-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-order'));
fs.mkdirSync(OUT, { recursive: true });
const SINK = 700 + 450;  // TIMING.doneSink에 움직임 시간을 더한 만큼 기다린다

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

async function open(base, opts = {}) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-order-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', viewport: { width: 440, height: 752 }, ...opts,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  await page.goto(base);
  await boot(page);
  return { ctx, page };
}
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };
// 오늘 할 일을 적는다. hold, done에 든 것은 그 상태로
async function seed(page, texts, { hold = [], done = [] } = {}) {
  await page.evaluate(([texts, hold, done]) => {
    const f = window.__jdm.fn, T = f.keyOf(new Date()); let n = Date.now();
    for (const t of texts) { const it = f.addItem(T, t, n++); if (hold.includes(t)) f.setState(T, it.id, 'hold'); if (done.includes(t)) f.setState(T, it.id, 'done'); }
    f.render();
  }, [texts, hold, done]);
  await page.waitForTimeout(150);
}
const order = (page) => page.$$eval('#todo-list .row', (rs) => rs.map((r) => r.querySelector('.txt').textContent + (r.classList.contains('done') ? '✓' : r.classList.contains('hold') ? '⏸' : '')).join(' '));
const rowBox = async (page, text) => (await page.locator('#todo-list .row', { hasText: text }).first().boundingBox());
const stateOf = (page, text) => page.evaluate((t) => { const f = window.__jdm.fn; return window.__jdm.store.days[f.keyOf(new Date())].items.find((x) => x.text === t).state; }, text);

(async () => {
  const server = await serve(8133);

  // 1~6: 컴퓨터 크기, 마우스와 자판
  {
    const { ctx, page } = await open(server.url);
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    await seed(page, ['가', '나', '다', '라', '마']);

    // 1. 완료를 누르면 그 자리에서 도장이 찍히고, 잠시 뒤 아래로 내려간다
    await page.locator('#todo-list .row', { hasText: '나' }).locator('.chk').click();
    await page.waitForTimeout(150);
    check('완료를 누른 직후에는 제자리', (await order(page)) === '가 나✓ 다 라 마', await order(page));
    await page.waitForTimeout(SINK);
    check('잠시 뒤 완료는 아래로', (await order(page)) === '가 다 라 마 나✓', await order(page));
    check('내려간 줄에 포커스가 따라간다', await page.evaluate(() => document.activeElement.closest('.row')?.querySelector('.txt').textContent === '나'));

    // 2. 보류는 할 일 다음, 완료 위
    await page.evaluate(() => { const f = window.__jdm.fn, T = f.keyOf(new Date()); f.setState(T, window.__jdm.store.days[T].items.find((x) => x.text === '다').id, 'hold'); f.render(); });
    check('보류는 할 일과 완료 사이', (await order(page)) === '가 라 마 다⏸ 나✓', await order(page));

    // 3. 완료를 풀면 원래 자리(가와 라 사이)로 돌아간다
    await page.locator('#todo-list .row', { hasText: '나' }).locator('.chk').click();
    await page.waitForTimeout(SINK);
    check('완료를 풀면 원래 자리로', (await order(page)) === '가 나 라 마 다⏸', await order(page));

    // 4. 자판: Alt+↑↓는 묶음 안에서만 한 칸씩
    await page.locator('#todo-list .row', { hasText: '마' }).locator('.chk').focus();
    await page.keyboard.press('Alt+ArrowUp');
    check('Alt+↑로 한 칸 위로', (await order(page)) === '가 나 마 라 다⏸', await order(page));
    check('옮긴 줄에 포커스가 남는다', await page.evaluate(() => document.activeElement.closest('.row')?.querySelector('.txt').textContent === '마'));
    await page.locator('#todo-list .row', { hasText: '라' }).locator('.chk').focus();
    await page.keyboard.press('Alt+ArrowDown');
    check('할 일 묶음 끝에서 Alt+↓는 보류 아래로 가지 않는다', (await order(page)) === '가 나 마 라 다⏸', await order(page));
    await page.locator('#todo-list .row', { hasText: '가' }).locator('.chk').focus();
    await page.keyboard.press('Alt+ArrowUp');
    check('맨 위에서 Alt+↑는 그대로', (await order(page)) === '가 나 마 라 다⏸', await order(page));
    check('Alt+↑가 날짜를 넘기지 않는다', await page.evaluate(() => window.__jdm.ui.day === window.__jdm.ui.today));

    // 5. 마우스로 끌기: '가'를 '마' 아래로. 놓은 뒤 완료로 바뀌지 않는다
    const a = await rowBox(page, '가'), m = await rowBox(page, '마');
    await page.mouse.move(a.x + 120, a.y + a.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + 120, a.y + a.height / 2 + ((m.y + m.height * 0.8 - a.y - a.height / 2) * i) / 10);
    await page.waitForTimeout(100);
    check('끄는 중에는 줄이 떠오른다', await page.evaluate(() => !!document.querySelector('#todo-list .row.dragging')));
    await page.screenshot({ path: `${OUT}/drag-mouse.png` });
    await page.mouse.up();
    await page.waitForTimeout(200);
    check('마우스로 끌어 옮긴다', (await order(page)) === '나 마 가 라 다⏸', await order(page));
    check('끌었다 놓아도 완료로 바뀌지 않는다', (await stateOf(page, '가')) === 'todo');
    check('끈 뒤 끄는 상태가 풀린다', await page.evaluate(() => !window.__jdm.ui.dragging && !document.querySelector('#todo-list .sorting, #todo-list .dragging')));
    // 끈 뒤에도 보통 클릭은 된다
    await page.waitForTimeout(100);
    await page.locator('#todo-list .row', { hasText: '라' }).locator('.txt').click();
    check('끈 다음의 클릭은 완료가 된다', (await stateOf(page, '라')) === 'done');
    await page.waitForTimeout(SINK);

    // 6. 묶음 밖으로는 끌리지 않는다: '나'를 맨 아래(완료 묶음)까지 끌어도 할 일 묶음의 끝
    const n = await rowBox(page, '나'), last = await page.locator('#todo-list .row').last().boundingBox();
    await page.mouse.move(n.x + 120, n.y + n.height / 2); await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(n.x + 120, n.y + n.height / 2 + ((last.y + last.height - n.y) * i) / 12);
    await page.mouse.up(); await page.waitForTimeout(200);
    check('묶음 밖으로 끌어도 할 일 묶음의 끝', (await order(page)) === '마 가 나 다⏸ 라✓', await order(page));

    // 7. Esc로 끌기를 그만두면 그대로
    const g = await rowBox(page, '가');
    await page.mouse.move(g.x + 120, g.y + g.height / 2); await page.mouse.down();
    await page.mouse.move(g.x + 120, g.y + g.height / 2 - 60, { steps: 5 });
    await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(200);
    check('Esc로 그만두면 그대로', (await order(page)) === '마 가 나 다⏸ 라✓' && !(await page.evaluate(() => window.__jdm.ui.dragging)), await order(page));

    // 8. 새로 고쳐도 순서가 남는다
    await page.reload(); await boot(page);
    check('새로 고친 뒤에도 순서가 남는다', (await order(page)) === '마 가 나 다⏸ 라✓', await order(page));

    // 9. 순서 값이 모두 같은 예전 데이터(만든 시각이 없던 항목)도 옮길 수 있다
    await page.evaluate(() => {
      const f = window.__jdm.fn, T = f.addDays(f.keyOf(new Date()), 1), d = window.__jdm.store.days[T] = { items: [], del: {}, u: 1 };
      for (const [i, t] of ['ㄱ', 'ㄴ', 'ㄷ'].entries()) d.items.push({ id: 'old' + i, text: t, state: 'todo', c: 0, t: 1 });
      f.gotoDay(T);
    });
    await page.waitForTimeout(150);
    await page.locator('#todo-list .row', { hasText: 'ㄱ' }).locator('.chk').focus();
    await page.keyboard.press('Alt+ArrowDown');
    await page.keyboard.press('Alt+ArrowDown');
    check('순서 값이 같은 예전 항목도 옮긴다', (await order(page)) === 'ㄴ ㄷ ㄱ', await order(page));
    await ctx.close();
  }

  // 10. 다른 기기에서 다른 항목을 고친 것과 합쳐도 둘 다 남는다
  {
    const { ctx, page } = await open(server.url);
    const r = await page.evaluate(() => {
      const f = window.__jdm.fn, T = f.keyOf(new Date()); let n = 1000;
      for (const t of ['하나', '둘', '셋']) f.addItem(T, t, n++);
      const base = JSON.parse(JSON.stringify(window.__jdm.store.days[T]));
      const id = (t) => window.__jdm.store.days[T].items.find((x) => x.text === t).id;
      f.placeItem(T, id('셋'), null, id('하나'));  // 이 기기: '셋'을 맨 위로
      const other = JSON.parse(JSON.stringify(base)); const two = other.items.find((x) => x.text === '둘'); two.text = '둘(고침)'; two.t = Date.now() + 5;  // 다른 기기: '둘'의 글을 고침
      const m = f.mergeDay(window.__jdm.store.days[T], other);
      return f.listOrder(m.items).map((x) => x.text).join(' ');
    });
    check('순서 바꾸기와 다른 기기의 고치기를 합친다', r === '셋 하나 둘(고침)', r);
    await ctx.close();
  }

  // 11. 휴대폰: 꾹 눌러 끌기, 그냥 밀면 넘기기
  {
    const { ctx, page } = await open(server.url, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.evaluate(() => window.__jdm.fn.setTheme('snow'));
    await seed(page, ['하나', '둘', '셋', '넷'], { done: ['넷'] });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const one = await rowBox(page, '하나'), three = await rowBox(page, '셋');
    const x = one.x + 120, y0 = one.y + one.height / 2, y1 = three.y + three.height * 0.8;
    // 그냥 밀기: 꾹 누르기 전에 움직이면 끌지 않는다
    await touch('touchStart', x, y0); await page.waitForTimeout(60);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', x, y0 + i * 12); await page.waitForTimeout(16); }
    await touch('touchEnd'); await page.waitForTimeout(250);
    check('그냥 밀면 끌지 않는다', (await order(page)) === '하나 둘 셋 넷✓' && !(await page.evaluate(() => window.__jdm.ui.dragging)), await order(page));
    // 꾹 눌러 끌기
    await touch('touchStart', x, y0); await page.waitForTimeout(520);
    check('꾹 누르면 줄이 떠오른다', await page.evaluate(() => !!document.querySelector('#todo-list .row.dragging')));
    for (let i = 1; i <= 10; i++) { await touch('touchMove', x, y0 + ((y1 - y0) * i) / 10); await page.waitForTimeout(16); }
    await page.screenshot({ path: `${OUT}/drag-touch.png` });
    await touch('touchEnd'); await page.waitForTimeout(300);
    check('꾹 눌러 끌어 옮긴다', (await order(page)) === '둘 셋 하나 넷✓', await order(page));
    check('꾹 눌러 끈 것은 완료로 치지 않는다', (await stateOf(page, '하나')) === 'todo');
    // 꾹 누르기만 하고 떼면 아무것도 바뀌지 않는다
    const t2 = await rowBox(page, '둘');
    await touch('touchStart', t2.x + 120, t2.y + t2.height / 2); await page.waitForTimeout(520); await touch('touchEnd'); await page.waitForTimeout(300);
    check('꾹 눌렀다 떼기만 하면 그대로', (await order(page)) === '둘 셋 하나 넷✓' && (await stateOf(page, '둘')) === 'todo', await order(page));
    // 보통 누르기는 완료
    await page.locator('#todo-list .row', { hasText: '셋' }).locator('.chk').tap();
    await page.waitForTimeout(SINK);
    check('톡 누르면 완료되고 아래로', (await order(page)) === '둘 하나 셋✓ 넷✓', await order(page));
    await page.screenshot({ path: `${OUT}/after-phone.png` });
    await ctx.close();
  }

  // 12. 다른 테마에서 끄는 모습(눈 오는 날은 11에서 찍었다)
  for (const theme of ['meadow', 'xmas']) {
    const { ctx, page } = await open(server.url);
    await page.evaluate((t) => window.__jdm.fn.setTheme(t), theme);
    await seed(page, ['성경 읽기', '장보기', '편지 쓰기', '운동'], { done: ['운동'] });
    const b = await rowBox(page, '성경 읽기');
    await page.mouse.move(b.x + 120, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + 120, b.y + b.height * 1.6, { steps: 6 });
    await page.waitForTimeout(350);  // 비켜나는 줄의 움직임이 끝난 뒤
    await page.screenshot({ path: `${OUT}/drag-${theme}.png` });
    await page.mouse.up();
    await ctx.close();
  }
  await server.close();

  // 13. FEATURES.doneLast를 끄면 완료가 제자리에 있고, 순서는 전체에서 바꾼다
  {
    const off = await serve(8134, undefined, { 'js/config.js': (src) => src.replace('doneLast: true,', 'doneLast: false,') });
    const { ctx, page } = await open(off.url);
    await seed(page, ['일', '이', '삼']);
    await page.locator('#todo-list .row', { hasText: '일' }).locator('.chk').click();
    await page.waitForTimeout(SINK);
    check('doneLast를 끄면 완료가 제자리', (await order(page)) === '일✓ 이 삼', await order(page));
    await page.locator('#todo-list .row', { hasText: '일' }).locator('.chk').focus();
    await page.keyboard.press('Alt+ArrowDown');
    check('doneLast를 끄면 완료도 다른 줄과 순서를 바꾼다', (await order(page)) === '이 일✓ 삼', await order(page));
    await ctx.close(); await off.close();
  }
  // 14. FEATURES.reorder를 끄면 끌기와 Alt+↑↓가 없다
  {
    const off = await serve(8135, undefined, { 'js/config.js': (src) => src.replace('reorder: true,', 'reorder: false,') });
    const { ctx, page } = await open(off.url);
    await seed(page, ['일', '이', '삼']);
    const b = await rowBox(page, '일'), c = await rowBox(page, '삼');
    await page.mouse.move(b.x + 120, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + 120, c.y + c.height * 0.8, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200);
    await page.locator('#todo-list .row', { hasText: '이' }).locator('.chk').focus();
    await page.keyboard.press('Alt+ArrowDown');
    check('reorder를 끄면 순서가 그대로', (await order(page)) === '일 이 삼', await order(page));
    await ctx.close(); await off.close();
  }

  console.log(problems.length ? `\n어긋남 ${problems.length}개\n${problems.join('\n')}` : '\n모두 통과');
  console.log('스크린샷:', OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
