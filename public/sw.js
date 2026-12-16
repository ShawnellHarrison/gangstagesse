const CACHE = 'gangta-geese-v1';
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon-512.webp'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Navigations: cache-first so the game opens with no network; refresh cache in background.
  if (req.mode === 'navigate') {
    ev.respondWith(
      caches.match('/index.html').then(hit => {
        const net = fetch(req).then(res => {
          caches.open(CACHE).then(c => c.put('/index.html', res.clone()));
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Static assets: cache-first.
  ev.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
      return res;
    }))
  );
});
