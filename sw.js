const CACHE_NAME = 'pocketbudget-pwa-v13-careful';
const FILES = [
  "./",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./assets/index-D7ErhQre.js",
  "./assets/pb-logic.js",
  "./assets/pb-views.js",
  "./assets/index-DtLa80yX.css",
  "./assets/pb.css",
  "./assets/src-Dm_TZno2.js",
  "./assets/web-B6Kv2RN2.js",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./fonts/PretendardVariable.woff2",
  "./fonts/pretendard.css",
  "./ocr/eng.traineddata.gz",
  "./ocr/kor.traineddata.gz",
  "./ocr/tesseract-core-relaxedsimd-lstm.wasm.js",
  "./ocr/tesseract-core-simd-lstm.wasm.js",
  "./ocr/worker.min.js"
];

// 모든 파일을 받아야만 설치 완료로 처리합니다. (하나라도 실패하면 다음 실행 때 재시도)
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('pocketbudget-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// 저장본 우선: 비행기 모드나 느린 통신에서도 바로 열립니다.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? './' : req;
  event.respondWith(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.match(key, { ignoreSearch: true, ignoreVary: true }))
      .then((hit) => hit || fetch(req))
  );
});
