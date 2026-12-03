// 서비스 워커. 인터넷이 없어도 메모지가 열리게 한다.
//
// 1. 받아 둔 파일로 바로 연다. 인터넷을 기다리지 않는다.
// 2. 화면을 연 뒤, 뒤에서 받아 둔 파일 전부를 저장소의 새 파일과 견준다.
// 3. 달라진 것이 있으면 모두 받은 다음 한꺼번에 바꾸고, 화면에 알린다(js/update.js가 받아 새로 고친다).
//    하나라도 받지 못하면 아무것도 바꾸지 않는다. 그래서 새 파일과 예전 파일이 섞여 열리지 않는다.

const CACHE = 'jdm-v3';  // 받아 둔 것을 통째로 비우고 다시 받게 하고 싶을 때만 숫자를 올린다

// 앱을 이루는 파일. 설치할 때 모두 받아 둔다. 파일을 더하거나 빼면 이 목록도 고친다.
// (빠뜨려도 처음 쓸 때 받아 두므로 동작은 하지만, 그 전에는 인터넷 없이 열 수 없다.)
const APP_FILES = [
  './index.html',
  './css/tokens.css', './css/app.css',
  './js/main.js', './js/config.js', './js/text.js', './js/hub.js', './js/dom.js', './js/storage.js', './js/device.js', './js/claude.js',
  './js/dates.js', './js/store.js', './js/persist.js', './js/sync.js', './js/state.js', './js/toast.js',
  './js/todo.js', './js/calendar.js', './js/memo.js', './js/reminder.js', './js/settings.js', './js/art.js', './js/story.js',
  './js/nav.js', './js/keys.js', './js/reorder.js', './js/pin.js', './js/update.js', './js/voc.js', './js/diag.js',
  './manifest.webmanifest', './manifest.mac.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/small-16.png', './icons/small-32.png',
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const HOME = new URL('./', self.location).pathname;  // 메모지가 놓인 폴더. 예: /jesus-doll-memo/

const dropOldCaches = () => caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))));

self.addEventListener('install', (e) => {
  // 목록의 파일을 하나씩 받아 둔다. 목록에 잘못 적힌 파일이 있어도 나머지는 받아 두고 설치를 마친다
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(APP_FILES.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(dropOldCaches().then(() => self.clients.claim()));
});

// 받아 둔 것을 준다. 없으면 인터넷에서 받아 주고 받아 둔다. refresh가 true면 받아 둔 것을 준 뒤에도 새것을 받아 바꿔 둔다(글꼴)
async function savedFirst(e, key, refresh) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(key);
  if (saved && !refresh) return saved;
  const fresh = fetch(e.request)
    .then((res) => { if (res && (res.ok || res.type === 'opaque') && !res.redirected) cache.put(key, res.clone()); return res; })
    .catch(() => null);
  if (saved) { e.waitUntil(fresh); return saved; }
  return (await fresh) || Response.error();
}

// 받아 둔 파일 전부를 새 파일과 견주어, 달라진 것이 있으면 한꺼번에 바꾸고 화면에 알린다
let refreshing = null;
function refreshAll() {
  if (!refreshing) refreshing = compareAndReplace().catch(() => {}).then(() => { refreshing = null; });
  return refreshing;
}
async function sameBytes(a, b) {
  const [x, y] = await Promise.all([a.clone().arrayBuffer(), b.clone().arrayBuffer()]);
  if (x.byteLength !== y.byteLength) return false;
  const p = new Uint8Array(x), q = new Uint8Array(y);
  for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false;
  return true;
}
async function compareAndReplace() {
  await dropOldCaches();
  const cache = await caches.open(CACHE);
  const mine = (await cache.keys()).filter((r) => new URL(r.url).origin === self.location.origin);
  const fresh = await Promise.all(mine.map((r) => fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => null)));
  if (fresh.some((res) => !res)) return;  // 인터넷이 없거나 끊겼다. 받아 둔 것을 그대로 둔다
  const changed = [], gone = [];
  for (let i = 0; i < mine.length; i++) {
    const res = fresh[i];
    if (res.status === 404) { gone.push(mine[i]); continue; }  // 저장소에서 지운 파일
    if (!res.ok || res.redirected) return;
    const old = await cache.match(mine[i]);
    if (!old || !(await sameBytes(old, res))) changed.push([mine[i], res]);
  }
  if (!changed.length && !gone.length) return;
  await Promise.all([...changed.map(([req, res]) => cache.put(req, res)), ...gone.map((req) => cache.delete(req))]);
  if (!changed.length) return;
  const pages = await self.clients.matchAll({ type: 'window' });
  for (const page of pages) page.postMessage({ type: 'jdm-updated', files: changed.map(([req]) => new URL(req.url).pathname.slice(HOME.length)) });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (FONT_HOSTS.includes(url.hostname)) { e.respondWith(savedFirst(e, req, true)); return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/tools/')) return;  // 도구 페이지는 늘 인터넷에서 받는다
  if (req.mode === 'navigate') {
    // 메모지 화면 주소(폴더 주소와 index.html)만 맡는다
    if (url.pathname !== HOME && url.pathname !== HOME + 'index.html') return;
    e.respondWith(savedFirst(e, './index.html', false));
    e.waitUntil(refreshAll());
    return;
  }
  e.respondWith(savedFirst(e, req, false));
});
