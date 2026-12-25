// 포켓버짓 화면. 모든 화면이 스크롤 없이 한 페이지에 들어가도록 만듭니다.
// 계산과 저장은 본체(index)와 pb-logic.js가 맡고, 여기서는 보여 주기만 합니다.
import * as PB from './pb-logic.js';

const won = (n) => (Math.round(n) < 0 ? '-₩' : '₩') + Math.abs(Math.round(n)).toLocaleString('ko-KR');
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WD = '일월화수목금토';
const weekday = (k) => { const [y, m, d] = k.split('-').map(Number); return WD[new Date(y, m - 1, d).getDay()]; };
/** 좁은 칸용: 12,300 → 1.2만. 정확한 금액은 목록과 요약 줄에 따로 나옵니다. */
const tiny = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return s + (a >= 1e8 ? `${+(a / 1e8).toFixed(1)}억` : a >= 1e4 ? `${+(a / 1e4).toFixed(a >= 1e5 ? 0 : 1)}만` : Math.round(a).toLocaleString('ko-KR')); };
const byNew = (a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0);
const sums = (l) => l.reduce((a, e) => { a[e.type === 'income' ? 1 : 0] += e.amount; return a; }, [0, 0]);
const cx = (...a) => a.filter(Boolean).join(' ');

/** 보고 있는 달. 0이면 오늘, 아니면 그 달의 하루 */
export const monthAt = (today, offset) => (offset ? new Date(today.getFullYear(), today.getMonth() + offset, Math.min(today.getDate(), 28)) : today);
/** 달력과 목록을 함께 놓을지, 각각 몇 줄로 할지 남은 높이로 정합니다. */
export function fitSlot(H, weeks) {
  const HEAD = 36, ROW = 38, CAL = 18, GAP = 6, both = H >= CAL + weeks * 28 + GAP + HEAD + ROW * 2;
  if (!both) return { both, cell: Math.max(17, Math.min(46, Math.floor((H - 36 - CAL - GAP) / weeks))), rows: Math.max(1, Math.floor((H - 36 - 18) / ROW)) };
  const cell = Math.max(28, Math.min(40, Math.floor((H - CAL - GAP - HEAD - ROW * 4) / weeks)));
  return { both, cell, rows: Math.max(1, Math.floor((H - CAL - weeks * cell - GAP - HEAD) / ROW)) };
}
/** 분류 칸: 8개까지는 모두, 넘으면 많이 쓴 순서로 7개씩 넘겨 봅니다. */
export function catCells(cats, breakdown) {
  const spent = new Map(breakdown.map((b) => [b.category, b])), base = cats.filter((c) => c.kind !== 'income');
  const all = [...base, ...breakdown.filter((b) => !base.some((c) => c.name === b.category)).map((b) => ({ name: b.category, emoji: b.emoji, color: b.color }))]
    .map((c) => ({ name: c.name, emoji: c.emoji, color: c.color, amount: spent.get(c.name)?.amount || 0, percent: spent.get(c.name)?.percent || 0 }));
  if (all.length <= 8) return [all];
  all.sort((a, b) => b.amount - a.amount);
  const pages = []; for (let i = 0; i < all.length; i += 7) pages.push(all.slice(i, i + 7));
  return pages;
}
/** 내역 찾기: 기간(all | 2026 | 2026-12), 분류, 태그, 검색어 */
export function search(list, { span = 'all', cat = '', tag = '', text = '' }) {
  const t = text.trim().toLowerCase(), g = t.replace(/^#+/, '');
  return list.filter((e) => (span === 'all' || e.date.startsWith(`${span}-`)) && (!cat || e.category === cat) && (!tag || (e.tags || []).includes(tag))
    && (!t || [e.merchant, e.category, e.paymentMethod, e.memo].some((v) => (v || '').toLowerCase().includes(t)) || (g && (e.tags || []).some((v) => v.toLowerCase().includes(g))))).sort(byNew);
}
export function yearOf(list, year) {
  const m = Array.from({ length: 12 }, () => [0, 0]);
  for (const e of list) if (e.date.startsWith(`${year}-`)) { const i = +e.date.slice(5, 7) - 1; if (m[i]) m[i][e.type === 'income' ? 1 : 0] += e.amount; }
  const out = m.reduce((a, v) => a + v[0], 0), used = m.filter((v) => v[0] > 0).length;
  return { months: m, out, income: m.reduce((a, v) => a + v[1], 0), avg: Math.round(out / Math.max(1, used)) };
}

export function views(x, d) {
  const h = x.createElement, { useState, useMemo, useEffect, useRef, useLayoutEffect } = x;
  const useHeight = () => {
    const [el, ref] = useState(null), [n, set] = useState(0);
    useLayoutEffect(() => {
      if (!el) return undefined;
      const f = () => set(el.clientHeight); f();
      const o = new ResizeObserver(f); o.observe(el);
      return () => o.disconnect();
    }, [el]);
    return [ref, n];
  };
  /** 목록 쪽 넘김. reset 값이 바뀌면 첫 쪽으로 돌아갑니다. */
  const usePages = (list, per, reset) => {
    const [s, set] = useState({ i: 0, reset }), count = Math.max(1, Math.ceil(list.length / per)), i = s.reset === reset ? Math.min(s.i, count - 1) : 0;
    return { i, count, part: list.slice(i * per, i * per + per), go: (n) => set({ i: Math.max(0, Math.min(count - 1, i + n)), reset }) };
  };
  const Pager = ({ p, id, what = '내역' }) => (p.count < 2 ? null : h('span', { className: 'pb-pager', id },
    h('button', { type: 'button', className: 'pb-sq', disabled: p.i === 0, onClick: () => p.go(-1), 'aria-label': `앞 ${what}` }, '‹'),
    h('span', { className: 'num-tabular' }, `${p.i + 1}/${p.count}`),
    h('button', { type: 'button', className: 'pb-sq', disabled: p.i === p.count - 1, onClick: () => p.go(1), 'aria-label': `다음 ${what}` }, '›')));
  const Bar = ({ pct, over, color }) => h('span', { className: 'pb-bar' }, h('i', { style: { width: `${Math.min(100, Math.max(0, pct))}%`, background: over ? '#f43f5e' : pct >= 80 && !color ? '#f59e0b' : color || 'var(--accent)' } }));
  const Seg = ({ items, value, onPick, label }) => h('div', { className: 'pb-seg', role: 'group', 'aria-label': label }, items.map(([id, text, dom]) => h('button', { key: id, id: dom, type: 'button', 'aria-pressed': value === id, className: value === id ? 'on' : '', onClick: () => onPick(id) }, text)));
  const Sheet = ({ title, id, closeId, onClose, extra, full, children }) => h('div', { className: 'fixed inset-0 pb-dim', role: 'dialog', 'aria-modal': true, 'aria-labelledby': id },
    h('div', { className: cx('pb-sheet theme-card', full && 'full') },
      h('div', { className: 'pb-sheet-head' }, h('h2', { id }, title), extra, h('button', { id: closeId, type: 'button', className: 'pb-sq', onClick: onClose, 'aria-label': '닫기' }, '✕')),
      h('div', { className: 'pb-sheet-body' }, children)));
  const emojiOf = (cats, name) => cats.find((c) => c.name === name)?.emoji || '📦';
  const Row = ({ e, cats, onEdit, far }) => h('button', { type: 'button', className: 'pb-row', onClick: () => onEdit(e), 'aria-label': `${e.merchant} 수정` },
    h('span', { className: 'pb-emoji' }, emojiOf(cats, e.category)),
    h('span', { className: 'pb-two' }, h('b', null, e.merchant), h('small', null, [`${far ? `${e.date.slice(0, 4)}.` : ''}${+e.date.slice(5, 7)}.${+e.date.slice(8)}(${weekday(e.date)})`, e.category, e.paymentMethod, ...(e.tags || []).map((t) => `#${t}`), e.memo].filter(Boolean).join(' · '))),
    h('strong', { className: cx('num-tabular', e.type === 'income' && 'pb-in') }, `${e.type === 'income' ? '+' : ''}${won(e.amount)}`));

  // ------------------------------------------------------------ 달력
  const Calendar = ({ items, at, todayKey, selected, onSelect, cell }) => {
    const m = new Map();
    for (const e of items) { const v = m.get(e.date) || [0, 0]; v[e.type === 'income' ? 1 : 0] += e.amount; m.set(e.date, v); }
    const y = at.getFullYear(), mo = at.getMonth(), lead = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
    return h('div', { id: 'history-calendar', className: 'pb-cal' },
      [...WD].map((w) => h('span', { key: w, className: 'pb-wd' }, w)),
      Array.from({ length: lead }, (_, i) => h('span', { key: `e${i}` })),
      Array.from({ length: n }, (_, i) => {
        const k = keyOf(new Date(y, mo, i + 1)), v = m.get(k) || [0, 0], on = selected === k;
        return h('button', { key: k, id: `cal-${k}`, type: 'button', 'aria-pressed': on, style: { height: cell }, className: cx('pb-day num-tabular', on ? 'on' : k === todayKey && 'today'), onClick: () => onSelect(on ? null : k), 'aria-label': `${mo + 1}월 ${i + 1}일 지출 ${won(v[0])}${v[1] ? ` 수입 ${won(v[1])}` : ''}` },
          h('b', null, i + 1), cell >= 25 ? v[0] > 0 && h('i', null, tiny(v[0])) : v[0] > 0 && h('em', { className: 'pb-dot out' }), v[1] > 0 && cell >= (v[0] ? 38 : 25) ? h('i', { className: 'pb-in' }, `+${tiny(v[1])}`) : v[1] > 0 && h('em', { className: 'pb-dot' }));
      }));
  };

  // ------------------------------------------------------------ 매달 반복 알림 / 조언 한 줄
  const Notice = ({ list, today, onAdd, tip, persona, onTip }) => {
    const [skips, setSkips] = useState(PB.readSkips), due = useMemo(() => PB.dueMonthly(list, today, skips), [list, today, skips]);
    if (!due.length) return h('button', { id: 'btn-go-detailed-consulting', type: 'button', className: 'pb-tip', onClick: onTip }, h('span', null, persona.emoji), h('span', { id: 'ai-briefing-text', className: 'pb-tip-text' }, tip), h('b', null, '조언 ›'));
    const lines = due.map((v) => `${+v.entry.date.slice(5, 7)}/${+v.entry.date.slice(8)} ${v.entry.merchant} ${v.entry.type === 'income' ? '+' : ''}${won(v.entry.amount)}`);
    return h('div', { id: 'monthly-card', className: 'pb-tip' }, h('span', null, '🔁'),
      h('span', { className: 'pb-tip-text' }, `이번 달에 아직 없는 매달 반복 ${due.length}건: ${lines[0]}${due.length > 1 ? ` 외 ${due.length - 1}건` : ''}`),
      h('button', { id: 'btn-monthly-add', type: 'button', className: 'pb-btn main', onClick: () => window.confirm(`이번 달 기록으로 추가할까요?\n\n${lines.join('\n')}`) && onAdd(due.map((v) => v.entry)) }, '기록'),
      h('button', { id: 'btn-monthly-skip', type: 'button', className: 'pb-btn', onClick: () => setSkips(PB.skipMonth(due.map((v) => v.key), today)) }, '건너뛰기'));
  };

  // ------------------------------------------------------------ 첫 화면
  const Main = (p) => {
    const { expenses: E, budgets: B, categories: C, today, offset, period } = p, at = monthAt(today, offset), todayKey = keyOf(today);
    const [sheet, setSheet] = useState(null), [cat, setCat] = useState(null), [day, setDay] = useState(null), [tab, setTab] = useState('cal'), [cp, setCp] = useState(0);
    const S = useMemo(() => ({ month: d.sum(E, B, 'month', at, C), week: d.sum(E, B, 'week', today, C), day: d.sum(E, B, 'day', today, C) }), [E, B, C, todayKey, offset]);
    const tip = useMemo(() => d.tip(E, B, today, p.settings.persona, p.settings.customPersonaPrompt, C), [E, B, C, todayKey, p.settings]);
    const u = S[period], none = d.noBudget(B), persona = d.personas.find((v) => v.id === p.settings.persona) || d.personas[0];
    const goMonth = (n) => { p.setOffset(n); p.setPeriod('month'); setDay(null); };
    const pick = (k) => { if (k !== 'month' && offset) p.setOffset(0); p.setPeriod(k); setDay(null); };
    const last = keyOf(new Date(at.getFullYear(), at.getMonth() + 1, 0)), canNext = offset < 0 || E.some((e) => e.date > last);
    const pages = catCells(C, u.categoryBreakdown), cells = pages[Math.min(cp, pages.length - 1)];
    const dayOn = day && day.slice(0, 7) === keyOf(at).slice(0, 7) ? day : null;
    const shown = useMemo(() => (dayOn ? S.month.items.filter((e) => e.date === dayOn) : u.items).filter((e) => !cat || e.category === cat).sort(byNew), [S, period, dayOn, cat]);
    const weeks = Math.ceil((new Date(at.getFullYear(), at.getMonth(), 1).getDay() + +last.slice(8)) / 7);
    const [slot, H] = useHeight(), fit = fitSlot(H, weeks), list = usePages(shown, fit.rows, `${period}|${offset}|${dayOn}|${cat}`), [out, inc] = sums(shown);
    const names = { month: offset ? `${at.getMonth() + 1}월` : '이번 달', week: '이번 주', day: '오늘' };
    const title = [dayOn ? `${+dayOn.slice(5, 7)}월 ${+dayOn.slice(8)}일(${weekday(dayOn)})` : names[period], cat].filter(Boolean).join(' · ');
    const card = (k) => {
      const v = S[k];
      return h('button', { key: k, id: `tab-period-${k}`, type: 'button', 'aria-pressed': period === k, className: cx('pb-card', period === k && 'on', v.isOverBudget && 'over'), onClick: () => pick(k) },
        h('small', null, `${names[k]} ${none ? '쓴 돈' : v.isOverBudget ? '초과' : '남은 돈'}`),
        h('b', { id: `mini-remaining-${k}`, className: 'num-tabular' }, PB.brief(none ? v.spent : v.remaining)),
        h(Bar, { pct: v.usagePercent, over: v.isOverBudget }),
        h('small', { className: 'num-tabular' }, none ? '예산 없음' : `${tiny(v.spent)} / ${tiny(v.targetBudget)}`));
    };
    const advice = none ? null : offset ? (u.isOverBudget ? `예산보다 ${won(u.overAmount)} 더 썼어요` : `${won(u.remaining)} 남겼어요`) + ` · 기록 ${u.items.length}건`
      : u.isOverBudget ? `예산보다 ${won(u.overAmount)} 더 썼어요` : period === 'day' ? '오늘 예산 안에서 쓰고 있어요' : `${names[period]} 남은 ${u.remainingDays}일, 하루 ${won(u.recommendedDaily)}씩 쓰면 돼요`;
    const nav = (id, icon, text, on, badge) => h('button', { key: id, id, type: 'button', onClick: on }, h('span', null, icon, badge ? h('em', null, badge) : null), text);
    const seg = h(Seg, { label: '달력과 내역 전환', value: tab, onPick: setTab, items: [['cal', '달력', 'view-cal'], ['list', '내역', 'view-list']] });
    const total = h('span', { id: 'list-total', className: 'pb-total num-tabular' }, h('b', null, `${title} ${shown.length}건`), h('small', null, `지출 ${won(out)}${inc ? ` · 수입 +${won(inc)}` : ''}`));
    const clear = (cat || dayOn) && h('button', { id: 'btn-clear-filter', type: 'button', className: 'pb-btn', onClick: () => { setCat(null); setDay(null); } }, '✕ 전체');
    const find = h('button', { id: 'nav-history', type: 'button', className: 'pb-btn', onClick: () => setSheet('find') }, '🔍 찾기');
    const rows = h('div', { className: 'pb-rows', id: 'main-list' }, shown.length ? list.part.map((e) => h(Row, { key: e.id, e, cats: C, onEdit: p.onEdit })) : h('p', { className: 'pb-empty' }, E.length ? '여기에 해당하는 기록이 없어요' : '아래 ＋ 버튼으로 첫 기록을 남겨 보세요'));
    const calendar = h(Calendar, { items: S.month.items, at, todayKey, selected: dayOn, cell: fit.cell, onSelect: (k) => { setDay(k); if (k && !fit.both) setTab('list'); } });
    return h(x.Fragment, null,
      h('main', { className: 'pb-page' },
        h('header', { className: 'pb-head' }, h('h1', { className: 'pb-sr' }, '포켓버짓'),
          h('button', { id: 'btn-home-prev-month', type: 'button', className: 'pb-sq', onClick: () => goMonth(offset - 1), 'aria-label': '이전 달 보기' }, '‹'),
          h('span', { id: 'active-period-range', className: 'num-tabular' }, h('b', null, `${at.getFullYear()}년 ${at.getMonth() + 1}월`), !offset && h('small', null, ` · 남은 ${S.month.remainingDays}일`)),
          h('button', { id: 'btn-home-next-month', type: 'button', className: 'pb-sq', disabled: !canNext, onClick: () => goMonth(offset + 1), 'aria-label': '다음 달 보기' }, '›'),
          offset !== 0 && h('button', { id: 'btn-home-reset-current-month', type: 'button', className: 'pb-btn', onClick: () => goMonth(0) }, '이번 달로'),
          h('i', { className: 'pb-grow' }),
          !p.installed && h('button', { id: 'btn-open-install-guide', type: 'button', className: 'pb-btn soft', onClick: p.onInstall }, '앱 설치')),
        h('div', { className: 'pb-cards' }, card('month'), card('week'), card('day')),
        h('div', { id: 'dynamic-recommendation-box', className: 'pb-info' },
          h('p', { className: 'num-tabular' }, '쓴 돈 ', h('b', { id: 'main-spent-amount' }, won(u.spent)), !none && ' / 예산 ', !none && h('b', { id: 'main-target-budget' }, won(u.targetBudget)), !none && u.targetBudget !== u.baseTargetBudget && h('small', null, B.rolloverEnabled && u.rolloverAmount ? ' (이월·환불 반영)' : ' (환불·수입 반영)'),
            !none && h('b', { id: 'main-usage-percent', className: cx('pb-right', u.isOverBudget && 'pb-over') }, `${u.usagePercent.toFixed(1)}%`)),
          none ? h('p', null, '예산을 정하면 하루 권장액을 알려드려요', h('button', { id: 'btn-first-budget', type: 'button', className: 'pb-btn main pb-right', onClick: p.onBudget }, '예산 정하기'))
            : h('p', { id: 'recommended-daily-value', className: cx('num-tabular', u.isOverBudget && 'pb-over') }, advice)),
        h(Notice, { list: E, today, onAdd: p.onAddMonthly, tip, persona, onTip: () => setSheet('advice') }),
        h('div', { className: 'pb-cats', id: 'category-grid' }, cells.map((c) => {
          const limit = period === 'month' ? B.categoryLimits?.[c.name] || 0 : 0, over = limit > 0 && c.amount > limit;
          return h('button', { key: c.name, type: 'button', 'aria-pressed': cat === c.name, className: cx('pb-cat', cat === c.name && 'on'), onClick: () => setCat(cat === c.name ? null : c.name), 'aria-label': `${c.name} ${won(c.amount)}${limit ? ` 한도 ${won(limit)}` : ''}` },
            h('small', null, `${c.emoji} ${c.name}`), h('b', { className: cx('num-tabular', over && 'pb-over') }, limit ? `${tiny(c.amount)}/${tiny(limit)}` : PB.brief(c.amount)),
            h(Bar, { pct: limit ? (c.amount / limit) * 100 : c.percent, over, color: limit && c.amount / limit >= 0.8 ? '#f59e0b' : c.color }));
        }), pages.length > 1 && h('button', { id: 'btn-more-cats', type: 'button', className: 'pb-cat', onClick: () => setCp((Math.min(cp, pages.length - 1) + 1) % pages.length) }, h('small', null, '다른 분류'), h('b', null, `${Math.min(cp, pages.length - 1) + 1}/${pages.length} ›`))),
        h('section', { ref: slot, className: 'pb-slot' }, fit.both
          ? [h(x.Fragment, { key: 'c' }, calendar), h('div', { key: 'h', className: 'pb-list-head' }, total, clear, h(Pager, { p: list, id: 'main-pager' }), find), h(x.Fragment, { key: 'r' }, rows)]
          : [h('div', { key: 'h', className: 'pb-list-head' }, seg, h('i', { className: 'pb-grow' }), tab === 'list' && clear, tab === 'list' && h(Pager, { p: list, id: 'main-pager' }), find), tab === 'cal' ? h(x.Fragment, { key: 'c' }, calendar) : h(x.Fragment, { key: 'r' }, h('div', { className: 'pb-total-line' }, total), rows)]),
        h('nav', { 'aria-label': '기능', className: 'pb-nav' },
          nav('nav-consulting', '📊', '분석', () => setSheet('stats')), nav('btn-open-budget-modal', '🎯', '예산', p.onBudget),
          h('button', { id: 'nav-add-expense', key: 'add', type: 'button', className: 'pb-add', onClick: p.onAdd }, h('span', null, '＋'), '기록 추가'),
          nav('btn-quick-cloud', '☁️', '백업', p.onBackup, p.changes >= 8 && (p.changes > 99 ? '99+' : p.changes)), nav('btn-open-settings', '⚙️', '설정', p.onSettingsOpen))),
      sheet === 'find' && h(Find, { ...p, onClose: () => setSheet(null) }),
      (sheet === 'stats' || sheet === 'advice') && h(Insight, { ...p, tab: sheet, setTab: setSheet, goMonth, canNext, tip, none, onClose: () => setSheet(null) }));
  };

  // ------------------------------------------------------------ 내역 찾기
  const Find = ({ expenses: E, categories: C, onEdit, onClose }) => {
    const [span, setSpan] = useState('all'), [cat, setCat] = useState(''), [tag, setTag] = useState(''), [text, setText] = useState('');
    const o = useMemo(() => {
      const months = new Set(), tags = new Map(), cats = new Set(C.map((c) => c.name));
      for (const e of E) { months.add(e.date.slice(0, 7)); cats.add(e.category); for (const t of e.tags || []) tags.set(t, (tags.get(t) || 0) + 1); }
      const m = [...months].sort().reverse();
      return { months: m, years: [...new Set(m.map((v) => v.slice(0, 4)))], cats: [...cats], tags: [...tags].sort((a, b) => b[1] - a[1]) };
    }, [E, C]);
    const list = useMemo(() => search(E, { span, cat, tag, text }), [E, span, cat, tag, text]), [out, inc] = sums(list);
    const [ref, H] = useHeight(), pages = usePages(list, Math.max(1, Math.floor(H / 38)), `${span}|${cat}|${tag}|${text}`);
    const pick = (id, label, value, set, opts) => h('select', { id, 'aria-label': label, className: 'pb-in-box', value, onChange: (e) => set(e.target.value) }, opts.map(([v, t]) => h('option', { key: v, value: v }, t)));
    return h(Sheet, { title: '내역 찾기', id: 'find-title', closeId: 'btn-close-find', onClose, full: true },
      h('input', { id: 'input-history-search', type: 'search', className: 'pb-in-box', placeholder: '상호, 결제수단, 메모, #태그 검색', value: text, onChange: (e) => setText(e.target.value) }),
      h('div', { className: 'pb-cols3' },
        pick('find-span', '기간', span, setSpan, [['all', '전체 기간'], ...o.years.map((y) => [y, `${y}년 전체`]), ...o.months.map((m) => [m, `${m.slice(0, 4)}년 ${+m.slice(5)}월`])]),
        pick('find-cat', '분류', cat, setCat, [['', '모든 분류'], ...o.cats.map((c) => [c, c])]),
        pick('find-tag', '태그', tag, setTag, [['', '모든 태그'], ...o.tags.map(([t, n]) => [t, `#${t} (${n})`])])),
      h('div', { className: 'pb-list-head' }, h('span', { id: 'find-total', className: 'pb-total num-tabular' }, h('b', null, `조회 ${list.length}건`), h('small', null, `지출 ${won(out)}${inc ? ` · 수입 +${won(inc)}` : ''}`)), h(Pager, { p: pages, id: 'find-pager' })),
      h('div', { ref, className: 'pb-rows grow' }, list.length ? pages.part.map((e) => h(Row, { key: e.id, e, cats: C, onEdit, far: true })) : h('p', { className: 'pb-empty' }, '조건에 맞는 기록이 없어요')));
  };

  // ------------------------------------------------------------ 분석 · 조언
  const Insight = (p) => h(Sheet, { title: '분석', id: 'insight-title', closeId: 'btn-close-insight', onClose: p.onClose, full: true, extra: h(Seg, { label: '분석과 조언 전환', value: p.tab, onPick: p.setTab, items: [['stats', '지출 분석', 'insight-stats'], ['advice', '맞춤 조언', 'insight-advice']] }) }, p.tab === 'stats' ? h(Stats, p) : h(Advice, p));
  const Stats = ({ expenses: E, today, offset, goMonth, canNext, onClose }) => {
    const at = monthAt(today, offset), [year, setYear] = useState(at.getFullYear()), a = useMemo(() => PB.analyze(E, today, -offset), [E, today, offset]), Y = useMemo(() => yearOf(E, year), [E, year]);
    const diff = a.spent - a.prevSpent, top = Math.max(1, ...Y.months.map((v) => v[0]));
    const kpi = (t, v, id, c) => h('div', { className: 'pb-kpi' }, h('small', null, t), h('b', { id, className: cx('num-tabular', c) }, v));
    const box = (t, l, f, empty) => h('div', { className: 'pb-box' }, h('h3', null, t), l.length ? l.map(f) : h('p', { className: 'pb-none' }, empty));
    const line = (v) => h('p', { key: v.name }, h('span', null, `${v.name} ${v.count}건`), h('b', { className: 'num-tabular' }, PB.brief(v.sum)));
    const more = (l, n) => (l.length > n ? [...l.slice(0, n - 1), l.slice(n - 1).reduce((s, v) => ({ name: '그 외', sum: s.sum + v.sum, count: s.count + v.count }), { sum: 0, count: 0 })] : l);
    return h(x.Fragment, null,
      h('div', { className: 'pb-head' }, h('button', { type: 'button', id: 'stats-prev', className: 'pb-sq', onClick: () => goMonth(offset - 1), 'aria-label': '이전 달 분석' }, '‹'), h('b', null, `${at.getFullYear()}년 ${at.getMonth() + 1}월`), h('button', { type: 'button', id: 'stats-next', className: 'pb-sq', disabled: !canNext, onClick: () => goMonth(offset + 1), 'aria-label': '다음 달 분석' }, '›'), h('small', { className: 'num-tabular' }, a.range)),
      h('div', { className: 'pb-cols2' }, kpi('쓴 돈', won(a.spent), 'stats-spent'), kpi('들어온 돈', won(a.income), 'stats-income'), kpi('하루 평균 지출', won(a.perDay), 'stats-day'),
        kpi(a.hasPrev ? `지난달 ${a.prevRange}보다` : '지난달과 비교', !a.hasPrev ? '기록 없음' : !diff ? '똑같아요' : `${won(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 씀`, 'stats-diff', a.hasPrev && (diff > 0 ? 'pb-over' : diff < 0 && 'pb-in'))),
      h('div', { className: 'pb-cols2' }, box('결제 수단별', more(a.payments, 4), line, '기록 없음'), box('많이 쓴 곳', a.shops.slice(0, 4), line, '기록 없음')),
      box('지난달보다 많이 달라진 분류', a.hasPrev ? a.changes : [], (c) => h('p', { key: c.name }, h('span', null, c.name), h('b', { className: cx('num-tabular', c.diff > 0 ? 'pb-over' : 'pb-in') }, `${c.diff > 0 ? '+' : '-'}${won(Math.abs(c.diff))}`)), a.hasPrev ? '달라진 분류가 없어요' : '비교할 지난달 기록이 아직 없어요'),
      h('div', { className: 'pb-box pb-year', id: 'annual-report-card' },
        h('div', { className: 'pb-head' }, h('button', { type: 'button', id: 'btn-year-prev', className: 'pb-sq', onClick: () => setYear(year - 1), 'aria-label': '이전 해' }, '‹'), h('b', null, `${year}년`), h('button', { type: 'button', id: 'btn-year-next', className: 'pb-sq', disabled: year >= today.getFullYear() && !E.some((e) => +e.date.slice(0, 4) > year), onClick: () => setYear(year + 1), 'aria-label': '다음 해' }, '›'),
          h('small', { className: 'pb-right num-tabular' }, `월평균 ${PB.brief(Y.avg)}`)),
        h('p', { id: 'year-total', className: 'pb-say num-tabular' }, `지출 ${won(Y.out)} · 수입 ${won(Y.income)}`),
        h('div', { className: 'pb-bars' }, Y.months.map((v, i) => {
          const off = (year - today.getFullYear()) * 12 + i - today.getMonth(), on = off === offset;
          return h('button', { key: i, type: 'button', id: `year-month-${i + 1}`, className: on ? 'on' : '', disabled: off > 0 && !v[0] && !v[1], onClick: () => { goMonth(off); onClose(); }, 'aria-label': `${year}년 ${i + 1}월 지출 ${won(v[0])} 수입 ${won(v[1])} 보기` }, h('small', { className: 'num-tabular' }, v[0] ? tiny(v[0]) : ''), h('span', null, h('i', { style: { height: `${(v[0] / top) * 100}%` } })), h('small', null, i + 1));
        }))));
  };
  const Advice = ({ expenses: E, budgets: B, categories: C, settings: T, onSettings, today, report: r, setReport, tip, none }) => {
    const [busy, setBusy] = useState(false), [err, setErr] = useState(''), turn = useRef(0), local = T.demoMode || !(T.apiKey || '').trim(), ready = !none && E.length > 0;
    const make = async () => {
      const my = ++turn.current; setErr(''); setBusy(true);
      try { const v = await d.report(E, B, T, today, C); if (my === turn.current) setReport(v); } catch (e) { if (my === turn.current) setErr(e instanceof Error ? `조언을 만들지 못했어요: ${e.message}` : '조언을 만들지 못했어요.'); } finally { if (my === turn.current) setBusy(false); }
    };
    // 기기 안에서 계산할 때는 늘 지금 기록으로 새로 만들고, 외부 AI를 쓸 때는 버튼을 눌렀을 때만 다시 보냅니다.
    useEffect(() => { setBusy(false); if (ready && (local || !r)) make(); return () => { turn.current++; }; }, [ready, local, T.persona, local && T.customPersonaPrompt, E, B]);
    const part = (t, s, extra) => h('div', { className: 'pb-box', key: t }, h('h3', null, t, extra && h('em', null, extra)), h('p', { className: 'pb-say' }, s));
    return h(x.Fragment, null,
      h('div', { className: 'pb-cols2 tight' }, d.personas.map((v) => h('button', { key: v.id, id: `consulting-persona-${v.id}`, type: 'button', 'aria-pressed': T.persona === v.id, className: cx('pb-chip', T.persona === v.id && 'on'), onClick: () => onSettings({ ...T, persona: v.id }) }, `${v.emoji} ${v.name}`))),
      T.persona === 'custom' && h('input', { id: 'consulting-custom-prompt-input', type: 'text', className: 'pb-in-box', placeholder: '원하는 말투 (예: 고양이처럼 ~냥)', value: T.customPersonaPrompt, onChange: (e) => onSettings({ ...T, customPersonaPrompt: e.target.value }) }),
      !ready ? h('p', { className: 'pb-empty' }, h('span', null, tip), h('br'), '예산과 지출을 입력하면 자세한 조언을 볼 수 있어요')
        : r ? h('div', { id: 'consulting-report-container', className: 'pb-report', style: { opacity: busy ? 0.5 : 1 } },
          h('div', { className: 'pb-lead' }, h('p', { className: 'pb-say' }, r.headline), h('p', null, r.isDemo ? '이번 주와 이번 달 예산을 모두 지키려면 하루 ' : '하루 권장 상한 ', h('b', { className: 'num-tabular' }, won(r.recommendedDailyLimit)))),
          r.savingPoints.map((s, i) => part(`${i + 1}. ${s.title}`, s.detail, s.potentialSaving)), part('이번 주 계획', r.weeklyPlan), part('이번 달 계획', r.monthlyPlan)) : h('p', { className: 'pb-empty' }, busy ? '조언을 만들고 있어요…' : ''),
      err && h('p', { className: 'pb-msg bad' }, err),
      ready && !local && h('button', { id: 'btn-generate-consulting', type: 'button', className: 'pb-save', disabled: busy, onClick: make }, busy ? '작성 중…' : '지금 기록으로 다시 받기'));
  };

  // ------------------------------------------------------------ 예산
  const Budget = (s) => {
    const caps = usePages(s.cats, 8, 'caps');
    return h(Sheet, { title: '예산 설정', id: 'budget-modal-title', closeId: 'btn-close-budget-modal', onClose: s.close, extra: h('small', { id: 'budget-month-range', className: 'num-tabular' }, `${s.range.startKey} ~ ${s.range.endKey}`) },
      h('form', { onSubmit: s.submit, className: 'pb-form' },
        h(Seg, { label: '예산 방식', value: s.mode, onPick: s.setMode, items: [['auto', '하나만 넣으면 자동 계산', 'budget-mode-auto'], ['custom', '각각 직접 입력', 'budget-mode-custom']] }),
        h('div', { className: 'pb-cols3' }, [['month', 'monthly', '한 달', s.month], ['week', 'weekly', '일주일(월~일)', s.week], ['day', 'daily', '하루', s.day]].map(([k, id, t, v]) => h('label', { key: k, className: 'pb-field' }, h('small', null, t), h('input', { id: `input-budget-${id}`, type: 'text', inputMode: 'numeric', className: 'pb-in-box num-tabular', value: PB.toAmount(v).toLocaleString('ko-KR'), onChange: (e) => s.setValue(k, e.target.value) })))),
        h('div', { className: 'pb-chips' }, [6e5, 1e6, 15e5, 2e6].map((v) => h('button', { key: v, type: 'button', className: 'pb-chip', onClick: () => s.setMonth(v) }, `월 ${v / 1e4}만`))),
        h('button', { id: 'toggle-budget-rollover', type: 'button', role: 'switch', 'aria-checked': s.roll, className: cx('pb-chip wide', s.roll && 'on'), onClick: s.toggleRoll }, `🔄 아낀 예산을 오늘·이번 주로 이월`, h('b', null, s.roll ? '켜짐' : '꺼짐')),
        h('div', { className: 'pb-field' }, h('small', null, '수입·환불이 들어오면 예산에'), h(Seg, { label: '수입 반영 방식', value: s.policy, onPick: s.setPolicy, items: [['refund_only', '환불만 더하기', 'income-policy-refund'], ['add_to_budget', '월급도 더하기', 'income-policy-add'], ['separate', '더하지 않기', 'income-policy-separate']] })),
        h('div', { className: 'pb-list-head' }, h('small', { className: 'pb-grow' }, '분류별 월 한도 (비워두면 한도 없음)'), h(Pager, { p: caps, what: '분류' })),
        h('div', { className: 'pb-cols2 tight' }, caps.part.map((c) => h('label', { key: c.id, className: 'pb-cap' }, h('span', null, `${c.emoji} ${c.name}`), h('input', { type: 'text', inputMode: 'numeric', 'aria-label': `${c.name} 월 한도`, placeholder: '없음', className: 'pb-in-box num-tabular', value: s.limits[c.name] > 0 ? s.limits[c.name].toLocaleString('ko-KR') : '', onChange: (e) => s.setLimit(c.name, e.target.value) })))),
        h('button', { id: 'btn-save-budget', type: 'submit', className: 'pb-save' }, '예산 저장하기')));
  };

  // ------------------------------------------------------------ 기록 추가 · 수정
  const Add = (s) => {
    const inc = s.type === 'income', cats = usePages(s.cats, 10, s.type), pms = usePages(s.payments, 8, 'pm'), monthly = s.tags.includes(PB.MONTHLY_TAG);
    const at = s.cats.findIndex((c) => c.name === s.cat), far = at >= 0 && Math.floor(at / 10) !== cats.i;
    useEffect(() => { if (far) cats.go(Math.floor(at / 10) - cats.i); }, [s.cat, s.type]);
    const pm = s.payments.findIndex((c) => c.name === s.payment);
    useEffect(() => { if (pm >= 0 && Math.floor(pm / 8) !== pms.i) pms.go(Math.floor(pm / 8) - pms.i); }, [s.payment]);
    const method = (id, icon, text) => [id, `${icon} ${text}`, `add-tab-${id}`];
    const presets = [['용돈', '이번 달 용돈', '용돈·급여'], ['부수입·당근', '중고거래·부수입', '부수입'], ['결제 환불', '쇼핑몰 취소 환불', '환불·페이백']];
    const mine = s.tags.filter((t) => t !== PB.MONTHLY_TAG);
    return h(Sheet, { title: s.editing ? '기록 수정' : '기록하기', id: 'add-expense-modal-title', closeId: 'btn-close-add-modal', onClose: s.close, extra: h(Seg, { label: '지출 수입 선택', value: s.type, onPick: s.setType, items: [['expense', '지출', 'tx-type-expense'], ['income', '수입·환불', 'tx-type-income']] }) },
      !s.editing && h(Seg, { label: '입력 방법', value: s.method, onPick: s.setMethod, items: [method('manual', '✏️', '직접 입력'), method('sms', '💬', '문자 붙여넣기'), !inc && method('photo', '📷', '영수증 사진')].filter(Boolean) }),
      s.error && h('p', { className: 'pb-msg bad', role: 'alert' }, s.error),
      !s.ready && s.busy && h('div', { className: 'pb-empty' }, s.preview && h('img', { src: s.preview, alt: '올린 사진', className: 'pb-shot' }), h('b', null, s.method === 'photo' ? `영수증 글자를 읽고 있어요 ${s.progress > 0 ? `${s.progress}%` : ''}` : '결제 문자를 분석하고 있어요'), s.method === 'photo' && h(Bar, { pct: s.progress, color: 'var(--accent)' }), h('small', null, s.local ? '사진과 문자는 이 기기 밖으로 나가지 않아요' : '설정하신 Gemini로 분석하고 있어요')),
      !s.ready && !s.busy && s.method === 'photo' && !inc && h(x.Fragment, null, h('p', { className: 'pb-empty' }, '영수증이나 결제 화면을 올리면 금액·상호·날짜를 채워 드려요. 저장 전에 꼭 확인해 주세요.'),
        h('div', { className: 'pb-cols2' }, h('label', { htmlFor: 'input-camera-capture', className: 'pb-save' }, '카메라 촬영'), h('label', { htmlFor: 'input-gallery-upload', className: 'pb-save alt' }, '사진첩에서 선택')),
        h('input', { id: 'input-camera-capture', type: 'file', accept: 'image/*', capture: 'environment', className: 'pb-hide', onChange: s.onFile }), h('input', { id: 'input-gallery-upload', type: 'file', accept: 'image/*', className: 'pb-hide', onChange: s.onFile })),
      !s.ready && !s.busy && s.method === 'sms' && h(x.Fragment, null, h('textarea', { id: 'input-sms-text', rows: 6, className: 'pb-in-box', placeholder: '카드·은행·페이 결제 문자를 복사해서 붙여넣으세요.\n예) 체크카드 승인 15,800원 일시불 12/22 스타벅스', value: s.sms, onChange: (e) => s.setSms(e.target.value) }),
        h('div', { className: 'pb-cols2' }, h('button', { id: 'btn-paste-clipboard-sms', type: 'button', className: 'pb-save alt', onClick: s.paste }, '복사한 문자 붙여넣기'), h('button', { id: 'btn-parse-sms', type: 'button', className: 'pb-save', onClick: () => s.parse() }, '자동 분류하기'))),
      s.ready && h('form', { onSubmit: s.submit, className: 'pb-form' },
        s.notice && h('p', { id: 'sms-or-ai-notice', className: cx('pb-msg', s.unsure && 'warn') }, s.notice, s.method !== 'manual' && !s.editing && h('button', { id: 'btn-reanalyze-input', type: 'button', className: 'pb-btn', onClick: s.again }, '다시')),
        inc && s.method === 'manual' && !s.editing && h('div', { className: 'pb-chips' }, presets.map(([t, m, c]) => h('button', { key: t, type: 'button', className: 'pb-chip', onClick: () => s.preset(m, c) }, t))),
        h('div', { className: 'pb-cols2' }, h('label', { className: 'pb-field' }, h('small', null, '날짜'), h('input', { id: 'input-expense-date', type: 'date', required: true, className: 'pb-in-box num-tabular', value: s.date, onChange: (e) => s.setDate(e.target.value) })),
          h('label', { className: 'pb-field' }, h('small', { className: s.unsure ? 'pb-over' : '' }, s.unsure ? '금액 (꼭 확인)' : '금액 (원)'), h('input', { ref: s.amountRef, id: 'input-expense-amount', type: 'text', inputMode: 'numeric', required: true, placeholder: '0', className: cx('pb-in-box num-tabular big', inc && 'pb-in'), value: s.amount ? PB.toAmount(s.amount).toLocaleString('ko-KR') : '', onChange: (e) => s.setAmount(e.target.value) }))),
        h('div', { className: 'pb-chips' }, [1e3, 5e3, 1e4, 5e4].map((v) => h('button', { key: v, type: 'button', className: 'pb-chip', onClick: () => s.plus(v) }, `+${v >= 1e4 ? `${v / 1e4}만` : `${v / 1e3}천`}`)), h('button', { type: 'button', className: 'pb-chip', onClick: () => s.setAmount('') }, '지우기')),
        h('label', { className: 'pb-field' }, h('small', null, inc ? '들어온 곳·내용' : '쓴 곳·품목'), h('input', { id: 'input-expense-merchant', type: 'text', required: true, className: 'pb-in-box', placeholder: inc ? '예: 월급, 쿠팡 환불' : '예: 스타벅스, 이마트', value: s.merchant, onChange: (e) => s.setMerchant(e.target.value) })),
        !s.editing && s.method === 'manual' && h(Frequent, { typed: s.merchant, type: s.type, today: s.today, onPick: s.pickFrequent }),
        h('div', { className: 'pb-field' }, h('div', { className: 'pb-list-head slim' }, h('small', { className: 'pb-grow' }, '분류'), h(Pager, { p: cats, what: '분류' })), h('div', { className: 'pb-cols5' }, cats.part.map((c) => h('button', { key: c.id, type: 'button', 'aria-pressed': s.cat === c.name, className: cx('pb-pick', s.cat === c.name && 'on'), onClick: () => s.setCat(c.name) }, h('span', null, c.emoji), h('small', null, c.name))))),
        h('div', { className: 'pb-field' }, h('div', { className: 'pb-list-head slim' }, h('small', { className: 'pb-grow' }, inc ? '입금된 곳' : '결제 수단'), h(Pager, { p: pms, what: '결제 수단' }), h('button', { id: 'btn-toggle-inline-pm', type: 'button', className: 'pb-link', onClick: s.togglePm }, s.pmOpen ? '취소' : '＋ 추가')),
          s.pmOpen ? h('div', { className: 'pb-line' }, h('input', { id: 'input-inline-pm-name', type: 'text', className: 'pb-in-box', placeholder: '예: 생활비 통장', value: s.pmName, onChange: (e) => s.setPmName(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); s.savePm(); } } }), h('button', { id: 'btn-save-inline-pm', type: 'button', className: 'pb-btn main', onClick: s.savePm }, '추가'))
            : h('div', { className: 'pb-cols4' }, pms.part.map((v) => h('button', { key: v.id, type: 'button', 'aria-pressed': s.payment === v.name, className: cx('pb-chip', s.payment === v.name && 'on'), onClick: () => s.setPayment(v.name) }, `${v.emoji} ${v.name}`)))),
        h('div', { className: 'pb-line' }, h('input', { id: 'input-expense-tag', type: 'text', className: 'pb-in-box', placeholder: '#태그 (선택)', value: s.tagText, onChange: (e) => s.setTagText(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); s.addTag(s.tagText); } } }), h('button', { id: 'btn-add-tag', type: 'button', className: 'pb-btn', onClick: () => s.addTag(s.tagText) }, '추가'), h('input', { id: 'input-expense-memo', type: 'text', className: 'pb-in-box', placeholder: '메모 (선택)', value: s.memo, onChange: (e) => s.setMemo(e.target.value) })),
        h('div', { className: cx('pb-chips tags', mine.length < 3 && 'one') }, h('button', { id: 'toggle-monthly', type: 'button', role: 'switch', 'aria-checked': monthly, className: cx('pb-chip', monthly && 'on'), onClick: s.toggleMonthly }, `🔁 매달 반복 ${monthly ? '켜짐' : '꺼짐'}`),
          mine.map((t) => h('button', { key: t, type: 'button', className: 'pb-chip on', onClick: () => s.removeTag(t), 'aria-label': `${t} 태그 제거` }, `#${t} ✕`)), s.suggest.filter((t) => !s.tags.includes(t)).map((t) => h('button', { key: t, type: 'button', className: 'pb-chip', onClick: () => s.addTag(t) }, `#${t}`))),
        h('div', { className: 'pb-line' }, s.editing && h('button', { id: 'btn-delete-expense', type: 'button', className: 'pb-save bad', onClick: s.remove }, '삭제'), h('button', { id: 'btn-confirm-save-expense', type: 'submit', className: 'pb-save' }, s.editing ? '수정 내용 저장' : inc ? '수입·환불 저장' : '저장하기'))));
  };
  const Frequent = ({ typed, type, today, onPick }) => {
    const list = PB.frequent(typed, type, today);
    return list.length ? h('div', { id: 'frequent-entries', className: 'pb-chips one' }, list.map((e) => h('button', { key: e.id, type: 'button', className: 'pb-chip', onClick: () => onPick(e) }, `${e.merchant} ${won(e.amount)}`))) : null;
  };

  // ------------------------------------------------------------ 설정 · 백업
  const Settings = (s) => {
    const cats = usePages(s.cats, 12, 'cats'), pms = usePages(s.payments, 9, 'pms'), T = s.settings, at = s.cats.findIndex((c) => c.id === s.editId), backup = s.tab === 'data';
    const msg = s.message && h('p', { id: 'settings-feedback-banner', role: 'status', className: cx('pb-msg', s.message.type !== 'success' && 'bad') }, s.message.message);
    const custom = () => h(x.Fragment, null,
      h('form', { onSubmit: s.saveCat, className: 'pb-box' }, h('h3', null, s.editId ? '분류 고치기' : '분류 추가'),
        h('div', { className: 'pb-line' }, h('input', { id: 'input-custom-cat-emoji', type: 'text', maxLength: 4, 'aria-label': '분류 그림', className: 'pb-in-box pb-emo', value: s.emoji, onChange: (e) => s.setEmoji(e.target.value) }), h('input', { id: 'input-custom-cat-name', type: 'text', className: 'pb-in-box', placeholder: '이름 (예: 반려동물)', value: s.name, onChange: (e) => s.setName(e.target.value) }),
          h('select', { 'aria-label': '분류 종류', className: 'pb-in-box pb-kind', value: s.kind, onChange: (e) => s.setKind(e.target.value) }, h('option', { value: 'expense' }, '지출'), h('option', { value: 'income' }, '수입'), h('option', { value: 'both' }, '공통'))),
        h('div', { className: 'pb-dots' }, d.emojis.map((e) => h('button', { key: e, type: 'button', className: s.emoji === e ? 'on' : '', onClick: () => s.setEmoji(e) }, e))),
        h('div', { className: 'pb-dots' }, d.colors.map((c) => h('button', { key: c, type: 'button', className: s.color === c ? 'on' : '', onClick: () => s.setColor(c), 'aria-label': `색상 ${c}` }, h('i', { style: { background: c } })))),
        h('div', { className: 'pb-line' }, s.editId && at >= 0 && [h('button', { key: 'u', type: 'button', className: 'pb-btn', disabled: at === 0, onClick: () => s.move(at, -1), 'aria-label': '앞으로 이동' }, '◀'), h('button', { key: 'd', type: 'button', className: 'pb-btn', disabled: at === s.cats.length - 1, onClick: () => s.move(at, 1), 'aria-label': '뒤로 이동' }, '▶'), h('button', { key: 'x', type: 'button', className: 'pb-btn bad', disabled: s.cats.length < 2, onClick: () => s.removeCat(s.editId), 'aria-label': `${s.cats[at].name} 삭제` }, '삭제'), h('button', { key: 'c', id: 'btn-cancel-custom-cat', type: 'button', className: 'pb-btn', onClick: s.cancelCat }, '취소')], h('button', { id: 'btn-save-custom-cat', type: 'submit', className: 'pb-btn main pb-grow' }, s.editId ? '수정 완료' : '추가'))),
      h('div', { className: 'pb-box' }, h('div', { className: 'pb-list-head slim' }, h('h3', { className: 'pb-grow' }, `분류 ${s.cats.length}개 · 눌러서 고치기`), h(Pager, { p: cats, what: '분류' })),
        h('div', { className: 'pb-cols3 tight' }, cats.part.map((c) => h('button', { key: c.id, type: 'button', className: cx('pb-chip left', s.editId === c.id && 'on'), onClick: () => s.editCat(c), 'aria-label': `${c.name} 수정` }, h('i', { className: 'pb-swatch', style: { background: c.color } }), `${c.emoji} ${c.name}`, c.kind !== 'expense' && h('small', null, c.kind === 'income' ? '수입' : '공통'))))),
      h('div', { className: 'pb-box' }, h('div', { className: 'pb-list-head slim' }, h('h3', { className: 'pb-grow' }, `결제 수단 ${s.payments.length}개`), h(Pager, { p: pms, what: '결제 수단' })),
        h('form', { onSubmit: s.addPm, className: 'pb-line' }, h('input', { type: 'text', maxLength: 4, 'aria-label': '결제 수단 그림', className: 'pb-in-box pb-emo', value: s.pmEmoji, onChange: (e) => s.setPmEmoji(e.target.value) }), h('input', { id: 'input-settings-pm-name', type: 'text', className: 'pb-in-box', placeholder: '이름 (예: 생활비 통장)', value: s.pmName, onChange: (e) => s.setPmName(e.target.value) }), h('button', { id: 'btn-settings-add-pm', type: 'submit', className: 'pb-btn main' }, '추가')),
        h('div', { className: 'pb-cols3 tight' }, pms.part.map((v) => h('span', { key: v.id, className: 'pb-chip left' }, h('span', { className: 'pb-cut' }, `${v.emoji} ${v.name}`), s.payments.length > 1 && h('button', { type: 'button', className: 'pb-x', onClick: () => s.removePm(v.id), 'aria-label': `${v.name} 삭제` }, '✕'))))));
    const look = () => h(x.Fragment, null,
      h('div', { className: 'pb-box' }, h('h3', null, '화면 색'), h('div', { className: 'pb-cols2 tight' }, d.themes.map((t) => h('button', { key: t.id, id: `theme-option-${t.id}`, type: 'button', 'aria-pressed': T.theme === t.id, className: cx('pb-chip left', T.theme === t.id && 'on'), onClick: () => s.setTheme(t.id) }, h('i', { className: 'pb-swatch', style: { background: t.previewAccent } }), `${t.emoji} ${t.name}`)))),
      h('div', { className: 'pb-box' }, h('h3', null, '외부 AI 연결 (선택)'), h('p', { className: 'pb-say' }, '비워두면 영수증·문자 인식과 조언이 모두 이 기기 안에서 무료로 동작해요.'),
        h('p', { className: 'pb-say pb-over' }, '키를 넣으면 영수증 사진, 결제 문자, 조언용 내역(날짜·분류·상호·금액·태그)이 Google Gemini 서버로 전송됩니다. 키는 이 기기에만 저장되고 백업 파일에는 들어가지 않아요.'),
        h('div', { className: 'pb-line' }, h('input', { id: 'input-gemini-api-key', type: s.showKey ? 'text' : 'password', autoComplete: 'off', className: 'pb-in-box', placeholder: 'Gemini API 키 (선택)', value: T.apiKey, onChange: (e) => s.setKey(e.target.value) }), h('button', { type: 'button', className: 'pb-btn', onClick: s.toggleKey, 'aria-label': 'API 키 표시 전환' }, s.showKey ? '숨기기' : '보기'))));
    const data = () => h(x.Fragment, null,
      h('div', { className: 'pb-box', id: 'idb-storage-health-card' }, h('h3', null, `이 기기에 ${s.count.toLocaleString('ko-KR')}건 저장됨`), h('p', { className: 'pb-say' }, '기록은 이 기기에만 있어요. 폰을 바꾸거나 앱을 지우기 전에 꼭 백업해 주세요.'), h('p', { className: 'pb-say' }, s.lastBackup ? `마지막 백업: ${s.lastBackup}` : '아직 백업한 적이 없어요')),
      h('div', { className: 'pb-box' }, h('h3', null, '백업하기'), s.linked && h('button', { id: 'btn-quick-resync-cloud-handle', type: 'button', className: 'pb-save', onClick: s.resync }, `연결된 파일(${s.linked.name})에 바로 저장`),
        h('button', { id: 'btn-export-json', type: 'button', className: cx('pb-save', s.linked && 'alt'), onClick: s.backup }, '백업 파일 저장'), h('p', { className: 'pb-say' }, "아이폰은 '파일에 저장'에서 iCloud Drive를, 구글 드라이브 앱이 있으면 'Drive'를 고르면 돼요.")),
      h('div', { className: 'pb-box' }, h('h3', null, '백업 불러오기'), h('div', { className: 'pb-cols2' }, h('button', { id: 'restore-mode-merge', type: 'button', className: 'pb-save alt', onClick: () => s.restore('merge') }, '지금 기록에 합치기'), h('button', { id: 'restore-mode-replace', type: 'button', className: 'pb-save alt', onClick: () => s.restore('replace') }, '백업으로 바꾸기')),
        h('input', { ref: s.fileRef, id: 'input-import-json', type: 'file', accept: '.json,application/json,text/plain', className: 'pb-hide', onChange: s.onImport })),
      h('div', { className: 'pb-box' }, h('h3', null, '내보내기 · 초기화'), h('div', { className: 'pb-cols2' }, h('button', { id: 'btn-export-csv', type: 'button', className: 'pb-save alt', onClick: s.csv }, '엑셀(CSV) 저장'), h('button', { id: 'btn-reset-sample', type: 'button', className: 'pb-save bad', onClick: s.reset }, '모두 지우기')), s.samples > 0 && h('button', { id: 'btn-clear-sample', type: 'button', className: 'pb-save alt', onClick: s.clearSamples }, `예시 내역 ${s.samples}건 지우기`)));
    return h(Sheet, { title: backup ? '백업' : '설정', id: 'settings-modal-title', closeId: 'btn-close-settings-modal', onClose: s.close, extra: !backup && h(Seg, { label: '설정 종류', value: s.tab === 'custom' ? 'custom' : 'theme', onPick: s.setTab, items: [['custom', '분류·결제', 'settings-tab-custom'], ['theme', '화면·AI', 'settings-tab-theme']] }) }, msg, backup ? data() : s.tab === 'custom' ? custom() : look());
  };
  return { Main, Budget, Add, Settings };
}
