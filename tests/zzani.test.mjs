// 짠이 검사: 성격마다 말이 확실히 다른지, 말버릇 규칙을 지키는지, 같은 말을 되풀이하지 않는지, 셈이 맞는지
import assert from 'node:assert/strict'; import test from 'node:test';
const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const Z = await import('../assets/pb-zzani.js'), P = await import('../assets/pb-logic.js');
const { LINES, FINDS, SITUATIONS, HABIT, TIPS, fill } = Z, WHO = ['cheer', 'strict', 'analyst', 'short'], EMO = /\p{Extended_Pictographic}/gu;
const today = new Date(2026, 11, 16), day = (n) => { const d = new Date(2026, 11, 16 - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; };
const E = (n, merchant, amount, category = '식비', x = {}) => ({ id: `${n}${merchant}${amount}`, type: 'expense', date: day(n), merchant, amount, category, tags: [], createdAt: 1, ...x });
const S = (budget, spent, left, x = {}) => ({ baseTargetBudget: budget, targetBudget: budget, spent, remaining: budget - spent, usagePercent: budget ? Math.round(spent / budget * 1000) / 10 : 0, isOverBudget: spent > budget, overAmount: Math.max(0, spent - budget), remainingDays: left, recommendedDaily: Math.max(0, Math.round((budget - spent) / left)), categoryBreakdown: [], items: [], ...x });
const see = (o = {}) => ({ month: S(1000000, 300000, 16), week: S(230000, 50000, 5), day: S(33000, 5000, 1), persona: 'cheer', custom: '', expenses: [E(0, '밥', 5000), E(1, '빵', 3000), E(40, '차', 2000)], limits: {}, noBudget: false, today, hour: 12, ...o });
const CASES = { easy: {}, tight: { week: S(230000, 200000, 5) }, over: { month: S(1000000, 1008500, 16) }, none: { expenses: [E(2, '밥', 5000), E(9, '차', 2000)], day: S(33000, 0, 1) }, pay: { expenses: [E(0, '월급', 3000000, '급여·용돈', { type: 'income' }), E(1, '빵', 3000)] } };
P.setPeriod({}, today); P.setCoach({});

test('성격·상황마다 30문장 이상이고 서로 겹치지 않는다', () => {
  for (const w of WHO) for (const s of SITUATIONS) { assert.ok(LINES[w][s].length >= 30, `${w}.${s} ${LINES[w][s].length}`); assert.equal(new Set(LINES[w][s]).size, LINES[w][s].length, `${w}.${s} 중복`); }
  const all = WHO.flatMap((w) => Object.values(LINES[w]).flat()); assert.equal(new Set(all).size, all.length);
});
const WIDE = { can: '1,234,000원', left: '1,234,000원', over: '1,234,000원', used: '100%', rest: '12%', day: '123,400원', n: 31, k: 14, d0: '어제', me: '짠이', p: '이번 기간', cat: '카페·간식', limit: '150,000원', spent: '1,234,000원', gone: 45, w: '금', a: '31,000원', b: '12,000원', wk: 8, name: '메가커피', c: 7, sum: '21,000원', avg: '3,000원', names: '넷플릭스', diff: '30,000원', base: '지난달' };
test('말버릇 규칙을 모든 문장이 지킨다', () => {
  for (const w of WHO) for (const [s, l] of [...Object.entries(LINES[w]), ...Object.entries(FINDS[w]).map(([k, v]) => [`find.${k}`, v])]) for (const t of l) for (const casual of [false, true]) {
    const r = fill(t, WIDE, casual), at = `${w}.${s}: ${r}`, emo = (r.match(EMO) || []).length;
    assert.ok(!/[{}\[\]^$&=#§|]/.test(r), `표기가 남음 ${at}`); assert.ok(!/undefined|NaN|이이에요|가이에요|  /.test(r), at); assert.ok(!/잔여|소진|한도|누적|데이터|리포트|결산|비중|주기/.test(r), `어려운 말 ${at}`); assert.equal(emo, 0, `이모지는 규칙이 붙입니다 ${at}`);
    if (!s.startsWith('find')) assert.ok(r.length <= HABIT[w].max + (['empty', 'nobudget', 'limit', 'limitNeed', 'zero'].includes(s) ? 20 : 0), `길이 ${r.length} ${at}`);
    if (w === 'strict') assert.match(r, /[!?]/, at);
    if (w === 'analyst') { assert.match(r, /\d/, `숫자 없음 ${at}`); assert.ok(!/[!?]/.test(r), at); }
    if (w === 'short') assert.ok(!/[!?]/.test(r), at);
    if (casual) assert.ok(!/(?:[가-힣]요|니다)(?=[.!?]|$)/.test(r), `반말인데 존댓말 ${at}`);
  }
});
test('존댓말에는 반말 끝말이 섞이지 않는다', () => {
  for (const w of ['cheer', 'strict']) for (const s of SITUATIONS) for (const t of LINES[w][s]) for (const p of fill(t, WIDE).split(/(?<=[.!?])\s+/)) assert.ok(!/(?:했어|있어|없어|이야|거야|좋아|잖아|마|봐|해|돼)[.!?]?$/.test(p), `${w}.${s}: ${p}`);
});
test('같은 상황에서도 성격마다 말이 확실히 다르다', () => {
  const words = (t) => new Set(t.replace(/[\d,]+원\S*/g, '').replace(/[^가-힣 ]/g, '').split(/\s+/).filter((v) => v.length > 1));
  const V = { ...WIDE, p: '이번 주' };
  for (const s of SITUATIONS) for (const a of WHO) for (const b of WHO) if (a < b && a !== 'short' && b !== 'short') for (const x of LINES[a][s]) for (const y of LINES[b][s]) { const m = words(fill(x, V)), n = words(fill(y, V)), k = [...m].filter((v) => n.has(v)).length; assert.ok(k < 3 || k < Math.min(m.size, n.size) * 0.6, `비슷함 ${x} / ${y}`); }
  for (const [s, o] of Object.entries(CASES)) {
    const say = Object.fromEntries(WHO.map((w) => [w, Array.from({ length: 30 }, () => { P.nextLine(); const r = P.coachSay(see({ ...o, persona: w })); assert.equal(r.situation, s, `${s} ← ${r.situation}`); return r.text; })]));
    for (const a of WHO) for (const b of WHO) if (a < b) for (const x of say[a]) for (const y of say[b]) { assert.notEqual(x, y); }
    for (const t of say.cheer) assert.equal((t.match(EMO) || []).length, 1, t);
    const hot = say.strict.filter((t) => t.match(EMO)).length; assert.ok(hot >= 12 && hot <= 18, `매운 이모지 ${hot}/30`);
    for (const t of [...say.analyst, ...say.short]) assert.equal((t.match(EMO) || []).length, 0, t);
    const len = (l) => l.reduce((a, t) => a + t.length, 0) / l.length; assert.ok(len(say.short) < len(say.cheer) * 0.6 && len(say.short) < len(say.analyst) * 0.8);
  }
});
test('같은 말을 연달아 하지 않는다 (앱을 다시 켜도)', () => {
  for (const w of WHO) for (const [s, o] of Object.entries(CASES)) { const last = []; for (let i = 0; i < 80; i++) { P.nextLine(); const t = P.coachSay(see({ ...o, persona: w })).text.replace(EMO, '').replace(/\ufe0f/g, '').trim(); assert.ok(!last.slice(-12).includes(t), `${w}.${s} 되풀이 ${t}`); last.push(t); } }
  const saved = JSON.parse(mem.get('pocketbudget_zzani_v1')); assert.ok(saved.used['cheer.easy'].length === 12);
  const a = P.coachSay(see()).text; assert.equal(P.coachSay(see()).text, a, '화면을 다시 그리면 같은 말');
});
test('망가진 기억도 문제없다', () => { for (const v of ['{', '[]', 'null', '{"n":"x","used":[]}', '{"n":-1,"used":{"cheer.easy":[999,"a",null]}}', '{"used":{"cheer.easy":5}}']) { P.forgetCoach(); mem.set('pocketbudget_zzani_v1', v); assert.ok(P.coachSay(see()).text.length > 5); } P.forgetCoach(); });

test('상황 고르기의 순서', () => {
  const s = (o) => P.situation(see(o)).s;
  assert.equal(s({ expenses: [] }), 'empty'); assert.equal(s({ expenses: [], noBudget: true }), 'nobudget'); assert.equal(s({ noBudget: true }), 'nobudget');
  const cafe = { month: S(1000000, 300000, 16, { categoryBreakdown: [{ category: '카페', amount: 60000 }, { category: '병원', amount: 60000 }] }) };
  assert.equal(s({ ...cafe, limits: { 카페: 50000 } }), 'limit'); assert.equal(s({ ...cafe, limits: { 병원: 50000 } }), 'limitNeed'); assert.equal(s({ ...cafe, limits: { 카페: 60000 } }), 'easy');
  assert.equal(s({ week: S(230000, 230000, 5) }), 'zero'); assert.equal(s({ day: S(33000, 40000, 1) }), 'over');
  const v = P.situation(see({ day: S(33000, 40000, 1) })).v; assert.equal(v.p, '오늘'); assert.equal(v.over, '7,000원');
  assert.equal(s({ month: S(1000000, 950000, 1), week: S(230000, 100000, 1), today: new Date(2026, 11, 31), expenses: [{ ...E(0, '밥', 1), date: '2026-12-31' }] }), 'easy', '마지막 날 95%는 빠른 게 아님');
  for (const [nag, want] of [[1, 'easy'], [2, 'easy'], [3, 'tight']]) { P.setCoach({ coach: { nag } }); assert.equal(s({ day: S(33000, 24000, 1) }), want, `세기 ${nag}`); } P.setCoach({});
  P.setPeriod({ period: { payDay: 16 } }, today); assert.equal(s({}), 'pay', '급여일로 정한 날'); P.setPeriod({}, today);
});
test('무지출: 저녁에는 오늘, 낮에는 어제를 본다', () => {
  const f = (o) => { const r = P.situation(see({ day: S(33000, 0, 1), ...o })); return r.s === 'none' ? `${r.v.d0}${r.v.k}` : r.s; };
  const old = [E(3, '밥', 5000), E(9, '차', 1)];
  assert.equal(f({ expenses: old, hour: 12 }), '어제2'); for (const w of WHO) for (let i = 0; i < 40; i++) { P.nextLine(); const t = P.coachSay(see({ day: S(33000, 0, 1), expenses: [E(2, '밥', 1), E(9, '차', 1)], persona: w })).text; assert.ok(!/1일이나|벌써 1일|1일 연속|1일 동안/.test(t), t); } assert.equal(f({ expenses: old, hour: 18 }), '오늘3'); assert.equal(f({ expenses: [...old, E(0, '빵', 1)], hour: 20 }), 'easy');
  assert.equal(f({ expenses: [...old, E(0, '빵', 1)], hour: 12 }), 'easy'); assert.equal(f({ expenses: [E(30, '밥', 1)], hour: 12 }), 'easy', '오래 안 적은 것은 무지출로 치지 않음'); assert.equal(f({ expenses: [E(0, '빵', 1)], hour: 12 }), 'easy');
});
test('오늘 쓸 수 있는 돈', () => {
  const c = (o) => P.todayCan(see(o));
  assert.deepEqual(c({}), { can: 28000, over: 0, by: '오늘' }); assert.deepEqual(c({ week: S(230000, 225000, 5) }), { can: 5000, over: 0, by: '이번 주' });
  assert.deepEqual(c({ day: S(33000, 40000, 1) }), { can: 0, over: 7000, by: '오늘' }); assert.equal(c({ month: S(0, 0, 9), week: S(0, 0, 2), day: S(0, 0, 1) }), null);
});
test('기록 분석: 셈이 맞고 근거가 없으면 말하지 않는다', () => {
  const f = (l) => Object.fromEntries(P.findHabits(l, today).map((x) => [x.kind, x.v]));
  assert.deepEqual(f([E(1, '밥', 5000)]), {});
  const l = []; for (let i = 0; i < 8; i++) l.push(E(5 + i * 7, '고깃집', 40000)); l.push(E(60, '첫날', 1000));
  assert.deepEqual(f(l).week, { w: '금', a: '40,000원', b: '5,714원', wk: 8 });
  assert.equal(f([...Array(8)].map((_, i) => E(5 + i * 7, '노트북', i ? 100 : 2000000))).week, undefined, '한 번의 큰 지출은 요일 습관이 아님');
  assert.deepEqual(f([2, 6, 11, 20].map((n) => E(n, '메가커피', 2500, '카페·간식'))).small, { name: '메가커피', c: 4, sum: '10,000원', avg: '2,500원' });
  assert.equal(f([2, 6, 11].map((n) => E(n, '메가커피', 2500, '카페·간식'))).small, undefined); assert.equal(f([2, 6, 11, 20].map((n) => E(n, '버스', 1500, '교통'))).small, undefined, '필요한 지출');
  const sub = (n, d, a) => ({ ...E(0, n, a, '기타'), date: d }); const net = ['2026-10-07', '2026-11-07', '2026-12-07'].map((d) => sub('넷플릭스', d, 13500));
  assert.deepEqual(f(net).subs, { c: 1, sum: '13,500원', names: '넷플릭스' }); assert.equal(f(net.slice(1)).subs, undefined, '두 달은 모자람'); assert.equal(f([...net, sub('넷플릭스', '2026-12-09', 13500)]).subs, undefined);
  assert.equal(f(['2026-10-07', '2026-11-07', '2026-12-07'].map((d) => ({ ...sub('월세', d, 500000), category: '주거' }))).subs, undefined);
  assert.equal(f([{ ...sub('유튜브', '2026-12-02', 14900), tags: ['매달'] }]).subs.sum, '14,900원');
  const up = f([sub('옷', '2026-11-05', 50000), sub('옷', '2026-11-25', 900000), sub('신발', '2026-12-05', 90000)]).up; assert.deepEqual(up, { cat: '기타', diff: '40,000원', base: '지난달' });
});
test('잔소리 세기와 존댓말·반말', () => {
  const o = see({ expenses: [2, 6, 11, 20].map((n) => E(n, '메가커피', 2500, '카페·간식')) }), g = (coach) => { P.setCoach({ coach }); return P.coachSay(o); };
  assert.ok(!g({ nag: 1 }).find && !g({ nag: 1 }).nag); assert.ok(g({ nag: 2 }).find && !g({ nag: 2 }).nag); assert.ok(g({ nag: 3 }).find && g({ nag: 3 }).nag);
  assert.ok(!/요[.!?]? ?\p{Extended_Pictographic}?$/u.test(g({ speech: 'ban' }).text)); P.setCoach({});
  const seen = new Set(WHO.map((w) => P.coachPreview(w, ''))); assert.equal(seen.size, 4);
});
test('이름: 받침에 맞는 조사, 이상한 값', () => {
  for (const [n, want] of [['짠이', '짠이예요'], ['곰돌', '곰돌이에요'], ['Max', 'Max예요']]) { P.setCoach({ coach: { name: n } }); const all = LINES.cheer.empty.map((t) => fill(t, { me: P.coachName() })).join(' '); assert.ok(all.includes(want), all); }
  assert.equal(P.readCoach({ name: '   ' }).name, '짠이'); assert.equal(P.readCoach({ name: 5 }).name, '짠이'); assert.equal([...P.readCoach({ name: '가나다라마바사아자차카타' }).name].length, 10); assert.deepEqual(P.readCoach(null), { name: '짠이', speech: 'yo', nag: 2 }); assert.deepEqual(P.readCoach({ nag: 9, speech: 'x' }), { name: '짠이', speech: 'yo', nag: 2 });
  P.setCoach({ coach: { name: '$&{can}^' } }); for (let i = 0; i < 40; i++) { P.nextLine(); const t = P.coachSay(see()).text; assert.ok(!/undefined/.test(t)); if (t.includes('$')) assert.ok(t.includes('$&{can}^'), t); } P.setCoach({});
});
test('직접 쓰기', () => {
  const t = (custom, coach) => { P.setCoach({ coach }); P.nextLine(); const r = P.coachSay(see({ persona: 'custom', custom })); P.setCoach({}); return r; };
  assert.match(t('고양이 말투').text, /냥/); assert.match(t('강아지').text, /멍/); assert.match(t('사극 말투', { speech: 'ban' }).text, /[요다], 전하/); assert.match(t('로봇').text, /삐빅/);
  assert.equal(t('매운 고양이').base, 'strict'); assert.equal(t('짧은 로봇').base, 'short'); assert.equal(t('숫자 좋아하는 강아지').base, 'analyst');
  assert.ok(t('충청도 사투리').hint); assert.ok(t('').hint); assert.ok(!t('고양이').hint);
  let n = 0; P.forgetCoach(); for (let i = 0; i < 20; i++) if (t("'아자아자' 하는 응원").text.endsWith('아자아자')) n++; assert.equal(n, 10);
});
test('절약 요령에는 자주 바뀌는 정보가 없다', () => { assert.ok(TIPS.length >= 50); assert.equal(new Set(TIPS).size, TIPS.length); for (const t of TIPS) assert.ok(!/세금|공제|캐시백|카드 혜택|환급|지원금|금리|20\d\d년/.test(fill(t)), t); assert.notEqual(P.coachTip(0, today, 'cheer', ''), P.coachTip(1, today, 'cheer', '')); });
test('자세한 조언: 모든 성격과 경우에서 빈칸이 없다', () => {
  const items = [E(1, '밥', 9000), E(2, '밥', 8000), E(3, '밥', 7000), E(4, '옷', 50000, '쇼핑')];
  for (const persona of [...WHO, 'custom']) for (const [m, w] of [[S(1000000, 1100000, 16), S(230000, 1, 5)], [S(1000000, 9000, 16), S(230000, 240000, 5)], [S(1000000, 900000, 16), S(230000, 1, 5)], [S(1000000, 9000, 1), S(230000, 1, 1)], [S(1000000, 9000, 9), S(230000, 1, 3)]]) {
    const r = P.report({ month: { ...m, items }, week: w, persona, custom: '고양이', today }); for (const t of [r.headline, r.weeklyPlan, r.monthlyPlan, ...r.savingPoints.flatMap((s) => [s.title, s.detail])]) assert.ok(t && !/undefined|NaN|[{}^]/.test(t), t); assert.equal(r.savingPoints.length, 2); assert.match(r.headline, /\d/, r.headline); }
  for (const w of WHO) { for (const s of ['limit', 'limitNeed']) for (const t of LINES[w][s]) assert.ok(/\{cat/.test(t), t); for (const s of ['easy', 'tight', 'over']) assert.ok(LINES[w][s].filter((t) => /\{(?:used|left|over)[:}]/.test(t)).length >= 5, `${w}.${s}`); }
});
test('하루 금액을 남은 돈·남은 날과 엮어 말할 때 셈이 맞는다', () => {
  // 화면 예시를 읽다가 찾은 오류: 이번 주가 더 빠듯할 때 "잔액 1,491,000원을 16일로 나눈 65,942원"이라고 말했습니다.
  const num = (t) => +t.replace(/\D/g, '');
  for (const [mSpent, wSpent] of [[9000, 9000], [300000, 5000], [900000, 10000], [500000, 100000], [100000, 200000]]) for (const s of ['easy', 'pay', 'none']) for (const w of WHO) {
    const v = see({ ...CASES[s], persona: w, month: S(1500000, mSpent, 16, { items: CASES[s].expenses || [E(0, '밥', 5000)] }), week: S(338710, wSpent, 5) }), left = 1500000 - mSpent, seen = new Set();
    for (let i = 0; i < 40; i++) { P.nextLine(); const r = P.coachSay(v), t = r.text; seen.add(t); if (r.situation !== s) break; const n = t.match(/(\d+)일(?!째)/), d = [...t.matchAll(/([\d,]+)원/g)].map((x) => num(x[1])).filter((x) => x === P.perDay(v.month, v.week)); if (d.length && (/16일/.test(t) || t.includes(left.toLocaleString('ko-KR')))) assert.ok(Math.abs(d[0] * 16 - left) <= 16, `${w}.${s}: ${t}`); }
    assert.ok(seen.size === 1 || seen.size >= 12, `${w}.${s} 말이 너무 적음 ${seen.size}`);
    const h = P.report({ ...v, persona: w }).headline; if (/16일/.test(h) && /하루/.test(h)) assert.ok(h.includes(v.month.recommendedDaily.toLocaleString('ko-KR')), h);
  }
});
test('이번 달이 빠듯하다가 이번 주가 빠듯해져도 같은 말을 되풀이하지 않는다', () => {
  for (const w of WHO) for (const s of ['easy', 'pay', 'none']) { const last = []; for (let i = 0; i < 60; i++) { P.nextLine(); const v = see({ ...CASES[s], persona: w, ...(i % 2 ? { month: S(1000000, 900000, 16) } : {}) }), r = P.coachSay(v); if (r.situation !== s) continue; const t = r.text.replace(EMO, '').replace(/[\d,.%]+/g, '').trim(); assert.ok(!last.slice(-8).includes(t), `${w}.${s} ${t}`); last.push(t); } }
});
