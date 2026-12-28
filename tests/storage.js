// 저장 정밀검사: 종류마다 저장 → 브라우저 강제 종료(SIGKILL) → 다시 열기, 저장 중 종료, 저장 공간 꽉 참, 2만 건, 깨진 저장본
// 실행: node tests/storage.js [kill|mid|full|big|broken]
const L = require('./lib'), { ck, exp } = L, { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
const only = process.argv[2], sleep = (n) => new Promise((r) => setTimeout(r, n)), sum = (l) => l.reduce((a, e) => a + (e.type === 'income' ? 1 : -1) * e.amount, 0);
const PHONE = { viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR', serviceWorkers: 'block' };
/** 진짜 폴더에 저장하는 휴대폰. kill()은 프로그램을 그 자리에서 죽입니다. */
const device = (url, errors) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-')); let c, p;
  const d = { dir, async on() { c = await chromium.launchPersistentContext(dir, PHONE); p = c.pages()[0] || await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (x) => x.accept()); p.go = sleep; await p.goto(url); await p.waitForSelector('#nav-home'); await sleep(700); return p; },
    async kill() { const ids = execSync(`pgrep -f -- "--user-data-dir=${dir}" || true`).toString().split('\n').filter((v) => v && +v !== process.pid); if (!ids.length) ck('강제 종료할 프로그램을 찾음', false); for (const i of ids) try { process.kill(+i, 'SIGKILL'); } catch {} await sleep(250); fs.rmSync(path.join(dir, 'SingletonLock'), { force: true }); await c.close().catch(() => {}); },
    async off() { await c.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); } };
  return d;
};
const add = async (p, m, a, o = {}) => { await p.click('#nav-add-expense'); await sleep(120); if (o.income) await p.click('#tx-type-income'); if (await p.$('#add-tab-manual')) await p.click('#add-tab-manual'); await p.fill('#input-expense-amount', String(a)); await p.fill('#input-expense-merchant', m); if (o.monthly) await p.click('#toggle-monthly'); if (o.tag) { await p.fill('#input-expense-tag, input[placeholder^="예: 여행"]', o.tag); } if (o.later) return p.evaluate(() => { setTimeout(() => document.querySelector('#btn-confirm-save-expense').click(), 100); }); await p.click('#btn-confirm-save-expense'); };
const tabs = { settings: async (p, name) => { await p.click('#btn-open-settings'); await sleep(200); await p.getByRole('button', { name, exact: true }).last().click(); await sleep(200); } };
const KINDS = [
  ['지출', (p) => add(p, '김밥집', 9000), async (p) => (await L.store(p, 'expenses')).some((e) => e.merchant === '김밥집' && e.amount === 9000)],
  ['수입', (p) => add(p, '이모 용돈', 50000, { income: true }), async (p) => (await L.store(p, 'expenses')).some((e) => e.type === 'income' && e.amount === 50000)],
  ['매달 반복·계산식', (p) => add(p, '월정액', '10000+3500', { monthly: true }), async (p) => (await L.store(p, 'expenses')).some((e) => e.amount === 13500 && e.tags.includes('매달'))],
  ['수정', async (p) => { await add(p, '고칠집', 1000); await sleep(300); await p.click('#nav-history'); await sleep(200); await p.getByText('고칠집').first().click(); await sleep(200); if (!(await p.$('#input-expense-amount'))) await p.getByText('고칠집').last().click(); await p.fill('#input-expense-amount', '2222'); await p.click('#btn-confirm-save-expense'); }, async (p) => { const l = (await L.store(p, 'expenses')).filter((e) => e.merchant === '고칠집'); return l.length === 1 && l[0].amount === 2222; }],
  ['문자 여러 건', async (p) => { await p.click('#nav-add-expense'); await p.click('#add-tab-sms'); await p.fill('#input-sms-text', '점심 9천원\n커피 4500원\n택시 12,000원'); await p.click('#btn-parse-sms'); await p.click('#btn-batch-save'); }, async (p) => (await L.store(p, 'expenses')).length === 3],
  ['예산', async (p) => { await p.click('#btn-open-budget-modal'); await p.fill('#input-budget-monthly', '777000'); await p.click('#btn-save-budget'); }, async (p) => (await L.store(p, 'budgets')).monthly === 777000],
  ['화면 색', async (p) => { await tabs.settings(p, '화면'); await p.locator('[id*="mint"]').first().click(); }, async (p) => (await L.store(p, 'settings')).theme === 'mint'],
  ['짠이 이름·성격·말투·세기', async (p) => { await tabs.settings(p, '도우미'); await p.click('#persona-option-strict'); await p.click('#coach-speech-ban'); await p.click('#coach-nag-3'); await p.fill('#input-coach-name', '꿀꿀이'); }, async (p) => { const s = await L.store(p, 'settings'); return s.persona === 'strict' && JSON.stringify(s.coach) === '{"name":"꿀꿀이","speech":"ban","nag":3}'; }],
  ['자주 쓰는 순서', async (p) => { for (const [m, a] of [['가집', 100], ['나집', 200]]) { await add(p, m, a); await sleep(300); } await p.click('#nav-add-expense'); await sleep(150); if (await p.$('#add-tab-manual')) await p.click('#add-tab-manual'); await p.click('#btn-freq-order'); await p.click('[data-move="0d"]'); }, async (p) => (await L.store(p, 'settings')).freq.expense.length === 2],
  ['분류 추가', async (p) => { await tabs.settings(p, '분류·카드'); await p.fill('#input-new-category-name, input[placeholder*="분류"]', '반려동물'); await p.locator('button', { hasText: /^추가$|분류 추가/ }).first().click(); }, async (p) => (await L.store(p, 'categories')).some((c) => c.name === '반려동물')],
  ['삭제', async (p) => { await add(p, '지울집', 3000); await sleep(400); await p.click('#nav-history'); await sleep(200); await p.locator('[aria-label*="삭제"]').first().click(); }, async (p) => (await L.store(p, 'expenses')).length === 0],
];
const PARTS = {
  async kill(url, errors) {
    const run = async ([name, act, check]) => { const d = device(url, errors); try { let p = await d.on(); await act(p); await sleep(250); await d.kill(); p = await d.on(); ck(`저장→강제 종료→다시 켜기: ${name}`, await check(p), JSON.stringify(await L.store(p, 'expenses')).slice(0, 200)); const a = await L.store(p, 'expenses') || [], b = await L.idb(p); ck(`${name}: 두 저장소가 같음`, a.length === b.length && sum(a) === sum(b), [a.length, b.length]); } catch (e) { ck(name, false, e.message.slice(0, 300)); } await d.off(); };
    for (let i = 0; i < KINDS.length; i += 4) await Promise.all(KINDS.slice(i, i + 4).map(run));
  },
  // 저장 단추가 눌리는 바로 그 순간(앞뒤 수십 ms)에 죽입니다. 새 기록은 있거나 없거나 둘 중 하나여야 하고, 앞의 기록은 모두 남아야 합니다.
  async mid(url, errors) {
    let kept = 0; const waits = [0, 60, 70, 80, 85, 90, 95, 100, 110, 130, 160, 220];
    const run = async (ms) => { const d = device(url, errors); try { let p = await d.on(); for (let i = 1; i <= 3; i++) { await add(p, `먼저${i}`, i * 1000); await sleep(200); } await add(p, '마지막', 7777, { later: true }); await sleep(ms); await d.kill(); p = await d.on(); const l = await L.store(p, 'expenses') || [], old = l.filter((e) => /^먼저/.test(e.merchant)), last = l.filter((e) => e.merchant === '마지막'); if (last.length) kept++; ck(`저장 중 종료(${ms}ms): 앞의 기록 3건 그대로`, old.length === 3 && sum(old) === -6000, l.map((e) => e.merchant)); ck(`저장 중 종료(${ms}ms): 반쪽 기록 없음`, last.length <= 1 && last.every((e) => e.amount === 7777 && e.date && e.category)); await add(p, '다음', 1); await sleep(300); ck(`저장 중 종료(${ms}ms): 이어서 저장`, (await L.idb(p)).some((e) => e.merchant === '다음')); } catch (e) { ck(`저장 중 종료 ${ms}`, false, e.message.slice(0, 300)); } await d.off(); };
    for (let i = 0; i < waits.length; i += 4) await Promise.all(waits.slice(i, i + 4).map(run)); console.log(`  (저장하는 순간 종료 ${waits.length}번 중 ${kept}번은 마지막 기록까지 남음)`);
  },
  // 저장 공간 꽉 참: localStorage를 실제로 가득 채우고, IndexedDB까지 막은 경우도 봅니다.
  async full(url, errors) {
    const b = await L.launch(); let p = await L.phone(b, url, { errors, clock: false });
    await L.seed(p, { expenses: [exp('2026-12-01', '있던것', 1000)] });
    const fill = () => p.evaluate(() => { let s = 'x'.repeat(1 << 20), n = 0; for (;;) try { localStorage.setItem(`zz${n++}`, s); } catch { if (s.length < 8) break; s = s.slice(0, s.length >> 1); } });
    await fill(); await add(p, '꽉찬날', 5000); await sleep(700); ck('localStorage가 꽉 차도 IndexedDB에 저장', (await L.idb(p)).some((e) => e.merchant === '꽉찬날')); await L.reopen(p); await p.click('#nav-history'); await sleep(300); ck('다시 켜도 보임', /꽉찬날/.test(await p.innerText('main')));
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('zz')) localStorage.removeItem(k); }); await p.click('#nav-home'); await add(p, '비운뒤', 6000); await sleep(600); const a = await L.store(p, 'expenses'); ck('비운 뒤 저장: 모두 있음', a.length === 3 && (await L.idb(p)).length === 3, a.map((e) => e.merchant)); await p.context().close();
    p = await L.phone(b, url, { errors, clock: false, init: () => { window.__block = () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; }; } });
    await L.seed(p, { expenses: [exp('2026-12-01', '있던것', 1000)] }); await p.evaluate(() => window.__block()); await add(p, '못저장', 5000); await sleep(900); ck('둘 다 못 쓰면 반드시 알림', p.said.some((t) => /저장/.test(t)) || /저장(하지|되지|하지 못| 공간)/.test(await p.innerText('body')), p.said); await L.reopen(p); ck('못 써도 전에 있던 기록은 그대로', (await L.store(p, 'expenses')).length === 1); await b.close();
  },
  async big(url, errors) {
    const b = await L.launch(), p = await L.phone(b, url, { errors, clock: false }), T = Date.now(), list = Array.from({ length: 20000 }, (_, i) => ({ id: `b${i}`, type: i % 20 ? 'expense' : 'income', date: new Date(T - (i % 1825) * 864e5 + 324e5).toISOString().slice(0, 10), merchant: `가게${i % 300}`, amount: 100 + i, category: i % 20 ? ['식비', '교통', '쇼핑'][i % 3] : '급여·용돈', paymentMethod: '신용카드', memo: `메모 ${i}`, tags: i % 7 ? [] : ['여행'], createdAt: T - i }));
    await L.seed(p, { expenses: list }); await sleep(1500); const t = async (n, f, max) => { const a = Date.now(); await f(); const ms = Date.now() - a; ck(`2만 건 ${n} ${ms}ms`, ms < max, ms); };
    ck('2만 건 모두 있음', (await L.idb(p)).length === 20000 && sum(await L.store(p, 'expenses')) === sum(list));
    await t('다시 켜기', async () => { await p.reload(); await p.waitForSelector('#today-can'); }, 5000); await sleep(1500);
    await t('내역 열기', async () => { await p.click('#nav-history'); await p.waitForSelector('#history-filter-all'); }, 2500); await t('전체 보기', async () => { await p.click('#history-filter-all'); await p.waitForFunction(() => /총 20,?000건/.test(document.querySelector('main').innerText)); }, 4000); await t('분석 열기', async () => { await p.click('#nav-consulting'); await p.waitForSelector('#coach-insights'); }, 3000); await p.click('#nav-home'); await sleep(300); await t('다른 한마디', async () => { await p.click('[data-next]'); }, 800);
    await t('한 건 저장', async () => { await add(p, '이만하나', 12345); await p.waitForFunction(() => !document.querySelector('#btn-confirm-save-expense')); }, 5000); await sleep(1500); await L.reopen(p); await sleep(800); ck('저장 뒤 20,001건', (await L.idb(p)).length === 20001 && (await L.store(p, 'expenses')).length === 20001); await b.close();
  },
  // 일부러 깨뜨린 저장본
  async broken(url, errors) {
    const b = await L.launch(), list = [exp('2026-12-01', '하나', 1000), exp('2026-12-02', '둘', 2000), exp('2026-12-03', '셋', 3000)], SET = { apiKey: '', demoMode: true, theme: 'mint', persona: 'strict', customPersonaPrompt: '', coach: { name: '곰', speech: 'ban', nag: 3 }, freq: { expense: ['둘'], income: [] }, widgets: {} };
    const run = async (name, harm, check) => { const p = await L.phone(b, url, { errors, clock: false }); try { await L.seed(p, { expenses: list, settings: SET }); await add(p, '넷', 4000); await sleep(400); await p.goto('about:blank'); await p.goto(`${url}favicon.svg`); await p.evaluate(harm); await p.goto(url); await p.waitForSelector('#nav-home'); await sleep(1000); await check(p); } catch (e) { ck(name, false, e.message.slice(0, 300)); } await p.context().close(); };
    const all = (name) => async (p) => { const l = await L.store(p, 'expenses'), i = await L.idb(p); ck(`${name}: 네 건 모두 복구`, l?.length === 4 && i.length === 4 && sum(l) === -10000, [l?.length, i.length]); ck(`${name}: 예산·설정 유지`, (await L.store(p, 'budgets')).monthly === 1500000 && (await L.store(p, 'settings')).coach.name === '곰', await L.store(p, 'settings')); };
    const cut = (k) => new Function(`const v=localStorage.getItem('${k}');localStorage.setItem('${k}',v.slice(0,v.length/2))`);
    const jobs = [
      ['기록 글자가 반만 남음', cut('pocketbudget_expenses_v1')], ['기록이 빈칸', () => localStorage.setItem('pocketbudget_expenses_v1', '')], ['기록이 사라짐', () => localStorage.removeItem('pocketbudget_expenses_v1')], ['기록이 다른 모양', () => localStorage.setItem('pocketbudget_expenses_v1', '{"a":1}')],
      ['예산이 깨짐', cut('pocketbudget_budgets_v1')], ['설정이 깨짐', cut('pocketbudget_settings_v1')], ['localStorage가 통째로 사라짐', () => localStorage.clear()],
      ['IndexedDB가 통째로 사라짐', () => new Promise((r) => { const q = indexedDB.deleteDatabase('PocketBudgetPermanentDB'); q.onsuccess = q.onerror = q.onblocked = () => r(); })],
      ['짠이 기억이 깨짐', () => localStorage.setItem('pocketbudget_zzani_v1', '{"used":{"strict.easy":"x"')],
    ];
    for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(([n, f]) => run(n, f, all(n))));
    await run('이상한 짠이 설정', () => { const s = JSON.parse(localStorage.pocketbudget_settings_v1); s.coach = { name: 7, speech: {}, nag: '많이' }; s.freq = 'x'; localStorage.pocketbudget_settings_v1 = JSON.stringify(s); return new Promise((r) => { const q = indexedDB.deleteDatabase('PocketBudgetPermanentDB'); q.onsuccess = q.onerror = q.onblocked = () => r(); }); }, async (p) => { ck('이상한 짠이 설정: 기본값으로 동작', /짠이/.test(await p.innerText('#btn-home-persona-badge')), await p.innerText('#btn-home-persona-badge')); await p.click('#nav-add-expense'); ck('이상한 순서 설정에도 기록창 열림', !!(await p.$('#btn-close-add-modal'))); });
    await b.close();
  },
};
(async () => { const s = await L.serve(), errors = []; for (const [k, f] of Object.entries(PARTS)) if (!only || only === k) try { await f(s.url, errors); } catch (e) { ck(k, false, e.stack.slice(0, 500)); } ck('오류 0건', !errors.length, errors.slice(0, 5)); s.close(); L.done(`저장 ${only || '전체'}`); })();
