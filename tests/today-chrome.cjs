// '오늘' 버튼 점검(크롬 엔진). 버튼의 색이 '지금 오늘을 보고 있다'는 표시로만 쓰이는지 본다.
//   할 일 탭: 오늘을 볼 때만 버튼에 표시(aria-current)와 강조색이 있고, 다른 날에서는 화살표와 같은 모양인지.
//             누르면 오늘로 돌아오며 다시 색이 드는지. 두 모양의 폭이 같아 날짜 제목이 밀리지 않는지
//   달력 탭: 오늘을 골랐고 오늘이 든 달을 펼쳤을 때만 색이 드는지. 다른 달을 펼치거나 다른 날을 고르면 빠지는지
//   테마 세 가지에서 채운 색이 그 테마의 강조색인지, 색이 없을 때 글자가 흐리지 않은지(꺼진 버튼으로 보이지 않게)
//   켜 둔 채 자정이 지나 오늘이 바뀌어도 표시가 새 오늘을 따라가는지
//
// 쓰는 법: node tests/today-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-today'));
fs.mkdirSync(OUT, { recursive: true });
const DAY_CHECK = 60 * 1000;  // js/config.js의 TIMING.dayCheck. 오늘이 바뀌었는지 살피는 간격

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };
// 두 '오늘' 버튼의 지금 모습. token은 그 테마의 색 값을 같은 표기로 바꿔 견주려고 함께 읽는다
const look = (page) => page.evaluate(() => {
  const token = (name) => { const p = document.createElement('i'); p.style.color = `var(${name})`; document.getElementById('desk').append(p); const v = getComputedStyle(p).color; p.remove(); return v; };
  const one = (id) => { const b = document.getElementById(id), c = getComputedStyle(b); return { on: b.getAttribute('aria-current') === 'true', bg: c.backgroundColor, color: c.color, width: Math.round(b.getBoundingClientRect().width * 10) / 10 }; };
  const j = window.__jdm;
  return { todo: one('todo-today'), cal: one('cal-today'), accent: token('--accent'), paper: token('--paper'), ink: token('--ink'), onAccent: token('--on-accent'), day: j.ui.day, today: j.ui.today, month: j.ui.month, title: document.getElementById('todo-title').textContent };
});
const filled = (b, s) => b.on && b.bg === s.accent && b.color === s.onAccent;   // 색을 채운 모습
const plain = (b, s) => !b.on && b.bg === s.paper && b.color === s.ink;         // 화살표와 같은 모습

(async () => {
  const server = await serve(8146);
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true });

  /* ── 할 일 탭 ── */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
    await page.goto(server.url); await boot(page);
    await page.evaluate(() => window.__jdm.fn.setTab('todo'));
    let s = await look(page);
    check('처음 열면 오늘이고, 할 일 탭의 오늘 버튼에 색이 있다', s.day === s.today && filled(s.todo, s), JSON.stringify(s.todo));
    const w = s.todo.width, title = s.title;
    await page.locator('#panel-todo [data-act="day-next"]').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('다음 날로 가면 색이 빠지고 화살표와 같은 모양이 된다', s.day !== s.today && plain(s.todo, s), JSON.stringify(s.todo));
    check('색이 빠져도 버튼의 폭은 같다(날짜 제목이 밀리지 않는다)', s.todo.width === w, `${w} → ${s.todo.width}`);
    await page.screenshot({ path: path.join(OUT, '다른 날.png') });
    await page.locator('#todo-today').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('오늘 버튼을 누르면 오늘로 돌아오고 다시 색이 든다', s.day === s.today && s.title === title && filled(s.todo, s), JSON.stringify(s.todo));
    await page.locator('#todo-today').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('오늘에서 한 번 더 눌러도 그대로다', s.day === s.today && s.title === title && filled(s.todo, s), JSON.stringify(s.todo));
    await page.locator('#panel-todo [data-act="day-prev"]').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('이전 날로 가도 색이 빠진다', s.day !== s.today && plain(s.todo, s), JSON.stringify(s.todo));
    await page.screenshot({ path: path.join(OUT, '오늘.png') });

    /* ── 테마 세 가지 ── */
    for (const [theme, name] of [['meadow', '풀밭'], ['snow', '눈 오는 날'], ['xmas', '성탄']]) {
      await page.evaluate((t) => { const f = window.__jdm.fn; f.setTheme(t); f.gotoDay(f.keyOf(new Date())); }, theme); await page.waitForTimeout(200);
      const on = await look(page);
      await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.addDays(f.keyOf(new Date()), 3)); }); await page.waitForTimeout(150);
      const off = await look(page);
      check(`${name} 테마: 오늘은 그 테마의 강조색, 다른 날은 종이색 바탕에 또렷한 글자`, filled(on.todo, on) && plain(off.todo, off), JSON.stringify([on.todo, off.todo, on.accent]));
    }

    /* ── 달력 탭 ── */
    await page.evaluate(() => { const f = window.__jdm.fn; f.setTheme('meadow'); f.gotoDay(f.keyOf(new Date())); f.setTab('cal'); }); await page.waitForTimeout(200);
    s = await look(page);
    check('달력: 오늘을 골랐고 오늘이 든 달이면 색이 있다', s.month === s.today.slice(0, 7) && filled(s.cal, s), JSON.stringify(s.cal));
    await page.locator('#panel-cal [data-act="month-next"]').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('달력: 다른 달을 펼치면 고른 날이 오늘이어도 색이 빠진다', s.day === s.today && s.month !== s.today.slice(0, 7) && plain(s.cal, s), JSON.stringify(s.cal));
    await page.screenshot({ path: path.join(OUT, '달력 다른 달.png') });
    await page.locator('#cal-today').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('달력: 오늘 버튼을 누르면 오늘이 든 달로 돌아오고 색이 든다', s.month === s.today.slice(0, 7) && filled(s.cal, s), JSON.stringify(s.cal));
    await page.locator('#cal-grid button.cell:not(.today)').first().tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('달력: 같은 달의 다른 날을 고르면 색이 빠진다', s.day !== s.today && plain(s.cal, s), JSON.stringify(s.cal));
    await page.locator('#cal-today').tap(); await page.waitForTimeout(150);
    s = await look(page);
    check('달력: 다시 누르면 오늘을 고르고 색이 든다', s.day === s.today && filled(s.cal, s), JSON.stringify(s.cal));
    await ctx.close();
  }

  /* ── 자정 ── */
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push('스크립트 오류(자정): ' + e.message));
    await page.clock.install({ time: new Date('2026-12-31T23:58:30+09:00') });
    await page.goto(server.url); await boot(page);
    const before = await look(page);
    await page.clock.fastForward(2 * 60 * 1000 + DAY_CHECK); await page.waitForTimeout(400);
    const after = await look(page);
    check('자정이 지나 오늘이 바뀌어도 버튼의 색이 새 오늘을 따라간다', before.today === '2026-12-31' && after.today === '2027-01-01' && after.day === after.today && filled(before.todo, before) && filled(after.todo, after), JSON.stringify([before.todo, after.todo, after.day]));
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay('2026-12-31'); }); await page.waitForTimeout(150);
    const back = await look(page);
    check('어제가 된 날을 열면 색이 없다', plain(back.todo, back), JSON.stringify(back.todo));
    await ctx.close();
  }

  await browser.close(); await server.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
