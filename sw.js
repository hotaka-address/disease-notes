// オフラインでも開けるように、アプリ本体をキャッシュする（オンライン時は常にサーバーに最新を確認）
const CACHE = 'pathjisho-v1';
const SHELL = ['./', 'index.html', 'style.css?v=1', 'labs.js?v=1', 'app.js?v=1', 'manifest.webmanifest', 'icons/icon-180.png?v=1', 'icons/icon-192.png?v=1', 'icons/icon-512.png?v=1'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
