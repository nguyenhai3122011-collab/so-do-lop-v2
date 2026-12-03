/*
 * Service worker cho GitHub Pages (phạm vi tương đối ./ nên hoạt động cả khi
 * trang nằm trong thư mục con của repo). Chiến lược:
 *  - Precache app shell khi cài đặt;
 *  - CSS/JS/icon/manifest: cache-first (kèm cập nhật nền);
 *  - latest.json + điều hướng: network-first, offline rơi về cache.
 */
const CACHE_NAME = 'so-do-lop-v3';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './latest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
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

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return; // CDN (html2canvas/jsPDF/QR) đi thẳng mạng

  const isData = url.pathname.endsWith('latest.json') || url.pathname.endsWith('lastest.json');
  const isNavigation = request.mode === 'navigate';

  if (isNavigation) {
    // Trang: thử mạng trước để nhận bản mới, lỗi thì dùng cache
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      // Dữ liệu seed ưu tiên bản mới nhất trên mạng; tài nguyên tĩnh ưu tiên cache
      return isData ? network.then((r) => r || cached || Response.error()) : (cached || network);
    })
  );
});
