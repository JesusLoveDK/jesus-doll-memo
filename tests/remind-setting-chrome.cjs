// 설정 창의 '지난 할 일' 점검(크롬 엔진): 스스로 보여 주기 켜 두기·꺼 두기와 '지난 할 일 보기' 버튼.
// 지난 할 일은 앱의 __jdm.fn으로 어제 날짜에 넣고, '다음 날 처음 연 것'은 알림을 본 날(remindedOn)을 지우고 새로 고쳐 흉내 낸다.
// 설정 창의 모습을 테마 세 가지와 휴대폰·낮은 창에서 찍어 결과 폴더에 둔다. 눈으로 본다.
//
// 쓰는 법: node tests/remind-setting-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-remind'));
fs.mkdirSync(OUT, { recursive: true });
const UI_KEY = 'jdm:ui:v1';

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

async function open(base, opts = {}) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-remind-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', viewport: { width: 440, height: 752 }, ...opts,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  await page.goto(base);
  await boot(page);
  return { ctx, page };
}
async function boot(page) {
  await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot'));
  await page.waitForTimeout(300);
}
// 다음 날 처음 여는 것처럼: 알림을 본 날을 지우고(필요하면 설정 전체를 바꾸고) 새로 고친다
async function nextOpen(page, prefsJson) {
  await page.evaluate(([k, json]) => {
    const p = json ? JSON.parse(json) : JSON.parse(localStorage.getItem(k) || '{}');
    p.remindedOn = ''; localStorage.setItem(k, JSON.stringify(p));
  }, [UI_KEY, prefsJson || '']);
  await page.reload(); await boot(page);
}
const addOverdue = (page, text) => page.evaluate((t) => { const f = window.__jdm.fn; f.addItem(f.addDays(f.keyOf(new Date()), -1), t); f.render(); }, text);
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), UI_KEY);
const remindOpen = (page) => page.evaluate(() => !document.getElementById('remind').hidden);
const popOpen = (page) => page.evaluate(() => !document.getElementById('pop').hidden);
const checked = (page) => page.evaluate(() => [...document.querySelectorAll('[data-act="remind-auto"]')].map((b) => `${b.textContent}:${b.getAttribute('aria-checked')}`).join(' '));
async function settings(page) { if (!(await popOpen(page))) await page.click('#set-btn'); await page.waitForTimeout(150); }

(async () => {
  const server = await serve(8129);
  {
    const { ctx, page } = await open(server.url);

    // 1. 처음은 켜 두기: 지난 할 일이 있으면 다음 날 처음 열 때 스스로 뜬다
    await addOverdue(page, '어제 못 한 일');
    await nextOpen(page);
    check('처음은 스스로 뜬다', await remindOpen(page));
    await page.click('#remind .remind-foot [data-act="remind-close"]'); await page.waitForTimeout(150);

    // 2. 설정 창: 테마 다음에 '지난 할 일', 켜 두기가 골라져 있다
    await page.evaluate(() => window.__jdm.fn.setTheme('meadow'));
    await settings(page);
    const heads = await page.$$eval('#pop h3', (hs) => hs.map((x) => x.textContent));
    check('설정 창에 지난 할 일', heads[1] === '지난 할 일', heads.join(','));
    check('켜 두기가 골라져 있다', (await checked(page)) === '켜 두기:true 꺼 두기:false', await checked(page));
    check('보기 버튼', (await page.textContent('[data-act="remind-open"]')) === '지난 할 일 보기');
    const fit = await page.evaluate(() => { const p = document.getElementById('pop'); return p.scrollWidth <= p.clientWidth; });
    check('설정 창이 옆으로 넘치지 않는다', fit);
    await page.screenshot({ path: `${OUT}/settings-meadow.png` });

    // 3. 꺼 두기: 저장되고, 누른 버튼에 포커스가 남는다. 다음 날 열어도 뜨지 않고 할 일 탭 버튼은 남는다
    await page.click('[data-act="remind-auto"][data-on="0"]'); await page.waitForTimeout(100);
    check('꺼 두기를 고르면 표시가 바뀐다', (await checked(page)) === '켜 두기:false 꺼 두기:true', await checked(page));
    check('꺼 두기가 저장된다', (await stored(page)).autoRemind === false, JSON.stringify(await stored(page)));
    check('누른 버튼에 포커스', await page.evaluate(() => document.activeElement && document.activeElement.dataset.on === '0'));
    check('설정 창은 열린 채', await popOpen(page));
    await nextOpen(page);
    check('꺼 두면 스스로 뜨지 않는다', !(await remindOpen(page)));
    const carry = await page.evaluate(() => { const b = document.getElementById('carry-btn'); return b.hidden ? '' : b.textContent; });
    check('할 일 탭의 살펴보기 버튼은 남는다', carry === '지난 할 일 1개 살펴보기', carry);
    await settings(page);
    check('새로 고친 뒤에도 꺼 두기', (await checked(page)) === '켜 두기:false 꺼 두기:true');

    // 4. 지난 할 일 보기: 설정 창이 닫히고 알림 장이 열린다. 달력을 보고 있었으면 할 일 탭으로 간다
    await page.click('[data-act="remind-open"]'); await page.waitForTimeout(200);
    check('보기를 누르면 설정 창이 닫힌다', !(await popOpen(page)));
    check('보기를 누르면 알림 장이 열린다', await remindOpen(page));
    check('알림 장에 포커스', await page.evaluate(() => document.activeElement && document.activeElement.id === 'remind'));
    await page.click('#remind .remind-foot [data-act="remind-close"]'); await page.waitForTimeout(150);
    await page.click('#tab-cal'); await page.waitForTimeout(150);
    await settings(page); await page.click('[data-act="remind-open"]'); await page.waitForTimeout(200);
    const tab = await page.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]').id);
    check('달력에서 눌러도 할 일 탭으로 가서 연다', tab === 'tab-todo' && await remindOpen(page), tab);
    await page.screenshot({ path: `${OUT}/remind-from-settings.png` });

    // 5. 남은 것이 없으면 알림 띠로 알리고 아무것도 열지 않는다
    await page.click('#remind-list [data-act="remind-done"]'); await page.waitForTimeout(250);
    check('다 고르면 알림 장이 닫힌다', !(await remindOpen(page)));
    await page.click('#tab-memo'); await page.waitForTimeout(150);
    await settings(page); await page.click('[data-act="remind-open"]'); await page.waitForTimeout(200);
    const toast = await page.evaluate(() => (document.getElementById('toast').hidden ? '' : document.getElementById('toast-text').textContent));
    check('없으면 알림 띠', toast === '지난 할 일이 없어요', toast);
    check('없으면 알림 장을 열지 않는다', !(await remindOpen(page)));
    const tab2 = await page.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]').id);
    check('없으면 보던 탭에 머문다', tab2 === 'tab-memo', tab2);

    // 6. 다시 켜 두기: 다음 날 열면 뜬다
    await settings(page); await page.click('[data-act="remind-auto"][data-on="1"]'); await page.waitForTimeout(100);
    check('켜 두기가 저장된다', (await stored(page)).autoRemind === true);
    await addOverdue(page, '어제 남긴 다른 일');
    await nextOpen(page);
    check('다시 켜면 스스로 뜬다', await remindOpen(page));

    // 7. 이 항목이 없는 예전 판의 설정(2026-12-02.5까지): 켜 두기로 읽는다
    await nextOpen(page, JSON.stringify({ theme: 'snow', tab: 'todo', pin: false, remindedOn: '' }));
    check('예전 설정이면 스스로 뜬다', await remindOpen(page));
    await page.click('#remind .remind-foot [data-act="remind-close"]'); await page.waitForTimeout(150);
    await settings(page);
    check('예전 설정이면 켜 두기로 보인다', (await checked(page)) === '켜 두기:true 꺼 두기:false');
    await page.screenshot({ path: `${OUT}/settings-snow.png` });
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__jdm.fn.setTheme('xmas')); await page.waitForTimeout(150);
    await settings(page); await page.screenshot({ path: `${OUT}/settings-xmas.png` });
    await ctx.close();
  }

  // 8. 휴대폰(390×844)과 낮은 창(340×470)에서 설정 창의 모습
  for (const [name, viewport, extra] of [['phone', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['low', { width: 340, height: 470 }, {}]]) {
    const { ctx, page } = await open(server.url, { viewport, ...extra });
    await settings(page);
    const r = await page.evaluate(() => { const p = document.getElementById('pop'), b = p.querySelector('[data-act="remind-open"]'); return { over: p.scrollWidth > p.clientWidth, w: Math.round(b.getBoundingClientRect().width), pw: p.clientWidth }; });
    check(`${name}: 설정 창이 옆으로 넘치지 않는다`, !r.over, JSON.stringify(r));
    await page.screenshot({ path: `${OUT}/settings-${name}.png` });
    await ctx.close();
  }
  await server.close();

  // 9. 알림 기능을 꺼 둔 저장소(FEATURES.reminder: false): 설정 창에 '지난 할 일'이 없다
  {
    const off = await serve(8130, undefined, { 'js/config.js': (src) => src.replace('reminder: true,', 'reminder: false,') });
    const { ctx, page } = await open(off.url);
    await settings(page);
    check('기능을 끄면 설정 창에 없다', (await page.$('[data-act="remind-auto"]')) === null && (await page.$('[data-act="remind-open"]')) === null);
    await ctx.close(); await off.close();
  }

  console.log(problems.length ? `\n어긋남 ${problems.length}개\n${problems.join('\n')}` : '\n모두 통과');
  console.log('스크린샷:', OUT);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
