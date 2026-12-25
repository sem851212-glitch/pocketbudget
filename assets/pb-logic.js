// 포켓버짓 보강 로직: 문자 해석, 자동 분류, 중복·취소 확인, 매달 반복, 예산 반영 방식.
// 화면 코드(index-*.js)와 달리 사람이 읽고 고칠 수 있는 원본입니다. 외부 통신은 하지 않습니다.

export const MONTHLY_TAG = '매달';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const won = (n) => `₩${n.toLocaleString('ko-KR')}`;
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

/** 입력 화면에 보여 줄 "자주 쓰는 내역" (많이 쓴 순, 같으면 최근 순) */
export function frequent(typed, type, today) {
  const q = norm(typed), from = key(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 120)), m = new Map();
  for (const e of [...history].sort(newest)) {
    if (!isReal(e) || e.type !== type || e.date < from) continue;
    const k = norm(e.merchant);
    if (!k || (q && !k.includes(q)) || k === q) continue;
    const v = m.get(k);
    if (v) v.count++; else m.set(k, { entry: e, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count).slice(0, 5).map((v) => v.entry);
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
/** 예전의 '월 시작일' 설정은 쓰지 않습니다. 한 달은 언제나 1일부터 말일까지입니다. */
export function calendarMonth(b) { return b && b.monthStartDay !== 1 ? { ...b, monthStartDay: 1 } : b; }
/** 자동 연동 예산: 이번 달 날수(28~31일)에 맞춰 주간·하루 예산을 다시 나눕니다. */
export function fitBudgets(b, today) {
  const v = calendarMonth(b);
  if (v.mode !== 'auto') return v;
  const n = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate(), weekly = Math.round(v.monthly / n * 7), daily = Math.round(v.monthly / n);
  return v.weekly === weekly && v.daily === daily ? v : { ...v, weekly, daily };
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
  '카페·간식': '스타벅스 투썸 메가커피 메가mgc 컴포즈 이디야 폴바셋 블루보틀 빽다방 할리스 파리바게뜨 파리바게트 뚜레쥬르 성심당 배스킨라빈스 베스킨 설빙 공차 노티드 던킨 커피빈 더벤티 매머드 디저트 베이커리 제과 카페 커피 도넛 아이스크림',
  '식비': '배달의민족 우아한형제들 배민 쿠팡이츠 요기요 맥도날드 버거킹 롯데리아 맘스터치 서브웨이 kfc 본죽 한솥 김밥 분식 백반 식당 국밥 해장국 설렁탕 짬뽕 짜장 반점 마라 치킨 통닭 피자 삼겹 갈비 고기 곱창 족발 보쌈 초밥 스시 횟집 돈까스 칼국수 국수 냉면 떡볶이 포차 호프 주점 뷔페 레스토랑',
  '교통': '카카오t 카카오모빌리티 택시 티머니 캐시비 코레일 한국철도 srt ktx 고속버스 시외버스 버스 후불교통 지하철 교통공사 주유소 칼텍스 sk에너지 s-oil 에쓰오일 오일뱅크 주차 하이패스 도로공사 쏘카 그린카 따릉이',
  '생활·마트': '이마트 이마트24 트레이더스 홈플러스 롯데마트 코스트코 하나로마트 다이소 gs25 gs더프레시 씨유 cu 세븐일레븐 미니스톱 편의점 마켓컬리 컬리 오아시스 크린토피아 세탁 마트 슈퍼',
  '의료·건강': '약국 병원 의원 내과 치과 안과 피부과 정형외과 이비인후과 소아과 산부인과 한의원 올리브영 헬스 피트니스 필라테스 요가',
  '쇼핑': '무신사 쿠팡 29cm 지그재그 에이블리 백화점 신세계 아울렛 유니클로 자라 교보문고 예스24 알라딘 애플 오늘의집 하이마트 전자랜드 11번가 g마켓 지마켓 옥션 ssg 네이버쇼핑 스마트스토어 홈쇼핑',
};
// 긴 낱말부터 비교해서 "쿠팡이츠"가 "쿠팡"으로, "하이마트"가 "마트"로 분류되지 않게 합니다.
const RULES = Object.entries(WORDS).flatMap(([c, w]) => w.split(' ').map((k) => [k, c])).sort((a, b) => b[0].length - a[0].length);
const hit = (s, k) => /^[a-z]{2,3}$/.test(k) ? new RegExp(`(?<![a-z])${k}(?![a-z])`).test(s) : s.includes(k);

/** 1) 전에 같은 곳에 쓴 분류 → 2) 상호 → 3) (영수증) 전체 글 */
export function categorize(merchant, text, type, cats, isCancel) {
  const usable = cats.filter((c) => c.kind === type || c.kind === 'both'), names = usable.map((c) => c.name);
  const pick = (part) => names.find((n) => n === part) || names.find((n) => n.includes(part));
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
    const own = names.find((n) => n.length >= 2 && s.includes(n.toLowerCase()) && n !== '기타');
    if (own) return own;
    const pet = names.find((n) => /반려|강아지|고양이/.test(n));
    if (pet && /펫|동물병원|강아지|고양이|애견/.test(s)) return pet;
    const r = RULES.find(([k]) => hit(s, k));
    if (r) return pick(r[1]) || other;
  }
  return other;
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
  if ((t.match(/\[(?:Web|웹|국외|국제)발신\]/gi) || []).length > 1) return '문자가 두 건 이상 들어 있어요. 금액이 섞이지 않게 한 건씩 붙여넣어 주세요.';
  if (/인증\s*번호|(?:^|[^A-Za-z])OTP(?![A-Za-z])/i.test(t)) return '인증번호 문자예요. 결제 내역이 아니라서 기록하지 않았어요.';
  if (/\(\s*광고\s*\)|무료\s*수신\s*거부|무료거부/.test(t)) return '광고 문자예요. 결제 내역이 아니라서 기록하지 않았어요.';
  if (/거절|한도\s*초과|승인\s*불가|승인\s*실패|결제\s*실패|잔액\s*부족/.test(t)) return '결제되지 않은(거절된) 문자예요. 돈이 나가지 않아 기록하지 않았어요.';
  if (/결제\s*예정|출금\s*예정|청구\s*금액|이용\s*대금\s*명세|명세서/.test(t)) return '카드값 안내 문자예요. 이미 기록한 카드 지출과 겹치므로 기록하지 않았어요.';
  return '';
}

export function parseSms(raw, ref, cats, pms) {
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
  if (fx && amount === null) notes.push(`외화 결제(${fx[0].trim()})예요. 원화로 얼마인지 알 수 없어 비워 뒀어요. 청구된 원화 금액을 입력해 주세요.`);
  if (type === 'expense' && /출금|이체/.test(t) && new RegExp(`카드\\s*(?:대금|값)|${ISSUER}\\s*카드(?!\\s*(?:승인|체크))`).test(t)) notes.push('카드값이 빠져나간 문자 같아요. 카드 지출을 이미 기록했다면 저장하지 마세요. 두 번 계산돼요.');
  if (/이체\s*(?:승인|완료)?/.test(t) && !notes.length) notes.push('이체 문자예요. 내 계좌끼리 옮긴 돈이면 저장하지 마세요.');
  return {
    type, date: smsDate(t, ref), merchant: merchant || (type === 'income' ? '입금 내역' : '결제 문자 내역'), amount,
    category: categorize(merchant, type === 'income' ? t : '', type, cats, cancel), paymentMethod: payment(t, merchant, type, pms),
    suggestedTags: tags, note: notes.join(' '), memo: months && +months[1] > 1 ? `할부 ${+months[1]}개월 (전체 금액)` : '',
  };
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
/** 반환: {action:'save'} | {action:'remove', id} | {action:'stop'} */
export function beforeSave(entry, list, ask, today = new Date()) {
  if (entry.date > key(today) && !ask(`날짜가 아직 오지 않은 ${dayLabel(entry.date)}이에요.\n\n[확인] 이 날짜로 저장해요\n[취소] 돌아가서 날짜를 고쳐요`)) return { action: 'stop' };
  const orig = findCancelled(entry, list);
  if (orig && ask(`취소된 원래 지출을 찾았어요.\n\n${label(orig)}\n\n[확인] 이 지출을 지워서 합계를 맞춰요 (추천)\n[취소] 지우지 않고 환불 수입으로 따로 기록해요`)) return { action: 'remove', id: orig.id };
  if (findDuplicate(entry, list) && !ask(`같은 내역이 이미 있어요.\n\n${label(entry)}\n\n한 번 더 기록할까요?`)) return { action: 'stop' };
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
let warned = false;
export function saveFailed() {
  if (warned) return;
  warned = true;
  setTimeout(() => window.alert('방금 바꾼 내용을 이 기기에 저장하지 못했어요. 저장 공간이 부족할 수 있어요.\n\n앱을 닫기 전에 [백업]에서 백업 파일을 저장해 주세요.'), 0);
}
/** 내려받기가 끝나기 전에 파일이 사라지지 않게 천천히 정리합니다. */
export const releaseLater = (url) => setTimeout(() => URL.revokeObjectURL(url), 60000);

// ---------------------------------------------------------------- 입력 도우미
/** "12,500.00" → 12500. 전각 숫자도 읽고, 너무 큰 값은 막습니다. */
export function toAmount(v) {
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
  return a < 1e8 ? `${s}${Math.floor(a / 1e4).toLocaleString('ko-KR')}만` : `${s}${(Math.floor(a / 1e6) / 100).toLocaleString('ko-KR')}억`;
}

// ---------------------------------------------------------------- 분류 관리
/** 분류 목록이 바뀔 때 기록과 한도가 함께 따라가게 합니다. 이름 변경은 옮기고, 삭제된 분류는 한도만 지웁니다. */
export function followCategories(before, after, expenses, budgets) {
  const now = new Map(after.map((c) => [c.id, c.name])), kept = new Set(now.values()), moved = new Map(), gone = [];
  for (const c of before) {
    if (!now.has(c.id)) { if (!kept.has(c.name)) gone.push(c.name); } else if (now.get(c.id) !== c.name) moved.set(c.name, now.get(c.id));
  }
  if (!moved.size && !gone.length) return { expenses, budgets };
  const limits = {};
  for (const [k, v] of Object.entries(budgets.categoryLimits || {})) if (!gone.includes(k)) limits[moved.get(k) || k] = v;
  return {
    expenses: moved.size ? expenses.map((e) => (moved.has(e.category) ? { ...e, category: moved.get(e.category) } : e)) : expenses,
    budgets: { ...budgets, categoryLimits: limits },
  };
}
const used = (n) => (n ? `\n\n이미 저장한 기록 ${n}건은 지워지지 않고 그대로 남아요.` : '');
export const askDeleteCategory = (name, list, ask) => ask(`'${name}' 분류를 삭제할까요?${used(list.filter((e) => e.category === name).length)}`);
export const askDeletePayment = (name, list, ask) => ask(`'${name}' 결제 수단을 삭제할까요?${used(list.filter((e) => e.paymentMethod === name).length)}`);
/** 새 기록의 기본 결제 수단: 마지막에 저장한 지출에 쓴 것 */
export function lastPayment(methods) {
  const e = [...history].filter((v) => isReal(v) && v.type !== 'income').sort((a, b) => b.createdAt - a.createdAt)[0];
  return e && methods.some((m) => m.name === e.paymentMethod) ? e.paymentMethod : '';
}
/** 수입 화면의 빠른 버튼이 가리키는 분류. 이름을 바꿨거나 지웠어도 실제로 있는 분류를 고릅니다. */
export function incomeCategory(cats, name) {
  const id = { '용돈·급여': 'cat-allowance', 부수입: 'cat-side', '환불·페이백': 'cat-refund' }[name];
  const c = cats.find((v) => v.id === id) || cats.find((v) => v.name === name) || cats.find((v) => v.kind === 'income') || cats.find((v) => v.kind === 'both');
  return c ? c.name : name;
}
export const dayLabel = (k) => { const [y, m, d] = k.split('-').map(Number); return `${y}.${m}.${d} (${'일월화수목금토'[new Date(y, m - 1, d).getDay()]})`; };

// ---------------------------------------------------------------- 지출 분석
/** 그 날짜가 속한 달의 1일과 말일 (양력, 윤년 포함) */
const span = (d) => [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)];
const total = (l) => l.reduce((a, e) => a + e.amount, 0);
const group = (l, f) => {
  const m = new Map();
  for (const e of l) { const k = f(e) || '미지정', v = m.get(k) || { name: k, sum: 0, count: 0 }; v.sum += e.amount; v.count++; m.set(k, v); }
  return [...m.values()].sort((a, b) => b.sum - a.sum);
};
/** which 0=이번 달(오늘까지, 지난달 같은 일수와 비교), 1=지난달(한 달 전체끼리 비교) */
export function analyze(list, today, which) {
  let [a, b] = span(today);
  if (which) [a, b] = span(new Date(a.getFullYear(), a.getMonth(), 0));
  const [pa, pb] = span(new Date(a.getFullYear(), a.getMonth(), 0));
  const end = which ? b : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((end - a) / 864e5);
  let pe = which ? pb : new Date(pa.getFullYear(), pa.getMonth(), pa.getDate() + days);
  if (pe > pb) pe = pb;
  const cut = (x, y) => list.filter((e) => e.date >= key(x) && e.date <= key(y));
  const all = cut(a, end), out = all.filter((e) => e.type !== 'income'), prev = cut(pa, pe).filter((e) => e.type !== 'income');
  const was = new Map(group(prev, (e) => e.category).map((v) => [v.name, v.sum])), is = new Map(group(out, (e) => e.category).map((v) => [v.name, v.sum]));
  const changes = [...new Set([...was.keys(), ...is.keys()])].map((name) => ({ name, diff: (is.get(name) || 0) - (was.get(name) || 0) }))
    .filter((v) => v.diff).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, 3);
  const md = (d) => `${d.getMonth() + 1}.${d.getDate()}`;
  return {
    range: `${md(a)}~${md(end)}`, prevRange: `${md(pa)}~${md(pe)}`, spent: total(out), prevSpent: total(prev), hasPrev: prev.length > 0,
    income: total(all.filter((e) => e.type === 'income')), perDay: Math.round(total(out) / (days + 1)), changes,
    payments: group(out, (e) => e.paymentMethod), shops: group(out, (e) => e.merchant).slice(0, 5),
  };
}

// ---------------------------------------------------------------- 입력 방식 기억
const TAB = 'pocketbudget_last_tab_v1';
export function lastTab() { try { const t = localStorage.getItem(TAB); return ['photo', 'sms', 'manual'].includes(t) ? t : 'manual'; } catch { return 'manual'; } }
export function saveTab(t) { try { localStorage.setItem(TAB, t); } catch {} }

// ---------------------------------------------------------------- 화면 조각
export function ui(z, x) {
  const h = (type, props, ...c) => z.jsxs(type, { ...props, children: c });

  const Frequent = ({ typed, type, today, onPick }) => {
    const list = frequent(typed, type, today);
    if (!list.length) return null;
    return h('div', { id: 'frequent-entries', className: 'flex items-center gap-1.5 overflow-x-auto pb-0.5 mt-2' },
      ...list.map((e) => z.jsx('button', { type: 'button', onClick: () => onPick(e), className: 'px-2.5 py-1 rounded-xl theme-subtle border text-xs font-semibold hover:opacity-85 shrink-0', children: `${e.merchant} ${won(e.amount)}` }, e.id)));
  };

  const MonthlyToggle = ({ on, onChange }) => h('button', {
    id: 'toggle-monthly', type: 'button', role: 'switch', 'aria-checked': on, onClick: onChange,
    className: `w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border text-xs font-bold ${on ? 'theme-accent-soft' : 'theme-subtle theme-text-secondary'}`,
  }, z.jsx('span', { children: '🔁 매달 반복 (월세·구독·월급)' }, 'a'), z.jsx('span', { children: on ? '켜짐' : '꺼짐' }, 'b'));

  const MonthlyCard = ({ list, today, onAdd }) => {
    const [skips, setSkips] = x.useState(readSkips), due = dueMonthly(list, today, skips);
    if (!due.length) return null;
    const btn = 'py-2 px-3 rounded-xl text-xs font-bold ';
    return h('section', { id: 'monthly-card', className: 'rounded-3xl theme-card p-4 shadow-sm space-y-3' },
      z.jsx('p', { className: 'text-xs font-bold theme-text-primary', children: `🔁 매달 반복 ${due.length}건이 이번 달에 아직 없어요` }, 't'),
      z.jsx('div', { className: 'space-y-2', children: due.map((d) => h('div', { key: d.key, className: 'flex items-center justify-between gap-2 text-xs theme-text-secondary' },
        z.jsx('span', { className: 'truncate', children: `${+d.entry.date.slice(8)}일 · ${d.entry.merchant}` }, 'm'),
        z.jsx('span', { className: 'font-bold num-tabular shrink-0', children: `${d.entry.type === 'income' ? '+' : ''}${won(d.entry.amount)}` }, 'w'))) }, 'l'),
      h('div', { key: 'b', className: 'flex items-center gap-2' },
        z.jsx('button', { id: 'btn-monthly-add', type: 'button', className: `${btn}theme-accent-btn flex-1`, onClick: () => onAdd(due.map((d) => d.entry)), children: '이번 달에 기록하기' }, '1'),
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
      z.jsx('div', { style: grid, children: [...'일월화수목금토'].map((w) => z.jsx('span', { className: 'text-[10px] theme-text-muted text-center', children: w }, w)) }, 'w'),
      z.jsx('div', { style: grid, children: cells.map((k, i) => {
        if (!k) return z.jsx('span', {}, `e${i}`);
        const v = sum.get(k) || [0, 0], on = selected === k;
        return h('button', { key: k, id: `cal-${k}`, type: 'button', 'aria-pressed': on, 'aria-label': `${+k.slice(5, 7)}월 ${+k.slice(8)}일 지출 ${won(v[0])}${v[1] ? ` 수입 ${won(v[1])}` : ''}`, onClick: () => onSelect(on ? null : k), className: `rounded-xl text-center ${on ? 'theme-accent-btn' : k === todayKey ? 'theme-accent-soft' : ''}`, style: { minHeight: 46, padding: '3px 0', overflow: 'hidden' } },
          z.jsx('span', { className: 'block text-xs font-bold num-tabular', children: +k.slice(8) }, 'd'),
          z.jsx('span', { className: 'block num-tabular', style: { fontSize: 9, lineHeight: '12px' }, children: v[0] ? short(v[0]) : '\u00a0' }, 'x'),
          z.jsx('span', { className: `block num-tabular ${on ? '' : 'text-emerald-600'}`, style: { fontSize: 9, lineHeight: '12px' }, children: v[1] ? `+${short(v[1])}` : '\u00a0' }, 'i'));
      }) }, 'g'));
  };

  const Stats = ({ list, today }) => {
    const [which, setWhich] = x.useState(0), a = analyze(list, today, which), diff = a.spent - a.prevSpent;
    const row = (k, l, v, c = '') => h('div', { key: k, className: 'flex items-center justify-between gap-2 text-xs' },
      z.jsx('span', { className: 'truncate theme-text-secondary', children: l }, 'l'), z.jsx('span', { className: `font-bold num-tabular shrink-0 ${c || 'theme-text-primary'}`, children: v }, 'v'));
    const box = (k, t, c) => h('div', { key: k, className: 'pt-3 border-t border-[var(--card-border)] space-y-2' }, z.jsx('p', { className: 'text-xs font-bold theme-text-primary', children: t }, 't'), ...c);
    return h('section', { id: 'stats-card', className: 'rounded-3xl theme-card p-5 shadow-sm space-y-3' },
      z.jsx('div', { className: 'grid grid-cols-2 gap-1 p-1 theme-muted rounded-2xl', children: ['이번 달', '지난달'].map((t, i) => z.jsx('button', { id: `stats-${i}`, type: 'button', 'aria-pressed': which === i, onClick: () => setWhich(i), className: `py-2 rounded-xl text-xs font-bold ${which === i ? 'theme-card theme-text-primary shadow-sm' : 'theme-text-muted'}`, children: t }, i)) }, 'g'),
      h('div', { key: 's' },
        z.jsx('p', { className: 'text-[11px] theme-text-muted', children: `쓴 돈 · ${a.range}` }, 'r'),
        z.jsx('p', { id: 'stats-spent', className: 'text-lg font-extrabold theme-text-primary num-tabular', children: won(a.spent) }, 'v'),
        z.jsx('p', { id: 'stats-diff', className: `text-xs font-bold ${!a.hasPrev || !diff ? 'theme-text-muted' : diff > 0 ? 'text-rose-500' : 'text-emerald-600'}`, children: !a.hasPrev ? '비교할 이전 달 기록이 아직 없어요' : !diff ? `${a.prevRange}과 똑같이 썼어요` : `${a.prevRange}보다 ${won(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 썼어요` }, 'd')),
      h('div', { key: 'n', className: 'space-y-2' }, row('p', '하루 평균 지출', won(a.perDay)), row('i', '들어온 돈', won(a.income))),
      a.hasPrev && a.changes.length > 0 && box('c', '가장 많이 달라진 분류', a.changes.map((c) => row(c.name, c.name, `${c.diff > 0 ? '+' : '-'}${won(Math.abs(c.diff))}`, c.diff > 0 ? 'text-rose-500' : 'text-emerald-600'))),
      a.payments.length > 0 && box('m', '결제 수단별', a.payments.map((v) => row(v.name, `${v.name} · ${v.count}건`, won(v.sum)))),
      a.shops.length > 0 && box('t', '많이 쓴 곳', a.shops.map((v) => row(v.name, `${v.name} · ${v.count}건`, won(v.sum)))));
  };
  const More = ({ left, onMore }) => h('button', { id: 'btn-history-more', type: 'button', onClick: onMore, className: 'w-full py-3 rounded-2xl theme-muted text-xs font-bold hover:opacity-85' }, `이전 내역 더 보기 (${left}일 남음)`);
  return { More, Frequent, MonthlyToggle, MonthlyCard, Calendar, Stats };
}
