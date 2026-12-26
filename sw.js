const CACHE_NAME = 'oltc-static-v8';
const APP_SHELL = ['./', './index.html', './OurLittleTravelClub.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.all(APP_SHELL.map(url => cache.add(new Request(url, {cache:'reload'}))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('oltc-static-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Never cache Apps Script API / Google media traffic.
  const isHtml = request.mode === 'navigate' || /\.(html?)$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isHtml) {
    event.respondWith(fetch(request, {cache:'no-store'}).then(response => {
      if (response && response.ok) { const copy=response.clone(); caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)); }
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match('./OurLittleTravelClub.html'))));
    return;
  }
  if (!/\.(json|png|svg|woff2?)$/i.test(url.pathname)) return;
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response && response.ok) { const copy=response.clone(); caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)); }
    return response;
  })));
});
