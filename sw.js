const CACHE_NAME = 'pocketbudget-pwa-v21-zzani';
// 파일 이름과 내용 확인값(SHA-256)
const FILES = {
  "./": "375d8de0fe2f2148c3d23e55371ab6d559d5fdd8eabfd98487f1ccd026bc4f86",
  "./manifest.webmanifest": "0a36a856eec430d74cde57ce6b27880c5e04eb62867261420699bd45b3fe4ea0",
  "./favicon.svg": "61bc9a161de58248288e6905425d7180f0624c2865007b97d763fdac12043a66",
  "./assets/index-D7ErhQre.js": "a53f381697fe41c865e1e23c5d1f3471851504ff1b57255bafe54bb5807943da",
  "./assets/pb-logic.js": "cdab1d19baccc45f0babe0042fa00480325245ab70014638eceabb2e8d671118",
  "./assets/index-DtLa80yX.css": "4a1c289918a0f72b4c19234fbbb5667a18a015fa11228e0d09e0dc853014c9c7",
  "./assets/pb.css": "8f3b6ee0420dc87b253d57746f128003c92174909d8e6ab786202c57fa0ed474",
  "./assets/pb-receipt.js": "582ffaf7e7fe52f76cc0a5917bd5183d61aa09c53d17449c6d2f72bb4b534f3a",
  "./assets/web-B6Kv2RN2.js": "8714f1e57f470098a04215ea88f4a48a0630ee236450e67d4dfdf1a2a9e52336",
  "./icons/apple-touch-icon.png": "925692f4ecd337e3ba5fb081e4a5f5fd721fedaca2303cb1948a81f1019c9310",
  "./icons/icon-192.png": "36585ae60fdbef8cda97af647fe7d3b6376ffc8dbaf775d86c01945d3d24f7aa",
  "./icons/icon-512.png": "017efc7513aa860fd06de8eafda2e66026c3aaaa276b874c223100f1a245c31d",
  "./fonts/PretendardVariable.woff2": "9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4",
  "./fonts/pretendard.css": "84e44433c8d2b14e836bd8053c33da46e45c48b4bedebb6a50ddd2d463ab0d7b",
  "./ocr/reader.js": "efe2ce720e29e64aa7ce83f56b347f69bd9a48151c7acf061b8ddc28e4aef1ab",
  "./ocr/ort.js": "559822fa5b39375700ecf8014314c9d7cee64380a35b9ee80384a51a6f870ae0",
  "./ocr/ort.bin": "ff3ceb5edf9744c42bf1467c8fe7d23c42b571ab7ada82a0dcdbad635964c3f9",
  "./ocr/det.bin": "899968730b4abdcc9845c31f203cf9358675037e7339a18dd50a56de9119a141",
  "./ocr/rec.bin": "1eef2783f6c67ccf4dd0239adc407f884fcc73b7c3142f7ccb009992383ef097",
  "./ocr/dict.txt": "a88071c68c01707489baa79ebe0405b7beb5cca229f4fc94cc3ef992328802d7",
  "./assets/pb-update.js": "6d8305aa61051bb783eb35289085ffeef4db7dc5b3d8de1448765d2399de04dd",
  "./assets/pb-coach.js": "f40d90bd69a3ebf3a5150a9b08f96c5d336b10c2a3e5a97144528c938356c817",
  "./assets/pb-zzani.js": "d64bee9fc2c7c8722602148d8c1c6b7008a7fc04b77b8e0f9905ea29c63ac066"
};

const sum = async (r) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');

// 바뀌지 않은 파일은 쓰던 저장본에서 옮기고, 바뀐 파일만 받습니다.
// 받은 내용이 확인값과 하나라도 다르면 설치하지 않고 쓰던 버전을 그대로 둡니다. (다음 확인 때 재시도)
async function install() {
  const olds = (await caches.keys()).filter((k) => k.startsWith('pocketbudget-') && k !== CACHE_NAME), cache = await caches.open(CACHE_NAME);
  await Promise.all(Object.entries(FILES).map(async ([f, hash]) => {
    for (const k of [CACHE_NAME, ...olds]) {
      const hit = await (await caches.open(k)).match(f, { ignoreVary: true });
      if (hit && (await sum(hit.clone())) === hash) { if (k !== CACHE_NAME) await cache.put(f, hit); return; }
    }
    const r = await fetch(`${f}?v=${hash.slice(0, 12)}`, { cache: 'reload' });
    if (!r.ok || (await sum(r.clone())) !== hash) throw new Error(`받지 못한 파일: ${f}`);
    await cache.put(f, new Response(await r.blob(), { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }));
  }));
}
self.addEventListener('install', (event) => {
  event.waitUntil(install().then(() => self.skipWaiting()));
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
