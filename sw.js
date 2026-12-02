// 인터넷이 없어도 메모지가 열리게 하는 저장 처리(서비스 워커).
// - 화면(index.html)은 인터넷이 되면 항상 새것을 받아 보여 주고, 안 되면 저장해 둔 것을 보여 준다.
//   그래서 저장소를 고치면 다음에 열 때 바로 새 화면이 나온다.
// - 아이콘, 글꼴 같은 나머지 파일은 저장해 둔 것을 먼저 쓰고 뒤에서 새것으로 바꿔 둔다.
// 저장해 둔 것을 한꺼번에 비우고 싶을 때만 아래 이름의 숫자를 올린다.
const CACHE = 'jdm-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './manifest.mac.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const WAIT_MS = 3000; // 화면을 새로 받을 때 이만큼 기다려 보고, 늦으면 저장해 둔 화면을 먼저 보여 준다

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 화면: 새것 먼저, 안 되면 저장해 둔 것
async function page(e) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    .then((res) => { if (res && res.ok && !res.redirected) cache.put('./index.html', res.clone()); return res; })
    .catch(() => null);
  e.waitUntil(fresh);
  const first = await Promise.race([fresh, new Promise((r) => setTimeout(() => r(null), WAIT_MS))]);
  if (first && first.ok) return first;
  const saved = (await cache.match('./index.html')) || (await cache.match('./'));
  return saved || (await fresh) || Response.error();
}
// 나머지: 저장해 둔 것 먼저, 뒤에서 새것으로 바꿔 둠
async function asset(e) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(e.request)
    .then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(e.request, res.clone()); return res; })
    .catch(() => null);
  e.waitUntil(fresh);
  return (await cache.match(e.request)) || (await fresh) || Response.error();
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== self.location.origin && !font) return;
  if (req.mode === 'navigate') {
    // 메모지 화면 주소(폴더 주소와 index.html)만 맡는다. 도구 페이지 같은 다른 주소는 그대로 인터넷에서 받는다
    const home = new URL('./', self.location).pathname;
    if (url.origin === self.location.origin && (url.pathname === home || url.pathname === home + 'index.html')) e.respondWith(page(e));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.includes('/tools/')) return;
  e.respondWith(asset(e));
});
