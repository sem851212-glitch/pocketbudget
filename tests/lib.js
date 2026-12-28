// 화면 검사 공용 도구. 실행: node tests/run.js [이름...]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.APP || path.join(__dirname, '..'));
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
exports.serve = (dir = ROOT) => new Promise((ok) => { let root = dir; const s = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u.endsWith('/') ? `${u}index.html` : u); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } }); }); s.listen(0, '127.0.0.1', () => ok({ url: `http://localhost:${s.address().port}/`, use: (d) => { root = d; }, close: () => s.close() })); });
let bad = 0, good = 0;
exports.ck = (name, ok, x = '') => { if (ok) { good++; if (process.env.V) console.log('통과', name); } else { bad++; console.log('실패', name, typeof x === 'string' ? x : JSON.stringify(x)); } return !!ok; };
exports.done = (name) => { console.log(`${bad ? '실패' : '통과'} ${name}: ${good}개 통과, ${bad}개 실패`); process.exitCode = bad ? 1 : 0; };
exports.launch = () => chromium.launch();
/** 고정된 시각의 새 휴대폰 화면 */
exports.phone = async (b, url, { at = '2026-12-16T10:00:00+09:00', ctx = {}, errors = [], init, clock = true } = {}) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR', serviceWorkers: 'block', hasTouch: true, isMobile: true, ...ctx });
  await c.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname), (r) => r.abort());
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = errors; p.said = []; p.answer = true;
  p.on('pageerror', (e) => errors.push(String(e.message)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  p.on('dialog', (d) => { p.said.push(d.message()); return p.answer ? d.accept() : d.dismiss(); });
  if (clock) await p.clock.install({ time: new Date(at) });
  if (init) await p.addInitScript(init);
  await p.goto(url); await p.waitForSelector('#nav-home');
  p.go = (ms = 400) => (clock ? p.clock.runFor(ms) : p.waitForTimeout(ms));
  await p.go(900); return p;
};
exports.BUDGET = { mode: 'auto', monthly: 1500000, weekly: 338710, daily: 48387, monthStartDay: 1, rolloverEnabled: false, incomePolicy: 'refund_only', categoryLimits: {} };
exports.exp = (date, merchant, amount, category = '식비', x = {}) => ({ id: `t${date}${merchant}${amount}${x.n || ''}`, type: 'expense', date, merchant, amount, category, paymentMethod: '신용카드', memo: '', tags: [], createdAt: 1.76e12, ...x });
/** 기록·예산·설정을 심고 다시 엽니다. */
exports.seed = async (p, { expenses = [], budgets = exports.BUDGET, settings } = {}) => {
  await p.waitForTimeout(300);
  await p.evaluate(async ([ex, bu, st]) => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('pocketbudget')) localStorage.removeItem(k);
    localStorage.pocketbudget_expenses_v1 = JSON.stringify(ex); localStorage.pocketbudget_budgets_v1 = JSON.stringify(bu);
    if (st) localStorage.pocketbudget_settings_v1 = JSON.stringify(st);
    await new Promise((r) => { const q = indexedDB.deleteDatabase('PocketBudgetPermanentDB'); q.onsuccess = q.onerror = q.onblocked = r; });
  }, [expenses, budgets, settings]);
  await exports.reopen(p);
};
exports.reopen = async (p) => { await p.reload(); await p.waitForSelector('#nav-home'); await p.waitForTimeout(250); await p.go(900); };
exports.store = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(`pocketbudget_${k}_v1`)), k);
/** 두 저장소(localStorage·IndexedDB)의 기록 */
exports.idb = (p) => p.evaluate(() => new Promise((r) => { const q = indexedDB.open('PocketBudgetPermanentDB'); q.onsuccess = () => { const d = q.result; try { const t = d.transaction('transactions').objectStore('transactions').getAll(); t.onsuccess = () => { d.close(); r(t.result); }; } catch { d.close(); r([]); } }; q.onerror = () => r([]); }));
exports.won = (n) => `${n.toLocaleString('ko-KR')}원`;
