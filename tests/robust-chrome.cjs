// 험하게 쓸 때의 점검(크롬 엔진). 다른 점검이 보지 않는 곳을 본다.
//   1. 창 두 개: 같은 브라우저에서 창(탭, 설치한 앱) 둘을 열어 번갈아 적어도 서로의 내용을 덮어쓰지 않는지
//   2. 깨진 저장 내용: 브라우저 저장소에 엉뚱한 값이 들어 있어도 열리고 쓸 수 있는지
//   3. 잘못된 백업 파일: 백업이 아닌 파일, 모양이 틀린 파일을 불러와도 지금 내용이 그대로인지
//   4. 글자: HTML처럼 생긴 글, 이모지, 오른쪽에서 쓰는 글, 너무 긴 글, 빈 글. 고치다가 비우기. 아주 긴 메모
//   5. 좁고 낮은 화면: 320×568, 280×653, 667×375, 568×320에서 넘치거나 가려지는 것이 없는지
//   6. 자정: 켜 둔 채 날이 바뀌면 오늘이 따라 바뀌고, 어제 못 한 일이 지난 할 일이 되는지
//   7. 빠른 연타: Enter 두 번, 추가 버튼 두 번, 완료를 여러 번 눌러도 하나씩만 반영되는지
//   8. 접근성: axe-core가 있으면(AXE 환경 변수에 axe.min.js의 경로) 탭 세 개와 설정 창을 본다
//
// 쓰는 법: node tests/robust-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-robust'));
fs.mkdirSync(OUT, { recursive: true });
const config = fs.readFileSync(path.resolve(__dirname, '..', 'js', 'config.js'), 'utf8');
const num = (name) => Number(config.match(new RegExp(name + ':\\s*(\\d+)'))[1]);
const SAVE_WAIT = num('saveDelay') + 500, DONE_SINK = num('doneSink'), ITEM_TEXT = num('itemText'), MEMO_TEXT = num('memoText'), DAY_CHECK = num('dayCheck');
const AXE = process.env.AXE || '';

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };
async function open(base, opts = {}, init) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-robust-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', viewport: { width: 440, height: 752 }, ...opts,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  if (init) await ctx.addInitScript(init);
  await page.goto(base);
  await boot(page);
  return { ctx, page };
}
const texts = (page) => page.evaluate(() => [...document.querySelectorAll('#todo-list .row')].map((r) => r.querySelector('.txt').textContent + (r.classList.contains('done') ? '✓' : '')).join(' | '));
const stored = (page) => page.evaluate(() => { const f = window.__jdm.fn, raw = JSON.parse(localStorage.getItem('jdm:data:v1:local') || localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('jdm:data')) || '') || '{}'); const d = (raw.days || {})[f.keyOf(new Date())]; return { items: d ? d.items.map((i) => i.text + (i.state === 'done' ? '✓' : '')).sort().join(' | ') : '', memo: raw.memo ? raw.memo.text : '' }; });
const toast = (page) => page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : document.getElementById('toast-text').textContent; });
const hideToast = (page) => page.evaluate(() => { document.getElementById('toast').hidden = true; });
const type = async (page, text) => { const inp = page.locator('#todo-input'); await inp.fill(text); await inp.press('Enter'); await page.waitForTimeout(200); };
const reopen = async (page) => { await page.waitForTimeout(SAVE_WAIT); await page.reload(); await boot(page); };
const count = (page) => page.evaluate(() => document.querySelectorAll('#todo-list .row').length);

(async () => {
  const server = await serve(8138);

  /* ── 1. 창 두 개 ── */
  {
    const { ctx, page: a } = await open(server.url);
    const b = await ctx.newPage(); b.on('pageerror', (e) => problems.push('스크립트 오류(둘째 창): ' + e.message));
    await b.goto(server.url); await boot(b);
    await type(a, '가'); await a.waitForTimeout(SAVE_WAIT);
    await b.waitForTimeout(300);
    check('한 창에서 적은 것이 다른 창에 곧 보인다', (await texts(b)) === '가', await texts(b));
    await type(b, '나'); await b.waitForTimeout(SAVE_WAIT);
    check('다른 창에서 이어 적어도 먼저 적은 것이 저장소에 남는다', (await stored(b)).items === '가 | 나', (await stored(b)).items);
    await a.waitForTimeout(300);
    check('첫 창에도 둘 다 보인다', (await texts(a)) === '가 | 나', await texts(a));
    // 메모와 할 일을 서로 다른 창에서
    await a.click('#tab-memo'); await a.fill('#memo-text', '첫 창에서 쓴 메모'); await a.waitForTimeout(SAVE_WAIT + 300);
    await type(b, '다'); await b.waitForTimeout(SAVE_WAIT);
    check('다른 창에서 할 일을 적어도 메모가 지워지지 않는다', (await stored(b)).memo === '첫 창에서 쓴 메모', (await stored(b)).memo);
    await b.click('#tab-memo');
    check('다른 창의 메모지 탭에도 메모가 보인다', (await b.inputValue('#memo-text')) === '첫 창에서 쓴 메모', await b.inputValue('#memo-text'));
    await b.click('#tab-todo'); await a.click('#tab-todo'); await a.waitForTimeout(300);
    // 한 창에서 지우고, 다른 창에서 다른 줄을 완료
    await a.locator('#todo-list .row', { hasText: '가' }).locator('[data-act="del"]').click({ force: true }); await a.waitForTimeout(SAVE_WAIT);
    await b.waitForTimeout(300);
    await b.locator('#todo-list .row', { hasText: '나' }).locator('.chk').click(); await b.waitForTimeout(SAVE_WAIT + DONE_SINK);
    check('한 창에서 지운 줄이 다른 창의 저장으로 되살아나지 않는다', (await stored(b)).items === '나✓ | 다', (await stored(b)).items);
    // 다른 창이 가려져 있다가(알림을 놓친 경우를 흉내: 저장소만 바꾼다) 저장할 때도 덮어쓰지 않는다
    await a.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('jdm:data')), raw = JSON.parse(localStorage.getItem(k)), f = window.__jdm.fn, T = f.keyOf(new Date());
      raw.days[T].items.push({ id: 'elsewhere1', text: '알림 없이 들어온 일', state: 'todo', c: Date.now(), t: Date.now() }); raw.days[T].u = Date.now(); localStorage.setItem(k, JSON.stringify(raw)); });
    await type(a, '라'); await a.waitForTimeout(SAVE_WAIT);
    check('저장할 때 저장소에 먼저 들어와 있던 것을 덮어쓰지 않는다', (await stored(a)).items === '나✓ | 다 | 라 | 알림 없이 들어온 일', (await stored(a)).items);
    await a.reload(); await boot(a); await b.reload(); await boot(b);
    const ra = (await texts(a)).split(' | ').sort().join(' | '), rb = (await texts(b)).split(' | ').sort().join(' | ');
    check('두 창을 다시 열면 같은 내용이다', ra === rb && ra === '나✓ | 다 | 라 | 알림 없이 들어온 일', `${ra} / ${rb}`);
    await ctx.close();
  }

  /* ── 2. 깨진 저장 내용 ── */
  for (const [name, data, ui] of [['글자 덩어리', '<<<not json>>>', '{{{'], ['모양이 틀린 값', '{"days":[1,2,3],"memo":7}', '"문자열"'], ['엉뚱한 항목', '{"days":{"오늘":{"items":[null,5,{"id":7},{"id":"ok1","text":"살아남는 일","c":"x","t":null}],"del":"x","u":"y"},"아무거나":{"items":[]}},"memo":{"text":123}}', '{"theme":"없는테마","pin":"yes","autoRemind":3}'], ['null', 'null', 'null']]) {
    const { ctx, page } = await open(server.url);
    // '오늘' 자리에는 점검하는 날의 날짜를 넣는다. 날짜를 박아 두면 다음 날부터는 지난 할 일 알림이 떠서 입력을 가린다(2026-12-04에 그렇게 어긋났다)
    await page.evaluate(([d, u]) => { d = d.replace('"오늘"', JSON.stringify(window.__jdm.fn.keyOf(new Date()))); localStorage.setItem('jdm:data:v1:local', d); localStorage.setItem('jdm:ui:v1', u); const k = Object.keys(localStorage).find((x) => x.startsWith('jdm:data')); if (k) localStorage.setItem(k, d); }, [data, ui]);
    const errs = problems.length;
    await page.reload(); await boot(page);
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.keyOf(new Date())); f.setTab('todo'); });
    await type(page, '다시 적는 일');
    await reopen(page);
    check(`깨진 저장 내용(${name}): 열리고, 적은 것이 남는다`, problems.length === errs && (await texts(page)).includes('다시 적는 일'), await texts(page));
    await ctx.close();
  }

  /* ── 3. 잘못된 백업 파일 ── */
  {
    const { ctx, page } = await open(server.url);
    await type(page, '원래 있던 일');
    const T = await page.evaluate(() => window.__jdm.fn.keyOf(new Date()));
    const load = async (label, body) => {
      await page.click('#set-btn'); await page.waitForSelector('#backup-file', { state: 'attached' });
      await page.setInputFiles('#backup-file', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(body) });
      await page.waitForTimeout(400);
      const t = await toast(page); await hideToast(page); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
      return t;
    };
    for (const [label, body] of [['글자 덩어리', 'hello'], ['빈 파일', ''], ['목록', '[1,2,3]'], ['days가 글자', '{"days":"x"}'], ['null', 'null']]) {
      const t = await load(label, body);
      check(`백업이 아닌 파일(${label}): 알리고, 내용은 그대로다`, t === '메모지 백업 파일이 아니에요' && (await texts(page)) === '원래 있던 일', `${t} / ${await texts(page)}`);
    }
    const odd = JSON.stringify({ days: { [T]: { items: [null, 3, { id: 'b1' }, { id: 'b2', text: '   ' }, { id: 'b3', text: '<img src=x onerror="window.__xss=1">백업에서 온 일', c: 5, t: 5 }, { id: 'b4', text: 'x'.repeat(900), c: 6, t: 6 }], del: { z: 'x' }, u: 'y' }, '날짜아님': { items: [{ id: 'q', text: '들어오면 안 되는 일' }] }, '2026-13-45': { items: [{ id: 'q2', text: '없는 날의 일' }] } }, memo: { text: 5, u: 'x' } });
    const t = await load('섞인 파일', odd);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#todo-list .row .txt')].map((x) => x.textContent));
    check('모양이 틀린 항목은 버리고 바른 항목만 합친다', t === '백업을 불러와 합쳤어요' && rows.length === 3 && rows.includes('원래 있던 일') && rows.includes('<img src=x onerror="window.__xss=1">백업에서 온 일'), `${t} / ${rows.map((r) => r.slice(0, 30)).join(' | ')}`);
    check('백업 속의 HTML은 글자로만 보인다', (await page.evaluate(() => window.__xss === undefined && !document.querySelector('#todo-list img'))));
    check('날짜가 아닌 키는 들어오지 않는다', await page.evaluate(() => Object.keys(window.__jdm.store.days).every((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)) && !JSON.stringify(window.__jdm.store).includes('들어오면 안 되는 일')));
    await ctx.close();
  }

  /* ── 4. 글자 ── */
  {
    const { ctx, page } = await open(server.url);
    const html = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><b>굵게</b>';
    await type(page, html); await type(page, '🙏✝️ 감사 기도'); await type(page, 'مرحبا שלום'); await type(page, '가'.repeat(ITEM_TEXT + 50));
    const before = await count(page);
    await type(page, '     '); await type(page, '　　');
    const rows = await page.evaluate(() => [...document.querySelectorAll('#todo-list .row .txt')].map((x) => x.textContent));
    check('HTML처럼 생긴 글이 글자 그대로 보이고 실행되지 않는다', rows[0] === html && await page.evaluate(() => window.__xss === undefined && !document.querySelector('#todo-list img, #todo-list script, #todo-list b')));
    check('이모지와 오른쪽에서 쓰는 글이 그대로 남는다', rows[1] === '🙏✝️ 감사 기도' && rows[2] === 'مرحبا שלום', rows.slice(1, 3).join(' | '));
    check(`긴 글은 ${ITEM_TEXT}자에서 끊는다`, rows[3].length === ITEM_TEXT, String(rows[3].length));
    check('빈칸만 있는 글은 적히지 않는다', (await count(page)) === before, `${before} → ${await count(page)}`);
    await reopen(page);
    check('다시 열어도 글자가 그대로다', (await page.evaluate(() => [...document.querySelectorAll('#todo-list .row .txt')].map((x) => x.textContent).join('\n'))) === rows.join('\n') && await page.evaluate(() => window.__xss === undefined));
    // 고치기: 비우고 Enter를 누르면 원래 글이 남고, Esc는 그만둔다
    const row = page.locator('#todo-list .row').nth(1);
    await row.locator('[data-act="edit"]').click({ force: true });
    await page.locator('.txt-edit').fill(''); await page.locator('.txt-edit').press('Enter'); await page.waitForTimeout(200);
    check('고치다가 비우면 원래 글이 남는다', (await page.locator('#todo-list .row .txt').nth(1).textContent()) === '🙏✝️ 감사 기도');
    await page.locator('#todo-list .row').nth(1).locator('[data-act="edit"]').click({ force: true });
    await page.locator('.txt-edit').fill('바꾸다 만 글'); await page.locator('.txt-edit').press('Escape'); await page.waitForTimeout(200);
    check('고치다가 Esc를 누르면 원래 글이 남는다', (await page.locator('#todo-list .row .txt').nth(1).textContent()) === '🙏✝️ 감사 기도');
    await page.locator('#todo-list .row').nth(1).locator('[data-act="edit"]').click({ force: true });
    await page.locator('.txt-edit').fill('<i>고친 글</i>'); await page.locator('.txt-edit').press('Enter'); await page.waitForTimeout(200);
    check('고친 글도 글자 그대로 보인다', (await page.locator('#todo-list .row .txt').nth(1).textContent()) === '<i>고친 글</i>' && await page.evaluate(() => !document.querySelector('#todo-list i')));
    // 아주 긴 메모
    await page.click('#tab-memo');
    await page.evaluate((n) => { const m = document.getElementById('memo-text'); m.value = '메'.repeat(n + 5000); m.dispatchEvent(new Event('input', { bubbles: true })); }, MEMO_TEXT);
    await reopen(page);
    const memo = await page.evaluate(() => window.__jdm.store.memo.text.length);
    check(`메모는 ${MEMO_TEXT}자까지 남는다`, memo === MEMO_TEXT, String(memo));
    await ctx.close();
  }

  /* ── 5. 좁고 낮은 화면 ── */
  for (const [name, viewport] of [['320×568', { width: 320, height: 568 }], ['280×653', { width: 280, height: 653 }], ['667×375', { width: 667, height: 375 }], ['568×320', { width: 568, height: 320 }]]) {
    const { ctx, page } = await open(server.url, { viewport, hasTouch: true, isMobile: true });
    await page.evaluate(() => { const f = window.__jdm.fn, T = f.keyOf(new Date()); for (let i = 1; i <= 12; i++) f.addItem(T, '할 일 ' + i, Date.now() - 1000 + i); f.render(); });
    const seen = async (label) => page.evaluate((label) => {
      const vw = innerWidth, vh = innerHeight, out = [];
      const inView = (sel) => { const e = document.querySelector(sel); if (!e) return true; const b = e.getBoundingClientRect(); if (b.width === 0 && b.height === 0) return true; return b.left >= -0.5 && b.top >= -0.5 && b.right <= vw + 0.5 && b.bottom <= vh + 0.5; };
      for (const sel of ['.pad', '#tab-todo', '#tab-cal', '#tab-memo', '#pin-btn', '#set-btn']) if (!inView(sel)) out.push(sel);
      if (label === 'todo') for (const sel of ['#todo-input', '[data-act="add"]', '#todo-title']) if (!inView(sel)) out.push(sel);
      if (label === 'memo' && !inView('#memo-text')) out.push('#memo-text');
      const d = document.scrollingElement; if (d.scrollWidth > vw || d.scrollHeight > vh) out.push(`문서 ${d.scrollWidth}×${d.scrollHeight}`);
      return out;
    }, label);
    let bad = await seen('todo');
    check(`${name}: 할 일 탭이 화면 안에 들어온다`, bad.length === 0, bad.join(', '));
    await page.screenshot({ path: path.join(OUT, `좁은화면-${name}-할일.png`) });
    await page.click('#tab-cal'); await page.waitForTimeout(150);
    bad = await seen('cal');
    const cal = await page.evaluate(() => {
      const top = (e) => { e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!hit && (hit === e || e.contains(hit)); };
      const cells = [...document.querySelectorAll('#cal-grid button.cell')], hidden = cells.filter((c) => !top(c)).map((c) => c.dataset.day.slice(8));
      return { n: cells.length, hidden, open: top(document.querySelector('.sum button')) };
    });
    check(`${name}: 달력의 모든 날과 '할 일 열기'를 누를 수 있다(가려지는 칸이 없다)`, bad.length === 0 && cal.n >= 28 && cal.hidden.length === 0 && cal.open, `${bad.join(', ')} ${JSON.stringify(cal)}`);
    await page.evaluate(() => { document.getElementById('panel-cal').scrollTop = 0; });
    await page.screenshot({ path: path.join(OUT, `좁은화면-${name}-달력.png`) });
    await page.click('#tab-memo'); await page.waitForTimeout(150);
    bad = await seen('memo');
    check(`${name}: 메모지 탭이 화면 안에 들어온다`, bad.length === 0, bad.join(', '));
    await page.click('#set-btn'); await page.waitForTimeout(250);
    const pop = await page.evaluate(() => { const p = document.getElementById('pop'), b = p.getBoundingClientRect(); const last = [...p.querySelectorAll('button, a, input')].filter((e) => e.getBoundingClientRect().height > 0).pop(); return { in: b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5, scroll: p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY), fits: p.scrollHeight <= p.clientHeight + 2 }; });
    check(`${name}: 설정 창이 화면 안에 뜨고, 넘치면 굴려서 볼 수 있다`, pop.in && (pop.fits || pop.scroll), JSON.stringify(pop));
    await page.screenshot({ path: path.join(OUT, `좁은화면-${name}-설정.png`) });
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    // 지난 할 일 알림 장
    await page.evaluate(() => { const f = window.__jdm.fn, T = f.keyOf(new Date()); for (let i = 1; i <= 6; i++) f.addItem(f.addDays(T, -1), '어제 못 한 일 ' + i, i); f.setTab('todo'); f.render(); });
    await page.click('[data-act="carry"]'); await page.waitForTimeout(250);
    const rem = await page.evaluate(() => { const p = document.getElementById('remind'), b = p.getBoundingClientRect(); const btn = [...p.querySelectorAll('[data-act="remind-all"], [data-act="remind-close"]')].map((x) => x.getBoundingClientRect()).filter((x) => x.height > 0);
      return { open: !p.hidden, in: b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5, btn: btn.length >= 2 && btn.every((x) => x.top >= 0 && x.bottom <= innerHeight && x.left >= 0 && x.right <= innerWidth) }; });
    check(`${name}: 지난 할 일 알림 장이 화면 안에 뜨고 아래 버튼이 보인다`, rem.open && rem.in && rem.btn, JSON.stringify(rem));
    await page.screenshot({ path: path.join(OUT, `좁은화면-${name}-알림.png`) });
    await ctx.close();
  }

  /* ── 6. 자정 ── */
  {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-robust-')), { executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 440, height: 752 } });
    const page = ctx.pages()[0];
    page.on('pageerror', (e) => problems.push('스크립트 오류(자정): ' + e.message));
    await page.clock.install({ time: new Date('2026-12-31T23:58:30+09:00') });
    await page.goto(server.url); await boot(page);
    await type(page, '해를 넘기는 일'); await type(page, '어제 끝낸 일');
    await page.locator('#todo-list .row', { hasText: '어제 끝낸 일' }).locator('.chk').click();
    const before = await page.evaluate(() => ({ today: window.__jdm.ui.today, day: window.__jdm.ui.day, title: document.getElementById('todo-title').textContent }));
    await page.clock.fastForward(2 * 60 * 1000 + DAY_CHECK);
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ today: window.__jdm.ui.today, day: window.__jdm.ui.day, title: document.getElementById('todo-title').textContent, rows: document.querySelectorAll('#todo-list .row').length, over: window.__jdm.fn.pastUndone().map((x) => x[1].text).join(','), remind: !document.getElementById('remind').hidden, carry: !!document.querySelector('[data-act="carry"]') }));
    check('자정이 지나면 오늘이 바뀌고 보던 화면이 새 오늘로 따라간다', before.today === '2026-12-31' && after.today === '2027-01-01' && after.day === '2027-01-01' && after.rows === 0 && after.title !== before.title, JSON.stringify([before, after]));
    check('어제 못 한 일만 지난 할 일이 되고, 알림 장이나 살펴보기 버튼으로 알린다', after.over === '해를 넘기는 일' && (after.remind || after.carry), JSON.stringify(after));
    await page.screenshot({ path: path.join(OUT, '자정-지난뒤.png') });
    await ctx.close();
  }

  /* ── 7. 빠른 연타 ── */
  {
    const { ctx, page } = await open(server.url);
    const inp = page.locator('#todo-input');
    await inp.fill('한 번만 적히는 일'); await inp.press('Enter'); await inp.press('Enter'); await page.waitForTimeout(250);
    check('Enter를 두 번 눌러도 한 줄만 적힌다', (await count(page)) === 1, String(await count(page)));
    await inp.fill('버튼으로 적는 일'); await page.dblclick('[data-act="add"]'); await page.waitForTimeout(250);
    check('추가 버튼을 두 번 눌러도 한 줄만 적힌다', (await count(page)) === 2, String(await count(page)));
    const chk = page.locator('#todo-list .row', { hasText: '한 번만 적히는 일' }).locator('.chk');
    for (let i = 0; i < 5; i++) await chk.click({ delay: 10 });
    await page.waitForTimeout(DONE_SINK + 1500);
    check('완료를 다섯 번 연달아 눌러도 마지막 상태(완료)로 남고 맨 아래로 간다', (await texts(page)) === '버튼으로 적는 일 | 한 번만 적히는 일✓', await texts(page));
    await page.locator('#todo-list .row', { hasText: '버튼으로 적는 일' }).locator('[data-act="del"]').click({ force: true });
    await page.click('#tab-cal'); await page.click('#tab-todo'); await page.waitForTimeout(150);
    const undo = await page.evaluate(() => !document.getElementById('toast').hidden && !!document.getElementById('toast-act') && !document.getElementById('toast-act').hidden);
    if (undo) { await page.click('#toast-act'); await page.waitForTimeout(200); }
    check('지운 뒤 탭을 오가도 되돌리기가 듣는다', undo && (await texts(page)).includes('버튼으로 적는 일'), await texts(page));
    await reopen(page);
    check('다시 열어도 그대로다', (await texts(page)) === '버튼으로 적는 일 | 한 번만 적히는 일✓', await texts(page));
    await ctx.close();
  }

  /* ── 저장소가 막힌 브라우저 ── */
  {
    const errs = problems.length;
    const { ctx, page } = await open(server.url, {}, () => {
      const stop = () => { throw new DOMException('막힘', 'SecurityError'); };
      Storage.prototype.getItem = stop; Storage.prototype.setItem = stop; Storage.prototype.removeItem = stop;
    });
    await page.reload(); await boot(page);
    await page.waitForFunction(() => window.__jdm.env.standalone === true, null, { timeout: 15000 });
    await type(page, '저장소 없이 적는 일'); await page.waitForTimeout(SAVE_WAIT);
    check('저장소가 막힌 브라우저에서도 열리고 적힌다', problems.length === errs && (await texts(page)) === '저장소 없이 적는 일', await texts(page));
    check('저장되지 않는다는 것을 알린다', (await toast(page)) === '이 기기에 저장하지 못했어요', await toast(page));
    await ctx.close();
  }

  /* ── 몇 해 치가 쌓였을 때 ── */
  {
    const { ctx, page } = await open(server.url);
    const made = await page.evaluate(() => {
      const f = window.__jdm.fn, T = f.keyOf(new Date()), days = {}; let id = 0;
      for (let d = 1; d <= 1000; d++) { const items = []; for (let i = 0; i < 8; i++) { id++; items.push({ id: 'big' + id, text: '쌓인 할 일 ' + id + ' 조금 긴 글로 적어 둔다', state: i % 3 ? 'done' : 'todo', c: i, t: 1700000000000 + id }); } days[f.addDays(T, -d - 40)] = { items, del: {}, u: 1700000000000 + d }; }
      const text = JSON.stringify({ days, memo: { text: '메모 '.repeat(2000), u: 5 } });
      localStorage.setItem('jdm:data:v1:local', text); return { items: id, kb: Math.round(text.length / 1024) };
    });
    const t0 = Date.now(); await page.reload(); await boot(page); const bootMs = Date.now() - t0 - 300;
    const n = await page.evaluate(() => Object.keys(window.__jdm.store.days).length);
    check('1,000일 치(8,000개)를 읽고 연다', n === 1000 && bootMs < 4000, `${made.items}개, ${made.kb}KB, 여는 데 ${bootMs}ms`);
    await type(page, '쌓인 뒤에 적는 일');
    // 다른 창이 저장한 것을 합치는 데 걸리는 시간: 저장소의 글자를 바꾼 뒤 알림을 흉내 낸다
    const mergeMs = await page.evaluate(() => { const k = 'jdm:data:v1:local', raw = JSON.parse(localStorage.getItem(k)), f = window.__jdm.fn, T = f.keyOf(new Date());
      raw.days[T] = raw.days[T] || { items: [], del: {}, u: 0 }; raw.days[T].items.push({ id: 'other1', text: '다른 창에서 온 일', state: 'todo', c: Date.now(), t: Date.now() }); localStorage.setItem(k, JSON.stringify(raw));
      const t = performance.now(); window.dispatchEvent(new StorageEvent('storage', { key: k })); return Math.round(performance.now() - t); });
    check('쌓인 내용에 다른 창의 저장을 합치는 데 0.5초가 넘지 않는다', mergeMs < 500 && (await texts(page)).includes('다른 창에서 온 일'), `${mergeMs}ms`);
    await page.click('#tab-cal'); await page.waitForTimeout(200);
    const navMs = await page.evaluate(() => { const t = performance.now(); for (let i = 0; i < 12; i++) document.querySelector('[data-act="month-prev"], [data-act="prev-month"], #cal-prev')?.click(); return Math.round(performance.now() - t); });
    check('달력을 열두 달 넘겨도 느려지지 않는다', navMs < 1500, `${navMs}ms`);
    await reopen(page);
    check('다시 열어도 모두 남는다', (await page.evaluate(() => Object.keys(window.__jdm.store.days).length)) === 1001, String(await page.evaluate(() => Object.keys(window.__jdm.store.days).length)));
    await ctx.close();
  }

  /* ── 8. 접근성 ── */
  if (AXE && fs.existsSync(AXE)) {
    for (const theme of ['meadow', 'snow', 'xmas']) {
      const { ctx, page } = await open(server.url);
      await page.evaluate((t) => { const f = window.__jdm.fn, T = f.keyOf(new Date()); f.setTheme(t); const a = f.addItem(T, '말씀 읽기', 1); f.addItem(T, '장보기', 2); f.setDone(T, a.id, true); f.addItem(f.addDays(T, -1), '어제 못 한 일', 1); f.render(); }, theme);
      await page.addScriptTag({ path: AXE });
      const run = async (label) => {
        const v = await page.evaluate(async () => { const r = await window.axe.run(document, { resultTypes: ['violations'] }); return r.violations.map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length, first: x.nodes[0].target.join(' '), why: (x.nodes[0].any[0] || x.nodes[0].all[0] || x.nodes[0].none[0] || {}).message || '' })); });
        // 달력 칸은 보이는 글이 날짜 숫자 하나이고 이름은 '12월 1일 화요일'처럼 온전한 날짜다. axe는 이것을 '보이는 글이 이름에 없다'로 보지만
        // 숫자는 이름 안에 들어 있고, 화면 읽기 프로그램에는 온전한 날짜가 낫다. 이 규칙은 달력 칸에 한해 참고로만 적는다
        const known = (x) => x.id === 'label-content-name-mismatch' && /data-day/.test(x.first);
        const hard = v.filter((x) => (x.impact === 'serious' || x.impact === 'critical') && !known(x));
        check(`접근성(${theme}, ${label}): 심각한 어긋남이 없다`, hard.length === 0, hard.map((x) => `${x.id}×${x.n} ${x.first} ${x.why.slice(0, 90)}`).join(' ; '));
        const soft = v.filter((x) => !hard.includes(x));
        if (soft.length) console.log(`  참고(${theme}, ${label}): ` + soft.map((x) => `${x.id}(${x.impact})×${x.n} ${x.first}`).join(' ; '));
      };
      await run('할 일');
      await page.click('[data-act="carry"]'); await page.waitForTimeout(250); await run('지난 할 일 알림 장');
      await page.click('[data-act="remind-close"]'); await page.waitForTimeout(150);
      await page.click('#tab-cal'); await page.waitForTimeout(150); await run('달력');
      await page.click('#tab-memo'); await page.waitForTimeout(150); await run('메모지');
      await page.click('#set-btn'); await page.waitForTimeout(250); await run('설정 창');
      await ctx.close();
    }
  } else console.log('건너뜀  접근성: AXE 환경 변수에 axe.min.js의 경로를 주면 본다');

  await server.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
