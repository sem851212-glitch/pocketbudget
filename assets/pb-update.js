// 인터넷에 연결되면 새 버전을 확인합니다. 입력 중일 때는 화면을 새로 열지 않고 버튼만 보여 줍니다.
(function () {
  var A = window.PocketAndroid, used = false, ready = false, last = 0, H = 6e5;
  function toast(t) {
    var e = document.createElement('div');
    e.id = 'pb-updated'; e.setAttribute('role', 'status'); e.textContent = t;
    e.style.cssText = 'position:fixed;left:16px;right:16px;top:calc(env(safe-area-inset-top) + 12px);z-index:99999;margin:auto;max-width:360px;padding:14px 16px;border-radius:16px;background:#0F172A;color:#fff;font-size:14px;font-weight:600;text-align:center;pointer-events:none';
    document.body.appendChild(e);
    setTimeout(function () { e.remove(); }, 3500);
  }
  function idle() {
    var f = document.activeElement;
    return !document.querySelector('.fixed.inset-0,[role=dialog]') && !(f && /INPUT|TEXTAREA|SELECT/.test(f.tagName));
  }
  function apply() {
    try { sessionStorage.setItem('__pb_updated', '1'); } catch (e) { /* 알림만 생략됩니다 */ }
    location.reload();
  }
  window.__pbNew = function () {
    if (ready) return;
    ready = true;
    if (!used && idle()) { apply(); return; }
    var b = document.createElement('button');
    b.id = 'pb-update'; b.type = 'button';
    b.textContent = '새 버전이 준비됐어요 · 눌러서 업데이트';
    b.style.cssText = 'position:fixed;left:16px;right:16px;top:calc(env(safe-area-inset-top) + 12px);z-index:99999;margin:auto;max-width:360px;padding:14px 16px;border:0;border-radius:16px;background:#0F172A;color:#fff;font-size:14px;font-weight:600;text-align:center';
    b.onclick = apply;
    document.body.appendChild(b);
  };
  function check(force) {
    if (ready || navigator.onLine === false || (!force && Date.now() - last < H)) return;
    last = Date.now();
    if (A) { if (A.check) A.check(); return; }
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(function (r) { if (r) return r.update(); }).catch(function () {});
  }
  ['pointerdown', 'keydown', 'input'].forEach(function (n) { document.addEventListener(n, function () { used = true; }, true); });
  if (!A && 'serviceWorker' in navigator) {
    var had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (had) window.__pbNew(); had = true; });
  }
  window.addEventListener('online', function () { check(true); });
  // 다른 앱에 다녀왔을 때: 새 버전이 있으면 적용하고, 없으면 확인합니다.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (ready) { if (idle()) apply(); } else check(false);
  });
  setInterval(function () { if (document.visibilityState === 'visible') check(false); }, 36e5);
  window.addEventListener('load', function () {
    var n = 0, t = setInterval(function () {
      if (document.querySelector('#nav-home')) {
        clearInterval(t);
        if (A && A.ready) A.ready();
        check(true);
        try { if (sessionStorage.getItem('__pb_updated')) { sessionStorage.removeItem('__pb_updated'); toast('✓ 최신 버전으로 업데이트했어요'); } } catch (e) { /* 알림만 생략됩니다 */ }
      } else if (++n > 60) clearInterval(t);
    }, 250);
  });
})();
