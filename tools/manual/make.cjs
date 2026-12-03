// 사용 안내서 PDF 두 가지(A4, 휴대폰 크기)와 인스타그램 카드 11장을 만든다.
// 앱 화면을 지금 저장소의 파일로 찍으므로, 앱을 고친 뒤 다시 돌리면 그림도 새 화면으로 바뀐다.
//
// 쓰는 법(저장소 맨 위 폴더에서):
//   npm install --no-save playwright @fontsource/jua @fontsource/gowun-dodum   처음 한 번
//   python3 -m pip install segno                                                 처음 한 번(QR 코드)
//   node tools/manual/make.cjs [결과폴더]                                         기본 결과폴더는 tools/manual/build
// 크롬 경로는 CHROME 환경 변수(없으면 /usr/bin/google-chrome, 그것도 없으면 playwright의 크로미움), 파이썬은 PYTHON 환경 변수(기본 python3)로 바꾼다.
// 하나라도 어긋나면(글꼴을 못 불러옴, 그림이 비어 있음, 카드에서 넘친 글, QR 코드가 읽히지 않음, PDF에 빈 쪽이 있음) 끝 코드가 1이다.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'build'));
const WORK = path.join(OUT, 'work');                 // 스크린샷과 HTML. 결과를 고칠 때 들여다보는 곳
const IG_DIR = path.join(OUT, 'instagram');
const URL = 'https://jesuslovedk.github.io/jesus-doll-memo/';
const PORT = 8161;
const PYTHON = process.env.PYTHON || 'python3';
const PDFS = [['manual-a4.html', '예수님-인형-메모지-사용-안내서-A4.pdf'], ['manual-phone.html', '예수님-인형-메모지-사용-안내서-휴대폰.pdf']];
const CARD = { width: 1080, height: 1350 };          // 인스타그램 세로 4:5

const problems = [];
const fail = (msg) => { problems.push(msg); console.log('  ✗', msg); };
const need = (name) => {
  try { return require.resolve(name, { paths: [ROOT, process.cwd()] }); } catch (e) {
    console.error(`${name} 패키지가 없다. 저장소 맨 위에서 npm install --no-save playwright @fontsource/jua @fontsource/gowun-dodum`);
    process.exit(1);
  }
};
const py = (args) => {
  const r = spawnSync(PYTHON, args, { stdio: 'inherit' });
  if (r.error || r.status !== 0) { console.error(`${PYTHON} ${args.join(' ')} 실패. segno가 없으면 ${PYTHON} -m pip install segno`); process.exit(1); }
};
const chromePath = () => process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const pdfPages = (file) => (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page(?!s)/g) || []).length;
const pngSize = (file) => { const b = fs.readFileSync(file); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

(async () => {
  const { chromium } = require(need('playwright'));
  const fontDir = path.dirname(path.dirname(need('@fontsource/jua/package.json')));
  const { serve } = require(path.join(ROOT, 'tests', 'serve.cjs'));
  const { takeShots, SHOT_TIME } = require('./shots.cjs');
  const version = (fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8').match(/version:\s*'([^']+)'/) || [])[1];
  if (!version) { console.error('js/config.js에서 APP.version을 찾지 못했다'); process.exit(1); }

  fs.rmSync(WORK, { recursive: true, force: true });
  fs.rmSync(IG_DIR, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });
  fs.mkdirSync(IG_DIR, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'icons', 'icon-512.png'), path.join(WORK, 'cover-icon.png'));
  fs.writeFileSync(path.join(WORK, 'info.json'), JSON.stringify({ version, url: URL, fonts: fontDir }, null, 1));
  console.log(`판 ${version}, 찍는 날 ${SHOT_TIME}, 결과 ${OUT}`);

  const server = await serve(PORT, ROOT);
  const browser = await chromium.launch({ executablePath: chromePath(), headless: true });
  try {
    // 1. 앱 스크린샷: 안내서용(휴대폰 높이 844)과 카드용(700, 카드 안에 들어가게 낮게)
    for (const [dir, height] of [['shots', 844], ['shots-ig', 700]]) {
      console.log(`스크린샷 ${dir} (390x${height})`);
      const r = await takeShots(browser, { appUrl: server.url, out: path.join(WORK, dir), height, fontDir });
      if (!r.fontsOk) fail(`${dir}: 앱의 웹 글꼴을 불러오지 못했다`);
      if (r.missing.length) fail(`${dir}: 화면에서 찾지 못한 자리 ${r.missing.join(', ')}`);
      r.errors.forEach((e) => fail(`${dir}: 앱 오류 ${e}`));
    }

    // 2. HTML 만들기
    py([path.join(__dirname, 'build.py'), WORK]);
    py([path.join(__dirname, 'ig.py'), WORK]);

    // 3. PDF로 찍기. 쪽 크기는 HTML의 @page를 따른다
    for (const [src, name] of PDFS) {
      const page = await browser.newPage();
      await page.goto('file://' + path.join(WORK, src));
      await page.evaluate(() => document.fonts.ready);
      const [jua, gowun, imgs] = await page.evaluate(() => [document.fonts.check('16px Jua'), document.fonts.check('16px "Gowun Dodum"'), [...document.images].every((i) => i.complete && i.naturalWidth)]);
      if (!jua || !gowun) fail(`${src}: 글꼴을 불러오지 못했다`);
      if (!imgs) fail(`${src}: 비어 있는 그림이 있다`);
      await page.pdf({ path: path.join(OUT, name), preferCSSPageSize: true, printBackground: true });
      await page.close();
      console.log(`PDF ${name}: ${pdfPages(path.join(OUT, name))}쪽`);
    }

    // 4. 인스타 카드: 한 장씩 PNG로. 카드 밖으로 나간 요소가 있으면 어긋남으로 본다
    {
      const page = await browser.newPage({ viewport: CARD, deviceScaleFactor: 1 });
      await page.goto('file://' + path.join(WORK, 'ig.html'));
      await page.evaluate(() => document.fonts.ready);
      const [jua, gowun, imgs] = await page.evaluate(() => [document.fonts.check('40px Jua'), document.fonts.check('30px "Gowun Dodum"'), [...document.images].every((i) => i.complete && i.naturalWidth)]);
      if (!jua || !gowun) fail('ig.html: 글꼴을 불러오지 못했다');
      if (!imgs) fail('ig.html: 비어 있는 그림이 있다');
      const over = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((s) => {
        const r = s.getBoundingClientRect(); let n = 0;
        s.querySelectorAll('*').forEach((el) => { const b = el.getBoundingClientRect(); if (b.width && (b.bottom > r.bottom + 1 || b.right > r.right + 1)) n += 1; });
        return n;
      }));
      over.forEach((n, i) => { if (n) fail(`카드 ${i + 1}: 카드 밖으로 나간 요소 ${n}개`); });
      const slides = await page.$$('.slide');
      for (let i = 0; i < slides.length; i++) {
        const file = path.join(IG_DIR, `메모지-사용법-${String(i + 1).padStart(2, '0')}.png`);
        await slides[i].screenshot({ path: file });
        const s = pngSize(file);
        if (s.width !== CARD.width || s.height !== CARD.height) fail(`${path.basename(file)}: 크기 ${s.width}x${s.height}`);
      }
      await page.close();
      console.log(`인스타 카드 ${slides.length}장: ${IG_DIR}`);
    }
  } finally {
    await browser.close();
    await server.close();
  }

  // 5. QR 코드가 사이트 주소로 읽히는지(OpenCV가 있을 때만)
  const qr = spawnSync(PYTHON, [path.join(__dirname, 'check_qr.py'), OUT, URL], { stdio: 'inherit' });
  if (qr.status !== 0) fail('QR 코드 확인이 어긋났다');

  // 6. PDF에 통째로 빈 쪽이 없는지(OpenCV와 pdftoppm이 있을 때만). 글이 쪽 끝에 딱 맞으면 다음 쪽이 비어서 나온다
  const blank = spawnSync(PYTHON, [path.join(__dirname, 'check_pages.py'), OUT], { stdio: 'inherit' });
  if (blank.status !== 0) fail('PDF에 빈 쪽이 있다');

  console.log(problems.length ? `\n어긋난 것 ${problems.length}개` : '\n모두 만들었다');
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
