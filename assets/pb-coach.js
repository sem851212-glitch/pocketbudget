// 소비 도우미 '짠이'의 머리: 상황을 고르고, 기록을 살펴보고, 성격에 맞는 말을 고릅니다.
// 문장은 pb-zzani.js에 있습니다. 인터넷을 쓰지 않으며, 말에 나오는 금액과 %는 모두 실제 기록으로 셈한 값입니다.
import { MONTHLY_TAG, NEEDED, dayBefore, norm, passed, payStartsToday, payWord, perDay, period, term } from './pb-logic.js';
import { FINDS, HABIT, LINES, PLANS, SAVE, TIPS, fill } from './pb-zzani.js';

const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const back = (d, n) => key(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n));
const days = (a, b) => { const f = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); };
const sum = (l) => l.reduce((a, e) => a + e.amount, 0);

// ---------------------------------------------------------------- 설정
export const COACH_NAME = '짠이';
/** 설정에 저장된 값을 안전하게 읽습니다. 이상한 값은 기본값으로 바꿉니다. */
export function readCoach(c) {
  const name = typeof c?.name === 'string' ? [...c.name.normalize('NFC').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e\ufeff]/g, '')].slice(0, 10).join('') : '';
  return { name: name.trim() ? name : COACH_NAME, speech: c?.speech === 'ban' ? 'ban' : 'yo', nag: [1, 2, 3].includes(c?.nag) ? c.nag : 2 };
}
/** 자주 쓰는 내역의 순서: 사용자가 정한 이름 목록 */
export function readFreq(f) {
  const list = (v) => (Array.isArray(v) ? [...new Set(v.filter((t) => typeof t === 'string' && t && t.length <= 60))].slice(0, 30) : []);
  return { expense: list(f?.expense), income: list(f?.income) };
}
let me = readCoach();
export function setCoach(settings) { me = readCoach(settings?.coach); }
export const coachName = () => me.name.trim();

// ---------------------------------------------------------------- 직접 쓰기
const CAT = /냥|고양이/, KING = /사극|전하|대감|임금|조선/, DOG = /멍|강아지|댕댕/, ROBOT = /로봇|로보트|기계/;
export const VOICES = [['🐱 고양이', '고양이 말투', CAT], ['🐶 강아지', '강아지 말투', DOG], ['👑 사극', '사극 말투', KING], ['🤖 로봇', '로봇 말투', ROBOT]];
const BASES = [['strict', /팩폭|매운|매콤|따끔|독설|혼내|엄격|무서|잔소리/], ['analyst', /분석|숫자|데이터|통계/], ['short', /짧|담백|간단|간결|무뚝뚝/], ['cheer', /다정|응원|칭찬|따뜻|친절|상냥|부드/]];
/** 직접 적은 글에서 알아들은 것: 바탕 성격, 말끝, 따옴표 안의 말버릇 */
export function readCustom(text) {
  const t = String(text || '').trim(), base = BASES.find(([, r]) => r.test(t))?.[0];
  const cat = CAT.test(t), dog = !cat && DOG.test(t), king = !cat && !dog && KING.test(t), robot = !cat && !dog && !king && ROBOT.test(t);
  const word = (t.match(/['"‘“「]([^'"’”」\n]{1,16})['"’”」]/) || [])[1]?.trim() || '';
  return { base: base || 'cheer', cat, dog, king, robot, word, known: !!(base || cat || dog || king || robot || word), empty: !t };
}
const END = /([가-힣])(?=[.!?]+(?:\s|$)|$)/g;
function dress(t, c, n) {
  let s = t;
  if (c.cat || c.dog) s = s.replace(END, `$1${c.cat ? '냥' : '멍'}`);
  else if (c.king) s = s.replace(/(요|다)(?=[.!?]|$)/g, '$1, 전하');
  const mark = c.cat ? '🐾 ' : c.dog ? '🐶 ' : c.king ? '📜 ' : c.robot ? '🤖 삐빅. ' : '';
  return mark + s + (c.word && n % 2 === 0 ? ` ${c.word}` : '');
}
/** 지금 고른 성격: 문장을 고를 바탕 성격과 말투 */
function self(persona, custom) {
  const c = persona === 'custom' ? readCustom(custom) : null, base = c ? c.base : LINES[persona] ? persona : 'cheer';
  return { base, c, casual: me.speech === 'ban' && !c?.king, id: `${persona}${c ? `:${custom}` : ''}:${me.speech}:${me.name}` };
}
/** 문장 하나를 성격의 말버릇대로 마무리합니다. */
function finish(t, v, who, n) {
  const s = term(fill(t, { me: coachName(), ...v }, who.casual)), h = HABIT[who.base];
  if (who.c) return dress(s, who.c, n);
  if (h.after) return `${s} ${h.after[n % h.after.length]}`;
  return h.before && n % 2 === 0 ? `${h.before[(n / 2) % h.before.length]} ${s}` : s;
}

// ---------------------------------------------------------------- 같은 말을 되풀이하지 않기
const MEMO = 'pocketbudget_zzani_v1', KEEP = 12;
let memo = null, bump = 0;
const picked = new Map();
const load = () => { if (!memo) { try { const v = JSON.parse(localStorage.getItem(MEMO)); memo = { n: Number.isInteger(v?.n) && v.n >= 0 ? v.n : 0, used: v?.used && typeof v.used === 'object' && !Array.isArray(v.used) ? v.used : {} }; } catch { memo = { n: 0, used: {} }; } } return memo; };
/** 최근에 쓴 문장을 빼고 고릅니다. 같은 상황(sig)이면 화면을 다시 그려도 같은 말을 유지합니다. */
function pick(list, slot, sig, avoid, fits = () => true) {
  const was = picked.get(slot);
  if (was && was.sig === sig) return was;
  const m = load(), used = (Array.isArray(m.used[slot]) ? m.used[slot] : []).filter((i) => Number.isInteger(i) && i >= 0 && i < list.length).slice(-Math.min(KEEP, list.length - 1) || list.length);
  const can = list.map((_, i) => i).filter((i) => fits(list[i])), free = can.filter((i) => !used.includes(i) && list[i] !== avoid), i = free[Math.floor(Math.random() * free.length)] ?? used.find((i) => can.includes(i)) ?? can[0] ?? 0;
  m.used[slot] = [...used, i].slice(-KEEP); m.n = (m.n + 1) % 1e6;
  try { localStorage.setItem(MEMO, JSON.stringify(m)); } catch {}
  const r = { sig, text: list[i], n: m.n };
  picked.set(slot, r);
  return r;
}
/** [다른 한마디] */
export function nextLine() { bump++; }
export function forgetCoach() { memo = null; picked.clear(); seen = null; try { localStorage.removeItem(MEMO); } catch {} }

// ---------------------------------------------------------------- 오늘 쓸 수 있는 돈
const isSet = (s) => s.baseTargetBudget > 0 || s.spent > 0;
/** 하루·이번 주·이번 달 가운데 가장 적게 남은 쪽. 하나라도 넘었으면 0원입니다. */
export function todayCan({ month: m, week: w, day: d }) {
  const list = [[term('이번 달'), m], ['이번 주', w], ['오늘', d]].filter((v) => isSet(v[1]));
  if (!list.length) return null;
  const over = list.find((v) => v[1].isOverBudget);
  if (over) return { can: 0, over: over[1].overAmount, by: over[0] };
  const [by, s] = list.reduce((a, b) => (b[1].remaining <= a[1].remaining ? b : a));
  return { can: s.remaining, over: 0, by };
}

// ---------------------------------------------------------------- 기록 살펴보기
let seen = null;
const spends = (list) => list.filter((e) => e.type !== 'income' && e.source !== 'sample' && e.amount > 0);
const loose = (e) => !(e.tags || []).includes(MONTHLY_TAG) && !NEEDED.test(e.category);
const byShop = (l) => { const m = new Map(); for (const e of l) { const k = norm(e.merchant); if (!k || e.merchant === e.category || /^(?:문자 입력 내역|영수증)/.test(e.merchant)) continue; m.has(k) ? m.get(k).push(e) : m.set(k, [e]); } return [...m.values()]; };
/** 요일별·자잘한 반복·구독·지난달보다 늘어난 분류. 근거가 부족하면 말하지 않습니다. */
export function findHabits(list, today) {
  const now = key(today), p = period(today), id = `${now}|${p.startKey}|${p.endKey}`;
  if (seen && seen.list === list && seen.id === id) return seen.out;
  const all = spends(list).filter((e) => e.date <= now), out = [], first = all.reduce((a, e) => (e.date < a ? e.date : a), now);
  // 1) 요일: 최근 4~8주를 통째로 센 평균. 큰돈 한 번 쓴 날이 결과를 바꾸지 않게 걸러 냅니다.
  const wk = Math.min(8, Math.floor(days(first, now) / 7));
  if (wk >= 4) {
    const from = back(today, wk * 7), w = Array.from({ length: 7 }, () => new Map()); let sumAll = 0;
    for (const e of all) if (e.date >= from && e.date < now && loose(e)) { const [y, m, d] = e.date.split('-').map(Number), g = w[new Date(y, m - 1, d).getDay()]; g.set(e.date, (g.get(e.date) || 0) + e.amount); sumAll += e.amount; }
    const top = w.map((g, i) => ({ i, g, s: [...g.values()].reduce((a, v) => a + v, 0) })).sort((a, b) => b.s - a.s)[0], a = top.s / wk, b = sumAll / (wk * 7);
    if (top.g.size >= 3 && a >= 5000 && a >= b * 1.3 && Math.max(...top.g.values()) <= top.s * 0.6) out.push({ kind: 'week', v: { w: '일월화수목금토'[top.i], a: won(a), b: won(b), wk } });
  }
  // 2) 1만원 이하로 한 곳에서 30일 동안 네 번 넘게 쓴 것
  const month30 = back(today, 29);
  const small = byShop(all.filter((e) => e.date >= month30 && e.amount <= 10000 && loose(e))).filter((g) => g.length >= 4).map((g) => ({ g, s: sum(g) })).sort((a, b) => b.s - a.s)[0];
  if (small) out.push({ kind: 'small', v: { name: small.g[0].merchant, c: small.g.length, sum: won(small.s), avg: won(small.s / small.g.length) } });
  // 3) 매달 나가는 구독: '매달'로 표시했거나, 석 달 내리 비슷한 날 비슷한 금액이 한 번씩 나간 것
  const ym = (n) => key(new Date(today.getFullYear(), today.getMonth() - n, 1)).slice(0, 7), from4 = `${ym(3)}-01`;
  const subs = byShop(all.filter((e) => e.date >= from4 && !NEEDED.test(e.category) && !NEEDED.test(e.merchant))).map((g) => {
    const l = [...g].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0];
    if ((l.tags || []).includes(MONTHLY_TAG)) return l.date >= back(today, 45) ? l : null;
    const at = [0, 1, 2, 3].map((n) => g.filter((e) => e.date.startsWith(ym(n)))), run = at[0].length ? at.slice(0, 3) : at.slice(1);
    if (at.some((x) => x.length > 1) || run.some((x) => x.length !== 1)) return null;
    const e = run.map((x) => x[0]), n = e.map((x) => x.amount), d = e.map((x) => +x.date.slice(8));
    return Math.max(...n) <= Math.min(...n) * 1.1 && Math.max(...d) - Math.min(...d) <= 5 ? l : null;
  }).filter(Boolean).sort((a, b) => b.amount - a.amount);
  if (subs.length) out.push({ kind: 'subs', v: { c: subs.length, sum: won(sum(subs)), names: subs.slice(0, 3).map((e) => e.merchant).join(', ') + (subs.length > 3 ? ` 외 ${subs.length - 3}건` : '') } });
  // 4) 지난달 같은 때보다 늘어난 분류
  const gone = days(p.startKey, now), prev = period(new Date(p.startDate.getFullYear(), p.startDate.getMonth(), p.startDate.getDate() - 1));
  if (gone >= 4) {
    const a = prev.startDate; let end = key(new Date(a.getFullYear(), a.getMonth(), a.getDate() + gone)); if (end > prev.endKey) end = prev.endKey;
    const by = new Map(), add = (e, i) => { if (!loose(e)) return; const v = by.get(e.category) || [0, 0]; v[i] += e.amount; by.set(e.category, v); };
    for (const e of all) if (e.date >= p.startKey) add(e, 1); else if (e.date >= prev.startKey && e.date <= end) add(e, 0);
    const up = [...by].map(([cat, [x, y]]) => ({ cat, x, diff: y - x })).filter((v) => v.x > 0 && v.diff >= 10000 && v.diff >= v.x * 0.2).sort((x, y) => y.diff - x.diff)[0];
    if (up) out.push({ kind: 'up', v: { cat: up.cat, diff: won(up.diff), base: prev.cal && p.cal ? '지난달' : '지난 기간' } });
  }
  seen = { list, id, out };
  return out;
}
/** 화면에 보일 발견 목록: 예산에서 나온 것(속도·하루 권장액)까지 함께 */
export function coachFinds(v) {
  const { month: m, week: w, noBudget, expenses, today } = v, out = [...findHabits(expenses, today)];
  if (noBudget || m.baseTargetBudget <= 0 || m.isOverBudget) return out;
  const gone = Math.round(passed(today) * 100), day = won(perDay(m, w));
  if (m.usagePercent >= 50 && m.usagePercent - gone >= 15 && perDay(m, w) > 0) out.unshift({ kind: 'fast', v: { gone, used: pct(m), day } });
  if (m.remaining > 0 && m.remainingDays > 1) out.push({ kind: 'pace', v: { n: m.remainingDays, day: won(m.recommendedDaily) } });
  return out;
}
const pct = (s) => `${Math.round(s.usagePercent)}%`;

// ---------------------------------------------------------------- 상황 고르기
/** 거의 다 썼다고 볼 비율: 잔소리가 셀수록 일찍 알려 줍니다. */
const LIMIT = { 1: 90, 2: 80, 3: 70 };
/** 지금 가장 먼저 알려야 할 상황 하나와 거기에 들어갈 값 */
export function situation({ month: m, week: w, day: d, expenses, limits = {}, noBudget, today, hour = new Date().getHours() }) {
  const all = spends(expenses), now = key(today), can = Math.max(0, todayCan({ month: m, week: w, day: d })?.can || 0);
  const base = { can: won(can), left: won(Math.max(0, m.remaining)), used: pct(m), rest: `${Math.max(0, 100 - Math.round(m.usagePercent))}%`, day: won(perDay(m, w)), n: m.remainingDays, spent: won(m.spent) };
  const tell = (s, v = {}) => ({ s, v: { ...base, ...v } });
  if (!expenses.length) return tell(noBudget ? 'nobudget' : 'empty');
  const cap = Object.entries(limits).map(([cat, l]) => ({ cat, l, over: l > 0 ? (m.categoryBreakdown.find((c) => c.category === cat)?.amount || 0) - l : 0 })).filter((v) => v.over > 0).sort((a, b) => b.over - a.over)[0];
  const capped = cap && (() => tell(NEEDED.test(cap.cat) ? 'limitNeed' : 'limit', { cat: cap.cat, limit: won(cap.l), over: won(cap.over) }));
  if (noBudget) return capped ? capped() : tell('nobudget');
  const span = [[term('이번 달'), m, passed(today) * 100], ['이번 주', w, ((8 - w.remainingDays) / 7) * 100], ['오늘', d, 0]].filter((v) => isSet(v[1]));
  const at = ([p, s]) => ({ p, over: won(s.overAmount), left: won(Math.max(0, s.remaining)), used: pct(s), rest: `${Math.max(0, 100 - Math.round(s.usagePercent))}%` });
  if (m.isOverBudget && isSet(m)) return tell('over', at(span[0]));
  if (capped) return capped();
  if (payStartsToday(today) || expenses.some((e) => e.type === 'income' && e.date === now && payWord.test(e.merchant))) if (perDay(m, w) > 0) return tell('pay');
  const over = span.find((v) => v[1].isOverBudget); if (over) return tell('over', at(over));
  const zero = span.find((v) => v[1].remaining === 0 && v[1].spent > 0); if (zero) return tell('zero', at(zero));
  const tight = span.find(([, s, gone]) => s.usagePercent >= LIMIT[me.nag] && s.usagePercent > gone); if (tight) return tell('tight', at(tight));
  const spent = new Set(), first = all.reduce((a, e) => { spent.add(e.date); return e.date < a ? e.date : a; }, now);
  const from = hour >= 18 && !spent.has(now) ? now : hour < 18 ? dayBefore(now) : null; let k = 0;
  if (from) for (let c = from; c > first && !spent.has(c) && k <= 14; c = dayBefore(c)) k++;
  if (k > 0 && k <= 14 && !(from !== now && spent.has(now))) return tell('none', { k, d0: from === now ? '오늘' : '어제' });
  return tell('easy');
}

// 하루만 안 썼을 때 어색한 말("벌써 1일이나")은 뺍니다.
const MANY = /이나|벌써|연속|이어|동안|만으로도|이 맛에|일간|누적|평균/;
// 하루 금액을 이번 달 남은 돈·남은 날과 엮은 말("잔액을 16일로 나눈 …")은 이번 달 셈과 맞을 때만 씁니다. 이번 주 예산이 더 빠듯하면 하루 금액은 주 예산에서 나온 값입니다.
const TIED = (t) => /\{day/.test(t) && /\{(?:n|left|used|rest)[:}]|이번 달/.test(t);
const byWeek = (m, w) => perDay(m, w) !== m.recommendedDaily;
/** 첫 화면의 한마디: 본말 + (보통) 기록에서 찾은 것 + (세게) 잔소리 */
export function coachSay(v) {
  const { persona, custom = '' } = v, who = self(persona, custom), { s, v: vals } = situation(v), lines = LINES[who.base];
  const id = `${who.id}|${me.nag}|${s}|${Object.values(vals).join()}|${bump}`, one = s === 'none' && vals.k === 1, week = byWeek(v.month, v.week), main = pick(lines[s], `${who.base}.${s}`, `${id}|${one}|${week}`, null, (t) => !(one && MANY.test(t)) && !(week && TIED(t))), hint = who.c && !who.c.known;
  const out = { situation: s, base: who.base, text: finish(main.text, vals, who, main.n), find: '', nag: '', hint: hint ? (who.c.empty ? '고양이·강아지·사극·로봇을 고르거나, 원하는 성격을 적어 주세요.' : "아직 모르는 말투라 다정하게 말하고 있어요. '매운 고양이', '짧은 로봇'처럼 적거나 말버릇을 따옴표로 적어 보세요.") : '' };
  if (me.nag > 1) {
    const list = coachFinds(v).filter((f) => !(f.kind === 'pace' && s !== 'easy' && s !== 'none') && !(f.kind === 'fast' && s === 'tight'));
    if (list.length) { const f = pick(list.map((x) => x.kind), 'find', `${id}|${list.map((x) => x.kind)}|${JSON.stringify(list.map((x) => x.v))}`), g = list.find((x) => x.kind === f.text); out.kind = g.kind; out.find = findText(g, who); }
  }
  if (me.nag > 2 && s !== 'empty') { const n = pick(lines.nag, `${who.base}.nag`, id); out.nag = finish(n.text, vals, who, 1); }
  return out;
}
const findText = (f, who) => { const l = FINDS[who.base][f.kind], t = pick(l, `${who.base}.f.${f.kind}`, `${who.id}|${JSON.stringify(f.v)}|${bump}`); return finish(t.text, f.v, who, 1); };
/** 분석 화면: 찾은 것을 모두 성격대로 */
export function coachInsights(v) { const who = self(v.persona, v.custom); return coachFinds(v).map((f) => ({ kind: f.kind, text: findText(f, who) })); }
/** 생활 절약 요령: 날마다 다른 것부터 보여 주고, 누르면 다음 것 */
export function coachTip(n, today, persona, custom) {
  const who = self(persona, custom), i = (Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 864e5) + n) % TIPS.length, t = fill(TIPS[i], {}, who.casual);
  return who.c ? dress(t, { ...who.c, word: '' }, 1) : t;
}
/** 설정 화면의 예시 한 줄. 금액은 예시입니다. */
export function coachPreview(persona, custom) {
  const who = self(persona, custom), v = { can: '12,000원', left: '180,000원', used: '82%', rest: '18%', p: '이번 주' };
  const out = [finish(LINES[who.base].tight[0], v, who, 0)];
  if (me.nag > 1) out.push(finish(FINDS[who.base].small[0], { name: '커피', c: 7, sum: '31,500원', avg: '4,500원' }, who, 1));
  if (me.nag > 2) out.push(finish(LINES[who.base].nag[0], v, who, 1));
  return out.join(' ');
}

// ---------------------------------------------------------------- 자세한 조언
/** [자세한 조언 보기]에 나오는 글 */
export function report({ month: m, week: w, persona, custom = '', today }) {
  const who = self(persona, custom), P = PLANS[who.base], n = m.remainingDays, t = (x, v = {}) => finish(x, v, who.c ? { ...who, c: { ...who.c, word: '' } } : who, 1);
  const by = new Map(); for (const e of m.items) if (e.type !== 'income' && loose(e)) { const v = by.get(e.category) || { cat: e.category, s: 0, c: 0 }; v.s += e.amount; v.c++; by.set(e.category, v); }
  const [a, b] = [...by.values()].sort((x, y) => y.s - x.s), plain = (x) => term(fill(x, {}, who.casual));
  const save = (c) => { const avg = Math.round(c.s / c.c), v = { cat: c.cat, c: c.c, sum: won(c.s), avg: won(avg) }; return c.c >= 3 ? { title: `'${c.cat}' 한 번 줄이기`, detail: t(SAVE[who.base][0], v), potentialSaving: `한 번에 약 ${won(Math.round(avg / 100) * 100 || avg)}` } : { title: `'${c.cat}' 구매 전 하루 생각하기`, detail: t(SAVE[who.base][1], v), potentialSaving: '' }; };
  const card = ([title, detail]) => ({ title: plain(title), detail: t(detail), potentialSaving: '' });
  const p = m.isOverBudget ? m : w.isOverBudget ? w : m, s = p.isOverBudget ? 'over' : m.usagePercent >= LIMIT[me.nag] && m.usagePercent > passed(today) * 100 && m.remaining > 0 ? 'tight' : m.remaining > 0 ? 'easy' : 'zero';
  const vals = { p: p === w ? '이번 주' : term('이번 달'), over: won(p.overAmount), left: won(Math.max(0, m.remaining)), used: pct(m), rest: `${Math.max(0, 100 - Math.round(m.usagePercent))}%`, day: won(perDay(m, w)), n, can: won(perDay(m, w)) };
  const head = pick(LINES[who.base][s].filter((x) => /\{(?:used|left|over)[:}]/.test(x) && !(byWeek(m, w) && TIED(x))), `report.${who.base}.${s}`, `${Math.random()}`, picked.get(`${who.base}.${s}`)?.text);
  return {
    headline: finish(head.text, vals, who, head.n),
    savingPoints: [a ? save(a) : card(P.write), b ? save(b) : card(P.rest)],
    weeklyPlan: m.isOverBudget ? t(P.both) : w.isOverBudget ? t(P.wOver, { over: won(w.overAmount) }) : m.remaining < w.remaining ? t(P.wCut, { left: won(m.remaining) }) : w.remainingDays === 1 ? t(P.wLast, { left: won(w.remaining) }) : t(P.w, { left: won(w.remaining), day: won(w.recommendedDaily) }),
    monthlyPlan: m.isOverBudget ? t(P.mOver, { n }) : n === 1 ? t(P.mLast, { left: won(m.remaining) }) : t(P.m, { n, day: won(m.recommendedDaily) }),
    recommendedDailyLimit: perDay(m, w),
  };
}
