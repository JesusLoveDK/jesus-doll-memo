// 촘촘한 배치 점검(크롬 엔진). 컴퓨터에서 고정해 띄운 작은 창과 낮게 줄인 창에서 할 일이 많이 보이는지 본다.
//   보통 창(컴퓨터 440×752)과 손가락 기기(휴대폰, 눕힌 휴대폰)는 예전 크기 그대로인지
//   낮은 창(컴퓨터 384×470): 그림 띠, 탭, 줄, 입력 칸이 줄고, 한 화면에 보이는 할 일이 예전(3줄)의 두 배를 넘는지
//   고정해 띄운 진짜 작은 창(Document Picture-in-Picture): 높이와 상관없이 촘촘한 배치인지, 눌러서 쓸 수 있는지
//   촘촘한 배치에서: 인형의 손이 종이 가장자리에 걸치는지, 십자가가 버튼에 가리지 않고 눌리는지(테마 세 가지, 폭 300·384·520),
//                    성탄의 별이 위로 잘리지 않는지, 고치는 동안 줄이 늘어나지 않는지, 가로로 넘치지 않는지
//   원래 창의 안내: 메모지가 작은 창에 떠 있는 동안 이 창을 어떻게 두면 되는지 적혀 있는지
//
// 쓰는 법: node tests/compact-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-compact'));
fs.mkdirSync(OUT, { recursive: true });
const TODOS = ['성과보고회 공연팀 섭외', '성과보고회 MC 섭외', '부모역할지원 예산 확인', '도시락 조사', '메모지 소개글 작성', '회의록 정리', '주보 확인', '기도 제목 나누기', '장보기', '안부 전화'];

const problems = [];
const near = (v, want) => Math.abs(v - want) <= 1.6;  // 줄의 높이: 가장 낮은 높이(--row-h)에 아래 점선의 굵기가 더해져 재진다
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };
const fill = (page, list) => page.evaluate((list) => { const j = window.__jdm; list.forEach((x, i) => j.fn.addItem(j.ui.day, x, 1700000000000 + i)); j.fn.setTab('todo'); j.fn.render(); }, list);
// 화면의 크기들. win을 주면 그 창(떠 있는 작은 창)의 문서를 잰다. 페이지 안에서 도는 함수라 바깥의 것을 쓰지 않는다
const measure = (win) => {
  const w = win || window, d = w.document, px = (n) => Math.round(n * 10) / 10, box = (q) => { const n = typeof q === 'string' ? d.querySelector(q) : q; return n ? n.getBoundingClientRect() : null; };
  const list = box('#todo-list'), rows = [...d.querySelectorAll('#todo-list .row')].map((r) => r.getBoundingClientRect());
  const hit = [...d.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0), hb = hit && hit.getBoundingClientRect();
  const top = hb && d.elementFromPoint(hb.left + hb.width / 2, hb.top + hb.height / 2);
  const hands = box('.hands'), paper = box('.paper'), star = [...d.querySelectorAll('.scene-xmas .hang .sticker')].map((n) => n.getBoundingClientRect()).find((r) => r.width > 0);
  return {
    inner: [w.innerWidth, w.innerHeight], pip: w.matchMedia('(display-mode: picture-in-picture)').matches,
    scene: px(box('.scene').height), tab: px(box('.tab').height), row: rows.length ? px(rows[0].height) : 0, input: px(box('#todo-input').height), doll: px(box('#doll-wrap').width),
    shown: rows.filter((r) => r.top >= list.top - 1 && r.bottom <= list.bottom + 1).length,
    crossFree: !!top && !!top.closest('.cross'), crossIn: !!hb && hb.top >= 0 && hb.bottom <= box('.scene').bottom,
    handsOnEdge: !!hands && hands.top < paper.top && hands.bottom > paper.top, starTop: star ? px(star.top) : null,
    overflowX: d.documentElement.scrollWidth > w.innerWidth,
  };
};

(async () => {
  const server = await serve(8147);
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true });
  const open = async (opts) => {
    const ctx = await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...opts });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
    await page.goto(server.url); await boot(page);
    return { ctx, page };
  };

  /* ── 예전 크기 그대로인 곳 ── */
  let roomy;
  {
    const { ctx, page } = await open({ viewport: { width: 440, height: 752 } });
    await fill(page, TODOS); roomy = await page.evaluate(measure);
    check('컴퓨터의 보통 창(440×752)은 예전 크기 그대로다', roomy.scene === 128 && roomy.tab === 36 && near(roomy.row, 44) && roomy.input === 40 && roomy.doll === 78, JSON.stringify(roomy));
    await ctx.close();
  }
  for (const [name, vp, want] of [['휴대폰(390×844)', { width: 390, height: 844 }, { scene: 128, tab: 40, row: 44 }], ['눕힌 휴대폰(667×375)', { width: 667, height: 375 }, { scene: 108, tab: 40, row: 44 }]]) {
    const { ctx, page } = await open({ viewport: vp, hasTouch: true, isMobile: true });
    await fill(page, TODOS); const m = await page.evaluate(measure);
    check(`${name}은 낮아도 촘촘해지지 않는다(손가락으로 누르는 크기 그대로)`, m.scene === want.scene && m.tab === want.tab && near(m.row, want.row) && m.doll === 78, JSON.stringify(m));
    await ctx.close();
  }

  /* ── 낮게 줄인 창(컴퓨터) ── */
  {
    const { ctx, page } = await open({ viewport: { width: 384, height: 470 } });
    await fill(page, TODOS); const m = await page.evaluate(measure);
    check('낮은 창(384×470): 그림 띠 86px, 탭 28px, 줄 32px, 입력 칸 32px, 인형 54px', m.scene === 86 && m.tab === 28 && near(m.row, 32) && m.input === 32 && m.doll === 54, JSON.stringify(m));
    check('낮은 창: 한 화면에 할 일이 일곱 줄 넘게 보인다(예전에는 세 줄)', m.shown >= 7, `${m.shown}줄`);
    check('낮은 창: 인형의 손이 종이 가장자리에 걸친다', m.handsOnEdge);
    check('낮은 창: 가로로 넘치지 않는다', !m.overflowX);
    const h0 = await page.evaluate(() => document.querySelector('#todo-list .row').getBoundingClientRect().height);
    await page.locator('#todo-list .row [data-act="edit"]').first().click(); await page.waitForTimeout(150);
    const h1 = await page.evaluate(() => document.querySelector('#todo-list .row').getBoundingClientRect().height);
    check('낮은 창: 고치는 동안 줄이 늘어나지 않는다', h0 === h1 && near(h0, 32), `${h0} → ${h1}`);
    await page.keyboard.press('Escape');
    await page.screenshot({ path: path.join(OUT, '낮은 창 384x470.png') });
    await page.setViewportSize({ width: 384, height: 600 }); await page.waitForTimeout(200);
    const tall = await page.evaluate(measure);
    check('같은 창을 560px보다 높이면 보통 배치로 돌아온다', near(tall.row, 44) && tall.tab === 36 && tall.doll === 78, JSON.stringify(tall));
    await ctx.close();
  }

  /* ── 촘촘한 배치에서 십자가와 별의 자리 ── */
  for (const [theme, name] of [['meadow', '풀밭'], ['snow', '눈 오는 날'], ['xmas', '성탄']]) {
    const seen = [];
    for (const width of [300, 384, 520]) {
      const { ctx, page } = await open({ viewport: { width, height: 430 } });
      await page.evaluate((t) => { document.documentElement.setAttribute('data-fill', ''); window.__jdm.fn.setTheme(t); }, theme); await page.waitForTimeout(250);
      const m = await page.evaluate(measure); seen.push({ width, free: m.crossFree, inside: m.crossIn, star: m.starTop, x: m.overflowX });
      if (width === 384) {
        const pt = await page.evaluate(() => { const b = [...document.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
        await page.mouse.click(pt[0], pt[1]); await page.waitForTimeout(250);
        seen.push({ verse: await page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : document.getElementById('toast-text').textContent; }) });
        await page.screenshot({ path: path.join(OUT, `촘촘한 배치 ${name}.png`) });
      }
      await ctx.close();
    }
    const sizes = seen.filter((s) => s.width);
    check(`${name}: 십자가가 버튼에 가리지 않고 그림 띠 안에 있다(폭 300·384·520)`, sizes.every((s) => s.free && s.inside && !s.x), JSON.stringify(sizes));
    check(`${name}: 십자가를 누르면 말씀이 뜬다`, /\(.+\)$/.test(seen.find((s) => 'verse' in s).verse), seen.find((s) => 'verse' in s).verse);
    if (theme === 'xmas') check('성탄: 별이 위로 잘리지 않는다(폭 300·384·520)', sizes.every((s) => s.star !== null && s.star >= 0), JSON.stringify(sizes.map((s) => s.star)));
  }

  /* ── 고정해 띄운 진짜 작은 창 ── */
  {
    // 이 엔진에서는 떠 있는 창이 원래 창과 같은 크기로 열린다. 그래서 원래 창을 작은 창의 크기(384×676)로 두고 연다
    const { ctx, page } = await open({ viewport: { width: 384, height: 676 } });
    await fill(page, TODOS);
    const before = await page.evaluate(measure);
    await page.click('#pin-btn'); await page.waitForTimeout(800);
    const m = await page.evaluate(`(${measure})(window.documentPictureInPicture.window)`);
    check('고정하기 전의 창(높이 676px)은 보통 배치다', near(before.row, 44) && before.doll === 78, JSON.stringify(before));
    check('떠 있는 작은 창은 같은 높이에서도 촘촘한 배치다', m.pip && m.inner[1] > 560 && m.scene === 86 && m.tab === 28 && near(m.row, 32) && m.doll === 54, JSON.stringify(m));
    check('떠 있는 작은 창: 인형의 손이 종이에 걸치고, 십자가가 가리지 않는다', m.handsOnEdge && m.crossFree && m.crossIn, JSON.stringify(m));
    const used = await page.evaluate(async () => {
      const d = window.documentPictureInPicture.window.document, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const inp = d.getElementById('todo-input'); inp.value = '작은 창에서 적는 일'; d.querySelector('[data-act="add"]').click(); await wait(250);
      const row = [...d.querySelectorAll('#todo-list .row')].find((r) => r.querySelector('.txt').textContent === '작은 창에서 적는 일');
      if (row) row.querySelector('.chk').click(); await wait(300);
      return { added: !!row, done: !!row && [...d.querySelectorAll('#todo-list .row.done .txt')].some((n) => n.textContent === '작은 창에서 적는 일') };
    });
    check(`떠 있는 작은 창에는 같은 높이의 보통 배치보다 할 일이 더 많이 보인다`, m.shown > before.shown, `${before.shown}줄 → ${m.shown}줄`);
    check('떠 있는 작은 창에서 적고 완료할 수 있다', used.added && used.done, JSON.stringify(used));
    const note = await page.evaluate(() => { const h = document.getElementById('pip-holder'); return { shown: !h.hidden, text: h.textContent.replace(/\s+/g, ' ').trim() }; });
    check('원래 창에는 이 창을 어떻게 두면 되는지 적혀 있다', note.shown && note.text.includes('최소화해 두어도 돼요') && note.text.includes('닫으면 작은 창도 함께 닫혀요'), note.text);
    await page.screenshot({ path: path.join(OUT, '원래 창의 안내.png') });
    await page.evaluate(() => window.documentPictureInPicture.window.close()); await page.waitForTimeout(500);
    const back = await page.evaluate(measure);
    check('작은 창을 닫으면 원래 창은 보통 배치로 돌아온다', near(back.row, 44) && back.doll === 78 && !back.pip, JSON.stringify(back));
    await ctx.close();
  }

  await browser.close(); await server.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
