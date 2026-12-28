// 출고 전 전체 검사. 실행: node tests/run.js [이름 일부…]     (작업을 셋씩 동시에 돌립니다. 4코어에서 10분 안팎)
// 결과표: tests/CONTROLS.md(버튼·입력칸 전수), 화면에는 작업마다 한 줄. 하나라도 실패하면 종료 코드 1.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const want = process.argv.slice(2), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrun-')), wk = fs.existsSync('/usr/bin/WebKitWebDriver');
const JOBS = [
  ['말·계산', ['--test', 'zzani.test.mjs']], ['새 기능', ['features.js']],
  ...['kill', 'mid', 'full', 'big', 'broken'].map((k) => [`저장 ${k}`, ['storage.js', k]]),
  ['되돌리기', ['rollback.js']], ...['1.3', '4a2ccb6', '39f9b95', '1.9', '2.3', '2.5'].map((v) => [`업데이트·복원 ${v}`, ['upgrade.js', v]]),
  ...['look', 'offline', 'time'].map((k) => [`환경 ${k}`, ['env.js', k]]),
  ...['101', '202', '303', '404', '505', '606'].map((n) => [`무작위 ${n}`, ['monkey.js', n, '1500']]), ['무작위 같은 시드 두 번', ['monkey.js', '777', '600', 'same']],
  ...(wk ? [['WebKit 390', ['webkit.js']], ['WebKit 320', ['webkit.js', '320']], ['WebKit 오프라인', ['webkit.js', 'offline']]] : []),
  ...Array.from({ length: 12 }, (_, i) => [`전수 점검 ${i + 1}`, ['controls.js', String(i), '12', tmp]]),
].filter(([n]) => !want.length || want.some((w) => n.includes(w)));
const one = ([name, args]) => new Promise((ok) => { const t = Date.now(), a = args.map((v) => (/\.m?js$/.test(v) ? path.join(__dirname, v) : v)), c = spawn(process.execPath, a, { cwd: path.join(__dirname, '..') }); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { o += d; }); const k = setTimeout(() => { o += '\n시간 초과(8분)'; c.kill('SIGKILL'); }, 48e4); c.on('close', (code) => { clearTimeout(k); console.log(`${code === 0 ? '통과' : '실패'} ${name} (${Math.round((Date.now() - t) / 1000)}초)`); const keep = o.split('\n').filter((l) => (code === 0 ? /^ {2}[(시]|개 통과/.test(l) : /실패|오류|error|초과/.test(l))); if (keep.length) console.log(keep.slice(0, 15).map((l) => `    ${l.trim().slice(0, 400)}`).join('\n')); ok(code === 0); }); });
(async () => {
  let n = 0, bad = 0; const heavy = JOBS.slice(); await Promise.all(Array.from({ length: 3 }, async () => { while (n < heavy.length) if (!(await one(heavy[n++]))) bad++; }));
  const parts = fs.readdirSync(tmp).filter((f) => /^controls-/.test(f)); if (parts.length === 12) {
    const rows = parts.flatMap((f) => JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'))), by = new Map(); for (const r of rows) { if (!by.has(r[0])) by.set(r[0], []); by.get(r[0]).push(r); }
    const esc = (t) => String(t).replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\n/g, ' '); let md = `# 버튼·메뉴·입력칸 전수 점검표\n\n\`node tests/run.js\`가 만든 표입니다. 화면마다 보이는 것을 하나씩 새로 열어 실제로 누르거나 입력한 결과입니다. 달력 날짜는 같은 단추라 네 칸만 누릅니다.\n\n모두 ${rows.length}가지, 실패 ${rows.filter((r) => r[5] !== '통과').length}가지\n`;
    for (const [k, l] of [...by].sort((a, b) => a[0].localeCompare(b[0], 'ko'))) { md += `\n## ${k}\n\n| 종류 | 이름 | 해 본 것 | 결과 | 판정 |\n|---|---|---|---|---|\n`; for (const r of l.sort((a, b) => a[2].localeCompare(b[2], 'ko') || a[3].localeCompare(b[3], 'ko'))) md += `| ${r.slice(1).map(esc).join(' | ')} |\n`; } fs.writeFileSync(path.join(__dirname, 'CONTROLS.md'), md);
  }
  fs.rmSync(tmp, { recursive: true, force: true }); console.log(`\n${bad ? '실패' : '통과'}: 작업 ${JOBS.length}개 중 ${JOBS.length - bad}개 통과${wk ? '' : ' (WebKit 도구가 없어 아이폰 엔진 검사는 하지 않음)'}`); process.exit(bad ? 1 : 0);
})();
