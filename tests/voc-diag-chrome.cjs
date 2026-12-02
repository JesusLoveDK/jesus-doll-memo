// 의견 보내기(VoC)와 진단 정보 창 점검(크롬 엔진).
// 실제 구글 폼으로는 보내지 않는다. js/config.js의 VOC를 가짜 폼 주소로 바꿔 내어 주고, 그 주소로 가는 요청을 가로채 내용을 본다.
//
// 쓰는 법: node tests/voc-diag-chrome.cjs [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jdm-voc'));
fs.mkdirSync(OUT, { recursive: true });
const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdTESTtestTESTtestTESTtestTESTtestTESTtest/viewform';
const FIELDS = { kind: 'entry.111', text: 'entry.222', contact: 'entry.333', info: 'entry.444' };
const fake = (src) => src
  .replace(/form: '[^']*',/, `form: '${FORM}',`)
  .replace(/kind: '[^']*',/, `kind: '${FIELDS.kind}',`).replace(/text: '[^']*',/, `text: '${FIELDS.text}',`)
  .replace(/contact: '[^']*',/, `contact: '${FIELDS.contact}',`).replace(/info: '[^']*',/, `info: '${FIELDS.info}',`);
const emptyForm = (src) => src.replace(/form: '[^']*',/, "form: '',");  // 폼을 정하지 않은 저장소처럼

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name + ' ' + detail); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

async function open(base, opts = {}) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jdm-voc-')), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, locale: 'ko-KR', viewport: { width: 440, height: 752 }, ...opts,
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', (e) => problems.push('스크립트 오류: ' + e.message));
  await page.goto(base);
  await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot'));
  await page.waitForTimeout(300);
  return { ctx, page };
}

(async () => {
  // 0. 저장소의 js/config.js에 적힌 폼 주소와 칸 번호가 앱이 받는 모양인지(앱의 vocReady와 같은 규칙)
  {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8');
    const block = (src.match(/export const VOC = Object\.freeze\(\{[\s\S]*?\n\}\);/) || [''])[0];
    const val = (k) => ((block.match(new RegExp(`\\b${k}: '([^']*)'`)) || [])[1] || '');
    const form = val('form');
    const ids = ['kind', 'text', 'contact', 'info'].map(val);
    if (form) {
      check('저장소의 폼 주소 모양', /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/.test(form), form);
      check('저장소의 칸 번호 모양', ids.every((x) => /^entry\.\d+$/.test(x)) && new Set(ids).size === 4, ids.join(','));
    } else console.log('참고  저장소에 폼이 아직 없다(설정 창에 의견 칸이 보이지 않는다)');
  }

  // 1. 폼을 비워 내어 줌: 의견 칸이 없어야 하고, 판 번호와 진단 정보 창은 있어야 한다
  const plain = await serve(8127, undefined, { 'js/config.js': emptyForm });
  {
    const { ctx, page } = await open(plain.url);
    await page.click('#set-btn'); await page.waitForTimeout(200);
    check('폼이 비어 있으면 의견 칸이 없다', (await page.$('#voc-text')) === null);
    const ver = await page.textContent('.ver');
    check('설정 창 맨 아래 판 번호', /^판 \d{4}-\d{2}-\d{2}\.\d+$/.test(ver), ver);
    for (let i = 0; i < 4; i += 1) await page.click('.ver');
    check('네 번 눌러서는 열리지 않는다', (await page.$('.diag-list')) === null);
    await page.click('.ver');
    await page.waitForSelector('.diag-list dd', { timeout: 5000 });
    const rows = await page.$$eval('.diag-list dt', (l) => l.map((x) => x.textContent));
    check('다섯 번 누르면 진단 정보 창', rows.includes('판') && rows.includes('서비스 워커') && rows.includes('저장 용량'), rows.join(','));
    const text = await page.textContent('.diag-list');
    check('진단 정보에 할 일·메모 내용이 없다', !/할 일 내용|비밀/.test(text));
    await page.screenshot({ path: `${OUT}/diag.png` });
    await page.click('[data-act="settings"]'); await page.waitForTimeout(150);
    check('설정으로 돌아가기', (await page.$('.themes')) !== null);
    await page.keyboard.press('Escape');
    check('Esc로 닫으면 설정 버튼으로 포커스', await page.evaluate(() => document.activeElement && document.activeElement.id === 'set-btn'));
    await ctx.close();
  }
  await plain.close();

  // 2. 가짜 폼으로 바꿔 내어 줌: 보내기, 인터넷 없을 때 모아 두기, 돌아오면 보내기
  const server = await serve(8128, undefined, { 'js/config.js': fake });
  const { ctx, page } = await open(server.url);
  const posts = [];
  await ctx.route('https://docs.google.com/**', (route) => {
    const req = route.request();
    posts.push({ url: req.url(), method: req.method(), body: new URLSearchParams(req.postData() || '') });
    route.fulfill({ status: 200, body: 'ok' });
  });
  await page.evaluate(() => localStorage.setItem('jdm:data:v1:local', JSON.stringify({ days: { '2026-12-01': { items: [{ id: 'a', text: '비밀 할 일 내용', state: 'todo', c: 1, t: 1 }], del: {}, u: 1 } }, memo: { text: '비밀 메모', u: 1 } })));
  await page.reload(); await page.waitForFunction(() => !document.getElementById('desk').hasAttribute('data-boot'));
  await page.keyboard.press('Escape');  // 지난 할 일 알림이 뜨면 닫는다
  await page.click('#set-btn'); await page.waitForTimeout(200);
  check('폼이 있으면 의견 칸이 있다', (await page.$('#voc-text')) !== null);
  await page.$eval('#pop', (p) => { p.scrollTop = p.scrollHeight; });
  await page.screenshot({ path: `${OUT}/voc.png` });
  await page.click('#voc-text');
  await page.keyboard.press('Digit2');  // 글을 치는 중에는 단축키가 듣지 않아야 한다
  check('의견 칸에서는 단축키가 듣지 않는다', (await page.inputValue('#voc-text')) === '2' && (await page.$eval('#tab-todo', (b) => b.getAttribute('aria-selected'))) === 'true');
  await page.fill('#voc-text', '');
  await page.click('[data-act="voc-send"]'); await page.waitForTimeout(150);
  check('빈 의견은 보내지 않는다', posts.length === 0 && /적어 주세요/.test(await page.textContent('#toast-text')));
  await page.click('[data-act="voc-kind"][data-kind="바라는 점"]');
  await page.fill('#voc-text', '아이패드에서 글씨가 커지면 좋겠어요');
  await page.fill('#voc-contact', 'test@example.com');
  await page.click('[data-act="voc-send"]'); await page.waitForTimeout(500);
  const p1 = posts[0];
  check('보내는 주소는 formResponse', !!p1 && p1.method === 'POST' && p1.url === FORM.replace('viewform', 'formResponse'), p1 && p1.url);
  check('칸마다 값', !!p1 && p1.body.get(FIELDS.kind) === '바라는 점' && p1.body.get(FIELDS.text) === '아이패드에서 글씨가 커지면 좋겠어요' && p1.body.get(FIELDS.contact) === 'test@example.com',
    p1 && JSON.stringify(Object.fromEntries(p1.body)));
  const info = p1 ? p1.body.get(FIELDS.info) || '' : '';
  check('기기·판 정보가 붙는다', /^판 \d{4}-\d{2}-\d{2}\.\d+ \| /.test(info), info);
  check('할 일·메모 내용은 보내지 않는다', !!p1 && ![...p1.body.values()].some((v) => /비밀/.test(v)));
  check('보낸 뒤 칸을 비우고 알림', (await page.inputValue('#voc-text')) === '' && /보냈어요/.test(await page.textContent('#toast-text')));

  // 정보 끄고 보내기
  await page.uncheck('#voc-info');
  await page.fill('#voc-text', '정보 없이'); await page.click('[data-act="voc-send"]'); await page.waitForTimeout(400);
  check('정보를 끄면 info 칸을 보내지 않는다', posts.length === 2 && !posts[1].body.has(FIELDS.info));

  // 인터넷 없이 보내기 → 모아 둠 → 돌아오면 보냄
  await ctx.setOffline(true);
  await page.fill('#voc-text', '인터넷 없을 때 쓴 의견'); await page.click('[data-act="voc-send"]'); await page.waitForTimeout(400);
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('jdm:voc:v1') || '[]').length);
  check('인터넷이 없으면 모아 둔다', queued === 1 && /연결되면/.test(await page.textContent('#toast-text')) && posts.length === 2, `모아 둔 수 ${queued}`);
  await ctx.setOffline(false);
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => localStorage.getItem('jdm:voc:v1'));
  check('인터넷이 돌아오면 보낸다', posts.length === 3 && posts[2].body.get(FIELDS.text) === '인터넷 없을 때 쓴 의견' && after === null, `보낸 수 ${posts.length}`);

  // 휴대폰 크기에서 의견 칸 모양
  await page.setViewportSize({ width: 390, height: 844 });
  if (!(await page.isVisible('#pop'))) await page.click('#set-btn');
  await page.waitForTimeout(200);
  await page.$eval('#pop', (p) => { p.scrollTop = p.scrollHeight; });
  await page.fill('#voc-text', '휴대폰에서 본 모양');
  await page.screenshot({ path: `${OUT}/voc-phone.png` });

  await ctx.close(); await server.close();
  console.log(problems.length ? `\n어긋남 ${problems.length}건` : '\n모두 통과', `스크린샷: ${OUT}`);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
