// Offline-first Service Worker for Touch Chess PWA
const CACHE_NAME = 'touch-chess-v10';

const APP_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './src/main.js',
  './src/chess/engine.js',
  './src/chess/ai.js',
  './src/chess/aiWorker.js',
  './src/ui/pieces.js',
  './src/ui/boardRenderer.js',
  './src/ui/inputController.js',
  './src/ui/rulesGuide.js',
  './src/ui/sound.js',
  './src/ui/trainingHub.js',
  './src/storage/sessionStore.js',
  './src/storage/trainingStore.js',
  './src/training/drillsData.js',
  './src/training/puzzlesData.js',
  './src/training/endgamesData.js',
  './src/training/demoPlayer.js',
  './src/training/coachAnalyzer.js',
  './src/training/trainingController.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        APP_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' })).then((res) => {
            if (!res.ok) throw new Error(`Failed to cache ${url}: ${res.status}`);
            return cache.put(url, res);
          })
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy))
            );
          }
          return response;
        })
        .catch(() => {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
    })
  );
});
