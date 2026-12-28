// 새 편의 기능과 짠이 화면 검사
const L = require('./lib'), { ck, exp, won } = L, V = (p, q) => p.inputValue(q), T = (p, q) => p.innerText(q);
const SMS = (h, m, a, t, x = '') => `[Web발신]\n${h} 승인 홍*동 ${a.toLocaleString('ko-KR')}원 일시불 ${t} ${m} 누적1,234,000원${x}`;
(async () => {
  const s = await L.serve(), b = await L.launch(), errors = [], p = await L.phone(b, s.url, { errors });
  const open = async (tab = 'manual') => { await p.click('#nav-add-expense'); await p.go(); if (await p.$(`#add-tab-${tab}`)) await p.click(`#add-tab-${tab}`); await p.go(); };
  const close = async () => { await p.click('#btn-close-add-modal'); await p.go(); };
  try {
    // ---- 오늘 쓸 수 있는 돈
    ck('예산이 없으면 카드 숨김', !(await p.$('#today-can-card')));
    await L.seed(p, { expenses: [exp('2026-12-16', '점심', 9000)] });
    ck('오늘 남은 돈', (await T(p, '#today-can')) === '39,387원', await T(p, '#today-can'));
    ck('맨 위 카드', await p.evaluate(() => document.querySelector('main section').id === 'today-can-card'));
    ck('가장 큰 글자', await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#today-can')).fontSize) > parseFloat(getComputedStyle(document.querySelector('#main-remaining-amount')).fontSize)));
    await L.seed(p, { expenses: [exp('2026-12-15', '가전', 340000)] });
    ck('주 예산을 넘으면 0원과 이유', (await T(p, '#today-can')) === '0원' && /이번 주 예산을 1,290원 초과/.test(await T(p, '#today-can-why')), await T(p, '#today-can-card'));

    // ---- 금액 계산
    await L.seed(p, { expenses: [exp('2026-12-15', '커피집', 4500, '카페·간식'), exp('2026-12-14', '커피집', 4500, '카페·간식'), exp('2026-12-13', '분식집', 7000), exp('2026-12-12', '서점', 15000, '쇼핑')] });
    await open(); const A = '#input-expense-amount';
    await p.fill(A, '12000+3500'); await p.go(); ck('덧셈 표시', (await V(p, A)) === '12,000+3,500' && /= 15,500원/.test(await T(p, '#amount-read')), await V(p, A));
    await p.fill(A, ''); await p.locator(A).pressSequentially('20000-4500+1000'); ck('뺄셈을 하나씩 입력', (await V(p, A)) === '20,000-4,500+1,000' && /16,500원/.test(await T(p, '#amount-read')), await V(p, A));
    for (let i = 0; i < 5; i++) await p.press(A, 'Backspace'); ck('지우기: 기호가 지워지고 앞 숫자는 남음', (await V(p, A)) === '20,000-4,500', await V(p, A));
    await p.fill(A, '12000'); await p.click('#btn-amount-plus'); await p.go(50); await p.locator(A).pressSequentially('3500'); ck('더하기 단추', (await V(p, A)) === '12,000+3,500', await V(p, A));
    await p.click('#btn-amount-minus'); ck('빼기 단추', (await V(p, A)) === '12,000+3,500-'); await p.click('#btn-amount-plus'); ck('기호 바꾸기', (await V(p, A)) === '12,000+3,500+');
    await p.getByText('+1천원', { exact: true }).click(); ck('+1천원은 계산한 값에 더함', (await V(p, A)) === '16,500', await V(p, A));
    await p.fill(A, '1000-5000'); await p.click('#btn-confirm-save-expense'); await p.go(); ck('0원 이하는 저장하지 않음', (await L.store(p, 'expenses')).length === 4 && await p.$(A));
    await p.fill(A, '12000+3500'); await p.fill('#input-expense-merchant', '합계집'); await p.click('#btn-confirm-save-expense'); await p.go(); ck('계산한 값으로 저장', (await L.store(p, 'expenses')).find((e) => e.merchant === '합계집')?.amount === 15500);
    await open(); ck('빈칸이면 기호 단추 꺼짐', await p.isDisabled('#btn-amount-plus')); await p.fill(A, '123456'); await p.evaluate((q) => document.querySelector(q).setSelectionRange(4, 4), A); await p.press(A, 'Backspace'); ck('쉼표를 지우면 앞 숫자 지움', (await V(p, A)) === '12,456', await V(p, A)); await close();

    // ---- 자주 쓰는 내역 순서
    const list = () => p.$$eval('#frequent-entries button:not(#btn-freq-order)', (l) => l.map((e) => e.textContent.replace(/ [\d,]+원$/, '')));
    await open(); ck('처음에는 많이 쓴 순서', (await list())[0] === '커피집', await list()); await p.click('#btn-freq-order'); await p.click('[data-move="0d"]'); await p.click('[data-move="1d"]'); await p.click('#btn-freq-done');
    const now = await list(); ck('순서 바뀜', now[2] === '커피집', now); await close(); await L.reopen(p); await open(); ck('다시 켜도 순서 유지', JSON.stringify(await list()) === JSON.stringify(now), await list());
    await p.click('#btn-freq-order'); ck('맨 위는 더 올릴 수 없음', await p.isDisabled('[data-move="0u"]')); await p.click('#btn-freq-reset'); await p.click('#btn-freq-done'); ck('원래대로', (await list())[0] === '커피집', await list());
    await p.getByText('커피집 4,500원').click(); ck('눌러서 채우기', (await V(p, A)) === '4,500'); await close();

    // ---- 문자 여러 건
    const N = async (t) => { await open('sms'); await p.fill('#input-sms-text', t); await p.click('#btn-parse-sms'); await p.go(); };
    const rows = () => p.$$eval('[data-row]', (l) => l.map((r) => [r.querySelector('[data-check]')?.checked ?? null, r.innerText.replace(/\s+/g, ' ')]));
    const before = (await L.store(p, 'expenses')).length;
    await N([SMS('신한카드(1234)', '김밥천국', 12000, '12/15 12:30'), SMS('KB국민카드 1234', '스타벅스', 4500, '12/15 13:00'), SMS('KB국민카드 1234', '스타벅스', 4500, '12/15 13:10').replace('승인', '승인취소'), SMS('신한카드(1234)', '커피집', 4500, '12/15 09:10'), '[Web발신] 인증번호 [123456] 타인에게 알려주지 마세요', '[Web발신]\n삼성카드 승인거절 한도초과 30,000원 12/15 이마트', SMS('신한카드(1234)', '올리브영', 23000, '12/14 18:30')].join('\n'));
    let r = await rows(); ck('일곱 건으로 나눔', r.length === 7, r); ck('취소된 결제는 둘 다 빼 둠', r[1]?.[0] === false && r[2]?.[0] === false && /취소된 결제/.test(r[1][1])); ck('이미 있는 내역은 빼 둠', r[3]?.[0] === false && /이미 저장/.test(r[3][1]), r[3]); ck('인증번호·거절은 고를 수 없음', r[4]?.[0] === null && r[5]?.[0] === null, r.slice(4, 6)); ck('정상 결제는 선택됨', r[0]?.[0] === true && r[6]?.[0] === true);
    await p.selectOption('[data-cat="6"]', '생활·마트'); ck('단추에 건수와 합계', /2건 저장 · 지출 35,000원/.test(await T(p, '#btn-batch-save')), await T(p, '#btn-batch-save')); await p.click('#btn-batch-save'); await p.go();
    let e = await L.store(p, 'expenses'); ck('두 건만 저장', e.length === before + 2 && e.find((v) => v.merchant === '올리브영')?.category === '생활·마트' && new Set(e.map((v) => v.id)).size === e.length, e.length); ck('창이 닫힘', !(await p.$('#sms-batch'))); ck('백업 안내 건수', (await L.store(p, 'expenses')).length === (await L.idb(p)).length);
    await N([SMS('신한카드(1234)', '올리브영', 23000, '12/16 09:30').replace('승인', '승인취소'), SMS('신한카드(1234)', '약국', 3000, '12/16 09:40')].join('\n')); r = await rows(); ck('저장된 결제의 취소: 원래 내역 삭제 안내', r[0]?.[0] === true && /원래 내역을 삭제/.test(r[0][1]), r); await p.click('#btn-batch-save'); await p.go(); e = await L.store(p, 'expenses'); ck('원래 내역이 지워지고 새 내역 저장', !e.some((v) => v.merchant === '올리브영') && e.some((v) => v.merchant === '약국'));
    await N('점심 9천원\n커피 4500원\n어제 택시 12,000원'); r = await rows(); ck('짧은 글 여러 줄', r.length === 3 && r.every((v) => v[0]), r); await p.click('#btn-batch-close'); ck('다시 입력하면 글이 남아 있음', /점심/.test(await V(p, '#input-sms-text'))); await p.fill('#input-sms-text', SMS('신한카드(1234)', '김밥천국', 7000, '12/16 12:30')); await p.click('#btn-parse-sms'); await p.go(); ck('한 건이면 원래 화면', !(await p.$('#sms-batch')) && (await V(p, A)) === '7,000'); await close();
    p.answer = false; await N('점심 9천원\n커피 4500원'); await close(); ck('닫기 전에 물어봄', await p.$('#sms-batch')); p.answer = true; await close();

    // ---- 짠이 설정
    const set = async () => { await p.click('#btn-open-settings'); await p.go(); await p.getByRole('button', { name: '도우미', exact: true }).last().click(); await p.go(); };
    const shut = async () => { await p.locator('[id^="btn-close-settings"], [role=dialog] [aria-label="닫기"]').first().click(); await p.go(); };
    await set(); const seen = new Set(); for (const w of ['cheer', 'strict', 'analyst', 'short']) { await p.click(`#persona-option-${w}`); await p.go(); seen.add(await T(p, '#coach-preview')); } ck('성격을 고르면 예시가 바뀜', seen.size === 4, [...seen]);
    await p.click('#coach-speech-ban'); await p.go(); ck('반말 예시', !/요\./.test(await T(p, '#coach-preview')), await T(p, '#coach-preview')); await p.click('#coach-nag-3'); await p.fill('#input-coach-name', '🐷꿀꿀이'); await p.go(); ck('예시에 이름', /꿀꿀이/.test(await T(p, '#coach-settings'))); await shut();
    ck('홈에 이름과 성격', /🐷꿀꿀이 · 짧고 담백형/.test(await T(p, '#btn-home-persona-badge')), await T(p, '#btn-home-persona-badge')); ck('세게: 잔소리까지', await p.$('[data-nag]')); await L.reopen(p); ck('다시 켜도 유지', /🐷꿀꿀이/.test(await T(p, '#btn-home-persona-badge')));
    const was = await T(p, '#ai-briefing-text'); await p.click('[data-next]'); await p.go(); ck('다른 한마디', (await T(p, '#ai-briefing-text')) !== was); const same = await T(p, '#ai-briefing-text'); await p.click('#nav-history'); await p.go(); await p.click('#nav-home'); await p.go(); ck('화면을 옮겨도 같은 말', (await T(p, '#ai-briefing-text')) === same);
    await set(); await p.fill('#input-coach-name', ''); await p.locator('#input-coach-name').blur(); await p.go(); ck('이름을 비우면 짠이', (await V(p, '#input-coach-name')) === '짠이'); await p.click('#persona-option-custom'); await p.fill('#input-custom-persona-prompt', '매운 고양이'); await p.go(); ck('직접 쓰기', /냥/.test(await T(p, '#coach-preview')), await T(p, '#coach-preview')); await shut();
    await p.click('#nav-consulting'); await p.go(1200); ck('분석 화면', await p.$('#coach-insights') && await p.$('#coach-tip')); const tip = await T(p, '#coach-tip'); await p.click('#btn-next-tip'); ck('다른 요령', (await T(p, '#coach-tip')) !== tip);
    ck('자세한 조언 만들기', await p.$('#btn-generate-consulting')); await p.click('#btn-generate-consulting'); await p.go(1000); ck('조언 내용', (await T(p, '#consulting-report-container')).length > 60);
    ck('외부 접속 없음·오류 없음', errors.length === 0, errors);
    // ---- 빈칸으로 '추가'를 누르면 그 칸으로 이동 (전수 점검에서 찾은 불편)
    const at = () => p.evaluate(() => document.activeElement?.id); if (await p.$('[role=dialog]')) { await L.reopen(p); }
    await open(); await p.click('#btn-add-tag'); ck('빈 태그 추가 → 태그 칸', (await at()) === 'input-expense-tag', await at()); await p.click('#btn-toggle-inline-pm'); await p.click('#btn-save-inline-pm'); ck('빈 결제 수단 추가 → 이름 칸', (await at()) === 'input-inline-pm-name', await at()); await p.fill('#input-inline-pm-name', '가족카드'); await p.click('#btn-save-inline-pm'); await p.go(); ck('이름이 있으면 추가됨', (await L.store(p, 'payment_methods')).some((e) => e.name === '가족카드')); await close();
    await p.click('#btn-open-settings'); await p.go(); await p.click('#settings-tab-custom'); await p.go(); await p.click('#btn-save-custom-cat'); ck('빈 분류 추가 → 이름 칸', (await at()) === 'input-custom-cat-name', await at()); await p.click('#btn-settings-add-pm'); ck('빈 결제 수단(설정) 추가 → 이름 칸', (await at()) === 'input-settings-pm-name', await at());
    // ---- 분류 예산 초과 안내, 새 기록 뒤 조언, 성격 바꾸기 (옛 검사에서 옮김)
    await L.seed(p, { expenses: [exp('2026-12-15', '옷집', 30000, '쇼핑')], budgets: { ...L.BUDGET, categoryLimits: { 쇼핑: 20000 } } }); ck('분류 예산을 넘으면 분류와 넘은 금액', /쇼핑/.test(await T(p, '#ai-briefing-text')) && /10,000원/.test(await T(p, '#ai-briefing-text')), await T(p, '#ai-briefing-text'));
    const R = '#consulting-report-container'; await p.click('#nav-consulting'); await p.go(); await p.click('#btn-generate-consulting'); await p.go(2500); const r1 = await T(p, R); ck('조언에 지출 금액·비율', /\d/.test(r1)); await open(); await p.fill(A, '1500000'); await p.fill('#input-expense-merchant', '큰지출'); await p.click('#btn-confirm-save-expense'); await p.go(); await p.click('#nav-consulting'); await p.go(); ck('기록하면 옛 조언은 치움', !(await p.$(R)) || (await T(p, R)) !== r1);
    if (await p.$('#btn-generate-consulting')) await p.click('#btn-generate-consulting'); await p.go(2500); const r2 = await T(p, R); ck('새 조언은 새 숫자(예산 초과)', r2 !== r1 && /초과|넘|102%/.test(r2), r2.slice(0, 200)); await p.click('#consulting-persona-strict'); await p.go(2500); ck('성격을 바꾸면 조언도 바뀜', (await T(p, R)) !== r2);
  } catch (e) { ck('끝까지 실행', false, e.stack.slice(0, 700)); await p.screenshot({ path: '/tmp/fail.png' }); }
  await b.close(); s.close(); L.done('새 기능');
})();
