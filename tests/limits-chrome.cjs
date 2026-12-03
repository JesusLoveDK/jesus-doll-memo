// 넘칠 때의 점검(크롬 엔진): 할 일이 화면보다 많을 때, 하루치가 가득 찼을 때, 이 기기에 저장하지 못할 때.
//   1. 화면: 40개(긴 글 포함)를 적어도 메모지 밖으로 넘치지 않고 목록만 안에서 굴러가는지. 고정 창 크기, 휴대폰, 낮은 창
//   2. 가득 찬 날: LIMITS.itemsPerDay개까지만 적히고, 더 적으려 하면 알림 띠가 뜨고 적던 글이 칸에 남는지
//   3. 다시 열기: 하루치가 그 수를 넘어 있어도(되돌리기, 기기 사이 합치기) 다시 열었을 때 잘려 나가지 않는지
//   4. 오늘로 옮기기: 오늘이 가득 찼으면 옮기지 않고, '모두 오늘로'는 남은 자리만큼만 옮기는지
//   5. 저장 실패: 브라우저 저장소가 가득 차면 할 일 탭에서도 알림 띠로 알리는지
//
// 쓰는 법: node tests/limits-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-limits'));
fs.mkdirSync(OUT, { recursive: true });

// js/config.js에서 값을 읽는다. 값을 바꿔도 점검을 고칠 필요가 없게 한다
const config = fs.readFileSync(path.resolve(__dirname, '..', 'js', 'config.js'), 'utf8');
const num = (name) => Number(config.match(new RegExp(name + ':\\s*(\\d+)'))[1]);
const PER_DAY = num('itemsPerDay'), STORED = num('itemsPerDayStored'), SAVE_WAIT = num('saveDelay') + 500;

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };
async function open(base, viewport, init) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-limits-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', viewport,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  if (init) await page.addInitScript(init);
  await page.goto(base);
  await boot(page);
  await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
  return { ctx, page };
}
// 제한을 거치지 않고 데이터에 바로 넣는다. off는 오늘에서 며칠 떨어진 날인지. 일곱 번째마다 200자짜리 긴 글
const seed = (page, n, off = 0, long = false, name = '할 일') => page.evaluate(([n, off, long, name]) => {
  const f = window.__jdm.fn, T = f.addDays(f.keyOf(new Date()), off); let c = Date.now() - 1000000 + off * 1000;
  for (let i = 1; i <= n; i++) f.addItem(T, long && i % 7 === 0 ? ('아주 긴 ' + name + ' ' + i + ' ').repeat(14).slice(0, 200) : name + ' ' + i, c++);
  f.render();
}, [n, off, long, name]);
const countOn = (page, off = 0) => page.evaluate((off) => { const f = window.__jdm.fn, d = window.__jdm.store.days[f.addDays(f.keyOf(new Date()), off)]; return d ? d.items.length : 0; }, off);
const toast = (page) => page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : document.getElementById('toast-text').textContent; });
const hideToast = (page) => page.evaluate(() => { document.getElementById('toast').hidden = true; });
const type = async (page, text) => { const inp = page.locator('#todo-input'); await inp.fill(text); await inp.press('Enter'); await page.waitForTimeout(250); };
const reopen = async (page) => { await page.waitForTimeout(SAVE_WAIT); await page.reload(); await boot(page); };

(async () => {
  const server = await serve(8139);

  // 1. 화면
  for (const [name, viewport] of [['고정 창 크기', { width: 384, height: 676 }], ['휴대폰', { width: 360, height: 640 }], ['낮은 창', { width: 900, height: 420 }]]) {
    const { ctx, page } = await open(server.url, viewport);
    await seed(page, 40, 0, true);
    const m = await page.evaluate(() => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
      const list = document.getElementById('todo-list'), pad = box(document.querySelector('.pad'));
      const inside = (e) => { const b = box(e); return b.top >= pad.top - 0.5 && b.bottom <= pad.bottom + 0.5 && b.left >= pad.left - 0.5 && b.right <= pad.right + 0.5; };
      return {
        doc: [document.scrollingElement.scrollWidth, document.scrollingElement.scrollHeight, innerWidth, innerHeight],
        list: [list.scrollHeight, list.clientHeight], rows: list.querySelectorAll('.row').length,
        wide: Math.max(...[...list.querySelectorAll('.row')].map((r) => r.scrollWidth)) - list.clientWidth,
        input: inside(document.getElementById('todo-input')), add: inside(document.querySelector('[data-act="add"]')),
      };
    });
    check(`${name}: 문서가 창 밖으로 넘치지 않는다`, m.doc[0] <= m.doc[2] && m.doc[1] <= m.doc[3], m.doc.join(' '));
    check(`${name}: 40줄이 모두 그려지고 목록만 안에서 굴러간다`, m.rows === 40 && m.list[0] > m.list[1] + 100, `${m.rows}줄, ${m.list.join(' / ')}`);
    check(`${name}: 200자짜리 글이 줄 폭을 넘지 않는다`, m.wide <= 0, String(m.wide));
    check(`${name}: 입력 칸과 추가 버튼이 메모지 안에 보인다`, m.input && m.add);
    await type(page, '방금 적은 일');
    const v = await page.evaluate(() => {
      const list = document.getElementById('todo-list'), row = [...list.querySelectorAll('.row')].find((r) => r.querySelector('.txt').textContent === '방금 적은 일');
      if (!row) return null;
      const a = row.getBoundingClientRect(), b = list.getBoundingClientRect();
      return { seen: a.top >= b.top - 1 && a.bottom <= b.bottom + 1, focus: document.activeElement.id };
    });
    check(`${name}: 적은 줄이 목록 안에 보이고 커서는 입력 칸에 남는다`, !!v && v.seen && v.focus === 'todo-input', JSON.stringify(v));
    await page.screenshot({ path: path.join(OUT, `40개-${name.replace(/ /g, '')}.png`) });
    await ctx.close();
  }

  // 1-2. 지난 할 일이 많을 때의 알림 장
  {
    const { ctx, page } = await open(server.url, { width: 384, height: 676 });
    await seed(page, 40, -1, true);
    await reopen(page); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const p = document.getElementById('remind'), list = document.getElementById('remind-list');
      const btn = [...p.querySelectorAll('[data-act="remind-all"], [data-act="remind-close"]')].map((b) => b.getBoundingClientRect()).filter((b) => b.height > 0);
      return { open: !p.hidden, list: [list.scrollHeight, list.clientHeight], rows: list.querySelectorAll('.remind-row').length, btnIn: btn.length >= 2 && btn.every((b) => b.top >= 0 && b.bottom <= innerHeight), doc: document.scrollingElement.scrollHeight <= innerHeight };
    });
    check('지난 할 일 40개: 알림 장이 뜨고 목록만 굴러간다', r.open && r.rows === 40 && r.list[0] > r.list[1] + 100 && r.doc, JSON.stringify(r));
    check('지난 할 일 40개: 아래의 버튼이 화면 안에 남는다', r.btnIn);
    await page.screenshot({ path: path.join(OUT, '지난할일-40개.png') });
    await ctx.close();
  }

  // 2. 가득 찬 날
  {
    const { ctx, page } = await open(server.url, { width: 384, height: 676 });
    await seed(page, PER_DAY - 1);
    await type(page, '마지막 한 자리');
    check(`${PER_DAY}번째까지는 적힌다`, (await countOn(page)) === PER_DAY && (await toast(page)) === '', `${await countOn(page)}개`);
    await type(page, '자리가 없는 일');
    const full = { n: await countOn(page), toast: await toast(page), draft: await page.inputValue('#todo-input'), focus: await page.evaluate(() => document.activeElement.id) };
    check('가득 찬 날에는 더 적히지 않는다', full.n === PER_DAY, `${full.n}개`);
    check('알림 띠로 알린다', full.toast === `하루에 ${PER_DAY}개까지 적을 수 있어요`, full.toast);
    check('적던 글은 입력 칸에 남고 커서도 남는다', full.draft === '자리가 없는 일' && full.focus === 'todo-input', JSON.stringify(full));
    await page.screenshot({ path: path.join(OUT, '가득-고정창크기.png') });
    for (const theme of ['snow', 'xmas']) { await page.evaluate((t) => window.__jdm.fn.setTheme(t), theme); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `가득-${theme}.png`) }); }
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    await hideToast(page);
    const render = await page.evaluate(() => { const t = performance.now(); window.__jdm.fn.render(); return Math.round(performance.now() - t); });
    check(`${PER_DAY}줄을 다시 그리는 데 걸리는 시간이 1초 안쪽이다`, render < 1000, `${render}ms`);
    // 한 줄을 지우면 자리가 난다
    await page.locator('#todo-list .row').first().locator('[data-act="del"]').click({ force: true });
    await page.waitForTimeout(200); await hideToast(page);
    await type(page, '자리가 없는 일');
    check('한 줄을 지우면 다시 적힌다', (await countOn(page)) === PER_DAY && (await toast(page)) === '' && (await page.inputValue('#todo-input')) === '');
    // 다른 날은 따로 센다
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.addDays(f.keyOf(new Date()), 1)); });
    await page.waitForTimeout(150);
    await type(page, '내일 할 일');
    check('다른 날에는 적을 수 있다', (await countOn(page, 1)) === 1 && (await toast(page)) === '');
    await reopen(page);
    check('다시 열어도 그대로다', (await countOn(page)) === PER_DAY && (await countOn(page, 1)) === 1, `${await countOn(page)}개, ${await countOn(page, 1)}개`);
    await ctx.close();
  }

  // 3. 다시 열기: 하루치가 적을 수 있는 수를 넘어 있어도 잃지 않는다
  {
    const { ctx, page } = await open(server.url, { width: 440, height: 752 });
    await seed(page, PER_DAY + 5);
    await reopen(page);
    const after = await page.evaluate(() => { const f = window.__jdm.fn, d = window.__jdm.store.days[f.keyOf(new Date())]; return { n: d.items.length, last: d.items[d.items.length - 1].text, rows: document.querySelectorAll('#todo-list .row').length }; });
    check(`${PER_DAY + 5}개가 든 날을 다시 열어도 모두 남는다`, after.n === PER_DAY + 5 && after.rows === PER_DAY + 5 && after.last === `할 일 ${PER_DAY + 5}`, JSON.stringify(after));
    // 지운 것을 되돌려 수를 넘겨도 남는다
    await page.locator('#todo-list .row').first().locator('[data-act="del"]').click({ force: true });
    await page.waitForTimeout(150);
    await page.click('#toast-act'); await page.waitForTimeout(150);
    await reopen(page);
    check('가득 찬 날에서 지웠다가 되돌린 줄도 남는다', (await countOn(page)) === PER_DAY + 5, `${await countOn(page)}개`);
    const cut = await page.evaluate((n) => window.__jdm.fn.cleanDay({ items: Array.from({ length: n }, (_, i) => ({ id: 'x' + i, text: '일 ' + i, c: i })), del: {}, u: 1 }).items.length, STORED + 200);
    check(`읽을 때 받아 주는 수는 ${STORED}개다`, cut === STORED, `${cut}개`);
    check('읽을 때 받아 주는 수가 적을 수 있는 수보다 넉넉하다', STORED >= PER_DAY * 2, `${STORED} / ${PER_DAY}`);
    await ctx.close();
  }

  // 4. 오늘로 옮기기
  {
    const { ctx, page } = await open(server.url, { width: 384, height: 676 });
    await seed(page, PER_DAY);                 // 오늘이 가득
    await seed(page, 2, -1, false, '어제 일');
    await page.click('[data-act="carry"]');  // 할 일 탭의 '지난 할 일 N개 살펴보기'
    await page.waitForTimeout(300);
    check('지난 할 일 알림 장이 열렸다', await page.evaluate(() => !document.getElementById('remind').hidden));
    await page.locator('#remind-list [data-act="remind-today"]').first().click();
    await page.waitForTimeout(200);
    check("오늘이 가득 차면 '오늘로'는 옮기지 않고 알린다", (await countOn(page)) === PER_DAY && (await countOn(page, -1)) === 2 && (await toast(page)) === `하루에 ${PER_DAY}개까지 적을 수 있어요`, `${await countOn(page)} ${await countOn(page, -1)} ${await toast(page)}`);
    await hideToast(page);
    await page.click('[data-act="remind-all"]'); await page.waitForTimeout(200);
    check("오늘이 가득 차면 '모두 오늘로'도 옮기지 않고 알린다", (await countOn(page)) === PER_DAY && (await countOn(page, -1)) === 2 && (await toast(page)) === `하루에 ${PER_DAY}개까지 적을 수 있어요`, `${await countOn(page)} ${await countOn(page, -1)} ${await toast(page)}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(server.url, { width: 384, height: 676 });
    await seed(page, PER_DAY - 2);             // 오늘에 두 자리
    await seed(page, 5, -1, false, '어제 일');
    await page.click('[data-act="carry"]');
    await page.waitForTimeout(300);
    await page.click('[data-act="remind-all"]'); await page.waitForTimeout(250);
    const part = { today: await countOn(page), left: await page.evaluate(() => { const f = window.__jdm.fn; return f.overdueItems(f.keyOf(new Date())).length; }), toast: await toast(page) };
    check("'모두 오늘로'는 남은 자리만큼만 옮긴다", part.today === PER_DAY && part.left === 3 && part.toast === '지난 할 일 2개를 오늘로 가져왔어요', JSON.stringify(part));
    await page.click('#toast-act'); await page.waitForTimeout(250);
    const back = { today: await countOn(page), left: await page.evaluate(() => { const f = window.__jdm.fn; return f.overdueItems(f.keyOf(new Date())).length; }) };
    check('되돌리면 옮기기 전으로 돌아간다', back.today === PER_DAY - 2 && back.left === 5, JSON.stringify(back));
    await ctx.close();
  }

  // 5. 저장 실패: window.__full을 켜면 할 일과 메모를 담는 키의 저장만 실패한다(가득 찬 저장소 흉내)
  {
    const { ctx, page } = await open(server.url, { width: 384, height: 676 }, () => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (window.__full && String(k).startsWith('jdm:data')) throw new DOMException('quota', 'QuotaExceededError'); return set.call(this, k, v); };
    });
    await page.waitForFunction(() => window.__jdm.env.standalone === true, null, { timeout: 15000 });
    await type(page, '저장되는 일'); await page.waitForTimeout(SAVE_WAIT);
    check('저장이 될 때는 알림 띠가 없다', (await toast(page)) === '');
    await page.evaluate(() => { window.__full = true; });
    await type(page, '저장되지 않는 일'); await page.waitForTimeout(SAVE_WAIT);
    check('저장하지 못하면 할 일 탭에서도 알림 띠로 알린다', (await toast(page)) === '이 기기에 저장하지 못했어요', await toast(page));
    await page.screenshot({ path: path.join(OUT, '저장실패.png') });
    await hideToast(page);
    await type(page, '또 적은 일'); await page.waitForTimeout(SAVE_WAIT);
    check('이어지는 실패마다 다시 띄우지는 않는다', (await toast(page)) === '');
    await page.click('#tab-memo');
    check('메모지 탭의 상태 줄에도 적혀 있다', (await page.textContent('#memo-state')) === '이 기기에 저장하지 못했어요', await page.textContent('#memo-state'));
    await page.evaluate(() => { window.__full = false; window.__jdm.fn.setTab('todo'); });
    await type(page, '다시 저장되는 일'); await page.waitForTimeout(SAVE_WAIT);
    await page.evaluate(() => { window.__full = true; });
    await type(page, '다시 막힌 일'); await page.waitForTimeout(SAVE_WAIT);
    check('한 번 저장된 뒤 다시 실패하면 또 알린다', (await toast(page)) === '이 기기에 저장하지 못했어요', await toast(page));
    await hideToast(page);
    // Claude 아티팩트판은 계정에도 저장하므로 띠를 띄우지 않는다
    await page.evaluate(() => { window.__full = false; });
    await type(page, '풀린 일'); await page.waitForTimeout(SAVE_WAIT);
    await page.evaluate(() => { window.__jdm.env.standalone = false; window.__full = true; });
    await type(page, '아티팩트판에서 막힌 일'); await page.waitForTimeout(SAVE_WAIT);
    check('Claude 아티팩트판에서는 띠를 띄우지 않는다', (await toast(page)) === '');
    await ctx.close();
  }

  await server.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
