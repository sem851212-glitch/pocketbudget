// 영수증 사진 → 금액·날짜·상호. 글자 읽기는 ../ocr/reader.js(기기 안에서만 실행), 여기서는 읽은 줄의 뜻을 찾습니다.

// ---------------------------------------------------------------- 오타에 강한 낱말 찾기
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const jamo = (s) => [...s].map((c) => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? CHO[(n / 588) | 0] + JUNG[((n % 588) / 28) | 0] + (n % 28 ? JONG[n % 28] : '') : c.toLowerCase(); }).join('');
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[b.length];
}
const squeeze = (s) => s.replace(/[^가-힣a-zA-Z0-9]/g, '');
/** text 안에 word와 (거의) 같은 말이 있는지 */
function has(text, word) {
  const t = squeeze(text);
  if (t.toLowerCase().includes(word.toLowerCase())) return true;
  // 두 글자 낱말은 비슷한 다른 말이 많아서(시간/기간) 합계만 오타를 봐줍니다.
  if (!/[가-힣]/.test(word) || (word.length < 3 && word !== '합계')) return false;
  const w = jamo(word), max = Math.max(1, Math.floor(w.length * 0.2)), n = word.length;
  for (let i = 0; i + n <= t.length; i++) { const c = t.slice(i, i + n); if (/[가-힣]/.test(c) && distance(jamo(c), w, max) <= max) return true; }
  return false;
}
const any = (text, list) => list.some((w) => has(text, w));

// ---------------------------------------------------------------- 줄 맞추기
const med = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** 기울거나 휘어진 영수증에서 같은 줄에 있는 글자를 모읍니다. */
export function toRows(lines) {
  const b = lines.map((l) => { const [p, q, r, s] = l.box; return { t: l.t, c: l.c, x: (p[0] + q[0] + r[0] + s[0]) / 4, y: (p[1] + q[1] + r[1] + s[1]) / 4, w: Math.hypot(q[0] - p[0], q[1] - p[1]), h: Math.hypot(s[0] - p[0], s[1] - p[1]), a: Math.atan2(q[1] - p[1], q[0] - p[0]) }; });
  if (!b.length) return [];
  const wide = b.filter((v) => v.w > v.h * 3), a0 = med((wide.length ? wide : b).map((v) => v.a)), cs = Math.cos(a0), sn = Math.sin(a0);
  for (const v of b) { v.u = v.x * cs + v.y * sn; v.v = v.y * cs - v.x * sn; v.k = Math.tan(v.a - a0); }
  const uc = med(b.map((v) => v.u)), H = med(b.map((v) => v.h));
  // 원근 때문에 위아래 줄의 기울기가 다를 수 있어, 가까운 줄들의 기울기로 보정합니다.
  for (const v of b) { let s = 0, n = 0.5; for (const o of wide) { if (Math.abs(o.k) > 0.2) continue; const d = (o.v - v.v) / (6 * H), g = Math.exp(-d * d) * o.w / H; s += o.k * g; n += g; } v.q = v.v - (s / n) * (v.u - uc); }
  b.sort((m, n) => m.q - n.q);
  const rows = [];
  for (const v of b) {
    let best = null;
    for (const r of rows.slice(-6)) {
      const d = Math.abs(r.q - v.q), lim = 0.55 * Math.min(Math.max(r.h, H * 0.7), Math.max(v.h, H * 0.7));
      if (d < lim && !r.items.some((o) => Math.min(o.u + o.w / 2, v.u + v.w / 2) - Math.max(o.u - o.w / 2, v.u - v.w / 2) > 0.35 * Math.min(o.w, v.w)) && (!best || d < best.d)) best = { r, d };
    }
    if (best) { const r = best.r; r.items.push(v); r.q = r.items.reduce((s, o) => s + o.q * o.w, 0) / r.items.reduce((s, o) => s + o.w, 0); r.h = Math.max(r.h, v.h); } else rows.push({ q: v.q, h: v.h, items: [v] });
  }
  rows.sort((m, n) => m.q - n.q);
  for (const r of rows) { r.items.sort((m, n) => m.u - n.u); r.text = r.items.map((i) => i.t).join(' '); r.c = Math.min(...r.items.map((i) => i.c)); }
  return rows;
}

// ---------------------------------------------------------------- 금액
const PAY = ['결제금액', '결제대상금액', '결제요금', '총결제', '실결제', '승인금액', '청구금액', '청구액', '받을금액', '받으실금액', '내실금액', '지불금액', '카드금액', '결제액', '카드결제', '신용카드지불', '결제할금액', '납부금액', '이용금액', '최종금액'];
const SUM = ['합계', '총액', '총구매액', '총금액', '총계', '거래금액', '판매금액', '매출금액', '주문금액', 'total', '합계금액'];
const CARD = ['신용카드', '체크카드', '카드', '신용액', '현금', '페이', '금액', '요금', '일시불'];
const NOT = ['부가세', '세액', '공급가', '공급가액', '과세', '면세', '물품가액', '할인', '에누리', '쿠폰', '적립', '포인트', '잔액', '잔여', '누적', '거스름', '받은금액', '받은돈', '단가', '봉사료', '보증금', '한도', '마일리지', '절사', '공단부담', '비과세', '배달팁', '배달료', '배송비', '배송료', '캐시백', '혜택'];
const FEE = ['배달팁', '배달료', '배송비', '배송료', '봉사료'], CUTS = ['할인', '쿠폰', '에누리'];
const NOISE = ['번호', '사업자', '전화', '대표', '단말기', '매장', 'tel', 'pos', '고객센터', '주소'];
const clean = (s) => s.replace(/(?<=\d)[oO](?=[\d,.]|$)/g, '0').replace(/(?<=[\d,])[lI|](?=[\d,]|$)/g, '1')
  .replace(/\b\d{3}-\d{2}-\d{5}\b|\b0\d{1,2}[-.)\s]{1,2}\d{3,4}[-.\s]\d{4}\b|\b1[568]\d{2}-\d{4}\b|[\d*xX]{4}[-*\s]+[\d*xX]{2,}[-*\d\sxX]*/g, (m) => ' '.repeat(m.length))
  .replace(/(?:20)?\d{2}\s?[./년-]\s?\d{1,2}\s?[./월-]\s?\d{1,2}(?:일)?(?=\D|\d{2}:|$)|\d{1,2}:\d{2}(?::\d{2})?/g, (m) => (/^\d{1,3}\.\d{3}/.test(m) ? m : ' '.repeat(m.length)));
/** 한 줄에서 금액들을 찾고, 각 금액 바로 앞의 글자를 이름표로 붙입니다. */
function amounts(row, i) {
  const t = clean(row.text), out = [], re = /(-|−|\(-\)|▲)?\s?(\d{1,3}(?:\s?[.,·'’‚]{1,2}\s?\d{3})+(?!\d)|\d{2,8}(?=\s*원)|(?<![\d.,])\d{2,3}(?=\s*$))(\s*원)?(?!\s*[.,]?\d)/g;
  let m, last = 0;
  while ((m = re.exec(t))) {
    const v = +m[2].replace(/\D/g, ''), at = m.index + (m[0].length - m[0].trimStart().length);
    if (/[a-zA-Z*#]$/.test(t.slice(0, at)) || (/\d\s?$/.test(t.slice(last, m.index)) && !/\s\d{1,3}\s$/.test(t.slice(last, m.index) + ' '))) { last = re.lastIndex; continue; }
    // 값이 들어 있는 칸의 글자 크기와 또렷함
    let n = 0, it = row.items[0]; for (const o of row.items) { if (m.index + m[0].length - 1 < n + o.t.length + 1) { it = o; break; } n += o.t.length + 1; }
    if (v < 1000 && !m[3] && !m[1] && !any(t.slice(last, m.index), NOT)) { last = re.lastIndex; continue; } // '37' 같은 수량은 금액이 아닙니다
    if (v >= 10 && v <= 99999999) out.push({ v, neg: !!m[1], won: !!m[3], label: t.slice(last, m.index).trim(), h: it.h, c: it.c, row: i, u: it.u });
    last = re.lastIndex;
  }
  return out;
}
function findAmount(rows) {
  const all = rows.flatMap((r, i) => amounts(r, i)), H = med(rows.map((r) => r.h)), map = new Map();
  const kind = (text) => (/^[^가-힣]*[가-힣]?\s*계\s*[:：]?\s*\d?\s*$/.test(text) && !/단계|시계/.test(text) ? 'sum' : /받은|거스름|잔돈|누적|잔액|잔여|한도|적립/.test(squeeze(text)) ? 'not' : any(text, PAY) ? 'pay' : any(text, NOT) ? 'not' : any(text, SUM) ? 'sum' : any(text, NOISE) ? 'noise' : any(text, CARD) ? 'card' : '');
  for (const a of all) {
    let l = a.label;
    a.kind = kind(l);
    // 이름표가 없으면 바로 윗줄(숫자가 없는 줄)이 이름표일 수 있습니다.
    if (!a.kind && squeeze(l).length < 2 && a.row && !all.some((o) => o.row === a.row - 1)) { const k = kind(rows[a.row - 1].text); if (k && k !== 'noise') a.kind = k; }
  }
  // 결제 앱 화면은 가장 크게 적힌 금액이 쓴 돈입니다. 토스처럼 '-4,500원'으로 적기도 합니다.
  const big = Math.max(0, ...all.filter((a) => a.won).map((a) => a.h)), hero = all.filter((a) => a.won && a.h >= big * 0.9 && a.h > H * 1.35 && squeeze(a.label).length < 2);
  if (hero.length === 1) { hero[0].hero = true; hero[0].neg = false; if (!hero[0].kind || hero[0].kind === 'not' || hero[0].kind === 'noise') hero[0].kind = 'big'; }
  const tax = all.filter((a) => a.kind === 'not' && any(a.label, ['부가세', '세액'])), first = Math.min(...all.filter((a) => a.kind === 'sum' || a.kind === 'pay').map((a) => a.row), rows.length);
  const goods = all.filter((a) => a.row < first && !a.kind && !a.neg), byRow = new Map(); for (const g of goods) byRow.set(g.row, g.v);
  const itemSum = [...byRow.values()].reduce((s, v) => s + v, 0), values = new Set(all.map((a) => a.v));
  const got = all.find((a) => any(a.label, ['받은금액', '받은돈', '현금']) && !any(a.label, ['받을금액'])), back = all.find((a) => any(a.label, ['거스름돈', '거스름', '잔돈']));
  for (const a of all) {
    if (a.neg) continue;
    const s = map.get(a.v) || { v: a.v, score: -9, n: 0, c: 0, why: '' };
    let p = a.kind === 'pay' ? 10 : a.kind === 'sum' ? 7 : a.kind === 'big' ? 8 : a.kind === 'card' ? 3 : a.kind === 'not' || a.kind === 'noise' ? -6 : 0;
    if (a.won) p += 1;
    if (a.h > H * 1.35) p += 2;
    if (a.c < 0.6) p -= 2;
    if (a.kind !== 'not' && a.kind !== 'noise') s.n++;
    if (p > s.score || s.row === undefined) { s.score = Math.max(p, s.score); s.why = a.kind; s.row = a.row; }
    s.c = Math.max(s.c, a.c); map.set(a.v, s);
  }
  const list = [...map.values()].filter((s) => s.v >= 100), cuts = all.filter((d) => d.neg || any(d.label, CUTS)), fees = all.filter((d) => any(d.label, FEE));
  for (const s of list) {
    s.score += 1.5 * Math.min(3, Math.max(0, s.n - 1));
    s.ok = false;
    // 공급가액 + 부가세 = 합계 (면세가 섞이면 세 값의 합)
    if (tax.some((t) => t.v < s.v && all.some((a) => a.v + t.v === s.v && a !== t) || all.some((a) => a.kind === 'not' && a.v !== t.v && all.some((b) => b !== a && b !== t && b.v + a.v + t.v === s.v)))) { s.score += 5; s.ok = true; }
    if (!s.ok && [...values].some((x) => x < s.v && values.has(s.v - x) && Math.abs((s.v - x) * 10 - x) <= 15)) { s.score += 5; s.ok = true; }
    if (itemSum === s.v && byRow.size > 1) { s.score += 4; s.ok = true; }
    if (got && back && got.v - back.v === s.v) { s.score += 6; s.ok = true; }
    // 합계 - 할인 + 배달비 = 이 값
    if (!s.ok && (s.why === 'pay' || s.why === 'big')) {
      const minus = cuts.map((d) => d.v), plusFee = fees.map((d) => d.v), sumOf = (l) => l.reduce((x, v) => x + v, 0);
      if ((minus.length || plusFee.length) && all.some((t) => t.kind !== 'not' && t.v !== s.v && [0, sumOf(minus), ...minus].some((m) => [0, sumOf(plusFee), ...plusFee].some((f) => (m || f) && t.v - m + f === s.v)))) { s.score += 3; s.ok = true; }
    }
    if (s.why !== 'not' && all.some((d) => (d.neg || any(d.label, CUTS)) && d.v < s.v * 20 && all.some((t) => t.kind === 'sum' && t.v - d.v === s.v))) { s.score += 3; s.ok = true; }
  }
  if (got && back && got.v !== back.v) { const g = map.get(got.v); if (g && g.n < 2) g.score -= 4; }
  // 할인이 있거나 결제금액이 따로 적혀 있으면, 합계가 아니라 실제로 낸 돈을 씁니다.
  const cutBy = cuts, paid = list.filter((s) => s.why === 'pay' && s.c > 0.6), sums = list.filter((s) => s.why === 'sum');
  if (paid.length === 1 && sums.some((t) => t.v > paid[0].v || (paid[0].c > 0.85 && (paid[0].ok || fees.length)))) paid[0].score = Math.max(paid[0].score, ...sums.map((t) => t.score)) + 3;
  // 합계가 잘못 읽힌 경우: 공급가액+부가세로 다시 계산한 값도 후보에 넣습니다.
  for (const t of tax) for (const a of all) if (a.kind === 'not' && a !== t && Math.abs(t.v * 10 - a.v) <= 15 && !map.has(a.v + t.v)) list.push({ v: a.v + t.v, score: 6, n: 0, c: Math.min(a.c, t.c), why: 'calc', ok: true });
  list.sort((a, b) => b.score - a.score || b.v - a.v);
  // 이름표를 하나도 못 읽었으면, 아래쪽에 있는 가장 큰 금액이 합계일 가능성이 큽니다.
  if (list.length && !list.some((s) => s.score >= 5)) { const w = list.filter((s) => s.why !== 'not' && s.why !== 'noise'), big = w.sort((a, b) => b.v - a.v)[0]; if (big) { big.score += big.row >= Math.max(...w.map((s) => s.row)) - 2 ? 3 : 1.6; list.sort((a, b) => b.score - a.score || b.v - a.v); } }
  // '합계' 줄은 찾았는데 금액이 잘렸거나 흐려서 못 읽었으면, 엉뚱한 품목 금액을 넣지 않고 비워 둡니다.
  // 합계 줄이 사진에 없으면 품목을 더한 값도 눌러 볼 수 있는 후보로 냅니다.
  const plus = byRow.size > 1 && !list.some((s) => s.v === itemSum) && !all.some((a) => a.kind === 'sum' || a.kind === 'pay' || a.kind === 'card') ? [itemSum] : [];
  const options = [...plus, ...list.filter((s) => s.score > -3).map((s) => s.v)].slice(0, 4);
  const broken = !all.some((a) => a.kind === 'sum' || a.kind === 'pay') && rows.some((r) => ['sum', 'pay'].includes(kind(r.text.replace(/[\d.,\s원]+$/, ''))) && /\d/.test(r.text));
  if (broken && !(list[0]?.score >= 5)) return { amount: null, sure: false, broken, options, list };
  const top = list[0], next = list.find((s) => s.v !== top?.v);
  // 잔액·적립 같은 금액만 보이면 쓴 돈이 아니므로 넣지 않습니다.
  if (!top || top.score < 0) { const rest = list.filter((s) => s.why !== 'not' && s.why !== 'noise').map((s) => s.v); return { amount: rest.length ? Math.max(...rest) : null, sure: false, options: rest.slice(0, 4), list }; }
  // 결제금액 줄이 있는데 숫자를 못 읽었거나, 읽은 값이 계산과 어긋나면 확인을 부탁합니다.
  const missed = rows.some((r, i) => kind(r.text.replace(/[\d.,\s원-]+$/, '')) === 'pay' && /\d/.test(r.text) && !all.some((a) => a.row === i)) || (cutBy.length > 0 && top.why === 'sum' && !paid.length);
  return { amount: top.v, sure: !missed && top.v % 10 === 0 && top.score >= 7 && top.c >= (top.ok || top.n > 1 ? 0.65 : 0.93) && (top.ok || top.score - (next?.score ?? -9) >= 3), options, list };
}

// ---------------------------------------------------------------- 날짜
const pad = (n) => String(n).padStart(2, '0');
const valid = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d; };
const DAY_OK = ['거래', '판매', '결제', '승인', '구매', '주문', '일시', '일자', '발행', '정산', '등록', '매출', '조제', '날짜'], DAY_NO = ['유효', '교환', '환불', '반품', '만료', '까지', '입차', '쿠폰', '상영', '관람', '행사', '기간', '이내', '소멸'];
function findDate(rows, today) {
  const out = [], ty = +today.slice(0, 4);
  rows.forEach((r, i) => {
    const t = r.text.replace(/(?<=\d)[oO](?=\d)/g, '0');
    const add = (m, y, mo, d, p, end) => {
      if (y < 100) y += 2000; if (y < 2010 || y > ty + 1 || !valid(y, mo, d)) return;
      const k = `${y}-${pad(mo)}-${pad(d)}`, rest = t.slice(end), before = t.slice(0, m.index), w = rest.match(/^\s*일?\s*[([]?\s*([일월화수목금토])\s*(?:요일)?\s*[)\]]/);
      let s = p + r.c;
      if (/^[^\d]{0,6}\d{1,2}\s?:\s?\d{2}/.test(rest)) s += 2;
      if (any(before, DAY_OK)) s += 3;
      if (any(before, DAY_NO) || any(rest.slice(0, 14), DAY_NO)) s -= 5;
      if (w) s += '일월화수목금토'[new Date(y, mo - 1, d).getDay()] === w[1] ? 3 : -2;
      if (k > today) s -= 8;
      out.push({ k, s: s - i * 0.01 });
    };
    for (const m of t.matchAll(/(?<![\d*])(20[1-4]\d)\s?[./년,-]{1,2}\s?(1[0-2]|0?[1-9])\s?[./월일,-]{1,2}\s?(3[01]|[12]\d|0?[1-9])/g)) add(m, +m[1], +m[2], +m[3], 4, m.index + m[0].length);
    for (const m of t.matchAll(/(?<![\d*.,/-])([1-4]\d)\s?([./-])\s?(1[0-2]|0[1-9])\s?\2\s?(3[01]|[12]\d|0[1-9])(?=\D|\d{1,2}\s?:|$)(?![./-]\d)/g)) add(m, +m[1], +m[3], +m[4], 2, m.index + m[0].length);
    for (const m of t.matchAll(/(?<!\d)(20[1-4]\d)(1[0-2]|0[1-9])(3[01]|[12]\d|0[1-9])(?=\D|\d{4,6}(?!\d)|$)/g)) if (any(t.slice(0, m.index), DAY_OK)) add(m, +m[1], +m[2], +m[3], 1, m.index + m[0].length);
    for (const m of t.matchAll(/(?<![\d./년-]\s?)(1[0-2]|0?[1-9])\s?월\s?(3[01]|[12]\d|0?[1-9])\s?일/g)) { const y = `${ty}-${pad(m[1])}-${pad(m[2])}` > today ? ty - 1 : ty; add(m, y, +m[1], +m[2], 1, m.index + m[0].length); }
    for (const m of t.matchAll(/(?<![\d./-])(1[0-2]|0[1-9])[./-](3[01]|[12]\d|0[1-9])(?=\s+\d{1,2}\s?:\s?\d{2})/g)) { const y = `${ty}-${m[1]}-${m[2]}` > today ? ty - 1 : ty; add(m, y, +m[1], +m[2], 0, m.index + m[0].length); }
  });
  out.sort((a, b) => b.s - a.s);
  return out[0] && out[0].k <= today ? out[0].k : null;
}

// ---------------------------------------------------------------- 상호
const BRAND = [['스타벅스', 'starbucks', '에스씨케이컴퍼니'], ['투썸플레이스', 'twosome'], ['메가MGC커피', 'mega mgc'], ['메가커피'], ['컴포즈커피', 'compose coffee'], ['이디야커피', 'ediya'], ['폴바셋', 'paul bassett'], ['블루보틀', 'blue bottle'], ['빽다방'], ['할리스', 'hollys'], ['파리바게뜨', 'paris baguette'], ['뚜레쥬르', 'tous les jours'], ['성심당'], ['배스킨라빈스', 'baskin'], ['던킨', 'dunkin'], ['이마트24', 'emart24'], ['이마트 에브리데이'], ['트레이더스', 'traders'], ['노브랜드'], ['이마트', 'emart', 'e-mart'], ['홈플러스', 'homeplus'], ['롯데마트', 'lotte mart'], ['롯데슈퍼'], ['롯데백화점', 'lotte department'], ['롯데리아', 'lotteria'], ['현대백화점'], ['신세계백화점'], ['코스트코', 'costco'], ['하나로마트'], ['다이소', 'daiso'], ['GS25', 'gs25', '지에스리테일'], ['GS더프레시', 'gs the fresh'], ['세븐일레븐', '7-eleven', 'seven eleven', '코리아세븐'], ['미니스톱', 'ministop'], ['CU', '\u0000cu', 'bgf리테일', '비지에프리테일'], ['올리브영', 'olive young', 'oliveyoung'], ['무신사', 'musinsa'], ['쿠팡이츠'], ['쿠팡', 'coupang'], ['마켓컬리'], ['배달의민족'], ['요기요'], ['맥도날드', 'mcdonald'], ['버거킹', 'burger king', '비케이알'], ['맘스터치'], ['서브웨이', 'subway'], ['교보문고'], ['영풍문고'], ['유니클로', 'uniqlo', '에프알엘코리아'], ['이케아', 'ikea'], ['메가박스', 'megabox'], ['CGV', 'cgv'], ['롯데시네마', 'lotte cinema'], ['자라', '\u0000zara'], ['하이마트', 'himart'], ['현대오일뱅크'], ['GS칼텍스'], ['에쓰오일', 's-oil'], ['SK에너지'], ['본죽'], ['김밥천국'], ['교촌치킨'], ['BBQ', '\u0000bbq'], ['BHC', '\u0000bhc']];
const NAME = /(?:상\s*호\s*명?|가\s*맹\s*점\s*명?|매\s*장\s*명?|업\s*체\s*명|점\s*포\s*명|영\s*화\s*관|주\s*차\s*장\s*명\s*칭|사\s*업\s*장\s*명?|거\s*래\s*처|사\s*용\s*처|이\s*용\s*처)\s*[:;：.]\s*(.+)/;
const TITLE = ['영수증', '결제상세', '주문상세', '이용내역', '거래내역', '상세내역', '상세정보', '매출전표', '신용승인', '고객용', '가맹점용', '재발행', '결제완료', '주문내역', '결제내역', '거래명세', '계산서', '입장권', '대기번호', '주문번호', '상품명', '품명', '단가', '수량', '현금', '카드', '교환', '환불', '구매', '감사합니다', '어서오세요', '메모', '카테고리', '할인', '사업자', '대표', '전화', '주소', '거래', '승인', '번호', '일시', '금액', '합계', '부가세', '포장', '매장'];
const tidy = (s) => s.replace(/(?:TEL|T|전화|☎)\s*[:.]?\s*\(?\d.*$/i, '').replace(/\(?0\d{1,2}\)?[-)\s]*\d{3,4}[-\s]?\d{4}.*$/, '').replace(/\d{3}-\d{2}-\d{4,5}.*$/, '').replace(/^[^가-힣a-zA-Z0-9(]+|[^가-힣a-zA-Z0-9)]+$/g, '').replace(/^\(?주\)\s*|^주식회사\s*|\s*\(주\)$/g, '').replace(/\s+/g, ' ').trim();
const address = (s) => /(?:특별시|광역시|[가-힣]{2,}[로길]\s?\d|\d+\s?번지|[가-힣]+[시구군]\s?[가-힣]+[동로길읍면])/.test(s) || (/(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충[북남]|전[북남]|경[북남]|제주)/.test(s) && /\d/.test(s));
function findShop(rows) {
  const top = rows.slice(0, Math.max(10, Math.ceil(rows.length * 0.45)));
  const named = (v) => { const n = tidy(v.split(/\s{2,}|대\s?표|사업자|전화|TEL|주소/i)[0]); return n.length >= 2 && /[가-힣a-zA-Z]{2}/.test(n) && !any(n, ['번호', '사업자']) ? { name: brandOf([{ text: n }])?.whole || n.slice(0, 28), sure: true } : null; };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], m = r.text.match(NAME), f = !m && r.text.match(/^\s*([가-힣]{2,4}|[가-힣]\s[가-힣])\s?[:;：]\s*_*([가-힣a-zA-Z(].+)/);
    const g = !m && r.text.match(/^\s*(?:거\s?래\s?처|사\s?용\s?처|이\s?용\s?처|가맹점명?|상호명?|매장명)\s+(?!번호|정보|용)([가-힣a-zA-Z(].+)/); // 앱 화면: '거래처   한솥도시락'
    const v = m ? m[1] : g ? g[1] : f && ['상호', '상호명', '가맹점명', '매장명', '거래처', '사용처', '이용처'].some((w) => distance(jamo(squeeze(f[1])), jamo(w), 1) <= 1) ? f[2] : /^(?:상\s?호\s?명?|가\s?맹\s?점\s?명|매\s?장\s?명)$/.test(r.text.trim()) && rows[i + 1] ? rows[i + 1].text : '';
    const x = v && named(v); if (x) return x;
  }
  const b = brandOf(top);
  if (b) return { name: b.whole, sure: true };
  const H = med(rows.map((r) => r.h)), list = [];
  top.forEach((r, i) => {
    const raw = r.text, n = tidy(raw.replace(/\[[^\]]*\]/g, ' '));
    if (n.length < 2 || n.length > 26 || !/[가-힣a-zA-Z]{2}/.test(n) || any(n, TITLE) || address(raw) || /\d{1,3},\d{3}|\d{2}:\d{2}|\d{5,}|www|http/i.test(raw)) return;
    const ko = (n.match(/[가-힣]/g) || []).length;
    let s = 3 - i * 0.45 + Math.min(4, (r.h / H - 1) * 4) + (r.c - 0.8) * 8 + (ko >= 2 ? 1.5 : 0);
    if (/\(주\)|주식회사/.test(raw)) s += 2;
    if (/(?:점|마트|카페|커피|식당|약국|병원|의원|문구|슈퍼|편의점|치킨|국밥|김밥|분식|주유소|주차장|택시|로스터리|베이커리|서점|미용실|세탁|정육|반점|포차|상회|식자재)/.test(n)) s += 2.5;
    if (/\d{3}/.test(n)) s -= 2;
    list.push({ n, s, c: r.c });
  });
  list.sort((a, b) => b.s - a.s);
  const w = list[0];
  // 깨진 글자를 상호로 적느니 비워 둡니다.
  return w && w.s > 1.5 && w.c > 0.62 ? { name: w.n, sure: w.c > 0.85 && w.s > 4 } : { name: '', sure: false };
}
function brandOf(rows) {
  let best = null;
  for (const [ko, ...en] of BRAND) {
    rows.forEach((r, i) => {
      const low = r.text.toLowerCase(), exact = /^[A-Z0-9]+$/.test(ko) ? new RegExp(`(?<![a-z0-9])${ko.toLowerCase()}(?![a-z])`).test(low) : r.text.replace(/\s/g, '').includes(ko.replace(/\s/g, ''));
      const near = !exact && !/^[A-Z0-9]+$/.test(ko) && ko.length >= 4 && has(r.text, ko), eng = en.some((e) => (/[가-힣]/.test(e) ? has(r.text, e) : e[0] === '\u0000' ? new RegExp(`(?<![a-z0-9])${e.slice(1)}(?![a-z0-9])`).test(low) : low.replace(/\s/g, '').includes(e.replace(/\s/g, ''))));
      if (!exact && !near && !eng) return;
      if (/카드|페이|앱|app|www|http|쿠폰|적립|포인트/i.test(r.text) && !exact) return;
      const t = tidy(r.text), branch = exact && /점$|점\s|센터|매장/.test(t) && t.length <= 24 && !address(r.text), s = (branch ? 6 : exact ? 4 : eng ? 3 : 2) - i * 0.2 + ko.length * 0.1;
      if (!best || s > best.s) best = { s, whole: branch ? t.replace(/(점)\s.*$/, '$1') : ko };
    });
  }
  return best;
}

/** 읽은 줄들 → 가계부에 넣을 값. today = 'YYYY-MM-DD' */
/** '롯데쇼핑(주) [ 잠실점'처럼 짝이 안 맞는 괄호와 (주)를 정리합니다. */
const neat = (s) => { const t = s.replace(/\(주\)|㈜/g, ' ').replace(/\[[^\]]*$|\([^)]*$/, (m) => ` ${m.slice(1)}`).replace(/^[^([]*[)\]]/, (m) => (/[([]/.test(m) ? m : `${m.slice(0, -1)} `)).replace(/\s+/g, ' ').trim(); return t.length > 1 ? t : s; };
export function parseReceipt(lines, today) {
  lines = lines.map((l) => ({ ...l, t: l.t.replace(/[‐-―−]/g, '-').replace(/[，]/g, ',') }));
  const rows = toRows(lines.filter((l) => l.c >= 0.35 || /\d{1,3},\d{3}/.test(l.t))), a = findAmount(rows), d = findDate(rows, today), s = findShop(rows);
  return { amount: a.amount, amountSure: a.sure, amounts: a.options, date: d, merchant: neat(s.name), merchantSure: s.sure, text: rows.map((r) => r.text).join('\n'), rows, list: a.list };
}

// ---------------------------------------------------------------- 사진 읽기 (기기 안의 일꾼에게 맡깁니다)
let worker = null, job = null, idle = 0, seq = 0;
const waiting = new Map(); // 번호 → {done, fail, onStep, watch}. 답이 서로 섞이지 않게 번호로 맞춥니다.
const stopWorker = (why) => {
  clearTimeout(idle); worker?.terminate(); worker = null;
  for (const q of waiting.values()) { clearTimeout(q.t); q.fail(new Error(why || '멈춤')); }
  waiting.clear();
};
const OCR = new URL('../ocr/', import.meta.url), get = async (n, as) => { const r = await fetch(new URL(n, OCR)); if (!r.ok) throw new Error(`${n} ${r.status}`); return r[as](); };
let viaBlob = false; // 일꾼 파일을 바로 못 여는 기기에서는, 받아 둔 글로 일꾼을 만듭니다.
async function hire() {
  let url = new URL('reader.js', OCR);
  if (viaBlob) {
    const [code, ort] = await Promise.all([get('reader.js', 'text'), get('ort.js', 'text')]), js = (t) => URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
    url = js(code.replace("'./ort.js'", JSON.stringify(js(ort))));
  }
  return new Worker(url, { type: 'module' });
}
function start() {
  const me = worker = { box: [], terminate() { this.dead = true; this.w?.terminate(); }, postMessage(...a) { this.w && this.on ? this.w.postMessage(...a) : this.box.push(a); } };
  const fail = (why) => { if (me === worker) stopWorker(why); };
  (async () => {
    // 설치 직후 느린 인터넷이면 파일을 받는 데 오래 걸릴 수 있어, 받는 동안(최대 3분)은 기다립니다.
    let n = 0, step = 1; const each = () => { for (const q of waiting.values()) { q.watch(); q.onStep?.(step); } }, beat = setInterval(() => (++n > 36 ? clearInterval(beat) : each()), 5000);
    const got = (v) => { step += 3; each(); return v; }, files = Promise.all([get('ort.bin', 'arrayBuffer').then(got), get('det.bin', 'arrayBuffer').then(got), get('rec.bin', 'arrayBuffer').then(got), get('dict.txt', 'text').then(got)]);
    files.catch(() => {}).finally(() => clearInterval(beat));
    const w = me.w = await hire(); if (me.dead) { w.terminate(); return; }
    let heard = false;
    const lost = new Promise((_, no) => { w.onerror = (e) => { e.preventDefault?.(); no(new Error(e.message || '일꾼 파일을 열지 못함')); if (heard) fail(e.message || '일꾼이 멈춤'); }; });
    lost.catch(() => {});
    const hello = new Promise((ok) => { w.onmessage = () => { heard = true; ok(); }; });
    try { await Promise.race([hello, lost, new Promise((_, no) => setTimeout(() => no(new Error('일꾼이 대답하지 않음')), 8000))]); } catch (e) {
      w.terminate(); if (viaBlob || me.dead) throw e;
      viaBlob = true; const old = me.box; me.dead = true;
      if (me === worker) { start(); worker.box = old; }
      return;
    }
    const [ort, det, rec, dict] = await files; if (me.dead) return;
    w.onmessage = ({ data }) => {
      if (data.step) { for (const q of waiting.values()) { q.watch(); q.onStep?.(data.step); } return; }
      const q = waiting.get(data.id); if (!q) return;
      clearTimeout(q.t); waiting.delete(data.id);
      clearTimeout(idle); if (!waiting.size) idle = setTimeout(stopWorker, 90000); // 안 쓰면 메모리를 돌려줍니다.
      if (data.error) { q.fail(new Error(data.error)); if (!waiting.size) stopWorker(); } else q.done(data.done);
    };
    w.postMessage({ files: { ort, det, rec, dict } }, [ort, det, rec]);
    me.on = true; for (const a of me.box) w.postMessage(...a); me.box = [];
  })().catch((e) => fail(e.message));
}
function call(message, transfer, onStep) {
  clearTimeout(idle);
  if (!worker) start();
  const id = ++seq, w = worker;
  return new Promise((done, fail) => {
    // 소식이 40초 동안 없으면 멈춘 것으로 봅니다.
    const q = { done, fail, onStep, watch: () => { clearTimeout(q.t); q.t = setTimeout(() => stopWorker('시간 초과'), 40000); } };
    waiting.set(id, q); q.watch();
    w.postMessage({ ...message, id }, transfer || []);
  });
}
/** 사진 탭을 열면 미리 준비해 둡니다. */
export function warmReader() { if (!worker) call({ warm: true }).catch(() => {}); }
/** 창을 닫거나 다른 탭으로 가면, 읽던 사진의 결과가 나중에 끼어들지 않게 멈춥니다. */
export function cancelScan() { if (job) { job = null; stopWorker(); } }
export const scanAlive = (t) => t === job;
export const beginScan = () => { cancelScan(); return (job = {}); };
export const endScan = (t) => { if (job === t) job = null; };

const openPhoto = (file) => new Promise((done, fail) => {
  const i = new Image(), u = URL.createObjectURL(file);
  i.onload = () => {
    const k = Math.min(1, 3600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    try { done(g.getImageData(0, 0, c.width, c.height)); } catch (e) { fail(e); } finally { c.width = c.height = 1; }
  };
  i.onerror = () => { URL.revokeObjectURL(u); fail(new Error('사진을 열지 못했어요. 다른 사진을 선택해 주세요.')); };
  i.src = u;
});
/** 금액을 읽은 줄 언저리만 잘라, 화면에서 바로 비교할 수 있게 합니다. */
async function strip(rows, i) {
  const r = rows[i]; if (!r) return '';
  const all = rows.flatMap((v) => v.items), a = r.items.reduce((m, v) => (v.w > m.w ? v : m), r.items[0]).a, cs = Math.cos(a), sn = Math.sin(a), us = all.map((v) => v.x * cs + v.y * sn), u0 = Math.min(...all.map((v, k) => us[k] - v.w / 2)), u1 = Math.max(...all.map((v, k) => us[k] + v.w / 2)), H = Math.max(...r.items.map((v) => v.h)), c = r.items.reduce((s, v) => s + (v.y * cs - v.x * sn), 0) / r.items.length, v0 = c - 1.5 * H, h = 3 * H, w = u1 - u0 + H;
  const P = (u, v) => [u * cs - v * sn, u * sn + v * cs], W = Math.min(720, Math.max(320, Math.round(w))), p = await call({ crop: [P(u0 - H / 2, v0), P(u0 - H / 2 + w, v0), P(u0 - H / 2, v0 + h)], W, H: Math.max(24, Math.min(220, Math.round(W * h / w))) });
  const k = document.createElement('canvas'); k.width = p.width; k.height = p.height; k.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.buffer), p.width, p.height), 0, 0);
  return k.toDataURL('image/jpeg', 0.8);
}
export async function scan(file, today, onStep) {
  const token = job; onStep?.(2);
  const im = await openPhoto(file); if (token !== job) return null;
  let out;
  try { out = await call({ width: im.width, height: im.height, buffer: im.data.buffer }, [im.data.buffer], onStep); } catch (e) {
    if (token !== job) return null;
    console.warn('photo', e.message);
    throw new Error(e.message === '시간 초과' ? '사진을 읽는 데 시간이 너무 오래 걸려 중단했어요. 다시 시도하거나 직접 입력해 주세요.' : '사진 인식을 시작하지 못했어요. 앱을 완전히 닫았다가 다시 열어 주세요. 급하시면 [직접 입력]을 이용해 주세요.');
  }
  if (token !== job) return null;
  if (out.lines.length < 3) throw new Error('글자를 찾지 못했어요. 밝은 곳에서 영수증만 화면에 꽉 차게 다시 찍어 주세요.');
  const r = parseReceipt(out.lines, today), k = r.list?.find((v) => v.v === r.amount);
  let photo = ''; if (k?.row !== undefined) try { photo = await strip(r.rows, k.row); } catch {}
  onStep?.(100);
  return { ...r, photo, today };
}
/** 인식이 끝난 뒤 보여 줄 안내 */
export function scanNote(r) {
  // 오래된 영수증은 그 달 기록으로 들어가므로, 저장한 뒤 안 보인다고 놀라지 않게 미리 알려 줍니다.
  const day = !r.date ? '날짜를 읽지 못해 오늘 날짜로 입력했어요. ' : r.today && r.date.slice(0, 7) !== r.today.slice(0, 7) ? `${+r.date.slice(0, 4)}년 ${+r.date.slice(5, 7)}월 ${+r.date.slice(8)}일 영수증이어서 그 달의 내역에 저장돼요. ` : '';
  if (r.amount === null) return `금액을 읽지 못했어요. 직접 입력하거나 다시 찍어 주세요. ${day}`.trim();
  return `${r.amountSure ? '' : '금액이 확실하지 않아요. 영수증과 꼭 비교해 주세요. '}${day}`.trim();
}
