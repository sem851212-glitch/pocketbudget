// 무작위 사용 검사(안드로이드 Monkey 방식): 고정 시드로 무작위 터치·입력 + 날짜 넘기기 + 급여일 바꾸기. 같은 시드면 같은 순서로 다시 나옵니다.
// 실행: node tests/monkey.js [시드,시드…] [터치 수]     실패하면 그 시드를 그대로 다시 실행하세요.
const L = require('./lib'), { ck, exp } = L, crypto = require('crypto');
const seeds = (process.argv[2] || '101,202,303,404').split(',').map(Number), COUNT = +process.argv[3] || 1500, STEP = 50;
const inPage = async ([seed, count, home]) => {
  const M = (window.__m ||= { s: seed, log: [], ask: [], bad: [] }), rnd = (n) => { M.s = (M.s * 48271) % 2147483647; return M.s % n; }, pick = (a) => a[rnd(a.length)], tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  const vis = (e) => { const r = e.getClientRects()[0]; return r && r.width > 0 && r.height > 0; }, bad = (t) => { if (M.bad.length < 6) M.bad.push(`${t} ← ${M.log.slice(-8).join(' > ')}`); };
  window.confirm = (t) => { M.ask.push(t); const all = /모두|전체|처음/.test(t) && /지우|삭제|초기화/.test(t); return home ? true : all ? rnd(12) === 0 : rnd(3) > 0; }; window.alert = (t) => { M.ask.push(t); };
  const set = (e, v) => { const P = e.tagName === 'SELECT' ? HTMLSelectElement : e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
  const top = () => [...document.querySelectorAll('[role=dialog]')].at(-1) || document.querySelector('[data-theme]');
  if (home) { for (let i = 0; i < 12; i++) { const d = document.querySelectorAll('[role=dialog]'); if (!d.length) break; const x = [...[...d].at(-1).querySelectorAll('button')].find((b) => /닫기/.test(b.getAttribute('aria-label') || b.textContent) || b.textContent.trim() === '✕'); if (!x) { bad('닫을 수 없는 창'); break; } x.click(); await tick(); await tick(); } return M; }
  const TEXT = ['', '점심', '스타벅스', '😀🎉', '<b>x</b>', "'따옴표\"", '아주아주아주아주아주아주아주아주 긴 이름의 가게입니다', '{can}^$&', '월급', '여행, 친구 #맛집', '  '], NUM = ['', '0', '1', '4500', '12000+3500', '1000-5000', '99999999999', '-5', '3만원', '12,000', 'abc', '10000'];
  const SMS = ['[Web발신]\n신한카드(1234)승인 홍*동 12,000원 일시불 12/15 12:30 김밥천국', '점심 9천원\n커피 4500원\n어제 택시 12,000원', '[Web발신]\nKB국민카드 1234 승인 홍*동 4,500원 12/15 13:00 스타벅스\n[Web발신]\nKB국민카드 1234 승인취소 홍*동 4,500원 12/15 13:10 스타벅스', '인증번호 123456', '아무 글'];
  for (let i = 0; i < count; i++) {
    const D = top(); if (!D) { bad('화면이 사라짐'); break; }
    const skip = (b) => /btn-export|import|install|cloud-file|pick-photo|gallery|camera/.test(b.id) || /구글 AI|앱 설치|설치하기|사진 고르기|촬영|불러오기|연결/.test(b.textContent) || b.type === 'file' || b.type === 'password' || /api/i.test(b.id);
    const all = [...D.querySelectorAll('button,input,select,textarea,label')].filter((b) => !b.disabled && vis(b) && !skip(b)); if (!all.length) { bad('누를 것이 없음'); break; }
    const fields = all.filter((b) => /INPUT|SELECT|TEXTAREA/.test(b.tagName) && b.type !== 'checkbox'), btn = all.filter((b) => b.tagName === 'BUTTON' || b.type === 'checkbox');
    const e = fields.length && rnd(3) === 0 ? pick(fields) : btn.length ? pick(btn) : pick(all), name = (e.id || e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 24);
    if (/초기화|모두 지우|처음부터/.test(e.textContent) && rnd(10)) continue;
    if (/INPUT|TEXTAREA/.test(e.tagName) && e.type !== 'checkbox') { let v = e.type === 'date' ? new Date(Date.now() + 324e5 + (rnd(80) - 70) * 864e5).toISOString().slice(0, 10) : e.id === 'input-sms-text' ? pick(SMS) : /amount|budget|limit|cap/.test(e.id) || e.inputMode === 'numeric' ? pick(NUM) : pick(TEXT); if (e.type === 'date' && rnd(12) === 0) v = ''; e.focus(); set(e, v); if (rnd(2)) e.blur(); M.log.push(`${name}=${v.slice(0, 14)}`); }
    else if (e.tagName === 'SELECT') { const o = [...e.options]; const v = pick(o).value; set(e, v); M.log.push(`${name}→${v}`); }
    else { e.click(); M.log.push(name); }
    await tick(); if (i % 5 === 0) await tick();
    const t = document.body.innerText; if (/undefined|NaN|\[object|Infinity/.test(t)) bad(`이상한 글자 ${t.match(/.{0,20}(?:undefined|NaN|\[object|Infinity).{0,20}/)?.[0]}`);
    if (document.documentElement.scrollWidth > innerWidth + 1) bad(`가로로 넘침 ${document.documentElement.scrollWidth}`);
  }
  return M;
};
/** 화면마다 보이는 숫자를 저장된 기록에서 따로 셈한 값과 비교합니다. */
const audit = async (p) => p.evaluate(async () => {
  const PB = await import('./assets/pb-logic.js'), g = (k) => JSON.parse(localStorage.getItem(`pocketbudget_${k}_v1`)), out = [], T = (q) => document.querySelector(q)?.innerText.replace(/\s+/g, ' ') ?? null, tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }), won = (n) => `${n.toLocaleString('ko-KR')}원`, go = async (q) => { document.querySelector(q)?.click(); for (let i = 0; i < 4; i++) await tick(); };
  const ex = g('expenses') || [], b = g('budgets'), now = new Date(), key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`, day = key(now), per = PB.period(now), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7), sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const spent = (a, z) => ex.filter((e) => e.type !== 'income' && e.date >= a && e.date <= z).reduce((s, e) => s + e.amount, 0), W = { month: spent(per.startKey, per.endKey), week: spent(key(mon), key(sun)), day: spent(day, day) }, eq = (n, a, z) => { if (a !== z) out.push(`${n}: 화면 ${a} ≠ 기록 ${z}`); };
  await go('#nav-home'); if (document.querySelector('#btn-home-reset-current-month')) await go('#btn-home-reset-current-month');
  const nb = !b || (!b.monthly && !b.weekly && !b.daily), left = {};
  for (const k of ['month', 'week', 'day']) { await go(`#tab-period-${k}`); if (k === 'month' && document.querySelector('#btn-home-reset-current-month')) await go('#btn-home-reset-current-month'); eq(`홈 ${k} 지출`, T('#main-spent-amount'), won(W[k])); const amt = +T('#main-remaining-amount').replace(/\D/g, ''); left[k] = /초과/.test(T('#main-remaining-label')) ? -amt : amt; if (!nb && !b.rolloverEnabled && b.incomePolicy === 'separate') eq(`홈 ${k} 남은 돈`, left[k], b[`${k === 'day' ? 'dai' : k === 'week' ? 'week' : 'month'}ly`] - W[k]); }
  await go('#tab-period-month'); if (nb) { if (T('#today-can-card')) out.push('예산이 없는데 오늘 카드'); } else eq('오늘 쓸 수 있는 돈', T('#today-can'), won(Math.max(0, Math.min(...[['month', b.monthly], ['week', b.weekly], ['day', b.daily]].filter(([k, v]) => v > 0 || W[k] > 0).map(([k]) => left[k]))))); // 0원은 '정하지 않은 예산'이라 셈에서 뺍니다(한 달 5원이면 하루 몫이 0원).
  await go('#nav-history'); await go('#history-filter-all'); const n = (T('main').match(/총 ([\d,]+)건/) || [])[1]; if (n !== undefined && !T('main').includes('검색')) eq('내역 건수', +n.replace(/,/g, ''), ex.length);
  await go('#nav-consulting'); await go('#stats-0'); eq('분석 지출', T('#stats-spent'), won(W.month)); await go('#nav-home');
  if (new Set(ex.map((e) => e.id)).size !== ex.length) out.push('같은 번호의 기록'); for (const e of ex) if (!(Number.isInteger(e.amount) && e.amount > 0 && /^\d{4}-\d\d-\d\d$/.test(e.date) && e.merchant && e.category)) { out.push(`망가진 기록 ${JSON.stringify(e)}`); break; }
  return { out, n: ex.length, plan: JSON.stringify(b?.period || {}).slice(0, 80) };
});
const run = async (b, url, seed) => {
  const errors = [], p = await L.phone(b, url, { errors, at: '2026-12-16T10:00:00+09:00', init: `{let s=${seed};Math.random=()=>{s=(s*48271)%2147483647;return s/2147483647}}` }), list = []; let q = seed; const rnd = (n) => { q = (q * 16807) % 2147483647; return q % n; };
  for (let i = 0; i < 120; i++) list.push(exp(new Date(Date.UTC(2026, 11, 16 - i)).toISOString().slice(0, 10), i % 11 ? `가게${i % 9}` : '월급', 1000 + i * 137, i % 11 ? ['식비', '카페·간식', '쇼핑'][i % 3] : '급여·용돈', { type: i % 11 ? 'expense' : 'income', n: i })); await L.seed(p, { expenses: list });
  const plans = new Set(); let done = 0, m, days = 0, checks = 0;
  try {
    while (done < COUNT) {
      m = await Promise.race([p.evaluate(inPage, [seed, STEP, false]), new Promise((_, r) => setTimeout(() => r(Error('멈춤(20초)')), 20000))]); done += STEP; await p.clock.runFor(700);
      if (done % 100 === 0) { m = await p.evaluate(inPage, [seed, 0, true]); await p.clock.runFor(700); await p.waitForTimeout(30); const a = await audit(p); checks++; plans.add(a.plan); if (a.out.length) { ck(`시드 ${seed}, ${done}번째: 화면 숫자`, false, `${a.out.join(' | ')} ← ${m.log.slice(-10).join(' > ')}`); break; } const db = await L.idb(p); if (db.length !== a.n) { await p.waitForTimeout(300); const d2 = await L.idb(p); if (d2.length !== a.n) { ck(`시드 ${seed}, ${done}번째: 두 저장소`, false, [a.n, d2.length]); break; } } }
      if (done % 300 === 0) { const n = 1 + rnd(25); days += n; for (let d = n; d > 0; d -= 10) await p.clock.fastForward(Math.min(d, 10) * 864e5); /* 도구의 한계(한 번에 24.8일)를 넘지 않게 나눔 */ await p.clock.runFor(61000); }
      if (done % 200 === 0) { // 급여일을 바꿉니다(화면에서).
        await p.click('#btn-open-budget-modal'); await p.clock.runFor(300); const sel = p.locator('#budget-period select').first(); if (await sel.count()) { const v = await sel.evaluate((e, n) => e.options[n % e.options.length].value, rnd(1000)); await sel.selectOption(v); await p.clock.runFor(100); } const u = await p.$('#input-budget-monthly'); if (u && !(await u.inputValue())) await u.fill('500000'); await p.click('#btn-save-budget'); await p.clock.runFor(500); await p.evaluate(inPage, [seed, 0, true]); await p.clock.runFor(300);
      }
      if (done % 700 === 0) { await p.reload(); await p.waitForSelector('#nav-home'); await p.waitForTimeout(150); await p.clock.runFor(900); await p.evaluate((v) => { window.__m = v; }, m); }
    }
  } catch (e) { ck(`시드 ${seed}, ${done}번째`, false, `${e.message.slice(0, 300)} ← ${(await p.evaluate(() => window.__m?.log.slice(-10).join(' > ')).catch(() => ''))}`); }
  ck(`시드 ${seed}: 오류 0건`, !errors.length, errors.slice(0, 3)); ck(`시드 ${seed}: 이상한 화면 0건`, !m?.bad.length, m?.bad); const h = crypto.createHash('sha1').update(m?.log.join('|') || '').digest('hex').slice(0, 10);
  console.log(`  시드 ${seed}: 터치·입력 ${m?.log.length}번, 날짜 ${days}일 넘김, 예산 기간 ${plans.size}가지, 화면 대조 ${checks}번, 순서 확인값 ${h}`); await p.context().close(); return h;
};
(async () => { const s = await L.serve(), b = await L.launch(); if (process.argv[4] === 'same') { const [x, y] = await Promise.all([run(b, s.url, seeds[0]), run(b, s.url, seeds[0])]); ck(`시드 ${seeds[0]}을 두 번 돌리면 같은 순서`, x === y, [x, y]); } else await Promise.all(seeds.map((v) => run(b, s.url, v))); await b.close(); s.close(); L.done(`무작위 사용 ${seeds.join(' ')}`); })();
