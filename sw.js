/**
 * ============================================================================
 * SERVICE WORKER — APLIKASI MONITORING TANAMAN PERHUTANI (OFFLINE-FIRST)
 * ============================================================================
 */

const CACHE_NAME = 'monitoring-tanaman-offline-v6';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json', 
  'https://cdn.jsdelivr.net/npm/chart.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];

// ── 1. INSTALL: SIMPAN ASET UTAMA KE CACHE LOKAL ────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {
        // Tetap lanjutkan aktivasi meskipun ada satu aset CDN eksternal gagal di-cache saat install
        return Promise.resolve();
      });
    })
  );
  self.skipWaiting();
});

// ── 2. ACTIVATE: BERSIHKAN CACHE VERSI LAMA ────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// ── 3. FETCH: STRATEGI OFFLINE-FIRST & NETWORK-FIRST ───────────────────────
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Jangan intersep metode POST / non-GET (seperti kirim API ke Google Apps Script)
  if (req.method !== 'GET') {
    return;
  }

  // Jangan intersep panggilan langsung ke endpoint Google Apps Script / Google Drive
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('drive.google.com')
  ) {
    return;
  }

  // Strategi Network-First untuk halaman navigasi (index.html) agar pembaruan kode cepat diterima
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          return networkRes;
        })
        .catch(() => {
          return caches.match(req).then((cachedRes) => cachedRes || caches.match('./index.html'));
        })
    );
    return;
  }

  // Strategi Cache-First (dengan pembaruan latar belakang) untuk aset statis, Chart.js, & Leaflet
  event.respondWith(
    caches.match(req).then((cachedRes) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.status === 200 || networkRes.type === 'opaque')) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => null);

      return cachedRes || fetchPromise;
    })
  );
});
