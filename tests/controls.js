// 기능 전수 점검: 화면 상태마다 보이는 모든 버튼·입력칸을 찾아 하나씩 새로 열어 실제로 누르고 결과를 표로 남깁니다.
// 실행: node tests/controls.js <조각> <전체 조각 수> <결과 폴더>   (tests/run.js가 나눠 돌리고 합칩니다)
const L = require('./lib'), { ck, exp } = L, fs = require('fs'), path = require('path');
const [part = 0, parts = 1, out] = [+process.argv[2] || 0, +process.argv[3] || 1, process.argv[4]], ONE = process.env.ONE;
const DAY = (n) => new Date(Date.UTC(2026, 11, 16 - n)).toISOString().slice(0, 10);
const LIST = [...Array.from({ length: 14 }, (_, i) => exp(DAY(i * 3), `가게${i % 4}`, 3000 + i * 700, ['식비', '카페·간식', '쇼핑'][i % 3], { n: i, tags: i % 4 ? [] : ['여행'] })), exp(DAY(30), '넷플릭스', 17000, '기타', { tags: ['매달'], n: 'm' }), exp(DAY(1), '월급', 2500000, '급여·용돈', { type: 'income' })];
const SMS = '점심 9천원\n커피 4500원\n택시 12,000원', c = async (p, ...qs) => { for (const q of qs) { await (typeof q === 'string' ? p.click(q) : q.first().click()); await p.go(250); } };
const manual = async (p) => { await c(p, '#nav-add-expense', '#add-tab-manual'); }, setting = (t) => (p) => c(p, '#btn-open-settings', `#settings-tab-${t}`);
const STATES = {
  '홈': async () => {}, '홈(예산 없음)': [async () => {}, { budgets: { ...L.BUDGET, monthly: 0, weekly: 0, daily: 0 } }], '홈(첫 실행)': [async () => {}, { expenses: [], budgets: { ...L.BUDGET, monthly: 0, weekly: 0, daily: 0 } }], '홈(예산 초과)': [async () => {}, { budgets: { ...L.BUDGET, monthly: 10000, weekly: 2000, daily: 300 } }],
  '홈 일주일': (p) => c(p, '#tab-period-week'), '홈 하루': (p) => c(p, '#tab-period-day'), '홈 지난달': (p) => c(p, '#btn-home-prev-month'), '홈 달력': (p) => c(p, '#btn-home-calendar'), '설치 안내': (p) => c(p, '#btn-open-install-guide'), '사용 방법': (p) => c(p, '#btn-help'),
  '내역': (p) => c(p, '#nav-history'), '내역 전체': (p) => c(p, '#nav-history', '#history-filter-all'), '내역 찾기 결과 없음': async (p) => { await c(p, '#nav-history'); await p.fill('#input-history-search', '없는가게'); await p.go(); }, '내역 고치기': (p) => c(p, '#nav-history', p.locator('[aria-label$=" 수정"]')),
  '분석': (p) => c(p, '#nav-consulting'), '분석 지난달': (p) => c(p, '#nav-consulting', '#stats-1'), '분석 자세한 조언': async (p) => { await c(p, '#nav-consulting', '#btn-generate-consulting'); await p.go(2500); }, '분석 직접 쓰기': (p) => c(p, '#nav-consulting', '#consulting-persona-custom'),
  '적기': manual, '적기(다 채움)': async (p) => { await manual(p); await p.fill('#input-expense-amount', '12000'); await p.fill('#input-expense-merchant', '분식'); await p.fill('#input-expense-tag', '점심'); await p.go(); }, '적기 수입': async (p) => { await manual(p); await c(p, '#tx-type-income'); }, '적기 순서 바꾸기': async (p) => { await manual(p); await c(p, '#btn-freq-order'); }, '적기 결제 수단 추가': async (p) => { await manual(p); await c(p, '#btn-toggle-inline-pm'); },
  '적기 문자': (p) => c(p, '#nav-add-expense', '#add-tab-sms'), '적기 문자 여러 건': async (p) => { await c(p, '#nav-add-expense', '#add-tab-sms'); await p.fill('#input-sms-text', SMS); await c(p, '#btn-parse-sms'); }, '적기 사진': (p) => c(p, '#nav-add-expense', '#add-tab-photo'),
  '예산': (p) => c(p, '#btn-open-budget-modal'), '예산 각각 입력': (p) => c(p, '#btn-open-budget-modal', '#budget-mode-custom'), '예산 분류별': (p) => c(p, '#btn-open-budget-modal', '#budget-tab-caps'),
  '설정 분류·카드': setting('custom'), '설정 분류 고치기': async (p) => { await setting('custom')(p); await c(p, p.locator('[aria-label="식비 수정"]')); }, '설정 백업': setting('data'), '설정 화면': setting('theme'), '설정 도우미': setting('ai'), '설정 도우미 직접 쓰기': async (p) => { await setting('ai')(p); await c(p, '#persona-option-custom'); }, '설정 구글 AI(열기만)': async (p) => { await setting('ai')(p); await c(p, p.getByText('고급 설정: 구글 AI 연결')); },
};
const TAKE = 'button,input,select,textarea,a[href]';
/** 지금 화면에서 누를 수 있는 것들 */
const list = (p) => p.evaluate((TAKE) => { const D = [...document.querySelectorAll('[role=dialog]')].at(-1) || document.querySelector('[data-theme]'); return [...D.querySelectorAll(TAKE)].filter((e) => { const r = e.getClientRects()[0]; return r && r.width > 1 && r.height > 1; }).map((e, i) => { e.dataset.n = i; return { i, id: e.id, kind: e.tagName === 'BUTTON' ? '버튼' : e.tagName === 'A' ? '링크' : e.tagName === 'SELECT' ? '고르기' : e.type === 'checkbox' ? '체크' : e.type === 'date' ? '날짜칸' : '입력칸', name: (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.placeholder || e.title || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), off: e.disabled, on: e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-current') === 'page' || e.getAttribute('aria-checked') === 'true' }; }); }, TAKE);
const snap = (p) => p.evaluate(() => { const o = {}; for (const k of ['expenses', 'budgets', 'categories', 'payment_methods', 'settings']) o[k] = localStorage.getItem(`pocketbudget_${k}_v1`); const d = [...document.querySelectorAll('[role=dialog]')], a = document.activeElement; return { store: o, dialogs: d.length, head: d.at(-1)?.querySelector('h2,h3')?.textContent.trim() || '', lines: document.body.innerText.split('\n').map((t) => t.trim()).filter(Boolean), html: document.body.innerHTML.replace(/ data-n="\d+"/g, ''), y: scrollY, wide: document.documentElement.scrollWidth - innerWidth, vals: [...document.querySelectorAll('input,select,textarea')].map((e) => e.value).join('|'), focus: a?.id || '' }; });
const KO = { expenses: '기록', budgets: '예산', categories: '분류', payment_methods: '결제 수단', settings: '설정' };
const VALUES = [['정상값', '12000', '점심 밥'], ['빈칸', '', ''], ['아주 큰 값', '99999999999999', '가'.repeat(300)], ['0', '0', '0'], ['이모지·특수문자', '😀<b>&"\'', '😀<img src=x onerror=alert(1)>&"\'{can}$&'], ['음수·글자', '-5만abc', '-1']];
const describe = (a, b, ev) => { const r = [...ev], st = Object.keys(KO).filter((k) => a.store[k] !== b.store[k]).map((k) => KO[k]); if (b.dialogs > a.dialogs) r.push(`'${b.head}' 창 열림`); if (b.dialogs < a.dialogs) r.push('창 닫힘'); if (st.length) r.push(`${st.join('·')} 저장됨`); const seen = new Set(a.lines), n = b.lines.filter((t) => !seen.has(t)); if (n.length && b.dialogs <= a.dialogs) r.push(`새로 보임: ${n.slice(0, 2).join(' / ').slice(0, 60)}`); if (!r.length && a.vals !== b.vals) r.push('입력칸 값이 채워짐'); if (!r.length && a.html !== b.html) r.push('선택 표시가 바뀜'); if (!r.length && a.y !== b.y) r.push('화면이 이동함'); if (!r.length && a.focus !== b.focus && b.focus.startsWith('input')) r.push(`입력칸(${b.focus})으로 이동`); return r; };
const wrong = (s) => { const t = s.lines.join('\n').match(/.{0,20}(undefined|NaN|\[object|Infinity).{0,20}/); if (t) return `이상한 글자: ${t[0]}`; if (s.wide > 1) return `가로로 ${s.wide}px 넘침`; const ex = JSON.parse(s.store.expenses || '[]'); if (ex.some((e) => !(Number.isInteger(e.amount) && e.amount > 0 && e.merchant && e.category && /^\d{4}-\d\d-\d\d$/.test(e.date)))) return '망가진 기록이 저장됨'; const b = JSON.parse(s.store.budgets || '{}'); if ([b.monthly, b.weekly, b.daily].some((v) => !(Number.isFinite(v) && v >= 0))) return '망가진 예산이 저장됨'; return ''; };
(async () => {
  const s = await L.serve(), b = await L.launch(), rows = [], jobs = Object.entries(STATES).filter(([k]) => !ONE || k.includes(ONE));
  const visit = async ([state, def], order) => {
    let turn = order; const [go, data] = Array.isArray(def) ? def : [def, {}], errors = [];
    const p = await L.phone(b, s.url, { errors, init: () => { delete window.showSaveFilePicker; } }); let ev = []; p.on('download', (d) => ev.push(`파일 내려받기: ${d.suggestedFilename()}`)); p.on('filechooser', () => ev.push('파일 고르는 창 열림')); p.context().on('page', (q) => { if (q !== p) { ev.push('새 창 열림'); q.close().catch(() => {}); } });
    const fresh = async () => { p.said.length = 0; // 앱이 없는 같은 주소의 파일로 옮겨 앞 화면을 완전히 끝낸 뒤 기록을 심습니다.
      await p.goto(`${s.url}favicon.svg`); await p.evaluate(async ([ex, bu]) => { localStorage.clear(); localStorage.pocketbudget_expenses_v1 = JSON.stringify(ex); localStorage.pocketbudget_budgets_v1 = JSON.stringify(bu); await new Promise((r) => { const q = indexedDB.deleteDatabase('PocketBudgetPermanentDB'); q.onsuccess = q.onerror = r; }); }, [data.expenses || LIST, data.budgets || L.BUDGET]);
      await p.goto(s.url); await p.waitForSelector('#nav-home'); await p.waitForTimeout(60); await p.go(900); await go(p); await p.go(200); return list(p); };
    let all; try { all = await fresh(); } catch (e) { ck(`${state} 열기`, false, e.message.slice(0, 200)); await p.context().close(); return; }
    // 달력 날짜 칸은 같은 단추이므로 기록 있는 날·없는 날·첫날·마지막 날만 누릅니다.
    const cal = all.filter((e) => /^cal-/.test(e.id)), keep = new Set([cal[0], cal[14], cal[15], cal.at(-1)].filter(Boolean).map((e) => e.i)), todo = all.filter((e) => !/^cal-/.test(e.id) || keep.has(e.i));
    for (const e of todo) {
      const field = /칸$/.test(e.kind) && e.kind !== '날짜칸', tries = field ? VALUES : e.kind === '날짜칸' ? [['정상 날짜', DAY(5)], ['빈칸', ''], ['먼 미래', '2099-12-31']] : [['누르기']];
      for (const [label, num, text] of tries) {
        if (turn++ % parts !== part) continue; const at = `${state} › ${e.name || e.id} [${label}]`; let res = '', ok = true; ev = []; errors.length = 0;
        if (e.off) { rows.push([state, e.kind, e.name || e.id, label, '꺼져 있음(지금은 쓸 수 없는 단추)', '통과']); continue; }
        try {
          const now = await fresh(), x = now[e.i]; if (!x || x.name !== e.name) throw Error(`다시 열었을 때 화면이 다름: ${x?.name}`); const q = p.locator(`[data-n="${e.i}"]`), a = await snap(p);
          if (field || e.kind === '날짜칸') {
            const money = e.kind === '입력칸' && await q.evaluate((n) => /amount|budget|cap/.test(n.id) || n.inputMode === 'numeric' || n.inputMode === 'decimal'); await q.fill(e.kind === '날짜칸' ? num : money ? num : text); await p.go(200); const v = await q.inputValue().catch(() => ''); await q.blur().catch(() => {}); await p.go(200);
            const near = { 'input-custom-cat-name': '#btn-save-custom-cat', 'input-custom-cat-emoji': '#btn-save-custom-cat', 'input-settings-pm-name': '#btn-settings-add-pm', 'input-inline-pm-name': '#btn-save-inline-pm', 'input-expense-tag': '#btn-add-tag' }[e.id], save = p.locator(near || '[role=dialog] :is(#btn-confirm-save-expense,#btn-save-budget,#btn-parse-sms,#btn-batch-save)').last(); let more = ''; if (await save.count() && await save.isEnabled()) { await save.click(); await p.go(500); more = ` → '${(await save.count()) ? '저장 단추 누름' : '저장하고 닫힘'}'`; }
            const z = await snap(p); res = `칸에 '${v.slice(0, 24)}${v.length > 24 ? `…(${v.length}자)` : ''}'${more}; ${describe(a, z, [...ev, ...p.said.map((t) => `안내: ${t.slice(0, 50)}`)]).join(', ') || '저장된 것 없음'}`; const w = wrong(z); if (w) { ok = false; res += ` ⚠ ${w}`; }
          } else if (e.kind === '고르기') { const o = await q.evaluate((n) => n.options[n.options.length - 1].value); await q.selectOption(o); await p.go(300); const z = await snap(p); res = describe(a, z, ev).join(', ') || `마지막 항목(${o})이 선택됨`; const w = wrong(z); if (w) { ok = false; res += ` ⚠ ${w}`; }
          } else {
            await q.click({ timeout: 4000 }); await p.go(500); await p.waitForTimeout(/export|save|import|photo|install/.test(e.id) ? 250 : 20); const z = await snap(p), r = describe(a, z, [...ev, ...p.said.map((t) => `물음·안내: ${t.replace(/\s+/g, ' ').slice(0, 60)}`)]); res = r.join(', '); if (!res) { if (e.on || /^색상 /.test(e.name) || /^(mini-card-|nav-|tab-|history-filter-|settings-tab-|add-tab-|stats-|budget-|tx-type|text-size|theme-|persona-|coach-|consulting-|restore-mode|income-)/.test(e.id)) res = '이미 선택된 상태라 그대로'; else { ok = false; res = '⚠ 아무 변화 없음'; } } const w = wrong(z); if (w) { ok = false; res += ` ⚠ ${w}`; }
          }
          if (errors.length) { ok = false; res += ` ⚠ 오류: ${errors[0].slice(0, 120)}`; }
        } catch (x) { ok = false; res = `⚠ ${x.message.split('\n')[0].slice(0, 160)}`; }
        ck(at, ok, res); rows.push([state, e.kind, e.name || e.id, label, res, ok ? '통과' : '실패']);
      }
    }
    await p.context().close();
  };
  let next = 0; await Promise.all(Array.from({ length: +process.env.TABS || 2 }, async () => { while (next < jobs.length) { const n = next++; await visit(jobs[n], n); } }));
  if (out) fs.writeFileSync(path.join(out, `controls-${part}.json`), JSON.stringify(rows)); await b.close(); s.close(); L.done(`전수 점검 ${part + 1}/${parts}`);
})();
