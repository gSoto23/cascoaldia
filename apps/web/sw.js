// Opens the gate without signal. The build writes FILES and VERSION above this line.
/* global FILES, VERSION */
const CACHE = `gate-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Never touches the API or the program of the station: the app itself knows what to do without an
// answer.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  if (pathname.includes('/api/') || pathname.startsWith('/station/')) return;
  const wanted = request.mode === 'navigate' ? '/' : request;
  event.respondWith(caches.match(wanted).then((found) => found ?? fetch(request)));
});
