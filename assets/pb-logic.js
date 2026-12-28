// 포켓버짓 보강 로직: 문자 해석, 자동 분류, 중복·취소 확인, 매달 반복, 예산 반영 방식.
// 화면 코드(index-*.js)와 달리 사람이 읽고 고칠 수 있는 원본입니다. 외부 통신은 하지 않습니다.

export * from './pb-receipt.js';
export * from './pb-coach.js';
import { COACH_NAME, VOICES, coachInsights, coachName, coachPreview, coachSay, coachTip, forgetCoach, nextLine, readCoach, readFreq, todayCan } from './pb-coach.js';
export const MONTHLY_TAG = '매달';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const won = (n) => `${n.toLocaleString('ko-KR')}원`;
const real = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? t : null; };
/** 상호 비교용: 띄어쓰기·법인 표기·대소문자 차이를 무시 */
export const norm = (s) => String(s || '').toLowerCase().replace(/\(주\)|㈜|주식회사/g, '').replace(/[\s·.,_\-()[\]]/g, '');

// ---------------------------------------------------------------- 기록 목록 참조
let history = [];
export function setHistory(list) { history = Array.isArray(list) ? list : []; }
const isReal = (e) => e.source !== 'sample';
const newest = (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

/** 같은 상호로 가장 최근에 저장한 기록 */
export function lastSame(merchant, type) {
  const k = norm(merchant);
  if (!k) return null;
  return history.filter((e) => isReal(e) && e.type === type && norm(e.merchant) === k).sort(newest)[0] || null;
}

/** 입력 화면에 보여 줄 "자주 쓰는 내역" (직접 정한 순서 먼저, 그다음 많이 쓴 순, 같으면 최근 순) */
export function frequent(typed, type, today, order = []) {
  const q = norm(typed), from = key(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 120)), m = new Map();
  for (const e of [...history].sort(newest)) {
    if (!isReal(e) || e.type !== type || e.date < from) continue;
    const k = norm(e.merchant);
    if (!k || (q && !k.includes(q)) || k === q) continue;
    const v = m.get(k);
    if (v) v.count++; else m.set(k, { entry: e, count: 1 });
  }
  const at = (v) => { const i = order.indexOf(norm(v.entry.merchant)); return i < 0 ? 1e9 : i; }, all = [...m.values()].sort((a, b) => at(a) - at(b) || b.count - a.count), mine = all.filter((v) => at(v) < 1e9).length;
  return all.slice(0, Math.max(5, Math.min(8, mine + 2))).map((v) => v.entry);
}

// ---------------------------------------------------------------- 날짜
function fromMonthDay(m, d, ref) {
  let t = real(ref.getFullYear(), m, d);
  const limit = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1);
  if (!t || t > limit) t = real(ref.getFullYear() - 1, m, d); // 아직 오지 않은 날짜면 작년 것
  return t ? key(t) : null;
}
function smsDate(t, ref) {
  let m = t.match(/(?<!\d)(20\d{2})\s*[./\-년]\s*(\d{1,2})\s*[./\-월]\s*(\d{1,2})(?!\d)/);
  if (m) { const r = real(+m[1], +m[2], +m[3]); if (r) return key(r); }
  m = t.match(/(?<![\d*./-])(\d{1,2})\/(\d{1,2})(?![\d*/])/) || t.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/) ||
    t.match(/(?<![\d*./-])(\d{1,2})[.-](\d{1,2})(?=\s*(?:\([월화수목금토일]\)\s*)?\d{1,2}:\d{2})/);
  return (m && fromMonthDay(+m[1], +m[2], ref)) || key(ref);
}
/** 달력에 실제로 있는 날짜인지 (2월 30일 같은 날짜를 걸러 냅니다) */
export function validDate(k) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  return !!m && +m[1] >= 1900 && !!real(+m[1], +m[2], +m[3]);
}
/** 백업 파일의 잘못된 날짜: 그 달의 말일로 맞추고, 읽을 수 없으면 오늘로 */
export function fixDate(k) {
  if (validDate(k)) return k;
  const m = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}$/.exec(k);
  return key(m && +m[1] >= 1900 ? new Date(+m[1], +m[2], 0) : new Date());
}
// ---------------------------------------------------------------- 공휴일
// 앱에 담아 둔 자료입니다. 인터넷에 연결되면 새 자료를 받아 덮어씁니다. (우주항공청 월력요항 기준, github.com/hyunbinseo/holidays-kr, MIT)
const HOLIDAYS = {"2025": "01-01 01-27 01-28 01-29 01-30 03-01 03-03 05-05 05-06 06-03 06-06 08-15 10-03 10-05 10-06 10-07 10-08 10-09 12-25", "2026": "01-01 02-16 02-17 02-18 03-01 03-02 05-01 05-05 05-24 05-25 06-03 06-06 07-17 08-15 08-17 09-24 09-25 09-26 10-03 10-05 10-09 12-25", "2027": "01-01 02-06 02-07 02-08 02-09 03-01 05-01 05-03 05-05 05-13 06-06 07-17 07-19 08-15 08-16 09-14 09-15 09-16 10-03 10-04 10-09 10-11 12-25 12-27"};
const HOLIDAY_KEY = 'pocketbudget_holidays_v1', HOLIDAY_URL = 'https://raw.githubusercontent.com/hyunbinseo/holidays-kr/main/public/';
let offDays = new Set();
/** 한 해 자료가 온전할 때만 씁니다: 그해 날짜만 있고, 날짜가 바뀌지 않는 공휴일이 모두 들어 있어야 합니다. */
const goodYear = (y, l) => Array.isArray(l) && l.length >= 14 && l.length <= 40 && l.every((k) => validDate(k) && k.startsWith(`${y}-`)) && ['01-01', '03-01', '05-05', '06-06', '08-15', '10-03', '10-09', '12-25'].every((d) => l.includes(`${y}-${d}`));
function readHolidays() {
  let got = null;
  try { got = JSON.parse(localStorage.getItem(HOLIDAY_KEY)); } catch { /* 저장본이 없으면 담아 둔 자료를 씁니다 */ }
  const all = Object.fromEntries(Object.entries(HOLIDAYS).map(([y, l]) => [y, l.split(' ').map((d) => `${y}-${d}`)]));
  for (const [y, l] of Object.entries(got?.years || {})) if (goodYear(y, l)) all[y] = l;
  offDays = new Set(Object.values(all).flat());
  return got;
}
if (typeof localStorage !== 'undefined') readHolidays(); else offDays = new Set(Object.entries(HOLIDAYS).flatMap(([y, l]) => l.split(' ').map((d) => `${y}-${d}`)));
export const isHoliday = (k) => offDays.has(k);
let asking = false, tried = -Infinity;
/** 인터넷에 연결돼 있으면 하루에 한 번 올해·내년 공휴일을 받아 옵니다. 바뀐 것이 있으면 true */
export async function updateHolidays(today = new Date(), now = false) {
  if (asking || navigator.onLine === false || (!now && performance.now() - tried < 6e5)) return false;
  const old = readHolidays(), day = key(today);
  if (old?.day === day) return false;
  asking = true; tried = performance.now();
  try {
    const years = { ...(old?.years || {}) }, y = today.getFullYear(); let ok = false;
    for (const n of [y, y + 1]) {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);
      try {
        const r = await fetch(`${HOLIDAY_URL}${n}.json`, { signal: stop.signal, cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (n === y || r.ok || r.status === 404) { const l = r.ok ? Object.keys(await r.json()) : null; if (goodYear(n, l)) { years[n] = l; if (n === y) ok = true; } }
      } finally { clearTimeout(timer); }
    }
    if (!ok) return false;
    const before = [...offDays].sort().join();
    localStorage.setItem(HOLIDAY_KEY, JSON.stringify({ day, years }));
    readHolidays();
    return [...offDays].sort().join() !== before;
  } catch { return false; } finally { asking = false; }
}

// ---------------------------------------------------------------- 예산 기간
// 기본은 달력의 한 달(1일~말일)입니다.
// budgets.period = { payDay: 급여일(31=말일), weekend: 쉬는 날이면 앞선 평일부터, ranges: [{ from, to }] 직접 정한 기간, old: [{ to, payDay, weekend }] to 전날까지 쓰던 급여일 }
// 기간은 빈 날이나 겹치는 날 없이 이어집니다. 직접 정한 기간의 시작·끝과 15일 안쪽에 있는 급여일은 그쪽으로 옮겨진 것으로 봅니다.
const NEAR = 15, dayAt = (k, n = 0) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d + n); }, move = (k, n) => key(dayAt(k, n));
const gap = (a, b) => Math.round((dayAt(b) - dayAt(a)) / 864e5);
const payRule = (p) => ({ payDay: Number.isInteger(p?.payDay) && p.payDay >= 1 && p.payDay <= 31 ? p.payDay : 1, weekend: !!p?.weekend });
const sameRule = (a, b) => a.payDay === b.payDay && a.weekend === b.weekend;
function readRanges(l) {
  const ranges = [];
  for (const r of (Array.isArray(l) ? l : []).filter((v) => v && validDate(v.from) && validDate(v.to) && v.from <= v.to && gap(v.from, v.to) <= 366).sort((a, b) => a.from.localeCompare(b.from)))
    if (!ranges.length || ranges[ranges.length - 1].to < r.from) ranges.push({ from: r.from, to: r.to });
  return ranges;
}
export function readPlan(p) {
  const ranges = readRanges(p?.ranges), old = [];
  for (const o of (Array.isArray(p?.old) ? p.old : []).filter((v) => v && validDate(v.to)).sort((a, b) => a.to.localeCompare(b.to)))
    if (!old.length || old[old.length - 1].to < o.to) old.push({ to: o.to, ...payRule(o), ...(Array.isArray(o.was) && Array.isArray(o.kept) && validDate(o.lo) ? { on: validDate(o.on) ? o.on : '', lo: o.lo, was: readRanges(o.was), kept: readRanges(o.kept) } : {}) });
  return { ...payRule(p), ranges, ...(old.length ? { old } : {}) };
}
const plain = (p) => p.payDay === 1 && !p.weekend && !p.ranges.length && !p.old;
/** 그 달의 급여일(말일보다 크면 말일, 쉬는 날이면 앞선 평일) */
function payday(p, y, m) {
  const d = new Date(y, m, Math.min(p.payDay, new Date(y, m + 1, 0).getDate()));
  if (p.weekend) for (let i = 0; i < 12 && (d.getDay() % 6 === 0 || offDays.has(key(d))); i++) d.setDate(d.getDate() - 1);
  return key(d);
}
function starts(p, at) {
  const [y, m] = at.split('-').map(Number), edges = new Set(), out = [], inside = (k) => p.ranges.some((r) => k > r.from && k <= r.to);
  for (const r of p.ranges) { edges.add(r.from); edges.add(move(r.to, 1)); }
  const parts = [...(p.old || []), { ...payRule(p), to: '9999-12-31' }];
  let from = '';
  for (const rule of parts) {
    if (from && !edges.has(from) && !inside(from)) out.push(from);
    for (let i = -14; i <= 14; i++) {
      const k = payday(rule, y, m - 1 + i);
      if (k > from && k < rule.to && !edges.has(k) && !inside(k) && ![...edges].some((e) => e > from && e < rule.to && Math.abs(gap(e, k)) < NEAR)) out.push(k);
    }
    from = rule.to;
  }
  return [...out, ...edges].sort();
}
/** 그 날짜가 든 기간 { from, to } */
function spanAt(p, k) {
  if (plain(p)) { const d = dayAt(k); return { from: key(new Date(d.getFullYear(), d.getMonth(), 1)), to: key(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }; }
  const l = starts(p, k), i = l.findIndex((s) => s > k);
  return { from: l[i - 1], to: move(l[i], -1) };
}
let plan0 = readPlan(), nowCal = true;
/** 화면을 그리기 전에 지금 예산의 기간 규칙을 알려 둡니다. */
export function setPeriod(b, today) { plan0 = readPlan(b?.period); nowCal = period(today).cal; }
const dot = (d, y) => `${y ? `${d.getFullYear()}.` : ''}${d.getMonth() + 1}.${d.getDate()}`;
export function period(date = new Date(), plan) {
  const p = plan && typeof plan === 'object' ? finalPlan(plan, date) : plan0, at = key(date);
  const span = spanAt(p, at), a = dayAt(span.from), b = dayAt(span.to);
  const cal = a.getDate() === 1 && a.getMonth() === b.getMonth() && b.getDate() === new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate(), from = key(a), to = key(b);
  return { startDate: a, endDate: b, startKey: from, endKey: to, daysInMonth: gap(from, to) + 1, remainingDays: Math.max(1, gap(at, to) + 1), monthStartDay: 1, cal,
    label: cal ? `${a.getFullYear()}년 ${a.getMonth() + 1}월` : `${dot(a, true)} ~ ${dot(b, a.getFullYear() !== b.getFullYear())}`, short: cal ? `${a.getMonth() + 1}월` : `${dot(a)} ~ ${dot(b)}` };
}
/** 오늘이 든 기간에서 n번째 앞(-)·뒤(+) 기간의 날짜 하나 */
export function shift(today, n) {
  let p = period(today);
  for (let i = Math.abs(n); i > 0; i--) p = period(dayAt(n < 0 ? p.startKey : p.endKey, n < 0 ? -1 : 1));
  return p.startDate;
}
/** 그 날짜가 든 기간이 지금 기간에서 몇 번째인지 */
export function stepsTo(today, date) {
  const at = key(date); let p = period(today), n = 0;
  while (at < p.startKey) { p = period(dayAt(p.startKey, -1)); n--; }
  while (at > p.endKey) { p = period(dayAt(p.endKey, 1)); n++; }
  return n;
}
/** 달력의 한 달이 아니면 '이번 달' 대신 '이번 기간'이라고 부릅니다. */
export function term(t, cal = nowCal) {
  return cal || typeof t !== 'string' ? t : t.replace(/이번 달 말까지/g, '이번 기간이 끝날 때까지').replace(/월말에/g, '기간이 끝나기 전에').replace(/이번 달로/g, '이번 기간으로').replace(/(이번|다음) 달/g, '$1 기간').replace(/지난달/g, '지난 기간').replace(/그 앞 달/g, '그 앞 기간').replace(/이 달에는/g, '이 기간에는').replace(/이전 달/g, '이전 기간').replace(/한 달/g, '이번 기간');
}
/** 이번 기간이 며칠째인지 (0~1) */
export const passed = (today) => { const p = period(today); return (gap(p.startKey, key(today)) + 1) / p.daysInMonth; };
/** from에 시작하면 다음 급여일 전날까지 */
export function endFrom(plan, from) {
  const p = readPlan(plan), [y, m] = from.split('-').map(Number);
  for (let i = 0; ; i++) { const k = payday(p, y, m - 1 + i); if (gap(from, k) >= NEAR) return move(k, -1); }
}
/** 앞 기간들을 지금 모습 그대로 고정합니다. before 전날에 끝나는 기간부터, 짧은 기간이 이어지면 함께 고정합니다. */
function keepBefore(p, before) {
  const out = [];
  for (let k = before, i = 0; i < 24; i++) { const s = spanAt(p, move(k, -1)); out.push({ from: s.from, to: move(k, -1) }); if (gap(s.from, k) >= NEAR) break; k = s.from; }
  return out;
}
/** at이 든 기간을 from~to로 바꿉니다. 바로 앞뒤 기간의 맞닿은 날짜만 따라 움직이고, 다른 지난 기간은 그대로입니다. */
function withRange(p, from, to, at, today) {
  const was = spanAt(p, at), out = [{ from, to }];
  let head = from;
  if (from !== was.from) {
    const s = spanAt(p, move(from, -1)), late = from > was.from && gap(was.from, from) < NEAR;
    const a = late ? spanAt(p, move(was.from, -1)).from : s.from;
    out.push({ from: a, to: move(from, -1) }); head = a;
  }
  out.push(...keepBefore(p, head));
  const next = move(to, 1), known = p.ranges.some((r) => r.from > was.to), past = was.to < today;
  let tail = to;
  if (past || known) {
    const s = spanAt(p, next), e = to < was.to && gap(to, was.to) < NEAR ? spanAt(p, move(was.to, 1)).to : s.to;
    if (past || p.ranges.some((r) => r.to === e)) { out.push({ from: next, to: e }); tail = e; }
    // 고친 기간 뒤에 짧은 기간이 이어지면 함께 고정합니다.
    for (let i = 0; past && tail < today && i < 24; i++) { const n = spanAt(p, move(tail, 1)); if (gap(n.from, n.to) + 1 >= NEAR) break; out.push(n); tail = n.to; }
  }
  const lo = out.reduce((m, r) => (r.from < m ? r.from : m), from);
  return readPlan({ ...p, ranges: [...p.ranges.filter((r) => r.to < lo || r.from > tail), ...out] });
}
/** 급여일을 바꿉니다. 지난 기간은 그대로 두고, 이번 기간부터 새 급여일을 따릅니다. */
function withRule(p, rule, today) {
  const t = key(today); let s = spanAt(p, t);
  const last = p.old?.[p.old.length - 1];
  // 오늘 이미 바꾼 적이 있으면(잘못 골라 다시 고치는 경우), 바꾸기 전 상태에서 다시 계산합니다.
  if (last?.was && last.on === t && last.to === s.from && JSON.stringify(p.ranges.filter((r) => r.to >= last.lo && r.from < last.to)) === JSON.stringify(last.kept)) {
    p = readPlan({ ...payRule(last), ranges: [...p.ranges.filter((r) => r.to < last.lo), ...last.was], old: p.old.slice(0, -1) });
    s = spanAt(p, t);
  }
  if (sameRule(p, rule)) return p;
  const n = spanAt(readPlan(rule), t).from, cut = n > s.from ? n : s.from;
  const kept = [...keepBefore(p, s.from), ...(cut > s.from ? [{ from: s.from, to: move(cut, -1) }] : [])], lo = kept.reduce((m, r) => (r.from < m ? r.from : m), cut);
  return readPlan({ ...rule, ranges: [...p.ranges.filter((r) => r.to < lo), ...kept], old: [...(p.old || []).filter((o) => o.to < cut), { to: cut, ...payRule((p.old || []).find((o) => o.to >= cut) || p), on: t, lo, was: p.ranges.filter((r) => r.to >= lo), kept: readRanges(kept) }] });
}
/** 설정 창에서 고치는 중인 값: { base: 저장된 규칙, payDay, weekend, all: 지난 기간도 다시 나누기, edit: { from, to }, at: 고치는 기간의 날짜 } */
export function finalPlan(d, today) {
  if (!('base' in d)) return d.edit ? planWithEdit(readPlan(d), d, today) : readPlan(d);
  return planWithEdit(ruledPlan(d, today), d, today);
}
export function ruledPlan(d, today) {
  const p = readPlan(d.base), rule = payRule(d);
  if (d.all) return readPlan(rule);
  return sameRule(p, rule) ? p : withRule(p, rule, today);
}
function planWithEdit(p, d, today) {
  if (!d.edit || planError(d, today)) return p;
  return withRange(p, d.edit.from, d.edit.to, d.at || key(today), key(today));
}
/** 예산 설정 창을 열 때의 값 */
export const draftPlan = (b) => { const base = readPlan(b?.period); return { ...payRule(base), base }; };
/** 급여일 규칙대로라면 이번 기간이 언제인지 (급여일을 바꾼 날보다 앞으로 가지 않습니다) */
export function ruleSpan(d, today) {
  const p = ruledPlan(d, today), t = key(today), n = spanAt(readPlan(payRule(p)), t), cut = p.old?.[p.old.length - 1].to || '';
  return { from: cut <= t && cut > n.from ? cut : n.from, to: n.to };
}
export function planError(d, today) {
  const e = d.edit; if (!e) return '';
  if (!validDate(e.from) || !validDate(e.to)) return '시작하는 날과 끝나는 날을 모두 선택해 주세요.';
  const t = key(today), past = d.at && d.at < t;
  if (e.from > e.to) return '끝나는 날이 시작하는 날보다 빨라요.';
  if (past ? e.to >= t : e.from > t || e.to < t) return past ? '지난 기간은 어제까지만 정할 수 있어요.' : '오늘이 들어가도록 기간을 정해 주세요.';
  return gap(e.from, e.to) > 365 ? '기간은 1년까지 정할 수 있어요.' : '';
}
/** 저장할 때: 기본값이면 아무것도 남기지 않습니다. */
export function planToSave(d, today) { const p = finalPlan(d, today); return plain(p) ? {} : { period: p }; }
export const samePeriod = (b, d, today) => !planError(d, today) && JSON.stringify(readPlan(b.period)) === JSON.stringify(finalPlan(d, today));
/** 급여가 정해 둔 날과 다른 날 들어왔을 때, 그날부터 새 기간을 시작할지 물어봅니다. 바꿀 것이 없으면 null */
export const payWord = /급여|월급|봉급/;
/** 급여일을 정해 두었고 오늘이 새 기간의 첫날인지 */
export const payStartsToday = (today) => !plain(plan0) && period(today).startKey === key(today);
export function payStart(entry, b, ask, today = new Date()) {
  const p = readPlan(b?.period), d = entry.date, t = key(today);
  if (entry.type !== 'income' || (p.payDay === 1 && !p.weekend) || !payWord.test(entry.merchant) || !validDate(d) || d > t || gap(d, t) >= NEAR) return null;
  const now = period(dayAt(d), p);
  if (now.startKey === d || p.ranges.some((r) => r.from === now.startKey && gap(r.from, d) < NEAR)) return null;
  const late = gap(now.startKey, d), early = gap(d, now.endKey) + 1;
  if (late > 10 && early > 10) return null;
  const from = d, to = endFrom(p, d);
  if (to < t) return null;
  if (!ask(`급여가 들어왔네요! 이날부터 새 예산 기간을 시작할까요?\n\n새 기간: ${dayLabel(from)} ~ ${dayLabel(to)}\n\n[확인] 새 기간 시작\n[취소] 지금 기간 그대로`)) return null;
  return { ...b, period: withRange(p, from, to, d, t) };
}

/** 예전의 '월 시작일' 칸은 쓰지 않습니다(지금은 period를 씁니다). */
export function calendarMonth(b) { return b && b.monthStartDay !== 1 ? { ...b, monthStartDay: 1 } : b; }
/** 자동 연동 예산: 이번 기간의 날수에 맞춰 주간·하루 예산을 다시 나눕니다. */
export function fitBudgets(b, today) {
  const v = calendarMonth(b);
  if (v.mode !== 'auto') return fillBudget(v, today);
  const n = period(today, readPlan(v.period)).daysInMonth, weekly = Math.round(v.monthly / n * 7), daily = Math.round(v.monthly / n);
  return v.weekly === weekly && v.daily === daily ? v : { ...v, weekly, daily };
}
/** 각각 입력: 한 칸만 적었으면 비운 칸은 그 금액으로 계산합니다(0원 예산으로 보고 '초과'라고 하지 않게). */
export function fillBudget(b, today) {
  if (b.mode !== 'custom' || (b.monthly && b.weekly && b.daily) || !(b.monthly || b.weekly || b.daily)) return b;
  const n = period(today, readPlan(b.period)).daysInMonth, one = b.monthly ? b.monthly / n : b.weekly ? b.weekly / 7 : b.daily;
  return { ...b, monthly: b.monthly || Math.round(one * n), weekly: b.weekly || Math.round(one * 7), daily: b.daily || Math.round(one) };
}
/** 영수증 날짜: 연도 없는 날짜가 미래로 읽히면 작년으로 */
export function notFuture(date, hasYear, refKey) {
  if (validDate(date) && (hasYear || date <= refKey)) return date;
  if (hasYear) return refKey;
  const [y, m, d] = date.split('-').map(Number), t = real(y - 1, m, d);
  return t ? key(t) : refKey;
}

// ---------------------------------------------------------------- 금액
const CUR = '(?:USD|JPY|EUR|CNY|GBP|VND|THB|HKD|TWD|SGD|AUD|CAD|PHP|IDR|MYR|US\\$|달러|엔|유로|위안|바트)';
const FX = new RegExp(`(?:${CUR}\\s*[\\d,]+(?:\\.\\d+)?|(?<![\\d:.])[\\d,]*\\d(?:\\.\\d+)?\\s*${CUR}(?![가-힣A-Z]))`, 'gi');
const NUM = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)';
// 결제액이 아닌 금액: 앞에 붙은 이름까지 함께 지웁니다.
const NOT_PAID = new RegExp(`(?:총\\s*)?(?:누적|잔액|잔여\\s*한도|이용\\s*한도|한도|(?:이용\\s*|출금\\s*)?가능\\s*액?|포인트|적립|할인|수수료|캐시백|마일리지)\\s*(?:금액|이용\\s*금액|액|예정)?\\s*:?\\s*(?:${CUR}|KRW|₩)?\\s*-?${NUM}(?:\\.\\d+)?\\s*(?:원|P|점|${CUR})?`, 'gi');
const toInt = (s) => parseInt(s.replace(/,/g, ''), 10);

function amountOf(t) {
  let m = t.match(/(?<![\d,.])(\d+(?:\.\d+)?)\s*만\s*(?:(\d+)\s*천)?\s*(?:(\d{1,3}(?:,\d{3})|\d{1,4})(?=\s*원))?\s*원/);
  if (m) return Math.round(parseFloat(m[1]) * 10000) + (m[2] ? +m[2] * 1000 : 0) + (m[3] ? toInt(m[3]) : 0);
  for (const re of [
    new RegExp(`(?<![\\d,.*])(${NUM})\\s*원(?!\\s*(?:이상|이하|미만))`), new RegExp(`(?:KRW|₩)\\s*(${NUM})(?![\\d,.])`, 'i'),
    new RegExp(`(?:출금|입금|이체)\\s*:?\\s*(${NUM})(?![\\d,.:/*-])`), /(?<![\d,.*])(\d{1,3}(?:,\d{3})+)(?![\d,.*])/,
  ]) { m = t.match(re); if (m && toInt(m[1]) > 0) return toInt(m[1]); }
  return null;
}

// ---------------------------------------------------------------- 자동 분류
const WORDS = {
  '카페·간식': '스타벅스 투썸 메가커피 메가mgc 컴포즈 이디야 폴바셋 블루보틀 빽다방 할리스 파리바게뜨 파리바게트 뚜레쥬르 성심당 배스킨라빈스 베스킨 설빙 공차 노티드 던킨 커피빈 파스쿠찌 더벤티 매머드 디저트 베이커리 제과 카페 커피 도넛 아이스크림 빵집 로스터리',
  '식비': '배달의민족 우아한형제들 배민 쿠팡이츠 요기요 맥도날드 버거킹 롯데리아 맘스터치 서브웨이 kfc 본죽 한솥 김밥 분식 급식 학식 백반 식당 국밥 해장국 설렁탕 짬뽕 짜장 반점 마라 치킨 통닭 피자 삼겹 갈비 고기 곱창 족발 보쌈 초밥 스시 횟집 돈까스 칼국수 국수 냉면 떡볶이 포차 호프 주점 뷔페 레스토랑 버거 순대',
  '교통': '카카오t 카카오모빌리티 택시 티머니 캐시비 코레일 한국철도 srt ktx 고속버스 시외버스 버스 후불교통 지하철 교통공사 주유소 칼텍스 sk에너지 s-oil 에쓰오일 오일뱅크 주차 하이패스 도로공사 쏘카 그린카 따릉이',
  '생활·마트': '이마트 이마트24 트레이더스 홈플러스 롯데마트 코스트코 하나로마트 다이소 gs25 gs더프레시 씨유 cu 세븐일레븐 미니스톱 편의점 마켓컬리 컬리 오아시스 크린토피아 세탁 마트 슈퍼 노브랜드 식자재',
  '의료·건강': '약국 병원 의원 내과 치과 안과 피부과 정형외과 이비인후과 소아과 산부인과 한의원 올리브영 헬스 피트니스 필라테스 요가',
  '쇼핑': '무신사 쿠팡 29cm 지그재그 에이블리 백화점 신세계 아울렛 유니클로 자라 교보문고 예스24 알라딘 애플 오늘의집 하이마트 전자랜드 11번가 g마켓 지마켓 옥션 ssg 네이버쇼핑 스마트스토어 홈쇼핑 이케아 문구',
};
// 긴 낱말부터 비교해서 "쿠팡이츠"가 "쿠팡"으로, "하이마트"가 "마트"로 분류되지 않게 합니다.
const RULES = Object.entries(WORDS).flatMap(([c, w]) => w.split(' ').map((k) => [k, c])).sort((a, b) => b[0].length - a[0].length);
const hit = (s, k) => /^[a-z]{2,3}$/.test(k) ? new RegExp(`(?<![a-z])${k}(?![a-z])`).test(s) : s.includes(k);

const IDS = { 식비: 'cat-food', '카페·간식': 'cat-cafe', 교통: 'cat-transport', 쇼핑: 'cat-shopping', '생활·마트': 'cat-mart', '의료·건강': 'cat-health', 기타: 'cat-etc', '용돈·급여': 'cat-allowance', 용돈: 'cat-allowance', 급여: 'cat-allowance', 부수입: 'cat-side' };
const findCat = (list, part) => (list.find((c) => c.name === part) || list.find((c) => c.id === IDS[part]) || list.find((c) => c.name.includes(part)))?.name;
/** 1) 전에 같은 곳에 쓴 분류 → 2) 상호 → 3) (영수증) 전체 글 */
export function categorize(merchant, text, type, cats, isCancel) {
  const usable = cats.filter((c) => c.kind === type || c.kind === 'both'), names = usable.map((c) => c.name);
  const pick = (part) => findCat(usable, part);
  if (type === 'income') {
    if (isCancel || /환불|페이백|캐시백/.test(text)) return names.find(isRefund) || names[0] || '환불·페이백';
    const past = lastSame(merchant, type);
    if (past && names.includes(past.category)) return past.category;
    if (/당근|중고|정산|부수입|이자|배당/.test(text)) return pick('부수입') || names[0] || '부수입';
    return pick('용돈') || pick('급여') || names[0] || '용돈·급여';
  }
  const past = lastSame(merchant, type);
  if (past && names.includes(past.category)) return past.category;
  const other = pick('기타') || names[0] || '기타';
  for (const s of [merchant.toLowerCase(), String(text || '').toLowerCase()]) {
    if (!s) continue;
    const found = byShop(s, names, pick, other);
    if (found) return found;
  }
  return other;
}
function byShop(s, names, pick, other) {
  const own = names.find((n) => n.length >= 2 && s.includes(n.toLowerCase()) && n !== '기타');
  if (own) return own;
  const pet = names.find((n) => /반려|강아지|고양이/.test(n));
  if (pet && /펫|동물병원|강아지|고양이|애견/.test(s)) return pet;
  const r = RULES.find(([k]) => hit(s, k));
  return r ? pick(r[1]) || other : null;
}

// 손으로 적을 때 쓰는 일상 낱말. 문자·영수증 해석에는 쓰지 않습니다(긴 글에서 엉뚱하게 걸릴 수 있어서).
// 한 글자 낱말은 그 낱말만 따로 적었을 때만 봅니다("약"은 되고 "약속"은 안 됨).
const TYPED = [
  [['식비'], '밥 술 떡 회 만두 핫도그 토스트 샌드위치 우동 카레 비빔밥 찌개 쌀국수 불고기 탕수육 덮밥 컵라면 반찬 점심 저녁 아침 브런치 식사 밥값 도시락 라면 회식 외식 배달 맥주 소주 와인 안주 술집 이자카야 샐러드 햄버거 파스타 돈가스'],
  [['카페', '간식', '식비'], '빵 껌 차 간식 군것질 빵집 사탕 캐러멜 탕후루 붕어빵 호떡 쿠키 버블티 주스 스무디 콜라 사이다 와플 마카롱 요거트 요구르트 슬러시 솜사탕 달고나 팝콘 아이스티 에이드 빼빼로 초코 케익 우유 케이크 라떼 아메리카노 음료 과자 젤리 초콜릿 빙수'],
  [['교통'], '주유 기름값 교통카드 교통비 기차 비행기 항공권 톨비 통행료 전철 세차 타이어 톨게이트 킥보드'],
  [['쇼핑'], '옷 책 공 신발 다이소옷 장난감 인형 레고 피규어 스티커 포켓몬카드 카드팩 딱지 공책 연필 색연필 볼펜 필통 지우개 준비물 만화책 문제집 모자 양말 장갑 목도리 이어폰 케이스 충전기 악세사리 액세서리 머리핀 운동화 가방 화장품 선물 서점 바지 티셔츠'],
  [['생활', '마트'], '장보기 생필품 휴지 화장지 물티슈 세제 샴푸 치약 칫솔 시장 과일 채소 계란 쓰레기봉투 건전지 우산'],
  [['의료', '건강'], '약 감기약 약값 영양제 진료 진료비 헬스장 건강검진 치료 운동 태권도 수영장 비타민 안경 렌즈 예방접종 예방주사 마스크 밴드 파스 콜라겐 유산균'],
  [['주거', '고정', '기타'], '월세 전세 관리비 전기세 전기요금 수도세 수도요금 가스비 가스요금'],
  [['통신', '고정', '기타'], '통신비 휴대폰요금 핸드폰요금 폰요금 인터넷요금 알뜰폰'],
  [['구독', '문화', '취미', '여가', '기타'], '피시방 오락실 뽑기 인형뽑기 놀이공원 볼링장 보드게임 방탈출 방방 키즈카페 만화카페 스터디카페 독서실 워터파크 찜질방 목욕탕 전시회 뮤지컬 사진관 도서관 로블록스 구글플레이 앱스토어 문화상품권 기프트카드 여행 숙소 호텔 펜션 넷플릭스 유튜브 티빙 웨이브 디즈니플러스 구독 구독료 영화 노래방 pc방 게임 공연 콘서트'],
  [['교육', '학원', '기타'], '학원 학원비 등록금 수강료 교재 과외 체험학습 수학여행 소풍 학교'],
  [['경조', '기타'], '축의금 조의금 부의금 경조사'],
  [['미용', '뷰티', '기타'], '미용실 이발 헤어컷 네일'],
  [['보험', '세금', '금융', '기타'], '보험 보험료 세금 대출 대출이자 과태료 회비 기부 벌금 헌금 십일조 교회 용돈드림 동생용돈 저금 저축 적금'],
].flatMap(([to, w]) => w.split(' ').map((k) => [k, to])).sort((a, b) => b[0].length - a[0].length);

/** 쓴 곳을 적는 동안 분류를 미리 골라 줍니다. 모르면 null(지금 고른 분류를 그대로 둠). */
export function suggestCategory(merchant, type, cats) {
  const usable = cats.filter((c) => c.kind === type || c.kind === 'both'), names = usable.map((c) => c.name), s = String(merchant || '').trim().toLowerCase();
  const pick = (part) => findCat(usable, part), past = lastSame(merchant, type);
  if (!s) return null;
  if (past && names.includes(past.category)) return past.category;
  if (type === 'income') {
    if (/환불|취소|페이백|캐시백/.test(s)) return names.find(isRefund) || null;
    if (/당근|중고|부수입|알바|배당|이자|정산/.test(s)) return pick('부수입') || null;
    if (/월급|급여|용돈|보너스|상여|세뱃돈/.test(s)) return pick('급여') || pick('용돈') || null;
    if (/반품/.test(s)) return names.find(isRefund) || null;
    if (/상금|장학금|복권|심부름|이벤트|당첨|주웠|주움|지원금|판매|팔[았음]|부업/.test(s)) return pick('부수입') || null;
    return /엄마|아빠|할머니|할아버지|이모|고모|삼촌|누나|언니|오빠|선물/.test(s) ? pick('급여') || pick('용돈') || null : null;
  }
  // "만화카페"는 카페가 아니고 "인형뽑기"는 인형이 아니므로 먼저 거릅니다.
  const play = !names.some((n) => n.length >= 2 && s.includes(n.toLowerCase()) && n !== '기타') && /키즈\s*카페|만화\s*카페|스터디\s*카페|보드\s*게임|방\s*탈출|인형\s*뽑기/.test(s);
  const shop = !play && byShop(s, names, pick, pick('기타') || names[0]);
  if (shop) return shop;
  const words = s.split(/[\s·,/]+/), flat = s.replace(/\s+/g, ''), t = TYPED.find(([k]) => (k.length === 1 ? words.includes(k) : flat.includes(k)));
  if (!t) return null;
  for (const part of t[1]) { const n = pick(part); if (n) return n; }
  return null;
}

/** 적은 곳을 모를 때 둘 분류: 아무거나(식비) 고르지 않고 '기타' */
export function unknownCategory(type, cats) {
  if (type === 'income') return incomeCategory(cats, '용돈·급여');
  const l = cats.filter((c) => c.kind !== 'income'); return findCat(l, '기타') || l[0]?.name || '기타';
}

// ---------------------------------------------------------------- 결제수단
function payment(t, merchant, type, pms) {
  const own = [...pms].sort((a, b) => b.name.length - a.name.length).find((p) => p.name && t.includes(p.name));
  if (own) return own.name;
  const f = (...w) => { for (const x of w) { const p = pms.find((q) => q.name.includes(x)); if (p) return p.name; } return pms[0]?.name; };
  if (/카카오페이|네이버페이|토스페이|삼성페이|애플페이|페이코|간편결제/.test(t)) return f('페이');
  if (/체크/.test(t)) return f('체크');
  if (/출금|입금|이체|계좌/.test(t)) return f('현금', '계좌', '통장');
  return f('신용', '카드');
}

// ---------------------------------------------------------------- 상호
const ISSUER = '(?:신한|KB\\s*국민|국민|KB|삼성|현대|롯데|우리|하나|NH\\s*농협|농협|NH|BC|비씨|씨티|카카오\\s*뱅크|카카오\\s*페이|토스\\s*뱅크|토스\\s*페이|토스|케이\\s*뱅크|K\\s*뱅크|기업|IBK\\s*기업|IBK|SC\\s*제일|제일|새마을금고|우체국|수협|신협|네이버\\s*페이|삼성\\s*페이|페이코|애플\\s*페이)';
const CARDNO = '(?:[(\\[]?(?=[\\d*x]*\\d)[\\d*x]{3,8}[)\\]]?)';
const VERB = '(?:해외\\s*)?(?:승인\\s*취소|결제\\s*취소|취소\\s*완료|취소\\s*처리|승인\\s*완료|결제\\s*완료|승인|취소|결제(?!나라)|사용)(?:\\s*(?:되었습니다|됐습니다|안내|내역|완료|금액|액))*';

function merchantOf(t) {
  const hasAccount = /^\s*[\d*-]*\*[\d*-]*\d[\d*-]*\s*$/m.test(t);
  let s = t
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(FX, ' ') // 12.99 같은 외화 금액을 날짜로 읽지 않게 먼저 지웁니다.
    .replace(/(?<!\d)20\d{2}\s*[./\-년]\s*\d{1,2}\s*[./\-월]\s*\d{1,2}일?/g, ' ')
    .replace(new RegExp(`^.*[가-힣]\\*[가-힣]*님?\\s+\\S+\\s*\\([\\d*]{3,8}\\)\\s*$`, 'gm'), ' ') // "고*종 카드이름(6*2*)" 줄
    .replace(new RegExp(`^\\s*\\[?\\s*${ISSUER}\\s*(?:카드|체크|은행(?!구내|[가-힣]*(?:식당|매점|카페)))*\\s*(?:체크|신용)?\\s*(?:카드)?\\s*\\]?(?:\\s*[A-Z]{1,2}(?=\\s))?\\s*${CARDNO}?(?=\\s*${VERB})?`, 'm'), ' ')
    .replace(new RegExp(`${ISSUER}\\s*(?:카드|체크카드|체크|은행(?!구내|[가-힣]*(?:식당|매점|카페)))\\s*${CARDNO}?`, 'g'), ' ')
    .replace(/(?<![\d*./-])\d{1,2}[/.-]\d{1,2}(?=\s*(?:\([월화수목금토일]\)\s*)?(?:\d{1,2}:|\s|$))/gm, ' ')
    .replace(/\d{1,2}\s*월\s*\d{1,2}\s*일/g, ' ').replace(/\([월화수목금토일]\)/g, ' ')
    .replace(/(?:오전|오후)?\s*\d{1,2}:\d{2}(?::\d{2})?/g, ' ')
    .replace(/\((?:[A-Z]{2})\)/g, ' ')
    .replace(new RegExp(`(?<![\\d,*])\\d+(?:\\.\\d+)?\\s*만\\s*(?:\\d+\\s*천)?\\s*(?:${NUM})?\\s*원|(?:KRW|₩)\\s*${NUM}|(?<![\\d,*])${NUM}\\s*원|(?<![\\d,*])\\d{1,3}(?:,\\d{3})+(?![\\d,*])`, 'gi'), ' ')
    .replace(/[([]?\s*(?:일시불|할부\s*\d+\s*개월|\d+\s*개월(?:\s*할부)?)\s*[)\]]?/g, ' ')
    .replace(new RegExp(`(?:SOL\\s*트래블|트래블\\S*)?\\s*(?:체크카드|신용카드|체크|신용)?\\s*(?:${CARDNO}\\s*)?${VERB}`, 'g'), ' ')
    .replace(/(?:체크카드|스마트폰|자동이체|타행|폰뱅킹|인터넷)?\s*(?:출금|입금|이체)(?=\s|\d|$)(?:\s*\d+(?![\d가-힣A-Za-z]))?/gm, ' ')
    .replace(/(?:체크카드|신용카드|체크|신용)(?=\s|\(|$)(?:\s*\([\d*]+\))?/gm, ' ')
    .replace(/[가-힣]\*+[가-힣]*(?:\s*님)?(?:\s*\([\d*]+\))?/g, ' ').replace(/(?<![가-힣])[가-힣]{2,4}\s*님(?=\s|$)/gm, ' ')
    .replace(/\*{2,}(?:\s*님)?/g, ' ').replace(/^\s*\d{4}(?=\s|$)/gm, ' ').replace(/(?<!\S)[\d*-]{6,}(?!\S)/g, ' ')
    .replace(/\(\s*\)|\[\s*\]/g, ' ');
  const lines = s.split('\n').map((l) => l.replace(/[|/:·→]+(?=\s|$)|(?<=^|\s)[|/:·→,.-]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\])}:,.-]+|[\s[({:,-]+$/g, '').trim()).filter((l) => /[가-힣A-Za-z0-9]/.test(l) && !/^[[<][^\]>]*[\]>]?$/.test(l));
  if (hasAccount && lines.length > 1 && /^[가-힣]{2,4}$/.test(lines[0])) lines.shift(); // 계좌 주인 이름
  return (lines[lines.length - 1] || '').slice(0, 40);
}

// ---------------------------------------------------------------- 문자 해석
/** 기록하면 안 되는 문자면 이유를, 괜찮으면 '' */
export function rejectSms(raw) {
  const t = String(raw || '');
  if ((t.match(/\[(?:Web|웹|국외|국제)발신\]/gi) || []).length > 1) return '문자가 두 건 이상 들어 있어요. 한 건씩 붙여넣어 주세요.';
  if (/인증\s*번호|(?:^|[^A-Za-z])OTP(?![A-Za-z])/i.test(t)) return '인증번호 문자예요. 결제 문자가 아니어서 입력하지 않았어요.';
  if (/\(\s*광고\s*\)|무료\s*수신\s*거부|무료거부/.test(t)) return '광고 문자예요. 결제 문자가 아니어서 입력하지 않았어요.';
  if (/거절|한도\s*초과|승인\s*불가|승인\s*실패|결제\s*실패|잔액\s*부족/.test(t)) return '결제가 거절된 문자예요. 실제로 결제되지 않아 입력하지 않았어요.';
  if (/결제\s*예정|출금\s*예정|청구\s*금액|이용\s*대금\s*명세|명세서/.test(t)) return '카드 대금 안내 문자예요. 결제할 때마다 이미 기록했다면 중복되므로 입력하지 않았어요.';
  return '';
}

// ---------------------------------------------------------------- 말하듯 적은 짧은 글
const CARDISH = /발신\]|페이\S*\s*(?:사용|결제|승인)|\(\d{4}\)|승인|누적|잔액|출금|입금|이체|일시불|할부|개월|(?:체크|신용|신한|국민|삼성|현대|롯데|우리|하나|농협|BC|비씨|씨티)\s*카드|카드\s*(?:대금|값|론|\()|취소|환불|\*|\d{1,2}:\d{2}|결제(?!\s*(?:했|함|한))|은행|뱅크|https?:/;
const N1 = '일이삼사오육칠팔구', SAID = new RegExp(`(?<![\\d,.])(?:(?<![가-힣])(?=[${N1}십백천만억])|(?=\\d))((?:(?:\\d[\\d,.]*|[${N1}])?\\s?[십백천만억]\\s?)*(?:\\d[\\d,]*)?\\s?원?)(?=\\s|$|[.!~]|을|를|어치|짜리|치|이|씩|정도|주고|에|내고|받)`, 'g');
const DID = new RegExp(`(?:^|\\s+)(?:(?:안|못|더|다|또|막|좀|같이)\\s+)*(?:사\\s*(?:먹|마[시셨심]|줬|줌|서|옴|왔)|먹[었음고]|마[시셨심]|샀|삼(?![가-힣])|썼|씀|냈|냄(?![가-힣])|탔|탐(?![가-힣])|봤|봄(?![가-힣])|받[았음은]|보냈|보냄|보내\\s*[줬주줌]|줬|줌(?![가-힣])|주[셨심]|드[렸림]|벌었|결제|계산|구매|구입|주문|지불|충전\\s*[했함]|팔[았음아]|들어[왔옴]|생겼|나[갔감])[가-힣]*[\\s.!~ㅋㅎㅠ^]*$`);
const AGO = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 일주일: 7, 열흘: 10, 보름: 15 };
/** 사람이 적은 날짜: 어제 · 3일 전 · 지난주 토요일 · 25일 · 12월 31일. 연도나 달이 없으면 오늘에서 가장 가까운 날로 봅니다(앞날이면 저장할 때 다시 물어봅니다). */
function saidDate(t, ref) {
  const y = ref.getFullYear(), mo = ref.getMonth(), at = (n) => key(new Date(y, mo, ref.getDate() + n)), now = new Date(y, mo, ref.getDate());
  const past = /[았었했됐왔갔샀썼냈탔봤줬받팔]|[가-힣][음냄씀]$/.test(t), near = (list) => list.filter((d) => d && d - now < (past ? 1 : 32 * 864e5)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
  let m = t.match(/(?<![가-힣])(오늘|어제|어저께|어젯|엊그제|엊그저께|그저께|그제|그끄저께|내일|모레)(?:는|은|에)?(?=[\s,.]|$|아침|점심|저녁|밤|낮|새벽)/);
  if (m) return { text: m[0], date: at({ 오늘: 0, 어제: -1, 어저께: -1, 어젯: -1, 그끄저께: -3, 내일: 1, 모레: 2 }[m[1]] ?? -2) };
  m = t.match(/(?<![가-힣\d])(?:(\d{1,3})\s*(일|주일?)|(하루|이틀|사흘|나흘|일주일|열흘|보름))\s*전(?:에|날)?(?![가-힣])/);
  if (m) return { text: m[0], date: at(-(m[1] ? m[1] * (m[2] === '일' ? 1 : 7) : AGO[m[3]])) };
  m = t.match(/(?:20\d{2}\s*년\s*)\d{1,2}\s*월\s*\d{1,2}\s*일(?:에|날)?/);
  if (m) return { text: m[0], date: smsDate(m[0], ref) };
  m = t.match(/(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:에|날)?/) || t.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])(?:에)?/);
  if (m) { const d = near([y - 1, y, y + 1].map((v) => real(v, +m[1], +m[2]))); return d ? { text: m[0], date: key(d) } : null; }
  m = t.match(/(?:(?:(지난|저번|이번|다음)\s*주)\s*|(지난|저번)\s*)?(?<![가-힣])([월화수목금토일])(?:요일|욜)(?:에|날)?(?![가-힣])/);
  if (m) {
    const today = (now.getDay() + 6) % 7, i = '월화수목금토일'.indexOf(m[3]), n = i - today;
    return { text: m[0], date: at(m[1] ? n + ({ 이번: 0, 다음: 7 }[m[1]] ?? -7) : n > 0 || (n === 0 && m[2]) ? n - 7 : n) };
  }
  m = t.match(/(?<!\S)(\d{1,2})일(?:에|날)(?![가-힣])/) || t.match(/^(\d{1,2})일(?=\s)(?!\s*(?:권|이용|동안|치|간|짜리|여행|숙박|정기))/);
  if (m) { const d = near([-1, 0, 1].map((v) => { const b = new Date(y, mo + v, 1); return real(b.getFullYear(), b.getMonth() + 1, +m[1]); })); return d ? { text: m[0], date: key(d) } : null; }
  return null;
}
/** 카드 문자가 아니라 사람이 짧게 쓴 말("어제 떡볶이 3천원")이면 날짜·금액·곳을 나눠 읽습니다. 아니면 null */
export function parseSaid(text, ref, cats, pms) {
  let t = String(text || '').normalize('NFC').trim(), paid = '';
  if (t.length <= 40 && !/\n/.test(t)) t = t.replace(/(?<!\S)([가-힣A-Za-z]*(?:카드|페이|현금|계좌\s?이체|계좌|통장))으?로(?=\s)/, (_, w) => { paid = w; return ' '; }).trim(); // "현금으로 붕어빵 3천원"
  if (!t || t.length > 40 || /\n/.test(t) || CARDISH.test(t)) return null;
  let found = [...t.matchAll(SAID)].map((m) => ({ m, n: readKorean(m[1]) || (/^\d[\d,]*\s?원?$/.test(m[1].trim()) ? toAmount(m[1]) : 0) })).filter((v) => v.n > 0);
  const won = found.filter((v) => /원\s*$/.test(v.m[1]));
  found = won.length ? won : found.filter((v) => /[만천백억]/.test(v.m[1]) || v.n >= 100);
  if (found.length !== 1) return null; // 금액이 없거나 둘 이상이면 헷갈리지 않게 원래 방식으로 읽습니다.
  const { m, n: amount } = found[0];
  let rest = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length).replace(/^(?:을|를|어치|짜리|치|이나|이|씩|정도|주고|에|내고)(?=\s|$)/, '')}`, date = key(ref);
  const when = saidDate(rest, ref);
  if (when) { date = when.date; rest = rest.replace(when.text, ' '); }
  rest = rest.replace(/(?<![가-힣])(?:아침|점심|저녁|밤|새벽|방금|아까)에(?![가-힣])/, ' ').replace(/\s+/g, ' ').trim();
  const buy = /샀|삼$|먹|마셨|마심|썼|씀|(?<!보)냈|탔|결제|계산|구매|구입|주문|지불|드렸|드림|사\s?[줬줌]/.test(rest), give = /줬|줌$|준\s*돈|보냈|보냄|보내/.test(rest), child = /동생|아들|딸|조카|손자|손녀|손주/.test(rest);
  const from = /주[셨심]/.test(rest) || ((/[가-힣](?:가|이|께서)\s/.test(rest) || /엄마|아빠|할머니|할아버지|이모|고모|삼촌/.test(rest)) && !/한테|에게|께(?!서)/.test(rest));
  const got = !buy && (give || /주[셨심]/.test(rest) ? from : /받[았음은]|벌었|생겼|들어[왔옴]|월급|세뱃돈|팔[았음아]|당첨(?:금|됐|돼|되)?(?![가-힣])|기초연금|노령연금/.test(rest) || (/용돈$/.test(rest) && !child));
  let name = rest, prev;
  do { prev = name; name = name.replace(DID, '').trim(); } while (name !== prev);
  name = name.replace(/(?<=[가-힣A-Za-z\d]{2})(?:에서|에게서|한테서|한테|에게|께서)(?=\s|$)/g, '').replace(got ? /(?<=[가-힣]{2})(?:가|이)(?=\s|$)/ : /(?!)/, '')
    .replace(/(?<=[가-힣A-Za-z\d]{2})(?:을|를|으로)$/, '').replace(/^[\s,.·:~!-]+|[\s,.·:~!ㅋㅎㅠ-]+$/g, '').slice(0, 40);
  const type = got ? 'income' : 'expense';
  return { type, date, merchant: name || (got ? '수입' : ''), amount, category: suggestCategory(name, type, cats) || unknownCategory(type, cats), paymentMethod: paid ? payment(/현금/.test(paid) ? `${paid} 계좌` : paid, '', type, pms) : got ? '' : lastPayment(pms, type), suggestedTags: [], note: '', memo: '', said: true };
}

export function parseSms(raw, ref, cats, pms) {
  const said = parseSaid(raw, ref, cats, pms); if (said) return said;
  const t0 = String(raw || '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\[(?:Web|웹|국외|국제)\s*발신\]/gi, ' ').replace(/[\t\u00a0]/g, ' ').trim();
  const t = t0.replace(NOT_PAID, ' ');
  const cancel = /(?:승인|결제|이용|사용|거래)\s*취소|취소\s*(?:완료|처리|승인)|환불/.test(t) || /(?<![가-힣])취소(?![가-힣])/.test(t);
  const deposit = /입금/.test(t) && !/출금/.test(t);
  const type = cancel || deposit ? 'income' : 'expense';
  const fx = t.match(FX), noFx = t.replace(FX, ' ');
  const amount = amountOf(fx ? noFx.replace(/(?<!\d)\d{1,3}(?:,\d{3})+(?!\s*원|[\d,])/g, ' ') : noFx);
  const merchant = merchantOf(t);
  const months = t.match(/(?:할부\s*)?(\d{1,2})\s*개월/);
  const tags = [];
  if (cancel) tags.push('환불');
  if (/배달의민족|우아한형제들|배민|쿠팡이츠|요기요/.test(merchant)) tags.push('배달');
  if (/택시|카카오T/i.test(merchant)) tags.push('택시');
  if (fx || /해외\s*(?:승인|결제|이용)/.test(t)) tags.push('해외결제');
  const notes = [];
  if (fx && amount === null) notes.push(`해외 결제(${fx[0].trim()})예요. 원화 금액을 알 수 없어 비워 두었어요. 원화로 입력해 주세요.`);
  if (type === 'expense' && /출금|이체/.test(t) && new RegExp(`카드\\s*(?:대금|값)|${ISSUER}\\s*카드(?!\\s*(?:승인|체크))`).test(t)) notes.push('카드 대금이 출금된 문자 같아요. 결제할 때마다 기록하셨다면 중복되니 저장하지 마세요.');
  if (/이체\s*(?:승인|완료)?/.test(t) && !notes.length) notes.push('이체 문자예요. 본인 계좌끼리 옮긴 돈이라면 저장하지 마세요.');
  return {
    type, date: smsDate(t, ref), merchant: merchant || (type === 'income' ? '수입' : '문자 입력 내역'), amount,
    category: categorize(merchant, type === 'income' ? t : '', type, cats, cancel), paymentMethod: payment(t, merchant, type, pms),
    suggestedTags: tags, note: notes.join(' '), memo: months && +months[1] > 1 ? `할부 ${+months[1]}개월 (전체 금액)` : '',
  };
}

// ---------------------------------------------------------------- 문자 여러 건
const SENT = /\[(?:Web|웹|국외|국제)\s*발신\]/gi;
const clean = (v) => String(v || '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\t\u00a0]/g, ' ');
const paidIn = (t) => { const s = t.replace(NOT_PAID, ' '); return amountOf(s.replace(FX, ' ')) !== null || s.search(FX) >= 0; };
const HEAD = new RegExp(`^\\s*\\[?\\s*${ISSUER}\\s*(?:카드|체크|은행|\\]|[(\\d*])`);
/** 금액이 없는 조각은 앞 문자에 붙입니다(한 문자가 빈 줄로 나뉜 경우). */
const joined = (list, gap) => {
  const out = [];
  for (const t of list.map((v) => v.trim()).filter(Boolean)) if (out.length && !paidIn(t) && !rejectSms(t)) out[out.length - 1] += gap + t; else if (out.length && !paidIn(out[out.length - 1]) && !rejectSms(out[out.length - 1])) out[out.length - 1] += gap + t; else out.push(t);
  return out;
};
/** 붙여넣은 글을 문자 한 건씩 나눕니다. 한 건뿐이면 그대로 한 칸 */
export function splitSms(raw) {
  const t = clean(raw).trim(); if (!t) return [];
  const marks = [...t.matchAll(SENT)].map((m) => m.index);
  if (marks.length > 1) {
    const cut = marks.map((m, i) => t.slice(m, marks[i + 1])), head = t.slice(0, marks[0]).trim();
    return (head && paidIn(head) ? [head, ...cut] : cut).map((v) => v.trim()).filter((v) => v.replace(SENT, '').trim());
  }
  const lines = t.split('\n').map((v) => v.trim()).filter(Boolean);
  if (lines.length < 2) return [t];
  const said = (v) => !!parseSaid(v, new Date(), [], []);
  if (lines.every(said)) return lines;
  const blocks = joined(t.split(/\n\s*\n/), '\n');
  if (blocks.length > 1 && blocks.every((b) => CARDISH.test(b) || said(b) || rejectSms(b))) return blocks.flatMap(splitSms);
  const heads = lines.reduce((o, l) => { if (HEAD.test(l) || !o.length) o.push([]); o[o.length - 1].push(l); return o; }, []).map((l) => l.join('\n'));
  const byHead = joined(heads, '\n'); if (byHead.length > 1 && byHead.every((b) => HEAD.test(b))) return byHead;
  if (lines.every((l) => paidIn(l) && (CARDISH.test(l) || said(l)))) return lines;
  return [t];
}
/** 여러 건을 읽어 확인 목록으로 만듭니다. 이미 있는 내역·취소된 결제·읽지 못한 문자는 처음부터 빼 둡니다. */
export function readBatch(chunks, ref, cats, pms, list = history) {
  const now = key(ref), rows = chunks.slice(0, 200).map((raw, i) => {
    const why = rejectSms(raw); if (why) return { id: i, raw, no: why, on: false };
    const p = parseSms(raw, ref, cats, pms), entry = { type: p.type, date: p.date || now, merchant: p.merchant || p.category, amount: p.amount || 0, category: p.category, paymentMethod: p.paymentMethod || undefined, tags: p.suggestedTags, memo: p.memo || undefined, isPriceEstimated: false, source: 'ai' };
    return { id: i, raw, entry, on: true, note: p.note, ...(p.amount ? {} : { no: p.note || '금액을 읽지 못했어요. 이 문자는 따로 입력해 주세요.', on: false }) };
  });
  const ok = rows.filter((r) => !r.no), used = new Set(), texts = new Set();
  for (const r of ok) {
    const e = r.entry, t = r.raw.replace(/\s+/g, ' ');
    if (!(e.type === 'income' && e.tags.includes('환불'))) continue;
    if (texts.has(t)) { r.on = false; r.note = '같은 문자가 두 번 들어 있어요.'; continue; }
    texts.add(t);
    const pair = findCancelled(e, ok.filter((o) => !used.has(o.id)).map((o) => ({ ...o.entry, id: o.id, createdAt: o.id })));
    if (pair) { const o = ok.find((v) => v.id === pair.id); used.add(o.id); o.on = r.on = false; o.pair = r.pair = true; o.note = r.note = '취소된 결제라서 두 건 모두 빼 두었어요.'; continue; }
    const old = findCancelled(e, list.filter((o) => !used.has(o.id)));
    if (old) { used.add(old.id); r.remove = old.id; r.note = `저장하면 원래 내역을 삭제해요: ${label(old)}`; }
  }
  for (const r of ok) {
    const e = r.entry, t = r.raw.replace(/\s+/g, ' ');
    if (r.pair || r.remove || !r.on) continue;
    if (e.tags.includes('환불') ? false : texts.has(t) && !r.said && CARDISH.test(t)) { r.on = false; r.note = '같은 문자가 두 번 들어 있어요.'; continue; }
    texts.add(t);
    if (findDuplicate(e, list)) { r.on = false; r.note = '이미 저장된 내역이에요.'; }
    else if (e.date > now) { r.on = false; r.note = '오늘 이후의 날짜예요. 맞으면 선택해 주세요.'; }
    else if (/대금|옮긴 돈/.test(r.note)) r.on = false;
  }
  return rows;
}

// ---------------------------------------------------------------- 저장 전 확인
const label = (e) => `${+e.date.slice(5, 7)}월 ${+e.date.slice(8)}일 · ${e.merchant} · ${won(e.amount)}`;

/** 환불·취소에 대응하는 원래 지출: 같은 금액·같은 상호, 취소일 이전 92일 안 */
export function findCancelled(entry, list = history) {
  if (entry.type !== 'income' || !(isRefund(entry.category) || /환불|취소/.test((entry.tags || []).join(' ')))) return null;
  const a = norm(entry.merchant), [y, m, d] = entry.date.split('-').map(Number), from = key(new Date(y, m - 1, d - 92));
  if (!a) return null;
  return list.filter((e) => isReal(e) && e.type !== 'income' && e.amount === entry.amount && e.date <= entry.date && e.date >= from)
    .filter((e) => { const b = norm(e.merchant); return b === a || (a.length > 2 && b.length > 2 && (a.includes(b) || b.includes(a))); })
    .sort(newest)[0] || null;
}
export function findDuplicate(entry, list = history) {
  const k = norm(entry.merchant);
  return list.find((e) => isReal(e) && e.type === entry.type && e.date === entry.date && e.amount === entry.amount && norm(e.merchant) === k) || null;
}
/** 태그 칸: "여행, 친구 #맛집"처럼 한꺼번에 적어도 하나씩 나눕니다. */
export const splitTags = (v) => [...new Set(String(v).split(/[,#]+/).map((t) => t.trim()).filter(Boolean))];
const future = (date, ask, today) => date <= key(today) || ask(`오늘 이후의 날짜예요: ${dayLabel(date)}\n\n[확인] 이 날짜로 저장\n[취소] 돌아가서 날짜 수정`);
/** 수정할 때도 날짜를 앞날로 바꿨으면 한 번 물어봅니다. */
export const editOk = (entry, old, ask, today = new Date()) => (old && old.date === entry.date) || future(entry.date, ask, today);
/** 반환: {action:'save'} | {action:'remove', id} | {action:'stop'} */
export function beforeSave(entry, list, ask, today = new Date()) {
  if (!future(entry.date, ask, today)) return { action: 'stop' };
  const orig = findCancelled(entry, list);
  if (orig && ask(`취소된 결제의 원래 내역을 찾았어요.\n\n${label(orig)}\n\n[확인] 원래 내역을 삭제 (추천)\n[취소] 그대로 두고 환불 내역으로 따로 저장`)) return { action: 'remove', id: orig.id };
  if (findDuplicate(entry, list) && !ask(`같은 내역이 이미 있어요.\n\n${label(entry)}\n\n한 건 더 저장할까요?`)) return { action: 'stop' };
  return { action: 'save' };
}

// ---------------------------------------------------------------- 매달 반복
/** '매달' 태그가 붙은 내역 중 이번 달 날짜가 됐는데 아직 기록되지 않은 것 */
export function dueMonthly(list, today, skipped = {}) {
  const now = key(today), month = now.slice(0, 7), dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const oldest = key(new Date(today.getFullYear(), today.getMonth() - 2, 1)), groups = new Map();
  for (const e of [...list].sort(newest)) {
    const k = `${e.type}|${norm(e.merchant)}`;
    groups.has(k) ? groups.get(k).push(e) : groups.set(k, [e]);
  }
  const out = [];
  for (const [k, g] of groups) {
    const last = g[0];
    if (!(last.tags || []).includes(MONTHLY_TAG) || last.date.slice(0, 7) >= month || last.date < oldest || skipped[k] === month) continue;
    // 31일 항목이 30일까지인 달을 지나도 다시 31일로 돌아오도록 가장 늦은 날을 기준으로 합니다.
    const day = Math.min(dim, Math.max(...g.filter((e) => (e.tags || []).includes(MONTHLY_TAG)).map((e) => +e.date.slice(8))));
    const date = `${month}-${pad(day)}`;
    if (date > now) continue;
    out.push({ key: k, entry: { type: last.type, date, merchant: last.merchant, amount: last.amount, category: last.category, paymentMethod: last.paymentMethod, tags: [...last.tags], memo: last.memo, isPriceEstimated: false, source: 'manual' } });
  }
  return out;
}
const SKIP = 'pocketbudget_monthly_skip_v1';
export function readSkips() { try { return JSON.parse(localStorage.getItem(SKIP)) || {}; } catch { return {}; } }
export function skipMonth(keys, today) {
  const s = readSkips();
  for (const k of keys) s[k] = key(today).slice(0, 7);
  try { localStorage.setItem(SKIP, JSON.stringify(s)); } catch {}
  return s;
}

// ---------------------------------------------------------------- 예산에 더할 수입
export const policy = (p) => (p === 'separate' || p === 'refund_only' ? p : 'add_to_budget');
let refundName = '';
export function setCategories(cats) { refundName = cats.find((c) => c.id === 'cat-refund')?.name || ''; }
/** 환불 분류의 이름을 바꿔도 계속 환불로 봅니다. */
const isRefund = (name) => name === refundName || /환불|페이백|취소/.test(name);
/** 예산에 더해지는 금액: 모두 / 환불만 / 없음 */
export function budgetIncome(items, p) {
  if (p === 'separate') return 0;
  return items.filter((e) => e.type === 'income' && (p !== 'refund_only' || isRefund(e.category))).reduce((a, e) => a + e.amount, 0);
}

// ---------------------------------------------------------------- 저장 순번
// 기록은 두 곳(localStorage, IndexedDB)에 저장합니다. 아이폰은 앱을 오래 내려두면 IndexedDB 연결을 끊을 수 있어서,
// 저장할 때마다 양쪽에 같은 순번을 남기고 다시 열 때 순번이 더 큰(최신) 쪽을 씁니다.
const REV = 'pocketbudget_rev_v1';
const revs = () => { try { return JSON.parse(localStorage.getItem(REV)) || {}; } catch { return {}; } };
let lastRev = 0;
/** ok=false: localStorage 저장 실패(용량 초과 등). 그쪽 자료는 낡았다고 표시합니다. */
export function stamp(name, ok) {
  const all = revs(), v = lastRev = Math.max(Date.now(), lastRev + 1, (all[name] || 0) + 1);
  all[name] = ok ? v : -1;
  try { localStorage.setItem(REV, JSON.stringify(all)); } catch { try { localStorage.removeItem(REV); } catch {} }
  return v;
}
export const localNewer = (name, dbRev) => (revs()[name] || 0) > (dbRev || 0);
export const localTrusted = (name) => (revs()[name] || 0) > 0;
/** 순번이 없던 옛 버전에서 처음 넘어올 때: 휴대폰 저장소에만 남은 더 새로운 기록이 있는지 */
export function localHasNewer(local, db) {
  const ids = new Set(db.map((e) => e.id)), top = db.reduce((m, e) => Math.max(m, e.createdAt || 0), 0);
  return local.some((e) => !ids.has(e.id) && e.createdAt > top) && local.length >= db.length;
}
/** 저장소를 다 읽기 전에 사용자가 추가·수정·삭제한 것을, 읽어 온 기록 위에 다시 얹습니다. */
export function rebase(first, now, loaded) {
  if (first === now) return loaded;
  const was = new Map(first.map((e) => [e.id, e])), is = new Map(now.map((e) => [e.id, e])), have = new Set(loaded.map((e) => e.id));
  const kept = loaded.filter((e) => is.has(e.id) || !was.has(e.id)).map((e) => (is.has(e.id) && is.get(e.id) !== was.get(e.id) ? is.get(e.id) : e));
  return [...now.filter((e) => !was.has(e.id) && !have.has(e.id)), ...kept];
}
// ---------------------------------------------------------------- 저장본 점검
// 휴대폰 저장소의 글자가 깨졌거나 비었는데 순번만 '최신'이면, 멀쩡한 IndexedDB 쪽을 빈 내용으로 덮어쓸 수 있습니다. 켤 때 한 번 확인합니다.
const list1 = (v) => Array.isArray(v) && v.length > 0;
const KEEP = { expenses: Array.isArray, budgets: (v) => typeof v?.monthly === 'number', categories: list1, paymentMethods: list1, settings: (v) => !!v && typeof v === 'object' };
try {
  const all = revs(); let bad = false;
  for (const [name, fine] of Object.entries(KEEP)) {
    let ok = false;
    try { ok = fine(JSON.parse(localStorage.getItem(`pocketbudget_${name === 'paymentMethods' ? 'payment_methods' : name}_v1`))); } catch {}
    if (!ok && all[name] > 0) { all[name] = -1; bad = true; }
  }
  if (bad) localStorage.setItem(REV, JSON.stringify(all));
} catch {}
// 앱을 켜고 저장본을 다 불러오기 전에 적은 것은 따로 보관했다가, 불러온 기록에 합칩니다(그 사이에 앱을 닫아도 남게).
const PEND = 'pocketbudget_pending_v1';
let before = null;
try { const v = JSON.parse(localStorage.getItem(PEND)); if (Array.isArray(v?.add) && Array.isArray(v.del)) before = { add: v.add.filter((e) => e && e.id && validDate(e.date)), del: v.del }; } catch {}
export function applyPending(list) {
  if (!before) return list;
  const add = new Map(before.add.map((e) => [e.id, e])), del = new Set(before.del), have = new Set(list.map((e) => e.id));
  return [...before.add.filter((e) => !have.has(e.id)), ...list.filter((e) => !del.has(e.id)).map((e) => add.get(e.id) || e)];
}
export function keepPending(first, now) {
  if (first === now) return;
  const was = new Map(first.map((e) => [e.id, e])), is = new Set(now.map((e) => e.id)), add = new Map((before?.add || []).filter((e) => is.has(e.id)).map((e) => [e.id, e]));
  for (const e of now) if (was.get(e.id) !== e) add.set(e.id, e);
  const del = [...new Set([...(before?.del || []), ...first.map((e) => e.id)])].filter((id) => !is.has(id));
  try { localStorage.setItem(PEND, JSON.stringify({ add: [...add.values()], del })); } catch { saveFailed('expenses'); }
}
export const slowStore = () => window.alert('저장된 기록을 불러오는 데 시간이 걸리고 있어요. 앱을 완전히 닫았다가 다시 열어 주세요.\n\n방금 입력한 내용은 보관되어 있어요.');
/** 백업 파일에 적힌 날짜 → "12월 20일 (일)". 없으면 '' */
export function backupDay(iso) { const d = new Date(typeof iso === 'string' ? iso : NaN); return Number.isNaN(d.getTime()) ? '' : dayLabel(key(d)); }
/** 백업 파일의 화면 색·말투·첫 화면 구성 가운데 쓸 수 있는 것만 */
export function pickLook(v, themes, voices) {
  if (!v || typeof v !== 'object') return null;
  const o = { widgets: {} };
  if (themes.some((t) => t.id === v.theme)) o.theme = v.theme;
  if (voices.some((t) => t.id === v.persona)) o.persona = v.persona;
  if (typeof v.customPersonaPrompt === 'string') o.customPersonaPrompt = v.customPersonaPrompt.slice(0, 200);
  if (v.coach && typeof v.coach === 'object') o.coach = readCoach(v.coach);
  if (v.freq && typeof v.freq === 'object') o.freq = readFreq(v.freq);
  for (const k of ['aiBriefing', 'miniSummary', 'donutChart', 'recentList']) if (typeof v.widgets?.[k] === 'boolean') o.widgets[k] = v.widgets[k];
  return o;
}
const failed = new Set(); let warned = 0, tell = null;
export const saveOk = () => failed.size === 0;
export function saveDone(name) { failed.delete(name); if (name === 'expenses') try { localStorage.removeItem(PEND); } catch {} }
export function saveFailed(name) {
  failed.add(name);
  tell?.('⚠️ 저장하지 못했어요');
  if (Date.now() - warned < 60000) return; // 계속 실패하면 1분에 한 번만 알립니다.
  warned = Date.now();
  setTimeout(() => window.alert('방금 변경한 내용을 저장하지 못했어요. 휴대폰 저장 공간이 부족할 수 있어요.\n\n앱을 닫기 전에 [백업]을 눌러 백업 파일을 저장해 주세요.'), 0);
}
/** 아이폰·아이패드. 요즘 아이패드는 자기를 맥이라고 알려서 터치 여부도 봅니다. */
export const isApple = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** 카카오톡 같은 앱 안에서 연 화면. 여기서는 홈 화면에 설치할 수 없습니다. */
export const inApp = () => /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
/** 백업 파일 읽기. 다른 파일 위에 덮어써서 뒤에 옛 글자가 남은 파일도 앞부분(온전한 백업)만 읽습니다. */
export function readJson(text) {
  const t = String(text).replace(/^\uFEFF/, '');
  try { return JSON.parse(t); } catch (e) { const end = t.search(/\n\}/); if (end > 0) return JSON.parse(t.slice(0, end + 2)); throw e; }
}
/** 엑셀(CSV) 저장. 아이폰은 홈 화면 앱에서 내려받기가 확실하지 않아 공유창('파일에 저장')으로 보냅니다. false=취소 */
export async function saveCsv(blob, name) {
  if ((isApple() || window.PocketAndroid) && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], name, { type: 'text/csv' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return true; }
    } catch (e) { if (e && e.name === 'AbortError') return /못했/.test(e.message) ? null : false; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  releaseLater(url);
  return true;
}
/** 달력에서 고른 날짜로 기록창을 엽니다. 한 번 쓰면 비워져 다음에는 다시 오늘로 시작합니다. */
let start = null;
export function startAt(k) { start = k; }
export function takeStart(today) { const k = start; start = null; return k && validDate(k) ? k : today; }
/** 내려받기가 끝나기 전에 파일이 사라지지 않게 천천히 정리합니다. */
export const releaseLater = (url) => setTimeout(() => URL.revokeObjectURL(url), 60000);

// ---------------------------------------------------------------- 입력 도우미
/** "12,500.00" → 12500. 전각 숫자도 읽고, 너무 큰 값은 막습니다. */
const DIGIT = '영일이삼사오육칠팔구', STEP = { 천: 1000, 백: 100, 십: 10 };
/** "3만원" "1만 2,500원" "3만5천" "천오백원" → 숫자. 그런 모양이 아니면 null */
export function readKorean(v) {
  let t = String(v).normalize('NFKC').replace(/[₩,\s]/g, '').replace(/원$/, '');
  if (!/[십백천만억]/.test(t) || !/^[\d.일이삼사오육칠팔구십백천만억]+$/.test(t)) return null;
  t = t.replace(/[일이삼사오육칠팔구]/g, (c) => DIGIT.indexOf(c));
  const small = (p) => { // 만보다 작은 자리: "3천5백20", "2500", "1.5"
    if (!p) return 0;
    if (/^\d+(?:\.\d+)?$/.test(p)) return +p;
    const m = p.match(/^(?:(\d?)천)?(?:(\d?)백)?(?:(\d?)십)?(\d{0,3})$/); if (!m) return NaN;
    return ['천', '백', '십'].reduce((a, u, i) => a + (m[i + 1] === undefined ? 0 : (+m[i + 1] || 1) * STEP[u]), +m[4] || 0);
  };
  const m = t.match(/^(?:([^억만]*)억)?(?:([^억만]*)만)?([^억만]*)$/); if (!m) return null;
  const big = (p, u) => (p === undefined ? 0 : p === '' ? u : (small(p) || NaN) * u), n = big(m[1], 1e8) + big(m[2], 1e4) + small(m[3]);
  return n > 0 && n <= 99999999999 ? Math.round(n) : null;
}
/** 금액 칸의 덧셈·뺄셈: "12000+3500" "3만-5천". 식이 아니면 null, 0보다 작으면 0 */
const OPS = /[+\-−–＋－]/g, tidy = (v) => String(v).normalize('NFKC').replace(OPS, (c) => (c === '+' ? '+' : '-')).replace(/[₩,\s]/g, '').replace(/원(?=[+-]|$)/g, '');
const isSum = (t) => /^[\d.일이삼사오육칠팔구십백천만억]+(?:[+-][\d.일이삼사오육칠팔구십백천만억]*)+$/.test(t) && !/^0\d/.test(t);
export function readSum(v) {
  const t = tidy(v); if (!isSum(t)) return null;
  let n = 0;
  for (const m of t.matchAll(/(^|[+-])([^+-]*)/g)) if (m[2]) n += (m[1] === '-' ? -1 : 1) * (readKorean(m[2]) || parseInt(m[2].replace(/\.\d*$/, '').replace(/\D/g, '').slice(0, 11), 10) || 0);
  return Math.min(99999999999, Math.max(0, n));
}
/** 금액 칸에 적은 그대로 간직할 글자: 숫자이거나 '12000+3500' 같은 식 */
export function typedAmount(v) {
  const t = tidy(v);
  if (!isSum(t)) { const n = toAmount(v); return n ? String(n) : ''; }
  return t.replace(/[+-]{2,}/g, (m) => m[m.length - 1]).slice(0, 60).replace(/[^+-]+/g, (p) => String(toAmount(p)));
}
/** [＋] [－] 단추: 아이폰 숫자판에는 기호가 없습니다. */
export const addSign = (v, sign) => (v ? `${String(v).replace(/[+-]+$/, '')}${sign}`.slice(0, 60) : '');
export const hasSum = (v) => /\d[+-]/.test(String(v));
export function toAmount(v) {
  const sum = readSum(v); if (sum !== null) return sum;
  const k = readKorean(v); if (k) return k;
  const t = String(v).normalize('NFKC').replace(/\.\d*$/, '').replace(/[^0-9]/g, '').slice(0, 11);
  return t ? parseInt(t, 10) : 0;
}
const AUTO_TAGS = ['환불', '배달', '택시', '해외결제'];
/** 문자를 다시 분석하면 앞 문자에서 붙은 자동 태그는 빼고 새 태그를 넣습니다. */
export const mergeTags = (now, add) => Array.from(new Set([...now.filter((t) => !AUTO_TAGS.includes(t)), ...add]));
/** 좁은 칸용 금액: 천만 원부터 만 원 단위로 줄여 숫자가 잘려 보이지 않게 합니다. */
export function brief(n) {
  const a = Math.abs(Math.round(n)), s = n < 0 ? '-' : '';
  if (a < 1e7) return `${s}${won(a)}`;
  return a < 1e8 ? `${s}${Math.floor(a / 1e4).toLocaleString('ko-KR')}만원` : `${s}${(Math.floor(a / 1e6) / 100).toLocaleString('ko-KR')}억원`;
}

// ---------------------------------------------------------------- 지난달 예산 보존
// 예산을 바꾸면 이번 달부터 적용하고, 지난달은 그때의 예산으로 계속 보여 줍니다.
// budgets.since = 지금 예산을 정한 달, budgets.past = [{ until: 'YYYY-MM'(그 달까지), from: 정한 달, ...그때 예산 }]
// 처음 예산을 정하기 전의 달은 '예산 없음'입니다. since가 없으면(옛 버전) 모든 지난달에 지금 예산을 씁니다.
const PLAN = ['mode', 'monthly', 'weekly', 'daily', 'rolloverEnabled', 'incomePolicy', 'categoryLimits'];
const plan = (b) => Object.fromEntries(PLAN.map((k) => [k, b[k]]));
const same = (a, b) => PLAN.every((k) => (k === 'categoryLimits' ? JSON.stringify(Object.entries(a[k] || {}).sort()) === JSON.stringify(Object.entries(b[k] || {}).sort()) : (a[k] || 0) === (b[k] || 0)));
const isMonth = (v) => typeof v === 'string' && (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) || validDate(v));
const sinceDay = (v) => (v.length === 7 ? `${v}-01` : v), untilDay = (v) => (v.length === 7 ? `${v}-31` : v);
export const samePlan = same;
export function keepBudget(old, next, today) {
  const { since, past } = pastBudgets(old), keep = { ...(since ? { since } : {}), ...(past ? { past } : {}) };
  if (same(old, next)) return { ...next, ...keep };
  const now = period(today, readPlan(next.period)), m = now.cal ? now.startKey.slice(0, 7) : now.startKey, none = !(old.monthly || old.weekly || old.daily || Object.keys(old.categoryLimits || {}).length);
  const last = move(now.startKey, -1), list = (since ? sinceDay(since) : '') < now.startKey && (!none || past) ? [...(past || []), { until: now.cal ? last.slice(0, 7) : last, ...(since ? { from: since } : {}), ...plan(old) }] : past;
  return { ...next, since: m, ...(list ? { past: list } : {}) };
}
/** 그 기간에 쓰던 예산. 급여일이 며칠 옮겨져도 흔들리지 않게 기간의 한가운데 날짜로 찾습니다. */
export function budgetFor(b, span) {
  const mid = move(span.startKey, Math.floor(span.daysInMonth / 2)), p = (b.past || []).find((v) => untilDay(v.until) >= mid), from = p ? p.from : b.since;
  if (from && mid < sinceDay(from)) return { ...b, monthly: 0, weekly: 0, daily: 0, categoryLimits: {} };
  return p ? { ...b, ...plan(p) } : b;
}
/** 저장본·백업 파일에서 읽을 때 이상한 값은 버립니다. */
export function pastBudgets(b) {
  const n = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const past = (Array.isArray(b?.past) ? b.past : []).filter((v) => v && isMonth(v.until) && n(v.monthly) && n(v.weekly) && n(v.daily))
    .map((v) => ({ until: v.until, ...(isMonth(v.from) ? { from: v.from } : {}), mode: v.mode === 'custom' ? 'custom' : 'auto', monthly: Math.round(v.monthly), weekly: Math.round(v.weekly), daily: Math.round(v.daily), rolloverEnabled: !!v.rolloverEnabled, incomePolicy: policy(v.incomePolicy),
      categoryLimits: Object.fromEntries(Object.entries(v.categoryLimits && typeof v.categoryLimits === 'object' ? v.categoryLimits : {}).filter(([, x]) => n(x))) })).sort((x, y) => untilDay(x.until).localeCompare(untilDay(y.until))), when = readPlan(b?.period);
  return { ...(plain(when) ? {} : { period: when }), ...(isMonth(b?.since) ? { since: b.since } : {}), ...(past.length ? { past } : {}) };
}

// ---------------------------------------------------------------- 영수증: 짐작한 금액
let guessed = false;
export const resetGuess = () => { guessed = false; };
export const wasGuess = () => guessed;
/** '합계' 글자를 못 읽었을 때 숫자들만 보고 고릅니다. 받은 돈 = 물건값 + 거스름돈이면 물건값을 씁니다. */
export function guessTotal(list, weak) {
  for (let i = list.length - 3; i >= 0; i--) if (list[i] > 0 && list[i + 1] === list[i] + list[i + 2]) { guessed = true; return list[i]; }
  if (weak || new Set(list).size > 1) guessed = true;
  return Math.max(...list);
}
/** 상호가 아닌 줄: 주소, 영수증 제목, 금액이 적힌 품목, 깨진 영문 */
export function notShop(line, raw = line) {
  if (/^(?:주문\s*(?:내역|서|번호)|결제\s*(?:내역|영수증|정보)|거래\s*명세|약제비|카드\s*전표|판매\s*영수증|(?:구매|대표자?|TEL|POS)(?=\s|$))/i.test(line)) return true;
  if (/(?:특별시|광역시|(?:서울|부산|대구|인천|광주|대전|울산|세종)시?\s+[가-힣]{1,4}[구군]\s|(?:경기|강원|충청[남북]|전라[남북]|경상[남북]|[충전경][남북]|제주)도?\s+[가-힣]{1,4}[시군]\s|[가-힣]{1,4}[구군]\s+[가-힣0-9]+[로길동])/.test(line) && /\d/.test(line)) return true;
  if (/\d{1,3},\d{3}/.test(raw)) return true;
  return !/[가-힣]/.test(line) && line.split(' ').some((w) => /^[a-z]/.test(w));
}
export const fixShop = (name) => name.replace(/^(?:6525|G525|6S25|GS2S)(?=\s|$)/, 'GS25');

// ---------------------------------------------------------------- 분류 관리
/** 분류 목록이 바뀔 때 기록과 한도가 함께 따라가게 합니다. 이름 변경은 옮기고, 삭제된 분류는 한도만 지웁니다. */
export function followCategories(before, after, expenses, budgets) {
  const now = new Map(after.map((c) => [c.id, c.name])), kept = new Set(now.values()), moved = new Map(), gone = [];
  for (const c of before) {
    if (!now.has(c.id)) { if (!kept.has(c.name)) gone.push(c.name); } else if (now.get(c.id) !== c.name) moved.set(c.name, now.get(c.id));
  }
  if (!moved.size && !gone.length) return { expenses, budgets };
  const follow = (l) => Object.fromEntries(Object.entries(l || {}).filter(([k]) => !gone.includes(k)).map(([k, v]) => [moved.get(k) || k, v]));
  return {
    expenses: moved.size ? expenses.map((e) => (moved.has(e.category) ? { ...e, category: moved.get(e.category) } : e)) : expenses,
    budgets: { ...budgets, categoryLimits: follow(budgets.categoryLimits), ...(budgets.past ? { past: budgets.past.map((b) => ({ ...b, categoryLimits: follow(b.categoryLimits) })) } : {}) },
  };
}
const used = (n) => (n ? `\n\n이 항목으로 기록한 내역 ${n}건은 삭제되지 않고 그대로 남아요.` : '');
export const askDeleteCategory = (name, list, ask) => ask(`'${name}' 분류를 삭제할까요?${used(list.filter((e) => e.category === name).length)}`);
export const askDeletePayment = (name, list, ask) => ask(`'${name}' 결제 수단을 삭제할까요?${used(list.filter((e) => e.paymentMethod === name).length)}`);
/** 새 기록의 기본 '낸 방법': 같은 종류(쓴 돈/받은 돈)를 마지막에 적을 때 고른 것. 없으면 비워 둡니다(안 쓴 카드가 적히지 않게). */
export function lastPayment(methods, type = 'expense') {
  const e = [...history].filter((v) => isReal(v) && (v.type === 'income') === (type === 'income')).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (type === 'income' && /신용카드/.test(e?.paymentMethod || '') && e.category !== refundName) return ''; // 용돈을 신용카드로 받지는 않습니다.
  return e && methods.some((m) => m.name === e.paymentMethod) ? e.paymentMethod : '';
}
/** 같은 번호(id)가 두 번 나오면 뒤의 것에 새 번호를 줍니다(번호가 같으면 하나를 고칠 때 둘 다 바뀜). */
export function uniqueIds(list) {
  const seen = new Set();
  return list.map((c) => { let id = c.id; for (let i = 2; seen.has(id); i++) id = `${c.id}-${i}`; seen.add(id); return id === c.id ? c : { ...c, id }; });
}
/** 기록하던 중에 분류를 바꾸고 돌아왔을 때 고를 분류: 방금 추가한 것 → 이름을 바꾼 것 → 지웠으면 '기타' */
export function keepCat(prev, next, name, type) {
  const added = next.filter((c) => !prev.some((p) => p.id === c.id) && (c.kind === type || c.kind === 'both'));
  if (added.length === 1 && next.length === prev.length + 1) return added[0].name;
  const was = prev.find((c) => c.name === name), now = was && next.find((c) => c.id === was.id);
  if (!was || next.some((c) => c.name === name)) return name;
  return now ? now.name : unknownCategory(type, next);
}
/** 백업의 분류를 지금 분류에 합칩니다. 이름만 다른 같은 분류는, 아직 안 쓴 쪽을 백업의 이름으로 바꿉니다. */
export function mergeList(mine, theirs, used) {
  const out = [...mine];
  for (const t of theirs) {
    if (out.some((c) => c.name === t.name)) continue;
    const i = out.findIndex((c) => c.id === t.id);
    if (i >= 0 && !used.has(out[i].name)) { out[i] = t; used.add(t.name); } else out.push(t);
  }
  return uniqueIds(out);
}
/** 받은 돈 화면의 빠른 버튼이 가리키는 분류. 이름을 바꿨거나 지웠어도 실제로 있는 분류를 고릅니다. */
export function incomeCategory(cats, name) {
  const id = { '용돈·급여': 'cat-allowance', 부수입: 'cat-side', '환불·페이백': 'cat-refund' }[name];
  const c = cats.find((v) => v.id === id) || cats.find((v) => v.name === name) || cats.find((v) => v.kind === 'income') || cats.find((v) => v.kind === 'both');
  return c ? c.name : name;
}
export const dayLabel = (k) => { const [y, m, d] = k.split('-').map(Number); return `${y === new Date().getFullYear() ? '' : `${y}년 `}${m}월 ${d}일 (${'일월화수목금토'[new Date(y, m - 1, d).getDay()]})`; };
/** 12500 → "1만 2,500원", 30000 → "3만원". 만 원보다 작으면 그대로 읽을 수 있어 '' */
export function readWon(n) {
  if (!(n >= 1e4)) return '';
  const c = (v) => v.toLocaleString('ko-KR'), eok = Math.floor(n / 1e8), man = Math.floor((n % 1e8) / 1e4), rest = n % 1e4;
  return `${[eok && `${c(eok)}억`, man && `${c(man)}만`, rest && (rest % 1000 ? c(rest) : `${rest / 1000}천`)].filter(Boolean).join(' ')}원`;
}

// ---------------------------------------------------------------- 지출 분석
/** 그 날짜가 속한 예산 기간의 첫날과 마지막 날 */
const span = (d) => { const p = period(d); return [p.startDate, p.endDate]; };
const total = (l) => l.reduce((a, e) => a + e.amount, 0);
const group = (l, f) => {
  const m = new Map();
  for (const e of l) { const k = f(e) || '미입력', v = m.get(k) || { name: k, sum: 0, count: 0 }; v.sum += e.amount; v.count++; m.set(k, v); }
  return [...m.values()].sort((a, b) => b.sum - a.sum);
};
/** which 0=이번 달(오늘까지, 지난달 같은 일수와 비교), n=n달 전(한 달 전체끼리 비교) */
export function analyze(list, today, which) {
  let [a, b] = span(today);
  if (which) [a, b] = span(shift(today, -which));
  const [pa, pb] = span(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1)), prevCal = period(pa).cal;
  const end = which ? b : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((end - a) / 864e5);
  let pe = which ? pb : new Date(pa.getFullYear(), pa.getMonth(), pa.getDate() + days);
  if (pe > pb) pe = pb;
  const cut = (x, y) => list.filter((e) => e.date >= key(x) && e.date <= key(y));
  // 쓴 돈·들어온 돈은 앞날짜로 적어 둔 기록까지 첫 화면과 똑같이 세고, 지난달 비교와 하루 평균은 오늘까지만 셉니다.
  const month = cut(a, b), whole = month.filter((e) => e.type !== 'income'), ahead = month.some((e) => e.date > key(end));
  const out = cut(a, end).filter((e) => e.type !== 'income'), prev = cut(pa, pe).filter((e) => e.type !== 'income');
  const was = new Map(group(prev, (e) => e.category).map((v) => [v.name, v.sum])), is = new Map(group(out, (e) => e.category).map((v) => [v.name, v.sum]));
  const changes = [...new Set([...was.keys(), ...is.keys()])].map((name) => ({ name, diff: (is.get(name) || 0) - (was.get(name) || 0) }))
    .filter((v) => v.diff).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 3);
  const md = (x, y) => `${x.getMonth() + 1}월 ${x.getDate()}일${+x === +y ? '' : `~${x.getMonth() === y.getMonth() ? '' : `${y.getMonth() + 1}월 `}${y.getDate()}일`}`;
  return {
    range: md(a, ahead ? b : end), prevRange: which || !prevCal ? md(pa, pe) : `지난달 1일${pe.getDate() > 1 ? `~${pe.getDate()}일` : ''}`, spent: total(whole), soFar: total(out), prevSpent: total(prev), hasPrev: prev.length > 0,
    income: total(month.filter((e) => e.type === 'income')), perDay: Math.round(total(out) / (days + 1)), changes,
    payments: group(whole, (e) => e.paymentMethod), shops: group(whole.filter((e) => e.merchant !== e.category), (e) => e.merchant).slice(0, 5),
  };
}

// ---------------------------------------------------------------- 입력 방식 기억
const TAB = 'pocketbudget_last_tab_v1';
export function lastTab() { try { const t = localStorage.getItem(TAB); return ['photo', 'sms', 'manual'].includes(t) ? t : 'manual'; } catch { return 'manual'; } }
export function saveTab(t) { try { localStorage.setItem(TAB, t); } catch {} }

// ---------------------------------------------------------------- 화면에서 쓰는 도우미
const WD = '일월화수목금토';
const weekday = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
/** 그림 칸: 마지막에 넣은 이모지 하나만 남깁니다(지우지 않고 새로 눌러도 바뀜). */
export const oneEmoji = (v) => { const t = v.trim(), l = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('ko').segment(t)].map((g) => g.segment) : [...t]; return l[l.length - 1] || ''; };
/** 검색어가 금액이면 금액으로도 찾습니다. "4,500원" "4500" */
export const sameAmount = (text, amount) => /^[₩\d,.\s]+원?$/.test(text) && !!text.replace(/\D/g, '') && String(amount).includes(text.replace(/\D/g, ''));
const FIRST = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', syl = (c) => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? n : -1; };
/** 기록 찾기: 띄어쓰기는 무시하고, 첫소리("ㄸㅂㅇ")로도 찾습니다. */
export function finds(q, e) {
  const t = q.trim().toLowerCase(), k = [...t.replace(/^#+/, '').replace(/\s+/g, '')], last = k.length - 1;
  if (last < 0 || sameAmount(t, e.amount) || readKorean(t) === e.amount) return true;
  // 글자를 적는 중("메가ㅋ", "떡보")에도 결과가 사라지지 않게 마지막 글자는 앞부분만 같아도 맞는 것으로 봅니다.
  const same = (a, b, i) => a === b || (syl(a) >= 0 && (/[ㄱ-ㅎ]/.test(b) ? FIRST[Math.floor(syl(a) / 588)] === b : i > 0 && i === last && syl(b) >= 0 && syl(b) % 28 === 0 && Math.floor(syl(a) / 28) === syl(b) / 28));
  const fits = (v) => { const s = [...String(v || '').toLowerCase().replace(/\s+/g, '')]; for (let i = 0; i + last < s.length; i++) if (k.every((c, j) => same(s[i + j], c, j))) return true; return false; };
  return [e.merchant, e.category, e.paymentMethod, e.memo, ...(e.tags || [])].some(fits);
}
export const onAndroid = () => /Android/i.test(navigator.userAgent);
/** 달력을 펼쳐 두었는지 기억합니다(처음에는 펼침). */
const CAL = 'pocketbudget_calendar_open_v1';
export function calOpen() { try { return localStorage.getItem(CAL) !== '0'; } catch { return true; } }
export function saveCal(on) { try { localStorage.setItem(CAL, on ? '1' : '0'); } catch {} return on; }
/** [모두 지우고 처음부터]: 기억해 둔 화면 상태도 지웁니다. */
/** 글자 크게 보기: 이 휴대폰에만 기억합니다. */
const BIG = 'pocketbudget_big_text_v1';
export const bigText = () => { try { return localStorage.getItem(BIG) === '1'; } catch { return false; } };
export function setBigText(on) { try { if (on) localStorage.setItem(BIG, '1'); else localStorage.removeItem(BIG); } catch {} document.documentElement.toggleAttribute('data-big', on); return on; }
if (typeof document !== 'undefined' && document.documentElement) document.documentElement.toggleAttribute('data-big', bigText());
export const dayBefore = (k) => { const [y, m, d] = k.split('-').map(Number); return key(new Date(y, m - 1, d - 1)); };
/** 날짜 칸 옆에 읽어 주는 말: 오늘 · 어제 · 3일 전 · 월요일 */
export function dayWord(k, todayKey) {
  if (!validDate(k)) return '';
  const n = Math.round((new Date(`${todayKey}T12:00:00`) - new Date(`${k}T12:00:00`)) / 864e5);
  return n === 0 ? '오늘' : n === 1 ? '어제' : n === 2 ? '그저께' : n === -1 ? '내일' : n > 0 && n < 7 ? `${n}일 전` : n < 0 && n > -7 ? `${-n}일 뒤` : `${{ [-1]: '작년 ', 1: '내년 ' }[k.slice(0, 4) - todayKey.slice(0, 4)] || ''}${WD[weekday(k)]}요일`;
}
export function forget() { setBigText(false); forgetCoach(); try { for (const k of [TAB, CAL, SKIP]) localStorage.removeItem(k); } catch {} }
/** 첫 화면에서 보던 달 그대로 달력을 엽니다. */
let goto = 0;
export function goCalendar(offset) { goto = offset; saveCal(true); }
export function goMonth(offset) { goto = offset; }
export function takeMonth() { const n = goto; goto = 0; return n; }
// ---------------------------------------------------------------- 도우미가 쓰는 셈 (말은 pb-coach.js와 pb-zzani.js에 있습니다)
/** 하루에 쓸 수 있는 돈: 이번 주와 이번 달 가운데 더 적은 쪽 */
export const perDay = (m, w) => (m.isOverBudget || w.isOverBudget ? 0 : Math.min(m.recommendedDaily, w.recommendedDaily));
/** 줄이라고 하면 안 되는 돈: 병원·교통·월세처럼 꼭 필요한 것 */
export const NEEDED = /의료|건강|병원|약국|교통|월세|관리비|주거|공과금|통신|보험|교육|학원|학교|육아|기부/;
/** 첫 화면의 '하루에 이만큼' 설명: [제목, 설명] */
export const dayGuide = (week, days) => (days === 1 ? [`오늘이 ${week ? '이번 주' : term('이번 달')} 마지막 날이에요`, '오늘 쓸 수 있는 금액'] : [week ? '일요일까지 하루 권장 금액' : `남은 ${days}일, 하루 권장 금액`, `남은 예산을 ${days}일로 나눈 금액이에요`]);

/** 긴 금액이 칸 밖으로 나가지 않게 글자를 줄입니다. room = 칸 너비(px) */
export function shrink(text, size, room) {
  if (document.documentElement.hasAttribute('data-big')) size *= 1.17; // '글자 크게'일 때도 카드 안에 들어가게
  let w = 0; for (const c of String(text)) w += /[,. ]/.test(c) ? 0.3 : c === '-' ? 0.45 : /[₩가-힣]/.test(c) ? 0.92 : 0.645;
  return w * size > room ? { fontSize: Math.max(9, Math.floor((room / w) * 10) / 10), lineHeight: 1.3, whiteSpace: 'nowrap' } : { whiteSpace: 'nowrap' };
}
/** 좁은 카드의 금액: 글자를 줄여도 너무 작아지면 만·억 단위로 보여 줍니다. */
export function fitted(n, size, space, plus = '') {
  const t = `${plus}${n < 0 ? '-' : ''}${won(Math.abs(Math.round(n)))}`, s = shrink(t, size, space);
  if (!s.fontSize || s.fontSize >= 9.2) return { style: s, children: t };
  const b = plus + tight(n);
  return { style: shrink(b, size, space), children: b };
}
const tight = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return s + (a >= 1e8 ? `${(Math.floor(a / 1e6) / 100).toLocaleString('ko-KR')}억원` : a >= 1e4 ? `${Math.floor(a / 1e4).toLocaleString('ko-KR')}만원` : won(a)); };
/** 화면 너비(최대 430px)에서 n등분한 카드 안쪽 너비 */
export const room = (n, used) => (Math.min(430, window.innerWidth) - used) / n;

if (typeof document !== 'undefined') {
  // 창이 막 열리거나 닫힌 순간 같은 자리를 한 번 더 누른 것(급하게 두 번 누름)은 무시합니다.
  let tap = null;
  const open = () => [...document.querySelectorAll('[role=dialog]')].map((e) => e.getAttribute('aria-labelledby')).join();
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || (!e.clientX && !e.clientY)) return;
    const t = Date.now(), now = open();
    if (tap && t - tap.t < 400 && now !== tap.open && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30) { e.stopPropagation(); e.preventDefault(); return; }
    tap = { x: e.clientX, y: e.clientY, t, open: now };
  }, true);
  document.addEventListener('input', () => { tap = null; }, true);
  // 사파리 탭을 두 개 열어 둔 경우: 다른 탭에서 기록이 바뀌었으면 이 탭으로 돌아왔을 때 다시 읽습니다(적는 중이면 그대로 둠).
  let stale = false;
  window.addEventListener('storage', (e) => { if (/_(expenses|budgets|categories|payment_methods)_v1$/.test(e.key || '')) stale = true; });
  document.addEventListener('visibilitychange', () => { if (stale && document.visibilityState === 'visible' && !document.querySelector('[role=dialog]')) location.reload(); });
}

// ---------------------------------------------------------------- 화면 조각
export function ui(z, x) {
  const h = (type, props, ...c) => z.jsxs(type, { ...props, children: c });

  const small = 'px-2.5 py-1 rounded-xl border text-xs font-bold shrink-0 ';
  const Frequent = ({ typed, type, today, order, onOrder, onPick }) => {
    const mine = readFreq(order)[type], list = frequent(typed, type, today, mine), [edit, setEdit] = x.useState(false);
    if (!list.length) return null;
    if (edit && !typed) {
      const move = (i, n) => { const l = list.map((e) => norm(e.merchant)); [l[i], l[i + n]] = [l[i + n], l[i]]; onOrder({ ...readFreq(order), [type]: l }); };
      return h('div', { id: 'frequent-order', className: 'mt-2 rounded-2xl theme-subtle border p-2.5 space-y-1.5' },
        ...list.map((e, i) => h('div', { key: norm(e.merchant), className: 'flex items-center justify-between gap-2 text-xs' }, z.jsx('span', { className: 'truncate font-semibold theme-text-primary', children: e.merchant }, 'n'),
          h('div', { key: 'b', className: 'flex gap-1.5 shrink-0' }, ...[['▲', -1, '위로', i === 0], ['▼', 1, '아래로', i === list.length - 1]].map(([t, n, l, off]) => z.jsx('button', { type: 'button', 'data-move': `${i}${n < 0 ? 'u' : 'd'}`, disabled: off, 'aria-label': `${e.merchant} ${l}`, onClick: () => move(i, n), className: 'w-10 pb-move rounded-xl theme-card border text-xs font-bold disabled:opacity-30', children: t }, t))))),
        h('div', { key: 'f', className: 'flex gap-2 pt-1' }, z.jsx('button', { id: 'btn-freq-reset', type: 'button', disabled: !mine.length, onClick: () => onOrder({ ...readFreq(order), [type]: [] }), className: 'flex-1 py-2 rounded-xl theme-muted text-xs font-bold', children: '많이 쓴 순서로' }, 'r'), z.jsx('button', { id: 'btn-freq-done', type: 'button', onClick: () => setEdit(false), className: 'flex-1 py-2 rounded-xl theme-accent-btn text-xs font-bold', children: '완료' }, 'd')));
    }
    return h('div', { id: 'frequent-entries', className: 'flex items-center gap-1.5 overflow-x-auto pb-0.5 mt-2' },
      onOrder && !typed && list.length > 1 && z.jsx('button', { id: 'btn-freq-order', type: 'button', onClick: () => setEdit(true), className: `${small}theme-muted border-transparent`, children: '↕ 순서' }, 'order'),
      ...list.map((e) => z.jsx('button', { type: 'button', onClick: () => onPick(e), className: 'px-2.5 py-1 rounded-xl theme-subtle border text-xs font-semibold hover:opacity-85 shrink-0', children: `${e.merchant} ${won(e.amount)}` }, e.id)));
  };

  const MonthlyToggle = ({ on, onChange }) => h('button', {
    id: 'toggle-monthly', type: 'button', role: 'switch', 'aria-checked': on, onClick: onChange,
    className: `w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border text-xs font-bold ${on ? 'theme-accent-soft' : 'theme-subtle theme-text-secondary'}`,
  }, z.jsx('span', { children: '🔁 매달 반복 (월세·월급·구독료)' }, 'a'), z.jsx('span', { children: on ? '켜짐' : '꺼짐' }, 'b'));

  const MonthlyCard = ({ list, today, onAdd }) => {
    const [skips, setSkips] = x.useState(readSkips), due = dueMonthly(list, today, skips);
    if (!due.length) return null;
    const btn = 'py-2 px-3 rounded-xl text-xs font-bold ';
    return h('section', { id: 'monthly-card', className: 'rounded-3xl theme-card p-4 shadow-sm space-y-3' },
      z.jsx('p', { className: 'text-xs font-bold theme-text-primary', children: `🔁 매달 반복되는 내역 ${due.length}건이 이번 달에 아직 없어요` }, 't'),
      z.jsx('div', { className: 'space-y-2', children: due.map((d) => h('div', { key: d.key, className: 'flex items-center justify-between gap-2 text-xs theme-text-secondary' },
        z.jsx('span', { className: 'truncate', children: `${+d.entry.date.slice(8)}일 · ${d.entry.merchant}` }, 'm'),
        z.jsx('span', { className: 'font-bold num-tabular shrink-0', children: `${d.entry.type === 'income' ? '+' : ''}${won(d.entry.amount)}` }, 'w'))) }, 'l'),
      h('div', { key: 'b', className: 'flex items-center gap-2' },
        z.jsx('button', { id: 'btn-monthly-add', type: 'button', className: `${btn}theme-accent-btn flex-1`, onClick: () => onAdd(due.map((d) => d.entry)), children: '이번 달에도 추가' }, '1'),
        z.jsx('button', { id: 'btn-monthly-skip', type: 'button', className: `${btn}theme-muted`, onClick: () => setSkips(skipMonth(due.map((d) => d.key), today)), children: '이번 달은 건너뛰기' }, '2')));
  };

  const short = (n) => (n >= 1e8 ? `${+(n / 1e8).toFixed(1)}억` : n >= 1e4 ? `${+(n / 1e4).toFixed(n >= 1e5 ? 0 : 1)}만` : n.toLocaleString('ko-KR'));
  const Calendar = ({ items, startKey, endKey, todayKey, selected, onSelect }) => {
    const sum = new Map();
    for (const e of items) { const v = sum.get(e.date) || [0, 0]; v[e.type === 'income' ? 1 : 0] += e.amount; sum.set(e.date, v); }
    const [y, m, d] = startKey.split('-').map(Number), first = new Date(y, m - 1, d), cells = Array.from({ length: first.getDay() }, () => null);
    for (let i = 0; ; i++) { const k = key(new Date(y, m - 1, d + i)); if (k > endKey) break; cells.push(k); }
    const grid = { display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: '2px' };
    return h('div', { id: 'history-calendar', className: 'p-3 rounded-2xl theme-subtle border space-y-2' },
      z.jsx('div', { style: grid, children: [...'일월화수목금토'].map((w) => z.jsx('span', { className: `text-[11px] font-bold text-center ${w === '일' ? 'text-rose-500' : w === '토' ? 'text-blue-600 pb-sat' : 'theme-text-muted'}`, children: w }, w)) }, 'w'),
      z.jsx('div', { style: grid, children: cells.map((k, i) => {
        if (!k) return z.jsx('span', {}, `e${i}`);
        const v = sum.get(k) || [0, 0], on = selected === k;
        return h('button', { key: k, id: `cal-${k}`, type: 'button', 'aria-pressed': on, 'aria-label': `${+k.slice(5, 7)}월 ${+k.slice(8)}일 지출 ${won(v[0])}${v[1] ? ` 수입 ${won(v[1])}` : ''}`, onClick: () => onSelect(k), className: `rounded-xl text-center border ${on ? 'theme-accent-btn border-transparent' : k === todayKey ? 'theme-accent-soft' : 'border-transparent'}`, style: { minHeight: 48, padding: '3px 0', overflow: 'hidden' } },
          z.jsx('span', { className: `block text-xs font-bold num-tabular ${on ? '' : i % 7 === 0 ? 'text-rose-500' : i % 7 === 6 ? 'pb-sat' : ''}`, children: startKey.slice(0, 7) !== endKey.slice(0, 7) && (k === startKey || k.endsWith('-01')) ? `${+k.slice(5, 7)}/${+k.slice(8)}` : +k.slice(8) }, 'd'),
          z.jsx('span', { className: 'block num-tabular', style: { fontSize: 10, lineHeight: '13px', letterSpacing: '-.04em', whiteSpace: 'nowrap' }, children: v[0] ? short(v[0]) : '\u00a0' }, 'x'),
          z.jsx('span', { className: `block num-tabular ${on ? '' : 'text-emerald-600'}`, style: { fontSize: 10, lineHeight: '13px', letterSpacing: '-.04em', whiteSpace: 'nowrap' }, children: v[1] ? `+${short(v[1])}` : '\u00a0' }, 'i'));
      }) }, 'g'));
  };

  /** 달력에서 날짜를 누르면 뜨는 창: 그날 쓴 돈과 내역을 한눈에 봅니다. */
  const Day = ({ plan, day, list, cats, first, last, onDay, onEdit, onAdd, onClose }) => {
    const items = list.filter((e) => e.date === day).sort((a, b) => b.createdAt - a.createdAt), sum = (t) => items.filter((e) => (e.type === 'income') === t).reduce((a, e) => a + e.amount, 0), out = sum(false), inc = sum(true);
    const step = (n) => { const [y, m, d] = day.split('-').map(Number); return key(new Date(y, m - 1, d + n)); };
    const arrow = (n, id, label, t) => z.jsx('button', { id, type: 'button', disabled: n < 0 ? day <= first : day >= last, onClick: () => onDay(step(n)), 'aria-label': label, className: 'w-10 h-10 rounded-xl theme-muted text-base font-bold disabled:opacity-30 shrink-0', children: t }, id);
    const money = (id, label, v, c) => h('div', { key: id, className: 'flex-1 min-w-0 rounded-2xl theme-subtle border p-3' }, z.jsx('span', { className: 'text-[11px] font-medium theme-text-muted block', children: label }, 'l'), z.jsx('b', { id, className: `block text-base font-extrabold num-tabular whitespace-nowrap ${c}`, style: shrink(v, 16, room(inc && out ? 2 : 1, inc && out ? 108 : 98)), children: v }, 'v'));
    return z.jsx('div', { className: 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4 pb-pop', style: { margin: 0 }, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'day-title', onClick: (e) => { if (e.target === e.currentTarget) onClose(); }, children:
      h('div', { className: 'w-full max-w-[430px] theme-card rounded-3xl shadow-2xl overflow-hidden animate-slide-up flex flex-col' },
        h('div', { key: 'h', className: 'flex items-center gap-2 p-3 border-b border-[var(--card-border)]' }, arrow(-1, 'btn-day-prev', '전날', '‹'),
          z.jsx('h2', { id: 'day-title', className: 'flex-1 text-center text-base font-bold theme-text-primary', children: `${+day.slice(5, 7)}월 ${+day.slice(8)}일 (${WD[weekday(day)]})` }, 't'), arrow(1, 'btn-day-next', '다음 날', '›'),
          z.jsx('button', { id: 'btn-close-day', type: 'button', onClick: onClose, 'aria-label': '닫기', className: 'w-10 h-10 rounded-full theme-text-muted text-base font-bold shrink-0', children: '✕' }, 'x')),
        h('div', { key: 'b', className: 'p-4 space-y-3 overflow-y-auto', style: { paddingBottom: 16 } },
          plan && h('div', { key: 'g', id: 'day-budget', className: `rounded-2xl p-3.5 border space-y-2.5 ${plan.isOverBudget ? 'bg-rose-500/10 border-rose-500/30' : 'theme-accent-soft'}` },
            h('div', { key: 't', className: 'flex items-end justify-between gap-2' },
              h('div', { key: 'a', className: 'min-w-0' }, z.jsx('span', { className: 'text-[11px] font-medium theme-text-muted block', children: plan.rolloverAmount ? '하루 예산 (이월 포함)' : plan.targetBudget > plan.baseTargetBudget ? '하루 예산 (수입 포함)' : '하루 예산' }, 'l'), z.jsx('b', { id: 'day-plan', className: 'block font-extrabold num-tabular theme-text-primary', style: shrink(won(plan.targetBudget), 16, room(2, 110)), children: won(plan.targetBudget) }, 'v')),
              h('div', { key: 'b', className: 'text-right min-w-0' }, z.jsx('span', { className: 'text-[11px] font-medium theme-text-muted block', children: plan.isOverBudget ? '초과한 금액' : '남은 금액' }, 'l'), z.jsx('b', { id: 'day-left', className: `block font-extrabold num-tabular ${plan.isOverBudget ? 'text-rose-500' : 'text-emerald-600'}`, style: shrink(won(Math.abs(plan.remaining)), 16, room(2, 110)), children: won(Math.abs(plan.remaining)) }, 'v'))),
            z.jsx('div', { className: 'h-2.5 rounded-full theme-muted overflow-hidden', role: 'img', 'aria-label': `하루 예산의 ${Math.round(plan.usagePercent)}% 사용`, children: z.jsx('div', { className: `h-full rounded-full ${plan.isOverBudget ? 'bg-rose-500' : plan.usagePercent >= 80 ? 'bg-amber-500' : 'theme-accent-bar'}`, style: { width: `${Math.min(100, Math.max(0, plan.usagePercent))}%` } }) }, 'p')),
          items.length > 0 && h('div', { key: 's', id: 'day-total', className: 'flex gap-2' }, (out > 0 || !inc) && money('day-out', `지출 · ${items.filter((e) => e.type !== 'income').length}건`, won(out), 'theme-text-primary'), inc > 0 && money('day-in', '수입', `+${won(inc)}`, 'text-emerald-600')),
          items.length ? z.jsx('div', { id: 'day-list', className: 'divide-y divide-[var(--card-border)]', children: items.map((e) => h('button', { key: e.id, type: 'button', onClick: () => onEdit(e), 'aria-label': `${e.merchant} 수정`, className: 'w-full py-2.5 flex items-center gap-2.5 text-left' },
            z.jsx('span', { className: 'text-lg leading-none shrink-0', children: cats.find((c) => c.name === e.category)?.emoji || '🏷️' }, 'e'),
            h('span', { key: 'm', className: 'flex-1 min-w-0' }, z.jsx('span', { className: 'block text-sm font-bold theme-text-primary truncate', children: e.merchant }, 'n'), z.jsx('span', { className: 'block text-[11px] theme-text-muted truncate', children: [e.merchant !== e.category && e.category, e.paymentMethod, ...(e.tags || []).map((t) => `#${t}`), e.memo].filter(Boolean).join(' · ') }, 'd')),
            z.jsx('span', { className: `text-sm font-extrabold num-tabular shrink-0 ${e.type === 'income' ? 'text-emerald-600' : 'theme-text-primary'}`, children: `${e.type === 'income' ? '+' : ''}${won(e.amount)}` }, 'a'))) }, 'l')
            : z.jsx('p', { id: 'day-empty', className: 'py-10 text-center text-xs theme-text-muted', children: '이날은 내역이 없어요' }, 'l'),
          items.length > 0 && z.jsx('p', { className: 'text-[11px] theme-text-muted text-center', children: '내역을 누르면 수정하거나 삭제할 수 있어요' }, 'p')),
        z.jsx('div', { className: 'p-3 border-t border-[var(--card-border)]', children: z.jsx('button', { id: 'btn-day-add', type: 'button', onClick: onAdd, className: 'w-full py-3 rounded-2xl theme-accent-btn text-sm font-bold', children: '＋ 이날 기록하기' }) }, 'f')) });
  };

  /** 금액 칸. 쉼표가 다시 찍혀도 커서가 제자리에 있고, 0은 빈칸으로 보여 줍니다. */
  // expr: '12000+3500'처럼 적은 식을 그대로 보여 줍니다(기록하기의 금액 칸에서만).
  const Money = ({ value, onValue, inputRef, expr = '', ...rest }) => {
    const own = x.useRef(null), ref = inputRef || own, tail = x.useRef(null), [, again] = x.useState(0), sum = hasSum(expr), text = sum ? expr.replace(/\d+/g, (d) => (+d).toLocaleString('ko-KR')) : value > 0 ? value.toLocaleString('ko-KR') : '', nums = (v) => (v.match(/[\d+-]/g) || []).length;
    x.useLayoutEffect(() => {
      const el = ref.current; let n = tail.current, i = text.length; tail.current = null;
      if (n === null || !el || document.activeElement !== el) return;
      while (i > 0 && n > 0) if (/[\d+-]/.test(text[--i])) n--;
      el.setSelectionRange(i, i);
    });
    return z.jsx('input', { placeholder: '0', autoComplete: 'off', ...rest, ref, type: 'text', inputMode: 'numeric', value: text, onChange: (e) => {
      let v = e.target.value, c = e.target.selectionStart ?? v.length;
      if (e.nativeEvent.inputType === 'deleteContentBackward' && v.length === text.length - 1 && text[c] === ',' && c > 0) { const a = v.slice(0, c).replace(/\d(?=\D*$)/, ''); v = a + v.slice(c); c = a.length; } // 쉼표를 지우면 그 앞 숫자를 지웁니다.
      tail.current = nums(v.slice(c)); again((n) => n + 1); onValue(v);
    } });
  };

  /** 문자 여러 건: 확인 목록 */
  const Batch = ({ rows, cats, onRows, onSave, onClose }) => {
    const on = rows.filter((r) => r.on), set = (id, v) => onRows(rows.map((r) => (r.id === id ? { ...r, ...v } : r))), toggle = (r) => set(r.id, { on: !r.on });
    const add = on.filter((r) => !r.remove), del = on.filter((r) => r.remove), spend = add.filter((r) => r.entry.type !== 'income').reduce((a, r) => a + r.entry.amount, 0);
    return h('div', { id: 'sms-batch', className: 'space-y-2.5' },
      h('div', { key: 'h', className: 'flex items-center justify-between gap-2' }, z.jsx('p', { className: 'text-sm font-bold theme-text-primary', children: `문자 ${rows.length}건을 찾았어요` }, 't'), z.jsx('button', { id: 'btn-batch-close', type: 'button', onClick: onClose, className: `${small}theme-muted border-transparent`, children: '다시 입력' }, 'c')),
      z.jsx('p', { className: 'text-xs theme-text-muted', children: '저장할 내역만 선택해 주세요. 날짜와 금액을 꼭 확인해 주세요.' }, 'g'),
      z.jsx('div', { className: 'space-y-2', children: rows.map((r) => {
        const e = r.entry, no = !!r.no;
        return h('div', { key: r.id, 'data-row': r.id, className: `rounded-2xl border p-3 text-xs space-y-1.5 ${r.on ? 'theme-card' : 'theme-subtle'}` },
          no ? h('div', { key: 'n', className: 'space-y-1' }, z.jsx('p', { className: 'theme-text-muted truncate', children: r.raw.replace(SENT, '').replace(/\s+/g, ' ').trim().slice(0, 60) }, 'r'), z.jsx('p', { className: 'font-bold pb-warn', children: r.no }, 'w'))
            : h('label', { key: 'l', className: 'flex items-center gap-2.5' }, z.jsx('input', { type: 'checkbox', 'data-check': r.id, checked: r.on, onChange: () => toggle(r), 'aria-label': `${e.merchant} 저장`, className: 'w-5 h-5 shrink-0', style: { accentColor: 'var(--accent)' } }, 'c'),
              h('div', { key: 'm', className: 'min-w-0 flex-1' }, z.jsx('p', { className: 'font-bold theme-text-primary truncate', children: e.merchant }, 'n'), z.jsx('p', { className: 'theme-text-muted', children: `${dayLabel(e.date)}${e.paymentMethod ? ` · ${e.paymentMethod}` : ''}` }, 'd')),
              z.jsx('span', { className: `font-extrabold num-tabular shrink-0 ${e.type === 'income' ? 'text-emerald-600' : 'theme-text-primary'}`, children: `${e.type === 'income' ? '+' : ''}${won(e.amount)}` }, 'a')),
          !no && r.note && z.jsx('p', { className: 'font-semibold pb-warn', children: r.note }, 'o'),
          !no && r.on && !r.remove && z.jsx('select', { 'data-cat': r.id, value: e.category, 'aria-label': `${e.merchant} 분류`, onChange: (ev) => set(r.id, { entry: { ...e, category: ev.target.value } }), className: 'w-full py-2 px-3 rounded-xl border theme-input text-xs font-semibold', children: [...new Set([e.category, ...cats.filter((c) => c.kind === 'both' || (c.kind === 'income') === (e.type === 'income')).map((c) => c.name)])].map((n) => z.jsx('option', { value: n, children: n }, n)) }, 's'));
      }) }, 'b'),
      z.jsx('button', { id: 'btn-batch-save', type: 'button', disabled: !on.length, onClick: () => onSave(add.map((r) => r.entry), del.map((r) => r.remove)), className: 'w-full py-3.5 rounded-2xl theme-accent-btn text-sm font-bold', children: !on.length ? '저장할 내역을 선택해 주세요' : `${add.length ? `${add.length}건 저장${spend ? ` · 지출 ${won(spend)}` : ''}` : ''}${add.length && del.length ? ' · ' : ''}${del.length ? `취소된 내역 ${del.length}건 삭제` : ''}` }, 'v'));
  };

  /** 홈 맨 위: 오늘 쓸 수 있는 돈 */
  const Today = ({ month, week, day }) => {
    const c = todayCan({ month, week, day }); if (!c) return null;
    return h('section', { id: 'today-can-card', className: 'rounded-3xl theme-accent-soft border p-5 shadow-sm' }, z.jsx('p', { className: 'text-xs font-bold', children: '오늘 쓸 수 있는 돈' }, 't'),
      z.jsx('p', { id: 'today-can', className: `mt-0.5 font-extrabold num-tabular tracking-tight ${c.over ? 'text-rose-500' : 'theme-text-primary'}`, style: { fontSize: 40, lineHeight: 1.15, ...shrink(won(c.can), 40, room(1, 80)) }, children: won(c.can) }, 'v'),
      z.jsx('p', { id: 'today-can-why', className: 'mt-1 text-xs font-semibold theme-text-secondary', children: c.over ? `${c.by} 예산을 ${won(c.over)} 초과했어요` : c.can ? c.by === '오늘' ? '오늘 예산에서 남은 금액이에요' : `${c.by} 예산이 이만큼 남아 있어요` : `${c.by} 예산을 모두 썼어요` }, 'w'));
  };

  /** 짠이의 한마디. 홈과 분석 화면에서 함께 씁니다. */
  const Say = ({ id, v }) => {
    const [, again] = x.useState(0), r = coachSay(v), p = 'text-[13px] leading-relaxed font-medium ';
    return h('div', { className: 'space-y-1.5', 'data-situation': r.situation }, z.jsx('p', { id, className: `${p}theme-text-primary`, children: r.text }, 't'),
      r.find && z.jsx('p', { 'data-find': r.kind, className: `${p}theme-text-secondary`, children: r.find }, 'f'), r.nag && z.jsx('p', { 'data-nag': 1, className: `${p}theme-text-secondary`, children: r.nag }, 'n'),
      r.hint && z.jsx('p', { 'data-hint': 1, className: 'text-xs theme-text-muted', children: r.hint }, 'h'),
      z.jsx('button', { type: 'button', 'data-next': 1, onClick: () => { nextLine(); again((n) => n + 1); }, className: 'text-xs font-bold theme-accent-text py-1', children: '💬 다른 한마디' }, 'b'));
  };
  /** 분석 화면: 기록에서 찾은 것과 생활 절약 요령 */
  const Insights = ({ v }) => {
    const [n, set] = x.useState(0), list = coachInsights(v), t = (id, s) => z.jsx('h2', { className: 'text-sm font-bold theme-text-primary', children: s }, id);
    return h('section', { id: 'coach-insights', className: 'rounded-3xl theme-card p-5 shadow-sm space-y-3' }, t('a', `🔍 ${coachName()}의 기록 분석`),
      list.length ? z.jsx('div', { className: 'space-y-2', children: list.map((f) => z.jsx('p', { 'data-find': f.kind, className: 'text-xs leading-relaxed theme-text-secondary rounded-2xl theme-subtle border p-3', children: f.text }, f.kind)) }, 'l') : z.jsx('p', { className: 'text-xs theme-text-muted', children: '기록이 더 쌓이면 요일별 지출, 자주 쓰는 곳, 구독을 찾아 알려 드려요.' }, 'e'),
      h('div', { key: 't', className: 'pt-3 border-t border-[var(--card-border)] space-y-2' }, t('h', '💡 생활 절약 요령'), z.jsx('p', { id: 'coach-tip', className: 'text-xs leading-relaxed theme-text-secondary', children: coachTip(n, v.today, v.persona, v.custom) }, 'p'), z.jsx('button', { id: 'btn-next-tip', type: 'button', onClick: () => set(n + 1), className: 'text-xs font-bold theme-accent-text py-1', children: '다른 요령 보기' }, 'b')));
  };
  /** 설정 > 도우미: 이름 · 존댓말/반말 · 잔소리 세기 · 예시 한 줄 */
  const Coach = ({ value, persona, custom, onChange }) => {
    const c = readCoach(value), [name, setName] = x.useState(c.name), row = (id, label, list, now, k) => h('div', { key: id }, z.jsx('h3', { className: 'text-xs font-bold theme-text-primary mb-2', children: label }, 't'),
      z.jsx('div', { className: `grid gap-2 ${list.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`, children: list.map(([v, l]) => z.jsx('button', { id: `${id}-${v}`, type: 'button', 'aria-pressed': now === v, onClick: () => onChange({ ...c, [k]: v }), className: `py-2.5 rounded-2xl border text-xs font-bold ${now === v ? 'theme-accent-soft border-[var(--accent)]' : 'theme-subtle theme-text-primary'}`, children: l }, v)) }, 'g'));
    x.useEffect(() => { setName((n) => (readCoach({ name: n }).name === c.name ? n : c.name)); }, [c.name]);
    return h('div', { id: 'coach-settings', className: 'space-y-4' },
      h('div', { key: 'n' }, z.jsx('label', { htmlFor: 'input-coach-name', className: 'text-xs font-bold theme-text-primary block mb-2', children: '도우미 이름 (10자까지)' }, 'l'),
        z.jsx('input', { id: 'input-coach-name', type: 'text', maxLength: 10, autoComplete: 'off', enterKeyHint: 'done', placeholder: COACH_NAME, value: name, onChange: (e) => { setName(e.target.value); onChange({ ...c, name: e.target.value }); }, onBlur: () => setName(c.name), onKeyDown: (e) => { if (e.key === 'Enter' && e.keyCode !== 229) e.target.blur(); }, className: 'w-full py-2.5 px-3.5 rounded-2xl border theme-input outline-none text-sm font-bold' }, 'i')),
      row('coach-speech', '말투', [['yo', '존댓말'], ['ban', '반말']], c.speech, 'speech'), row('coach-nag', '잔소리 세기', [[1, '약하게'], [2, '보통'], [3, '세게']], c.nag, 'nag'),
      h('div', { key: 'p', className: 'rounded-2xl theme-accent-soft border p-3' }, z.jsx('p', { className: 'text-[11px] font-bold mb-1', children: `예시 · ${c.name.trim()}` }, 'l'), z.jsx('p', { id: 'coach-preview', className: 'text-xs leading-relaxed font-medium', children: coachPreview(persona, custom) }, 't')));
  };

  /** 설정 > 화면: 글자 크기 */
  const BigText = () => {
    const [on, set] = x.useState(bigText);
    return h('div', null, z.jsx('h3', { className: 'text-xs font-bold theme-text-primary mb-2.5', children: '🔎 글자 크기' }, 't'),
      z.jsx('div', { className: 'grid grid-cols-2 gap-2', children: [[false, '보통'], [true, '크게']].map(([v, l]) => z.jsx('button', { id: v ? 'text-size-big' : 'text-size-normal', type: 'button', 'aria-pressed': on === v, onClick: () => set(setBigText(v)), className: `py-2.5 rounded-2xl border font-bold ${on === v ? 'theme-accent-soft border-[var(--accent)] ring-2 ring-[var(--accent-border)]' : 'theme-subtle theme-text-primary'}`, style: { fontSize: v ? 17 : 13, lineHeight: '24px' }, children: l }, l)) }, 'g'));
  };
  /** 저장했는지 바로 보이게 아래쪽에 잠깐 알려 줍니다. */
  // 영수증을 읽은 뒤: 어디를 읽었는지 보여 주고, 다른 금액이면 눌러서 바꿉니다.
  const Scan = ({ r, value, onPick }) => {
    const more = r.amountSure ? [] : (r.amounts || []).filter((v) => v !== value).slice(0, 3); // 확실할 때는 헷갈리지 않게 후보를 숨깁니다.
    if (!r.photo && !more.length) return null;
    return h('div', { id: 'scan-check', className: 'rounded-2xl theme-subtle border p-2.5 space-y-2' },
      r.photo && h('div', { key: 'p' }, z.jsx('p', { className: 'text-[11px] font-semibold theme-text-muted mb-1', children: '사진에서 금액을 읽은 곳' }, 't'), z.jsx('img', { id: 'scan-photo', src: r.photo, alt: '사진에서 금액을 읽은 곳', className: 'w-full rounded-xl block' }, 'i')),
      more.length > 0 && h('div', { key: 'm', className: 'flex items-center gap-1.5 flex-wrap' }, z.jsx('span', { className: 'text-[11px] font-semibold theme-text-muted', children: value ? '이 금액이 아니면' : '혹시 이 금액인가요?' }, 'l'),
        ...more.map((v) => z.jsx('button', { type: 'button', 'data-guess': v, onClick: () => onPick(v), className: 'px-2.5 py-1.5 rounded-xl theme-card border text-xs font-bold num-tabular', children: won(v) }, v))));
  };
  const Toast = ({ list }) => {
    const [text, setText] = x.useState(''), seen = x.useRef(list);
    x.useEffect(() => {
      const was = seen.current; seen.current = list;
      if (was === list) return;
      const old = new Set(was.map((e) => e.id)), add = list.filter((e) => !old.has(e.id) && Date.now() - e.createdAt < 5000), at = (e) => `${e.date.slice(0, 4) === String(new Date().getFullYear()) ? '' : `${e.date.slice(0, 4)}년 `}${+e.date.slice(5, 7)}/${+e.date.slice(8)}`;
      if (add.length === 1) setText(`저장했어요 · ${at(add[0])} ${add[0].merchant} ${add[0].type === 'income' ? '+' : ''}${won(add[0].amount)}`);
      else if (add.length) setText(`${add.length}건을 저장했어요`);
      else if (was.length === list.length + 1 && list.every((e) => old.has(e.id))) setText('삭제했어요');
      else if (was.length === list.length) { const b = new Map(was.map((e) => [e.id, e])), c = list.filter((e) => b.get(e.id) && b.get(e.id) !== e); if (c.length === 1) setText(`수정했어요 · ${at(c[0])} ${c[0].merchant} ${won(c[0].amount)}`); }
    }, [list]);
    x.useEffect(() => { tell = setText; return () => { tell = null; }; }, []);
    x.useEffect(() => { if (!text) return undefined; const t = setTimeout(() => setText(''), 2600); return () => clearTimeout(t); }, [text]);
    return text ? z.jsx('p', { id: 'pb-toast', role: 'status', className: 'pb-toast', children: text }) : null;
  };

  /** 아이폰 사파리에서 처음 열었을 때: 기록하기 전에 설치부터 */
  const Install = ({ list, onInstall }) => h('section', { id: 'install-first', className: 'rounded-3xl theme-accent-soft border p-4 flex items-center justify-between gap-3' },
    z.jsx('p', { className: 'text-xs font-bold leading-relaxed', children: inApp() ? '여기서는 설치할 수 없어요. 공유 버튼이나 메뉴에서 Safari(사파리)로 열어 주세요.' : list.length ? '이대로 사용하면 기록이 지워질 수 있어요. 먼저 [백업]을 하고 앱으로 설치해 주세요.' : '기록하기 전에 앱으로 먼저 설치해 주세요. 여기서 입력한 기록은 설치한 앱으로 옮겨지지 않아요.' }, 't'),
    !inApp() && z.jsx('button', { id: 'btn-install-first', type: 'button', onClick: onInstall, className: 'shrink-0 py-2 px-3 rounded-xl theme-accent-btn text-xs font-bold', children: '설치 방법' }, 'b'));

  const HELP = [['➕', '지출·수입 기록', '아래 ＋를 누르고 금액만 입력하면 돼요. 사용처를 적으면 분류는 자동으로 선택돼요.'], ['📷', '자동 입력', '영수증 사진이나 카드 결제 문자를 넣으면 자동으로 입력돼요. "어제 점심 9천원"처럼 짧게 적으셔도 돼요. 문자를 여러 건 한꺼번에 붙여넣어도 돼요. 저장하기 전에 금액을 꼭 확인해 주세요.'], ['🧮', '금액 계산', '금액 칸에 12000+3500처럼 적거나 [＋ 더하기] [－ 빼기]를 누르면 계산해서 저장해요.'], ['💬', '소비 도우미', '오른쪽 위 톱니바퀴 → [말투]에서 도우미의 이름, 성격, 존댓말·반말, 잔소리 세기를 바꿀 수 있어요.'], ['🔎', '큰 글자', '오른쪽 위 톱니바퀴 → [화면]에서 글자를 크게 바꿀 수 있어요.'], ['🎯', '예산', '한 달 동안 쓸 금액을 미리 정해 두는 기능이에요. 설정하면 하루에 얼마까지 쓰면 되는지 알려 드려요.'],
    ['📅', '날짜별 확인', '[내역]의 달력에서 날짜를 누르면 그날의 지출을 한눈에 볼 수 있어요.'], ['💰', '예산 기간', '[예산 설정]에서 급여일을 고르면 그날부터 새 예산이 시작돼요. 급여일을 바꿔도 지난 기간은 그대로이고, 기간마다 날짜를 따로 바꿀 수도 있어요.'], ['🔄', '자동 업데이트', '인터넷에 연결되면 새 버전과 공휴일을 자동으로 확인해요. 인터넷이 없어도 그대로 사용할 수 있어요.'], ['✏️', '수정·삭제', '내역을 누르면 수정하거나 삭제할 수 있어요.'], ['🔁', '매달 반복되는 항목', "월세·월급·구독료처럼 매달 있는 항목은 '매달 반복'을 켜 두면 날짜가 됐을 때 알려 드려요."], ['☁️', '백업', '기록의 복사본을 따로 저장해 두는 기능이에요. 기록은 이 휴대폰에만 있어서 휴대폰을 잃어버리면 백업이 있어야 복구할 수 있어요. 한 달에 한 번은 해 주세요.']];
  const Help = () => {
    const [on, set] = x.useState(false), close = () => set(false);
    return h(z.Fragment, null, z.jsx('button', { id: 'btn-help', type: 'button', onClick: () => set(true), className: 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full theme-muted text-xs font-semibold hover:opacity-85 transition-opacity', children: '❔ 사용 방법' }, 'b'),
      on && z.jsx('div', { className: 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4 pb-pop', style: { margin: 0 }, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'help-title', onClick: (e) => { if (e.target === e.currentTarget) close(); }, children:
        h('div', { className: 'w-full max-w-[430px] theme-card rounded-3xl shadow-2xl overflow-hidden animate-slide-up flex flex-col' },
          h('div', { key: 'h', className: 'flex items-center justify-between px-5 py-3 border-b border-[var(--card-border)]' }, z.jsx('h2', { id: 'help-title', className: 'text-base font-bold theme-text-primary', children: '사용 방법' }, 't'), z.jsx('button', { id: 'btn-close-help', type: 'button', onClick: close, 'aria-label': '닫기', className: 'w-10 h-10 rounded-full theme-text-muted text-base font-bold', children: '✕' }, 'x')),
          z.jsx('div', { className: 'p-5 space-y-3 overflow-y-auto', children: HELP.map(([i, t, d]) => h('div', { key: t, className: 'flex items-start gap-2.5' }, z.jsx('span', { className: 'text-lg leading-none shrink-0', children: i }, 'i'), h('div', { key: 'd', className: 'text-xs leading-relaxed theme-text-secondary' }, z.jsx('b', { className: 'theme-text-primary block', children: t }, 't'), d))) }, 'b')) }, 'p'));
  };

  /** '내 맘대로' 말투: 적지 않고 눌러서 고릅니다. */
  const Voice = ({ value, onPick }) => z.jsx('div', { id: 'voice-picks', className: 'flex items-center gap-1.5 mb-2 flex-wrap', children: VOICES.map(([t, v, r]) => z.jsx('button', { type: 'button', 'aria-pressed': r.test(value), onClick: () => onPick(v), className: `px-3 py-1.5 rounded-full border text-xs font-bold ${r.test(value) ? 'theme-accent-btn border-transparent' : 'theme-subtle theme-text-secondary'}`, children: t }, v)) });
  /** 예산 설정 > 예산 기간: 급여일 규칙 + 이번 기간만 직접 정하기 */
  const Period = ({ value: v, today, onChange }) => {
    const t = key(today), at = v.at || t, past = at < t, plan = finalPlan(v, today), now = period(dayAt(at), plan), err = planError(v, today), from = v.edit ? v.edit.from : now.startKey, to = v.edit ? v.edit.to : now.endKey;
    const base = readPlan(v.base), changed = base.payDay !== readPlan(v).payDay || base.weekend !== !!v.weekend, first = period(dayAt(at), plan).startKey, main = ruleSpan(v, today);
    // 지난 기간을 고친 것은 남기고, 이번 기간을 고치던 것은 새 급여일에 맞춰 다시 계산합니다.
    const fold = () => ({ payDay: v.payDay, weekend: v.weekend, all: v.all, base: v.edit && !err ? plan : v.base, ...(v.edit && !err ? { all: false } : {}) });
    const rule = (c) => onChange({ ...(past ? fold() : { payDay: v.payDay, weekend: v.weekend, all: v.all, base: v.base }), ...c });
    const edit = (a, b, end) => onChange({ ...v, edit: { from: a, to: b }, end });
    const go = (k) => onChange({ ...fold(), ...(k >= period(today, plan).startKey ? {} : { at: k }) });
    const next = err ? '' : move(now.endKey, 1), own = !past && (!!err || now.startKey !== main.from || now.endKey !== main.to);
    const setFrom = (k) => { const auto = !past && !v.end && validDate(from) && validDate(to) && to === endFrom(v, from); edit(k, auto && validDate(k) && k <= t ? endFrom(v, k) : to, v.end); };
    const step = (id, label, mark, off, k) => z.jsx('button', { id, type: 'button', disabled: off, 'aria-label': label, onClick: () => go(k()), style: { width: 36, height: 36, opacity: off ? 0.3 : 1 }, className: 'shrink-0 rounded-xl theme-muted text-sm font-bold', children: mark }, id);
    const pick = (id, on, label, all) => z.jsx('button', { id, type: 'button', 'aria-pressed': on, onClick: () => rule({ all }), className: `flex-1 px-2 py-2.5 rounded-xl border text-[11px] font-bold ${on ? 'theme-accent-soft' : 'theme-card theme-text-secondary'}`, children: label }, id);
    const date = (id, label, k, on) => h('label', { key: id, className: 'flex-1 min-w-0 block' }, z.jsx('span', { className: 'text-[11px] font-semibold theme-text-muted block mb-1', children: label }, 'l'),
      z.jsx('input', { id, type: 'date', value: k, onChange: (e) => on(e.target.value), className: 'w-full min-w-0 px-2 py-2.5 rounded-xl theme-card border text-xs font-bold theme-text-primary' }, 'i'));
    return h('div', { id: 'budget-period', className: 'p-3.5 rounded-2xl theme-subtle border space-y-3' },
      h('div', { key: 'd', className: 'flex items-center justify-between gap-3' },
        h('label', { key: 'l', htmlFor: 'select-pay-day', className: 'min-w-0' }, z.jsx('span', { className: 'text-xs font-bold theme-text-primary block', children: '📅 급여일' }, 'a'), z.jsx('span', { className: 'text-[11px] theme-text-muted block mt-0.5', children: '이날부터 새 예산이 시작돼요' }, 'b')),
        z.jsx('select', { id: 'select-pay-day', value: readPlan(v).payDay, onChange: (e) => rule({ payDay: +e.target.value }), className: 'shrink-0 px-3 py-2.5 rounded-xl theme-card border text-xs font-bold theme-text-primary', children: Array.from({ length: 31 }, (_, i) => z.jsx('option', { value: i + 1, children: i === 30 ? '매달 말일' : `매달 ${i + 1}일` }, i)) }, 's')),
      h('button', { key: 'w', id: 'toggle-pay-weekend', type: 'button', role: 'switch', 'aria-checked': !!v.weekend, onClick: () => rule({ weekend: !v.weekend }), className: `w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold text-left ${v.weekend ? 'theme-accent-soft' : 'theme-card theme-text-secondary'}` },
        z.jsx('span', { children: '주말·공휴일이면 앞선 평일부터 시작' }, 'a'), z.jsx('span', { className: 'shrink-0', children: v.weekend ? '켜짐' : '꺼짐' }, 'b')),
      (changed || base.old || v.all) && h('div', { key: 'o', id: 'pay-past', className: 'space-y-2' },
        z.jsx('span', { className: 'text-[11px] font-semibold theme-text-muted block', children: '지난 기간은 어떻게 할까요?' }, 'a'),
        h('div', { key: 'b', className: 'flex gap-2' }, pick('btn-past-keep', !v.all, '그대로 두기', false), pick('btn-past-all', !!v.all, '이 급여일로 다시 나누기', true))),
      h('div', { key: 'r', className: 'pt-3 border-t border-[var(--card-border)] space-y-2' },
        h('div', { key: 't', className: 'flex items-center justify-between gap-2' }, h('div', { key: 'n', className: 'flex items-center gap-1.5 min-w-0' }, step('btn-period-prev', '앞 기간 날짜 바꾸기', '‹', !!err || gap(first, t) > 730, () => move(first, -1)), z.jsx('span', { id: 'period-title', className: 'text-xs font-bold theme-text-primary', children: past ? '지난 기간' : '이번 기간' }, 'a'), past && step('btn-period-next', '뒤 기간 날짜 바꾸기', '›', !!err, () => move(now.endKey, 1))),
          own ? z.jsx('button', { id: 'btn-period-reset', type: 'button', onClick: () => edit(main.from, main.to), className: 'px-2.5 py-1.5 rounded-xl theme-muted text-[11px] font-bold', children: '급여일대로 되돌리기' }, 'x')
            : !past && from !== t && z.jsx('button', { id: 'btn-period-today', type: 'button', onClick: () => edit(t, endFrom(v, t)), className: 'px-2.5 py-1.5 rounded-xl theme-accent-soft border text-[11px] font-bold', children: '오늘부터 새로 시작' }, 'n')),
        h('div', { key: 'i', className: 'flex items-end gap-2' }, date('input-period-from', '시작하는 날', from, setFrom), date('input-period-to', '끝나는 날', to, (k) => edit(from, k, true))),
        err ? z.jsx('p', { id: 'period-error', role: 'alert', className: 'text-[11px] font-bold text-rose-500', children: err }, 'e')
          : z.jsx('p', { id: 'budget-month-range', className: 'text-[11px] font-bold theme-accent-text num-tabular', children: [z.jsx('span', { className: 'block', children: `${now.daysInMonth}일 동안 사용` }, 'a'), z.jsx('span', { className: 'block', children: `다음 기간은 ${dayLabel(next)}부터` }, 'b')] }, 'e'),
        z.jsx('p', { className: 'text-[11px] theme-text-muted leading-relaxed', children: past ? '날짜를 바꾸면 바로 앞뒤 기간의 날짜도 이어지도록 맞춰져요. 기록은 바뀌지 않아요.' : '급여가 일찍 들어왔거나, 예산을 더 짧게 또는 길게 쓰고 싶으면 날짜를 바꾸세요. ‹ 를 누르면 지난 기간도 바꿀 수 있어요.' }, 'p')));
  };

  const Stats = ({ list, today }) => {
    const [which, setWhich] = x.useState(0), a = analyze(list, today, which), diff = a.soFar - a.prevSpent;
    const row = (k, l, v, c = '') => h('div', { key: k, className: 'flex items-center justify-between gap-2 text-xs' },
      z.jsx('span', { className: 'truncate theme-text-secondary', children: l }, 'l'), z.jsx('span', { className: `font-bold num-tabular shrink-0 ${c || 'theme-text-primary'}`, children: v }, 'v'));
    const box = (k, t, c) => h('div', { key: k, className: 'pt-3 border-t border-[var(--card-border)] space-y-2' }, z.jsx('p', { className: 'text-xs font-bold theme-text-primary', children: t }, 't'), ...c);
    return h('section', { id: 'stats-card', className: 'rounded-3xl theme-card p-5 shadow-sm space-y-3' },
      z.jsx('div', { className: 'grid grid-cols-2 gap-1 p-1 theme-muted rounded-2xl', children: ['이번 달', '지난달'].map((v) => term(v)).map((t, i) => z.jsx('button', { id: `stats-${i}`, type: 'button', 'aria-pressed': which === i, onClick: () => setWhich(i), className: `py-2 rounded-xl text-xs font-bold ${which === i ? 'theme-card theme-text-primary shadow-sm' : 'theme-text-muted'}`, children: t }, i)) }, 'g'),
      h('div', { key: 's' },
        z.jsx('p', { className: 'text-[11px] theme-text-muted', children: `지출 · ${a.range}` }, 'r'),
        z.jsx('p', { id: 'stats-spent', className: 'text-lg font-extrabold theme-text-primary num-tabular', children: won(a.spent) }, 'v'),
        z.jsx('p', { id: 'stats-diff', className: `text-xs font-bold ${!a.hasPrev || !diff ? 'theme-text-muted' : diff > 0 ? 'text-rose-500' : 'text-emerald-600'}`, children: !a.hasPrev ? `${term(which ? '그 앞 달' : '지난달')} 기록이 없어서 아직 비교할 수 없어요` : !diff ? `${a.prevRange}과 똑같이 썼어요` : `${a.prevRange}보다 ${won(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 썼어요` }, 'd')),
      h('div', { key: 'n', className: 'space-y-2' }, row('p', '하루 평균 지출', won(a.perDay)), row('i', '수입', won(a.income))),
      a.hasPrev && a.changes.length > 0 && box('c', term(which ? '그 앞 달과 비교' : '지난달과 비교'), a.changes.map((c) => row(c.name, c.name, `${won(Math.abs(c.diff))} ${c.diff > 0 ? '더' : '덜'} 썼어요`, c.diff > 0 ? 'text-rose-500' : 'text-emerald-600'))),
      a.payments.length > 0 && box('m', '결제 수단별 지출', a.payments.map((v) => row(v.name, `${v.name} · ${v.count}건`, won(v.sum)))),
      a.shops.length > 0 && box('t', '많이 쓴 곳', a.shops.map((v) => row(v.name, `${v.name} · ${v.count}건`, won(v.sum)))));
  };
  const More = ({ left, onMore }) => h('button', { id: 'btn-history-more', type: 'button', onClick: onMore, className: 'w-full py-3 rounded-2xl theme-muted text-xs font-bold hover:opacity-85' }, `더 보기 (${left}일 치)`);
  return { Period, Voice, More, Frequent, MonthlyToggle, MonthlyCard, Calendar, Stats, Day, Money, Scan, Toast, Install, Help, BigText, Batch, Today, Say, Insights, Coach };
}

/** 빈칸으로 '추가'를 누르면 어디를 채워야 하는지 알 수 있게 그 칸으로 옮깁니다. */
export const needText = (text, id) => { if (String(text ?? '').trim()) return true; document.getElementById(id)?.focus(); return false; };
