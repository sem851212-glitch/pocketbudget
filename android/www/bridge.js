// 안드로이드 앱 전용: 백업 저장, 클립보드, 뒤로 가기
(function () {
  var A = window.PocketAndroid;
  if (!A) return;
  Object.defineProperty(navigator, 'standalone', { value: true });
  var blobs = {}, wait = null;
  var make = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function (b) {
    var u = make(b);
    if (b && /json|csv/.test(b.type)) { blobs = {}; blobs[u] = b; }
    return u;
  };
  function save(blob, name) {
    return new Promise(function (ok, no) {
      if (wait) wait('cancel');
      wait = function (s) {
        wait = null;
        s === 'ok' ? ok() : no(new DOMException(s === 'cancel' ? '저장을 취소했어요.' : '저장하지 못했어요.', 'AbortError'));
      };
      blob.text().then(function (t) { A.save(name, /csv/.test(blob.type) ? '\ufeff' + t : t); });
    });
  }
  window.__pbSaved = function (s) { if (wait) wait(s); };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[download]');
    if (!a || !blobs[a.href]) return;
    e.preventDefault();
    save(blobs[a.href], a.download).catch(function () {});
  }, true);
  navigator.canShare = function (d) { return !!(d && d.files && d.files.length === 1); };
  navigator.share = function (d) { return save(d.files[0], d.files[0].name); };
  Object.defineProperty(navigator, 'clipboard', { value: {
    readText: function () { return Promise.resolve(A.clip()); },
    writeText: function () { return Promise.reject(new Error('unsupported')); }
  } });
  window.__pbBack = function () {
    var m = document.querySelectorAll('.fixed.inset-0');
    if (!m.length) return false;
    var x = m[m.length - 1].querySelector('button .lucide-x, button[aria-label*="닫기"]');
    if (!x) return false;
    (x.closest('button')).click();
    return true;
  };
})();
