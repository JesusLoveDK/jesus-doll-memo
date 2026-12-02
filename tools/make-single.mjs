// 여러 파일로 된 앱을 HTML 한 파일로 묶는다. 저장소의 사이트는 묶지 않고 파일 그대로 쓴다.
// 묶은 파일이 필요한 곳은 두 가지다.
//   artifact  Claude 아티팩트판. site-only 구간(매니페스트, 서비스 워커)을 뺀다
//   single    내려받아 더블클릭으로 여는 한 파일판. 아이콘을 파일 안에 넣는다
//
// 쓰는 법(Node 18 이상, 설치할 것 없음):
//   node tools/make-single.mjs artifact 결과.html
//   node tools/make-single.mjs single "예수님 인형 메모지.html"
//
// 하는 일: css/*.css를 <style>로, js/main.js와 그것이 불러오는 모듈을 <script> 하나로 넣는다.
// 모듈은 불러오는 것이 먼저 오도록 차례를 정해 이어 붙이고, import 줄과 export 낱말을 지운다.
// 그래서 js/ 폴더의 코드는 다음을 지켜야 한다(어기면 이 도구가 멈추고 알려 준다).
//   - import는 `import { a, b } from './파일.js';` 모양만 쓴다
//   - export는 선언 앞에만 붙인다(export const, export function, export async function)
//   - 파일 맨 바깥의 이름(const, let, function)은 모든 파일을 통틀어 겹치지 않는다

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ONLY = /<!-- site-only:start[\s\S]*?<!-- site-only:end -->\n?/g;
const IMPORT = /^import\s*\{([^}]*)\}\s*from\s*'\.\/([\w.-]+\.js)';[ \t]*\n/gm;
const TOP_NAME = /^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm;

// js/main.js에서 시작해 모듈을 불러오는 것이 먼저 오는 차례로 늘어놓는다
function orderModules(dir, entry) {
  const order = [], seen = new Set();
  const visit = (name, trail) => {
    if (seen.has(name)) return;
    if (trail.includes(name)) throw new Error(`모듈이 서로를 불러온다: ${[...trail, name].join(' → ')}`);
    const code = fs.readFileSync(path.join(dir, name), 'utf8');
    for (const m of code.matchAll(IMPORT)) visit(m[2], [...trail, name]);
    seen.add(name); order.push({ name, code });
  };
  visit(entry, []);
  return order;
}

function bundleScripts(dir, entry) {
  const names = new Map(), parts = [];
  for (const { name, code } of orderModules(dir, entry)) {
    for (const m of code.matchAll(TOP_NAME)) {
      if (names.has(m[1])) throw new Error(`맨 바깥 이름 '${m[1]}'이 ${names.get(m[1])}와 ${name}에 모두 있다`);
      names.set(m[1], name);
    }
    const body = code.replace(IMPORT, '').replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/gm, '');
    const left = body.match(/^\s*(import|export)\b.*$/m);
    if (left) throw new Error(`${name}: 묶을 수 없는 줄이 있다: ${left[0].trim()}`);
    parts.push(`/* ═════════ js/${name} ═════════ */\n${body.trim()}\n`);
  }
  return `(() => {\n'use strict';\n\n${parts.join('\n')}\n})();`;
}

export function makeSingle(kind, root = ROOT) {
  let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const blocks = html.match(SITE_ONLY) || [];
  if (blocks.length !== 2) throw new Error(`site-only 구간이 2개여야 하는데 ${blocks.length}개다`);

  if (kind === 'artifact') {
    html = html.replace(SITE_ONLY, '');
  } else if (kind === 'single') {
    const icon = fs.readFileSync(path.join(root, 'icons/small-32.png')).toString('base64');  // 탭에는 얼굴만 그린 작은 아이콘
    let n = 0;
    html = html
      .replace(SITE_ONLY, () => (n++ === 0 ? `<link rel="icon" type="image/png" sizes="32x32" href="data:image/png;base64,${icon}">\n<script>window.__JDM_STANDALONE__ = true;</script>\n` : ''))
      .replace(/<!-- Claude 안에서 열 때만[^\n]*\n<script type="application\/json" id="claude-artifacts-manifest">[^\n]*\n/, '');
  } else {
    throw new Error("종류는 'artifact' 또는 'single'이다");
  }

  let styles = 0;
  html = html.replace(/<link rel="stylesheet" href="(css\/[\w.-]+\.css)">\n/g, (_, href) => {
    styles += 1;
    return `<style>\n/* ═════════ ${href} ═════════ */\n${fs.readFileSync(path.join(root, href), 'utf8').trim()}\n</style>\n`;
  });
  if (!styles) throw new Error('index.html에서 css 링크를 찾지 못했다');

  const tag = '<script type="module" src="js/main.js"></script>';
  if (!html.includes(tag)) throw new Error('index.html에서 js/main.js를 부르는 줄을 찾지 못했다');
  const script = bundleScripts(path.join(root, 'js'), 'main.js');
  if (script.includes('</script')) throw new Error('스크립트 안에 </script 글자가 있어 한 파일에 넣을 수 없다');
  return html.replace(tag, () => `<script>\n${script}\n</script>`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kind, out] = process.argv.slice(2);
  if (!kind || !out) { console.error('쓰는 법: node tools/make-single.mjs <artifact|single> <결과 파일>'); process.exit(1); }
  const html = makeSingle(kind);
  fs.writeFileSync(out, html);
  console.log(`${out}: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
}
