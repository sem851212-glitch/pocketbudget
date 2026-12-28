// 환경 검사: 좁은 화면·큰 글자·어두운 화면, 아이폰·안드로이드 흉내, 오프라인, 날짜 경계(한국시간)
// 실행: node tests/env.js [look|offline|time]
const L = require('./lib'), { ck, exp, won } = L, { devices } = require('playwright'), only = process.argv[2], T = (p, q) => p.innerText(q);
const SET = (x) => ({ apiKey: '', demoMode: true, theme: 'butter', persona: 'cheer', customPersonaPrompt: '', widgets: { aiBriefing: true, miniSummary: true, donutChart: true, recentList: true }, ...x });
const LONG = '아주아주긴가게이름'.repeat(9), DATA = [exp('2026-12-16', LONG, 99999999999, '식비'), exp('2026-12-15', 'Supercalifragilisticexpialidocious'.repeat(3), 123456789, '쇼핑', { memo: 'https://example.com/' + 'a'.repeat(120), tags: ['가'.repeat(30)] }), ...Array.from({ length: 12 }, (_, i) => exp(`2026-12-${String(14 - i).padStart(2, 0)}`, `가게${i % 3}`, 4500 + i, '카페·간식', { n: i })), exp('2026-12-10', '넷플릭스', 17000, '기타', { tags: ['매달'] }), exp('2026-12-01', '월급', 99999999999, '급여·용돈', { type: 'income' })];
const SCREENS = { 홈: ['#nav-home'], 내역: ['#nav-history'], 분석: ['#nav-consulting'], 자세히: ['#nav-consulting', '#btn-generate-consulting'], 적기: ['#nav-add-expense', '#add-tab-manual'], 순서: ['#nav-add-expense', '#add-tab-manual', '#btn-freq-order'], 문자: ['#nav-add-expense', '#add-tab-sms'], 사진: ['#nav-add-expense', '#add-tab-photo'], 예산: ['#btn-open-budget-modal'], 분류예산: ['#btn-open-budget-modal', '#budget-tab-caps'], 분류카드: ['#btn-open-settings', '#settings-tab-custom'], 백업: ['#btn-open-settings', '#settings-tab-data'], 화면: ['#btn-open-settings', '#settings-tab-theme'], 도우미: ['#btn-open-settings', '#settings-tab-ai'], 직접쓰기: ['#btn-open-settings', '#settings-tab-ai', '#persona-option-custom'], 도움말: ['#btn-help'] };
/** 넘침·가려짐·너무 작은 단추·읽기 어려운 색을 찾습니다. */
const inspect = (p) => p.evaluate(() => {
  const out = [], D = [...document.querySelectorAll('[role=dialog]')].at(-1) || document.querySelector('[data-theme]'), W = innerWidth, name = (e) => (e.id || e.textContent.trim()).slice(0, 24);
  if (document.documentElement.scrollWidth > W + 1) out.push(`화면이 ${document.documentElement.scrollWidth - W}px 넘침`);
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; }, lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const e of D.querySelectorAll('button,input,select,textarea,p,span,h1,h2,h3,b,strong,li')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; let sc = false; for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)&&q.scrollWidth>q.clientWidth+1) { sc = true; break; }
    if (!sc && (r.right > W + 1 || r.left < -1)) out.push(`화면 밖: ${name(e)}`);
    const s = getComputedStyle(e); if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 2 && s.overflow === 'visible' && !e.matches('.pb-hit,[aria-label$=삭제],[aria-label$=수정]') && !/^cal-/.test(e.id) && e.textContent.trim() && !e.querySelector('svg') && !sc) out.push(`단추 글자 넘침: ${name(e)}`);
    if (![...e.childNodes].some((n) => n.nodeType === 3 && /[가-힣A-Za-z0-9]/.test(n.nodeValue)) || e.disabled || e.closest(':disabled')) continue;
    let bg = null, op = 1; const stack = []; for (let q = e; q; q = q.parentElement) { const z = getComputedStyle(q); op *= +z.opacity; if (z.backgroundImage !== 'none') { bg = 'img'; break; } const c = rgb(z.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] > 0.99) break; } } if (bg === 'img' || !stack.length || stack.at(-1)[3] < 0.99) continue;
    let base = stack.pop().slice(0, 3); while (stack.length) { const c = stack.pop(); base = base.map((v, i) => v * (1 - c[3]) + c[i] * c[3]); } const f = rgb(s.color), al = f[3] * op, fg = base.map((v, i) => v * (1 - al) + f[i] * al), a = lum(fg), b = lum(base), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < 3) out.push(`흐린 글자 ${k.toFixed(1)}: ${name(e)}`);
  }
  return [...new Set(out)].slice(0, 6);
});
const PARTS = {
  async look(url, errors, b) {
    const { defaultBrowserType: _a, ...iphone } = devices['iPhone SE'], { defaultBrowserType: _b, ...galaxy } = devices['Galaxy S9+'], CASES = [['320px·큰 글자·어두움', { viewport: { width: 320, height: 568 } }, SET({ theme: 'dark', textSize: 'big', largeText: true }), true], ['아이폰 흉내', iphone, SET({ theme: 'classic', persona: 'strict' }), false], ['안드로이드 흉내·어두움', galaxy, SET({ theme: 'dark', persona: 'analyst' }), false], ['360px·큰 글자', { viewport: { width: 360, height: 640 } }, SET({ persona: 'short' }), true]];
    await Promise.all(CASES.map(async ([name, ctx, settings, big]) => {
      const p = await L.phone(b, url, { errors, ctx }); await L.seed(p, { expenses: DATA, settings, budgets: { ...L.BUDGET, categoryLimits: { 쇼핑: 1000 } } });
      if (big) { await p.click('#btn-open-settings'); await p.go(); await p.click('#settings-tab-theme'); await p.click('#text-size-big'); await p.go(); await L.reopen(p); }
      ck(`${name}: 글자 크기`, (await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) > 16 || document.documentElement.outerHTML.slice(0, 600).includes('big') || !!document.querySelector('[data-text=big],[data-size=big],.text-big'))) === big || !big);
      for (const [n, path] of Object.entries(SCREENS)) { try { await L.reopen(p); await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' }); for (const q of path) { await p.click(q); await p.go(350); } if (n === '자세히') await p.go(2500); const r = await inspect(p); ck(`${name} › ${n}`, !r.length, r); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${name}-${n}.png` }); } catch (e) { ck(`${name} › ${n}`, false, e.message.slice(0, 200)); } }
      await p.context().close();
    }));
  },
  async offline(url, errors, b) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }), p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40000 });
    await c.setOffline(true); await p.reload(); await p.waitForSelector('#nav-home'); ck('인터넷 없이 켜짐', !(await p.evaluate(() => navigator.onLine))); const add = async (a, m) => { await p.click('#nav-add-expense'); await p.click('#add-tab-manual'); await p.fill('#input-expense-amount', a); await p.fill('#input-expense-merchant', m); await p.click('#btn-confirm-save-expense'); await p.waitForTimeout(400); };
    await add('12000+500', '오프라인집'); await p.click('#nav-add-expense'); await p.click('#add-tab-sms'); await p.fill('#input-sms-text', '점심 9천원\n커피 4500원'); await p.click('#btn-parse-sms'); await p.click('#btn-batch-save'); await p.waitForTimeout(500); await p.click('#btn-open-budget-modal'); await p.fill('#input-budget-monthly', '900000'); await p.click('#btn-save-budget'); await p.waitForTimeout(300); const a = await T(p, '#ai-briefing-text'); await p.click('[data-next]'); await p.waitForTimeout(200); ck('인터넷 없이 짠이가 말함', a.length > 5 && a !== await T(p, '#ai-briefing-text')); await p.click('#nav-consulting'); ck('인터넷 없이 분석·생활 요령', (await T(p, '#coach-tip')).length > 10 && !!(await p.$('#coach-insights')));
    await p.reload(); await p.waitForSelector('#nav-home'); const l = await L.store(p, 'expenses'); ck('인터넷 없이 저장한 3건 유지', l.length === 3 && l.reduce((s, e) => s + e.amount, 0) === 26000, l.map((e) => e.amount)); ck('글꼴도 기기 안의 것', await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((f) => /Pretendard/.test(f.family) && f.status === 'loaded'); })); await c.setOffline(false); await p.reload(); ck('다시 연결해도 그대로', (await L.store(p, 'expenses')).length === 3); await c.close();
  },
  // 날짜 경계: 화면을 켜 둔 채 자정을 넘깁니다. 시간대는 한국시간입니다.
  async time(url, errors, b) {
    const B = { ...L.BUDGET, mode: 'custom', monthly: 1000000, weekly: 300000, daily: 50000 };
    const night = async (name, at, before, after, x = {}) => {
      const p = await L.phone(b, url, { errors, at }); await L.seed(p, { expenses: x.ex, budgets: { ...B, ...x.bu } }); const see = async () => { const r = {}; for (const k of ['day', 'week', 'month']) { await p.click(`#tab-period-${k}`); await p.go(200); r[k] = +(await T(p, '#main-spent-amount')).replace(/\D/g, ''); } r.can = +(await T(p, '#today-can')).replace(/\D/g, ''); return r; };
      const a = await see(); ck(`${name}: 자정 전`, JSON.stringify(a) === JSON.stringify(before), [a, before]); await p.go(40000); await p.waitForTimeout(100); await p.go(1000); const z = await see(); ck(`${name}: 자정 뒤(켜 둔 채)`, JSON.stringify(z) === JSON.stringify(after), [z, after]);
      await p.click('#nav-add-expense'); await p.go(); await p.click('#add-tab-manual'); await p.go(); const d = await p.inputValue('#input-expense-date'), t = await p.evaluate(() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, 0)}-${String(n.getDate()).padStart(2, 0)}`; }); ck(`${name}: 새 기록 날짜는 새 날(한국시간)`, d === t && d === x.next, [d, t]); await p.context().close();
    };
    const E = (d, a) => exp(d, `${d}가게`, a);
    await Promise.all([
      night('연말', '2026-12-31T23:59:30+09:00', { day: 10000, week: 30000, month: 60000, can: 40000 }, { day: 0, week: 30000, month: 0, can: 50000 }, { next: '2027-01-01', ex: [E('2026-12-31', 10000), E('2026-12-28', 20000), E('2026-12-02', 30000)] }),
      night('월말(30일)', '2026-11-30T23:59:30+09:00', { day: 60000, week: 60000, month: 90000, can: 0 }, { day: 0, week: 60000, month: 0, can: 50000 }, { next: '2026-12-01', ex: [E('2026-11-30', 60000), E('2026-11-02', 30000)] }),
      night('일요일→월요일', '2026-12-20T23:59:30+09:00', { day: 5000, week: 295000, month: 295000, can: 5000 }, { day: 0, week: 0, month: 295000, can: 50000 }, { next: '2026-12-21', ex: [E('2026-12-20', 5000), E('2026-12-15', 290000)] }),
      night('윤년 2월', '2028-02-29T23:59:30+09:00', { day: 1000, week: 1000, month: 3000, can: 49000 }, { day: 0, week: 1000, month: 0, can: 50000 }, { next: '2028-03-01', ex: [E('2028-02-29', 1000), E('2028-02-01', 2000)] }),
      night('급여일 25일', '2026-12-24T23:59:30+09:00', { day: 7000, week: 7000, month: 107000, can: 43000 }, { day: 0, week: 7000, month: 0, can: 50000 }, { next: '2026-12-25', bu: { period: { payDay: 25, weekend: false, ranges: [] } }, ex: [E('2026-12-24', 7000), E('2026-11-25', 100000), E('2026-11-24', 400000)] }),
      night('세계 표준시로는 전날', '2026-12-16T08:30:00+09:00', { day: 3000, week: 7000, month: 7000, can: 47000 }, { day: 3000, week: 7000, month: 7000, can: 47000 }, { next: '2026-12-16', ex: [E('2026-12-16', 3000), E('2026-12-15', 4000)] }),
    ]);
  },
};
(async () => { const s = await L.serve(), b = await L.launch(), errors = []; for (const [k, f] of Object.entries(PARTS)) if (!only || only === k) try { await f(s.url, errors, b); } catch (e) { ck(k, false, e.stack.slice(0, 500)); } ck('오류 0건', !errors.length, errors.slice(0, 5)); await b.close(); s.close(); L.done(`환경 ${only || '전체'}`); })();
