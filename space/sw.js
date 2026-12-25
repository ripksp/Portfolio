// Hardened Network-First Service Worker (atomic precache, same-origin, timeout & query-safe fallback)
const CACHE_NAME = 'pocket-space-v19';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/data/worlds.js',
  './src/data/catalog.js',
  './src/data/parts.js',
  './src/data/tech.js',
  './src/data/contracts.js',
  './src/data/tutorial.js',
  './src/engine/physics.js',
  './src/engine/state.js',
  './src/engine/simulation.js',
  './src/engine/actions.js',
  './src/engine/progression.js',
  './src/engine/storage.js',
  './src/engine/trophies.js',
  './src/render/audio.js',
  './src/render/sprites.js',
  './src/render/canvasView.js',
  './src/ui/titleScreen.js',
  './src/ui/tabs.js',
  './src/ui/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(req, ms = 3500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    // Revalidate with the server so updated CSS/JS never comes from a stale HTTP cache
    fetch(req, { cache: 'no-cache' }).then((res) => {
      clearTimeout(timer);
      resolve(res);
    }, (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetchWithTimeout(event.request, 3500)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((hit) => {
          if (hit) return hit;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html').then((idx) => idx || Response.error());
          }
          return Response.error();
        })
      )
  );
});
