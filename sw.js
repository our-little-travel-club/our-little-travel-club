/* OUR LITTLE TRAVEL CLUB — mobile recovery PWA cache */
const CACHE_VERSION = 'our-little-travel-club-v5-space-leave-delete-20261227';
const APP_FILE = './OurLittleTravelClub.html';
const CORE_FILES = [
  APP_FILE,
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const urls = CORE_FILES.map(file => new URL(file, self.registration.scope).toString());
    await cache.addAll(urls);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('our-little-travel-club-') && name !== CACHE_VERSION)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Google Apps Script API traffic is deliberately excluded from the cache.
  if (url.origin !== self.location.origin) return;

  const appUrl = new URL(APP_FILE, self.registration.scope);
  const isAppDocument = request.mode === 'navigate' || url.pathname === appUrl.pathname;
  if (isAppDocument) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      try {
        const fresh = await fetch(request, {cache: 'no-store'});
        if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
        return fresh;
      } catch (error) {
        return (await cache.match(request)) || (await cache.match(appUrl.href)) || Response.error();
      }
    })());
    return;
  }

  if (CORE_FILES.some(file => new URL(file, self.registration.scope).pathname === url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(request);
      if (cached) return cached;
      const fresh = await fetch(request);
      if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
      return fresh;
    })());
  }
});
