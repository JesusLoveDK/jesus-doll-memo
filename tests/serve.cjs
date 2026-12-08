// 점검용 서버. 저장소 폴더를 배포 주소처럼 한 폴더 아래의 경로(/jesus-doll-memo/. 옛 주소의 폴더 이름이다)로 내어 준다.
// 서비스 워커의 범위와 매니페스트의 시작 주소가 이 경로를 기준으로 하므로, 폴더 맨 위(/)로 내어 주면 실제와 다르게 돈다.
//
// 쓰는 법: node tests/serve.cjs [포트]   → http://localhost:8123/jesus-doll-memo/
// 다른 점검 스크립트는 require('./serve.cjs').serve(포트, 폴더, 바꿔치기)로 띄운다. 폴더는 돌아가는 중에 setRoot로 바꿀 수 있다.
// 바꿔치기: { 'js/config.js': (글) => 바꾼 글 } 처럼 주면 그 파일만 바꿔서 내어 준다(저장소의 파일은 그대로다).
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = '/jesus-doll-memo/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/markdown; charset=utf-8',
};

function serve(port = 8123, root = path.resolve(__dirname, '..'), transforms = {}) {
  const state = { root };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === BASE.slice(0, -1)) { res.writeHead(301, { Location: BASE }); res.end(); return; }  // GitHub Pages처럼 끝 슬래시를 붙인다
    if (!url.pathname.startsWith(BASE)) { res.writeHead(404); res.end('not found'); return; }
    let rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(state.root, rel);
    if (!file.startsWith(state.root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    const change = transforms[rel.split(path.sep).join('/')];
    if (change) res.end(change(fs.readFileSync(file, 'utf8'))); else fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({
    url: `http://localhost:${port}${BASE}`, setRoot: (dir) => { state.root = path.resolve(dir); }, close: () => new Promise((r) => server.close(r)),
  })));
}

module.exports = { serve, BASE };

if (require.main === module) {
  const port = Number(process.argv[2]) || 8123;
  serve(port).then((s) => console.log(`${s.url} 에서 저장소를 내어 주는 중. 멈추려면 Ctrl+C`));
}
