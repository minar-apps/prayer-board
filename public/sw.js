// Prayer-board service worker — CACHE v4.
//
// Lag / staleness fix (Dec 2026): v3 served index.html and JS/CSS
// cache-first (cached || networkFetch, background revalidation only),
// so a returning iPhone kept rendering the OLD build and Musty saw
// "same as before" even after a new preview was pushed. Now:
//  - Navigations + same-origin JS/CSS/HTML/JSON/manifest: NETWORK-FIRST.
//    The fresh build is served on every load; the cache is only a fallback
//    when offline / the network fails.
//  - Images / audio / fonts: stale-while-revalidate
//    (cached first, network refreshes in the background) — those
//    are versioned by filename or change rarely.
//  - CACHE_NAME is bumped on every deploy (v4 for the Dec 2026 lag
//    fix); activate deletes every older cache, so no stale shell
//    can survive a new service-worker install.
const CACHE_NAME = 'prayer-board-v4';
// Core precache: the shell only. The Azan MP3 (2.5 MB) is NOT
// precached — it is fetched and cached on first use, so first load
// does not pay for audio the user may never play.
const CORE_ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isNetworkFirst(request) {
  // Navigations (HTML) and same-origin JS/CSS/JSON/manifest must always be fresh.
  if (request.mode === 'navigate') return true;
  if (request.destination === 'script' || request.destination === 'style') return true;
  const url = new URL(request.url);
  return url.origin === self.location.origin && /\.(js|css|html?|json|webmanifest)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (isNetworkFirst(event.request)) {
    // Network-first: try the network, store a fresh copy, fall back
    // to the cache only when the network fails (offline).
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  // Stale-while-revalidate for images, audio, and fonts.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
