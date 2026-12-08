// 인형 이야기 점검(크롬 엔진). 메모지에 담은 뜻이 찾는 사람에게만 조용히 보이는지 본다.
//   인형을 한 번 누르면 뛰고 잠시 뒤 '언제나 함께, 임마누엘'이 뜨는지, 다시 누르면 다른 한마디가 뜨는지
//   연달아 세 번 누르면 인형 이야기 카드가 열리는지, 설정 창의 '이야기 보기'로도 열리는지, 닫는 방법(닫기, Esc)과 포커스
//   어린 양과 십자가의 한마디, 부활절과 성탄절의 한마디, 모두 마쳤을 때와 빈 화면의 글귀
//   화면 글귀에 '수고'가 없는지, 메모지에 안내 글이 없는지, 인형이 눈을 깜빡이지 않는지, 글꼴이 한 가지인지
//   카드가 좁고 낮은 화면에 들어오는지, '키링 보러 가기'가 주소를 적었을 때만 보이는지, FEATURES.story를 껐을 때
//   이름이 드러나지 않는지(크레딧은 '1호 팬'까지만)
//
// 쓰는 법: node tests/story-chrome.cjs [결과 폴더]     접근성까지: AXE=<axe.min.js 경로>
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-story'));
fs.mkdirSync(OUT, { recursive: true });
const config = fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8');
const num = (name) => Number(config.match(new RegExp(name + ':\\s*(\\d+)'))[1]);
const GAP = num('dollTap'), TAPS = num('taps'), SINK = num('doneSink') + 1300;
const AXE = process.env.AXE || '';
const MOTTO = '언제나 함께, 임마누엘';

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };
const boot = async (page) => { await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot')); await page.waitForTimeout(300); };

async function open(base, opts = {}, { clock, edit } = {}) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-story-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 384, height: 676 }, ...opts,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  if (edit) await ctx.route('**/js/config.js', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: edit(await r.text()) }); });
  if (clock) await page.clock.install({ time: clock });
  await page.goto(base); await boot(page);
  await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
  return { ctx, page };
}
const toast = (page) => page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : document.getElementById('toast-text').textContent; });
const hideToast = (page) => page.evaluate(() => { document.getElementById('toast').hidden = true; });
const storyOpen = (page) => page.evaluate(() => !document.getElementById('story').hidden);
// 인형은 누르면 뛴다. 뛰는 동안에도 사람은 이어서 누르므로, 멈출 때까지 기다리는 locator.click 대신 같은 자리를 좌표로 누른다
const dollPoint = (page) => page.evaluate(() => { const b = document.getElementById('doll-wrap').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height * 0.6]; });
const tapDoll = async (page, times = 1) => { const [x, y] = await dollPoint(page); for (let i = 0; i < times; i++) { await page.mouse.click(x, y); if (i < times - 1) await page.waitForTimeout(110); } };
const crossPoint = (page) => page.evaluate(() => { const b = [...document.querySelectorAll('.cross-hit')].find((n) => n.getBoundingClientRect().width > 0).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });

(async () => {
  const server = await serve(8134);
  const text = fs.readFileSync(path.join(ROOT, 'js', 'text.js'), 'utf8');
  const refs = (block) => [...text.slice(text.indexOf(block)).split('\n  },\n')[0].matchAll(/ref: '([^']+)'/g)].map((m) => m[1]);
  const dollRefs = refs('  doll: {').filter((r) => !/누가복음 24|마태복음 1:23/.test(r)), lambRefs = refs('  lamb: {'), crossRefs = refs('  cross: {');

  /* ── 1. 인형을 누르면 ── */
  {
    const { ctx, page } = await open(server.url);
    check('처음에는 이야기 카드가 닫혀 있다', !(await storyOpen(page)));
    await tapDoll(page);
    const first = { bounce: await page.evaluate(() => document.getElementById('doll-wrap').classList.contains('bounce')), toast: await toast(page) };
    check('인형을 누르면 바로 뛰고, 한마디는 잠시 뒤에 건넨다', first.bounce && first.toast === '', JSON.stringify(first));
    await page.waitForTimeout(GAP + 250);
    check(`첫마디는 '${MOTTO}'`, (await toast(page)) === MOTTO, await toast(page));
    const seen = new Set();
    for (let i = 0; i < dollRefs.length; i++) { await tapDoll(page); await page.waitForTimeout(GAP + 200); seen.add(await toast(page)); }
    const ok = [...seen].every((t) => /에서\)$/.test(t) && dollRefs.some((r) => t.includes(`(${r}에서)`)));
    check(`다시 누를 때마다 다른 한마디가 나온다(${dollRefs.length}가지)`, seen.size === dollRefs.length && ok, [...seen].map((t) => t.slice(-18)).join(' | '));
    await tapDoll(page); await page.waitForTimeout(GAP + 200);
    check('한 바퀴 돌면 다시 첫마디', (await toast(page)) === MOTTO, await toast(page));
    await hideToast(page);
    // 휴대폰 브라우저는 누른 요소 위에 네모(안드로이드 크롬은 하늘색)를 칠한다. 버튼이 아닌 것(인형, 어린 양, 십자가, 할 일 글자)까지 꺼져 있어야 한다.
    // 그 네모 자체는 진짜 휴대폰에서만 그려지므로 여기서는 값만 본다
    await page.evaluate(() => { const j = window.__jdm; j.fn.addItem(j.ui.day, '네모 점검', Date.now()); j.fn.render(); }); await page.waitForTimeout(150);
    const hl = await page.evaluate(() => ['#doll-wrap', 'svg.doll', 'svg.lamb', '.cross', '.cross-hit', '.row .txt', '.row .chk', '#set-btn'].map((q) => { const n = [...document.querySelectorAll(q)].find((x) => x.getBoundingClientRect().width > 0); return n ? [q, getComputedStyle(n).webkitTapHighlightColor] : [q, '없음']; }));
    const clear = (c) => c === 'transparent' || /^rgba\(\s*0,\s*0,\s*0,\s*0\)$/.test(c);
    check('누른 곳에 브라우저의 네모가 칠해지지 않는다(인형, 어린 양, 십자가, 할 일 글자, 버튼)', hl.every(([, c]) => clear(c)), hl.filter(([, c]) => !clear(c)).map((x) => x.join(' ')).join(' ; '));
    const ring = await page.evaluate(() => { const d = document.getElementById('doll-wrap'), c = getComputedStyle(d); return { outline: c.outlineStyle, active: document.activeElement === d }; });
    check('인형을 누른 뒤에 포커스 테두리가 남지 않는다', ring.outline === 'none' && !ring.active, JSON.stringify(ring));
    await page.evaluate(() => { const j = window.__jdm; const it = j.store.days[j.ui.day].items.find((x) => x.text === '네모 점검'); if (it) j.fn.removeItem(j.ui.day, it.id); j.fn.render(); }); await page.waitForTimeout(150); await hideToast(page);

    /* ── 2. 세 번 누르면 이야기 카드 ── */
    await tapDoll(page, TAPS - 1); await page.waitForTimeout(GAP + 200);
    check(`${TAPS - 1}번까지는 카드가 열리지 않는다`, !(await storyOpen(page)));
    await hideToast(page);
    await tapDoll(page, TAPS); await page.waitForTimeout(250);
    const s = await page.evaluate(() => { const st = document.getElementById('story'); return { open: !st.hidden, toast: !document.getElementById('toast').hidden, focus: document.activeElement === st, inert: document.querySelector('[role="tablist"]').inert, title: document.getElementById('story-title').textContent, body: st.textContent.replace(/\s+/g, ' '), link: !document.getElementById('story-link').hidden, cols: getComputedStyle(st.querySelector('.story-foot')).gridTemplateColumns.split(' ').length }; });
    check(`연달아 ${TAPS}번 누르면 이야기 카드가 열린다`, s.open && !s.toast && s.focus && s.inert, JSON.stringify({ ...s, body: undefined }));
    check('카드의 제목과 뜻풀이', s.title === MOTTO && s.body.includes('하나님께서 우리와 함께 계신다') && s.body.includes('마태복음 1:23'));
    check("크레딧은 팔로우온과 '1호 팬'까지만 적는다", s.body.includes('팔로우온에서 만들었어요') && s.body.includes('그 마음에 반한 1호 팬'));
    check('한마디가 풀어 쓴 말임을 밝히고 번역본 이름은 적지 않는다', s.body.includes('풀어 쓴') && s.body.includes('장절을 찾아') && !/새번역|개역|대한성서공회/.test(s.body));
    check("주소를 적지 않았으면 '키링 보러 가기'가 없고 닫기 버튼이 한 줄을 쓴다", !s.link && s.cols === 1, JSON.stringify([s.link, s.cols]));
    await page.waitForTimeout(GAP + 200);
    check('카드가 열려 있는 동안에는 한마디가 뜨지 않는다', (await toast(page)) === '');
    for (const theme of ['meadow', 'snow', 'xmas']) { await page.evaluate((t) => window.__jdm.fn.setTheme(t), theme); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `이야기-${theme}.png`) }); }
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    if (AXE && fs.existsSync(AXE)) {
      await page.addScriptTag({ path: AXE });
      const v = await page.evaluate(async () => (await window.axe.run(document.getElementById('story'), { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} ${x.nodes[0].target.join(' ')}`));
      check('접근성: 카드에 심각한 어긋남이 없다', v.length === 0, v.join(' ; '));
    }
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    check('Esc로 닫으면 아래 화면을 다시 쓸 수 있다', !(await storyOpen(page)) && !(await page.evaluate(() => document.querySelector('[role="tablist"]').inert)));
    await tapDoll(page, TAPS); await page.waitForTimeout(200);
    await page.click('#story .story-foot [data-act="story-close"]'); await page.waitForTimeout(150);
    check('닫기 버튼으로 닫힌다', !(await storyOpen(page)));

    /* ── 3. 설정 창에서 열기 ── */
    await page.click('#set-btn'); await page.waitForTimeout(200);
    const sec = await page.evaluate(() => { const b = document.querySelector('#pop [data-act="story"]'); return b ? b.closest('section').textContent : ''; });
    check("설정 창에 '예수님 인형 이야기'가 있다", sec.includes('예수님 인형 이야기') && sec.includes(MOTTO), sec);
    await page.click('#pop [data-act="story"]'); await page.waitForTimeout(250);
    check('설정 창이 닫히고 카드가 열린다', (await storyOpen(page)) && await page.evaluate(() => document.getElementById('pop').hidden));
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    check('닫으면 설정 버튼으로 돌아온다', !(await storyOpen(page)) && (await page.evaluate(() => document.activeElement.id)) === 'set-btn', await page.evaluate(() => document.activeElement.id));

    /* ── 4. 어린 양과 십자가 ── */
    const lamb = new Set();
    for (let i = 0; i < lambRefs.length; i++) { await page.click('svg.lamb', { force: true }); await page.waitForTimeout(150); lamb.add(await toast(page)); }
    check(`어린 양을 누르면 선한 목자의 한마디가 나온다(${lambRefs.length}가지)`, lamb.size === lambRefs.length && [...lamb].every((t) => lambRefs.some((r) => t.endsWith(`(${r}에서)`))), [...lamb].map((t) => t.slice(-16)).join(' | '));
    const cross = new Set(); const pt = await crossPoint(page);
    for (let i = 0; i < crossRefs.length; i++) { await page.mouse.click(pt[0], pt[1]); await page.waitForTimeout(150); cross.add(await toast(page)); }
    const quoted = [...cross].filter((t) => /\([^()]*\d\)$/.test(t)).length, own = [...cross].filter((t) => /에서\)$/.test(t)).length;
    check(`십자가의 말씀이 ${crossRefs.length}가지 나온다(모두 풀어 쓴 말, 본문 그대로 옮긴 것은 없다)`, cross.size === crossRefs.length && quoted === 0 && own === crossRefs.length, `${cross.size} ${quoted} ${own}`);
    const verbatim = await page.evaluate(async () => { const { TEXT: T } = await import('./js/text.js'); return [...T.cross.verses, ...T.doll.lines, ...Object.values(T.doll.feast), ...T.lamb.lines].filter((v) => !v.own).map((v) => v.ref); });
    check('글귀 파일의 한마디는 모두 풀어 쓴 말로 표시되어 있다', verbatim.length === 0, verbatim.join(', '));
    await hideToast(page);

    /* ── 5. 글귀 ── */
    const words = await page.evaluate(() => ({ empty: document.getElementById('empty-title').textContent, sub: document.querySelector('.empty-sub').textContent, ph: document.getElementById('todo-input').placeholder, hint: document.querySelector('#remind .remind-hint').textContent }));
    check('빈 화면과 입력 칸의 글귀', words.empty === '오늘도 함께 걸어요' && words.ph === '할 일을 적어 보세요' && words.sub.includes('Enter'), JSON.stringify(words));
    check('지난 할 일 알림의 글귀', words.hint.startsWith('괜찮아요, 담대하게 오늘 다시 시작해요.'), words.hint);
    // '수고'는 윗사람이 아랫사람에게 하는 말이라 화면 글귀에 쓰지 않는다(설명하는 주석은 빼고 본다)
    const shown = fs.readFileSync(path.join(__dirname, '..', 'js', 'text.js'), 'utf8').replace(/\/\/.*$/gm, '') + fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    check("화면 글귀에 '수고'가 없다", !shown.includes('수고'));
    const quiet = await page.evaluate(() => ({ memo: document.getElementById('memo-text').placeholder, loops: document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity && a.effect.target && a.effect.target.closest('.doll-wrap')).length }));
    check('메모지에는 안내 글이 없다(빈 종이)', quiet.memo === '', JSON.stringify(quiet.memo));
    check('인형은 눈을 깜빡이지 않는다(저절로 되풀이되는 움직임이 없다)', quiet.loops === 0, String(quiet.loops));
    // 글꼴은 한 가지다: 제목, 탭, 버튼이 본문과 같은 글꼴을 쓰고, 글꼴 링크도 그 한 가지만 부른다
    const fonts = await page.evaluate(() => ['body', '#todo-title', '#tab-todo', '.add .btn', '#todo-input', '#set-btn', '#todo-today', '#cal-title'].map((q) => getComputedStyle(document.querySelector(q)).fontFamily));
    check('제목·탭·버튼·입력 칸의 글꼴이 본문과 같다', new Set(fonts).size === 1 && /Gowun Dodum/.test(fonts[0]), [...new Set(fonts)].join(' / '));
    const fontLink = (fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/fonts\.googleapis\.com\/css2\?([^"]+)"/) || [])[1] || '';
    check('글꼴 링크는 그 한 가지 글꼴만 부른다', (fontLink.match(/family=/g) || []).length === 1 && fontLink.includes('family=Gowun+Dodum'), fontLink);
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.addDays(f.keyOf(new Date()), 1)); }); await page.waitForTimeout(100);
    check('다른 날의 빈 화면', (await page.textContent('#empty-title')) === '이 날의 할 일을 적어 보세요', await page.textContent('#empty-title'));
    await page.evaluate(() => { const f = window.__jdm.fn; f.gotoDay(f.keyOf(new Date())); });
    await page.locator('#todo-input').fill('말씀 읽기'); await page.locator('#todo-input').press('Enter'); await page.waitForTimeout(150);
    await page.locator('#todo-list .row .chk').click(); await page.waitForTimeout(200);
    check('모두 마치면 인형이 뛰고 한마디를 건넨다', (await toast(page)) === '할 일을 모두 마쳤어요' && await page.evaluate(() => document.getElementById('app').classList.contains('cheering')), await toast(page));
    await page.waitForTimeout(SINK); await hideToast(page);

    /* ── 6. 지난 할 일 알림 위에 열렸다 닫힐 때 ── */
    await page.evaluate(() => { const f = window.__jdm.fn, T = f.keyOf(new Date()); f.addItem(f.addDays(T, -1), '어제 못 한 일', 1); f.render(); });
    await page.click('[data-act="carry"]'); await page.waitForTimeout(200);
    await tapDoll(page, TAPS); await page.waitForTimeout(250);
    const over = await page.evaluate(() => { const st = document.getElementById('story').getBoundingClientRect(); const e = document.elementFromPoint(st.left + st.width / 2, st.top + st.height / 2); return { open: !document.getElementById('story').hidden, onTop: !!e && !!e.closest('#story') }; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    const back = await page.evaluate(() => ({ story: !document.getElementById('story').hidden, remind: !document.getElementById('remind').hidden, inert: document.querySelector('[role="tablist"]').inert }));
    check('알림 장 위에 카드가 뜨고, 닫으면 알림 장이 그대로 남는다', over.open && over.onTop && !back.story && back.remind && back.inert, JSON.stringify([over, back]));
    await ctx.close();
  }

  /* ── 7. 좁고 낮은 화면 ── */
  for (const [name, viewport] of [['320×568', { width: 320, height: 568 }], ['568×320', { width: 568, height: 320 }], ['아이패드 820×1180', { width: 820, height: 1180 }]]) {
    const { ctx, page } = await open(server.url, { viewport, hasTouch: true, isMobile: viewport.width < 700 });
    const tap = async () => { const [x, y] = await dollPoint(page); for (let i = 0; i < TAPS; i++) { await page.touchscreen.tap(x, y); await page.waitForTimeout(110); } };
    await tap(); await page.waitForTimeout(250);
    const r = await page.evaluate(() => { const st = document.getElementById('story'), b = st.getBoundingClientRect(), body = st.querySelector('.story-body'), close = st.querySelector('.story-foot [data-act="story-close"]').getBoundingClientRect(), x = st.querySelector('.head [data-act="story-close"]').getBoundingClientRect();
      const d = document.scrollingElement; body.scrollTop = body.scrollHeight;
      const last = st.querySelector('.story-note').getBoundingClientRect(), bb = body.getBoundingClientRect();
      return { open: !st.hidden, in: b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5, close: close.bottom <= innerHeight + 0.5 && close.top >= 0 && x.top >= 0, doc: d.scrollWidth <= innerWidth && d.scrollHeight <= innerHeight, lastSeen: last.bottom <= bb.bottom + 1, wide: body.scrollWidth <= body.clientWidth + 1 }; });
    check(`${name}: 손가락으로 세 번 눌러 카드가 열리고, 화면 안에서 끝까지 읽고 닫을 수 있다`, r.open && r.in && r.close && r.doc && r.lastSeen && r.wide, JSON.stringify(r));
    await page.evaluate(() => { document.querySelector('#story .story-body').scrollTop = 0; });
    await page.screenshot({ path: path.join(OUT, `이야기-${name.replace(/[^가-힣0-9×]+/g, '-')}.png`) });
    await ctx.close();
  }

  /* ── 8. 부활절과 성탄절 ── */
  {
    const probe = await open(server.url);
    const easter = await probe.page.evaluate(() => { const d = window.__jdm.fn.easter(2027); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); });
    await probe.ctx.close();
    for (const [name, day, lead] of [['부활절', easter, '예수님께서 다시 살아나셨어요!'], ['성탄절', '2026-12-25', '임마누엘! 하나님께서 우리와 함께 계시려고 오셨어요.']]) {
      const { ctx, page } = await open(server.url, {}, { clock: new Date(day + 'T09:00:00+09:00') });
      await tapDoll(page); await page.waitForTimeout(GAP + 250);
      const a = await toast(page);
      await tapDoll(page); await page.waitForTimeout(GAP + 250);
      check(`${name}(${day})에는 그날의 한마디가 먼저, 그다음에 첫마디가 나온다`, a.startsWith(lead) && /에서\)$/.test(a) && (await toast(page)) === MOTTO, `${a} / ${await toast(page)}`);
      await page.screenshot({ path: path.join(OUT, `한마디-${name}.png`) });
      await ctx.close();
    }
  }

  /* ── 9. 주소를 적었을 때, 기능을 껐을 때 ── */
  {
    const { ctx, page } = await open(server.url, {}, { edit: (t) => t.replace("link: ''", "link: 'https://example.com/keyring'") });
    await tapDoll(page, TAPS); await page.waitForTimeout(250);
    const l = await page.evaluate(() => { const a = document.getElementById('story-link'); return { shown: !a.hidden, href: a.href, target: a.target, rel: a.rel, cols: getComputedStyle(a.parentNode).gridTemplateColumns.split(' ').length, text: a.textContent }; });
    check("주소를 적으면 '키링 보러 가기'가 새 창으로 여는 링크로 보인다", l.shown && l.href === 'https://example.com/keyring' && l.target === '_blank' && /noopener/.test(l.rel) && l.cols === 2 && l.text === '키링 보러 가기', JSON.stringify(l));
    await page.screenshot({ path: path.join(OUT, '이야기-링크.png') });
    await ctx.close();
  }
  {
    const { ctx, page } = await open(server.url, {}, { edit: (t) => t.replace('story: true,', 'story: false,') });
    await tapDoll(page, TAPS); await page.waitForTimeout(GAP + 250);
    await page.click('svg.lamb', { force: true }); await page.waitForTimeout(150);
    const off = { story: await storyOpen(page), toast: await toast(page), bounce: await page.evaluate(() => document.getElementById('doll-wrap').classList.contains('bounce')) };
    await page.click('#set-btn'); await page.waitForTimeout(200);
    check('FEATURES.story를 끄면 인형은 뛰기만 하고 설정 창에서도 사라진다', !off.story && off.toast === '' && off.bounce && !(await page.evaluate(() => !!document.querySelector('#pop [data-act="story"]'))), JSON.stringify(off));
    await ctx.close();
  }

  /* ── 10. 파일 ── */
  const all = ['index.html', 'README.md', 'sw.js', 'manifest.webmanifest', 'manifest.mac.webmanifest', ...fs.readdirSync(path.join(ROOT, 'js')).map((f) => 'js/' + f), ...fs.readdirSync(path.join(ROOT, 'css')).map((f) => 'css/' + f)];
  const named = all.filter((f) => /유진|동희|Yujin|Donghee|Dong-hee/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  check('앱의 파일 어디에도 사람 이름이 없다', named.length === 0, named.join(', '));
  check('서비스 워커가 story.js를 받아 둔다', fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').includes("'./js/story.js'"));
  check('설치 설명에 부제가 들어 있다', ['manifest.webmanifest', 'manifest.mac.webmanifest'].every((m) => JSON.parse(fs.readFileSync(path.join(ROOT, m), 'utf8')).description.startsWith(MOTTO)));

  await server.close();
  console.log(problems.length ? `\n어긋난 항목 ${problems.length}개\n- ` + problems.join('\n- ') : '\n모두 통과');
  console.log('찍은 화면: ' + OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
