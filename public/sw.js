// Gangta Geese service worker.
// - Pages: network first, so a new build shows up as soon as you're online; the saved copy is
//   used only when offline (or the network is very slow).
// - Built assets in /assets/ have content hashes in their names and never change: cache first.
// - Everything else from this site: serve the saved copy, refresh it in the background.
// Bump CACHE when this file's logic changes; old caches are deleted on activate.
const CACHE = 'gangta-geese-v2';
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon-512.webp'];
const NAV_TIMEOUT_MS = 4000;

self.addEventListener('install', ev => {
  ev.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', ev => {
  const cleanup = caches.keys()
    .then(keys => {
      const stale = keys.filter(k => k !== CACHE);
      return Promise.all(stale.map(k => caches.delete(k))).then(() => stale);
    })
    .then(stale => self.clients.claim().then(() => stale));
  ev.waitUntil(cleanup);
  // Coming from the first version of this worker (cache-first pages), open tabs may be showing
  // an old page whose code files are gone after a redeploy, which looks like a dead game.
  // Reload those tabs once onto the current build. This runs after activation finishes:
  // waiting on the reload inside waitUntil would deadlock, since navigations wait for activation.
  cleanup.then(stale => {
    if (!stale.includes('gangta-geese-v1')) return;
    return self.clients.matchAll({ type: 'window' })
      .then(tabs => Promise.all(tabs.map(t => t.navigate(t.url).catch(() => {}))));
  }).catch(() => {});
});

function putInCache(req, res) {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
  }
  return res;
}

function networkFirstPage(req) {
  // fetch by URL: re-wrapping a navigation Request with options fails in some older browsers
  const network = fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(res => putInCache('/index.html', res));
  const timeout = new Promise(resolve => setTimeout(resolve, NAV_TIMEOUT_MS));
  return Promise.race([network, timeout])
    .then(res => res || caches.match('/index.html').then(hit => hit || network))
    .catch(() => caches.match('/index.html').then(hit => hit || Response.error()));
}

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    ev.respondWith(networkFirstPage(req));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    ev.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => putInCache(req, res))));
    return;
  }

  ev.respondWith(
    caches.match(req).then(hit => {
      const refresh = fetch(req).then(res => putInCache(req, res)).catch(() => hit);
      return hit || refresh;
    })
  );
});
