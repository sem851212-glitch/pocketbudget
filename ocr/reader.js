// 영수증 글자 읽기 (기기 안에서만 실행, 인터넷 전송 없음)
// 글자 위치 찾기: PP-OCRv6 small, 한글 읽기: korean PP-OCRv5 mobile (PaddleOCR, Apache-2.0) · 실행기: ONNX Runtime Web (MIT)
import * as ort from './ort.js';

// 파일은 본 화면이 받아서 넘겨줍니다. 여기서는 인터넷이나 저장소에 손대지 않습니다.
let give; const files = new Promise((r) => { give = r; });
const unzip = async (buf) => new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
let ready;
const load = () => (ready ||= (async () => {
  const f = await files, [wasm, det, rec] = await Promise.all([unzip(f.ort), unzip(f.det), unzip(f.rec)]);
  postMessage({ step: 16 });
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = wasm;
  const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const d = await ort.InferenceSession.create(det, o), r = await ort.InferenceSession.create(rec, o);
  return { det: d, rec: r, chars: ['', ...f.dict.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' '] };
})().catch((e) => { ready = null; throw e; }));

const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
/** 사진의 일부(x0,y0,w,h)를 W×H 크기로 줄여 읽기용 숫자로 바꿉니다. 많이 줄일 때는 넓이 평균을 씁니다. */
function sample(im, x0, y0, w, h, W, H) {
  const out = new Float32Array(3 * W * H), sx = w / W, sy = h / H, n = W * H, k = Math.max(1, Math.min(4, Math.round(Math.max(sx, sy))));
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const c = 4 * (Math.min(im.height - 1, Math.max(0, (y0 + (y + (j + 0.5) / k) * sy) | 0)) * im.width + Math.min(im.width - 1, Math.max(0, (x0 + (x + (i + 0.5) / k) * sx) | 0)));
      r += im.data[c]; g += im.data[c + 1]; b += im.data[c + 2];
    }
    const q = 255 * k * k;
    // 모델은 파랑·초록·빨강 순서로 배웠습니다.
    out[p] = (b / q - MEAN[0]) / STD[0]; out[p + n] = (g / q - MEAN[1]) / STD[1]; out[p + 2 * n] = (r / q - MEAN[2]) / STD[2];
  }
  return out;
}
/** 점들을 감싸는 가장 작은 (기울어진) 네모 */
function minRect(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => {
    const s = [];
    for (const p of l) { while (s.length > 1 && cross(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop(); s.push(p); }
    s.pop(); return s;
  };
  const hull = [...half(pts), ...half([...pts].reverse())];
  if (hull.length < 3) return null;
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, y] of hull) { const u = x * ux + y * uy, v = -x * uy + y * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uy, u0, u1, v0, v1 };
  }
  // 가로가 긴 쪽(-45°~45°)을 글자 방향으로
  let { ux, uy, u0, u1, v0, v1 } = best;
  const turn = () => { [ux, uy, u0, u1, v0, v1] = [-uy, ux, v0, v1, -u1, -u0]; };
  while (!(ux > 0 && Math.abs(uy) <= ux + 1e-9)) turn();
  return { ux, uy, u0, u1, v0, v1 };
}
/** 글자가 있는 자리 찾기 */
async function detect(im, area, side) {
  const { det } = await load(), [x0, y0, w, h] = area, s = Math.min(side / Math.max(w, h), 2.5), W = Math.max(32, Math.round(w * s / 32) * 32), H = Math.max(32, Math.round(h * s / 32) * 32);
  const t = new ort.Tensor('float32', sample(im, x0, y0, w, h, W, H), [1, 3, H, W]), r = await det.run({ [det.inputNames[0]]: t }), m = r[det.outputNames[0]].data;
  const seen = new Uint8Array(W * H), out = [], stack = [];
  for (let i = 0; i < m.length; i++) {
    if (seen[i] || m[i] <= 0.3) continue;
    let sum = 0, cnt = 0; const edge = new Map(); stack.push(i); seen[i] = 1;
    while (stack.length) {
      const c = stack.pop(), x = c % W, y = (c / W) | 0; sum += m[c]; cnt++;
      const e = edge.get(y); if (!e) edge.set(y, [x, x]); else { if (x < e[0]) e[0] = x; if (x > e[1]) e[1] = x; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[k] && m[k] > 0.3) { seen[k] = 1; stack.push(k); }
      }
    }
    if (cnt < 12 || sum / cnt < 0.5) continue;
    const pts = []; for (const [y, [a, b]] of edge) pts.push([a, y], [b, y], [a, y + 1], [b + 1, y + 1], [b + 1, y]);
    const q = minRect(pts); if (!q) continue;
    const bw = q.u1 - q.u0, bh = q.v1 - q.v0; if (Math.min(bw, bh) < 3) continue;
    const d = bw * bh * 1.6 / (2 * (bw + bh)), kx = w / W, ky = h / H, P = (u, v) => [x0 + (u * q.ux - v * q.uy) * kx, y0 + (u * q.uy + v * q.ux) * ky];
    const box = [P(q.u0 - d, q.v0 - d), P(q.u1 + d, q.v0 - d), P(q.u1 + d, q.v1 + d), P(q.u0 - d, q.v1 + d)];
    out.push({ box, w: Math.hypot(box[1][0] - box[0][0], box[1][1] - box[0][1]), h: Math.hypot(box[3][0] - box[0][0], box[3][1] - box[0][1]), ph: bh });
  }
  t.dispose?.();
  return out;
}
/** 한 줄 읽기 */
async function read(im, b, flip, wide = 1) {
  const { rec, chars } = await load(), [A, B, , D] = flip ? [b.box[2], b.box[3], b.box[0], b.box[1]] : b.box, H = 48, W = Math.min(2400, Math.max(16, Math.ceil(wide * H * b.w / b.h))), PW = Math.max(W, 160), n = PW * H, x = new Float32Array(3 * n);
  const ax = (B[0] - A[0]) / W, ay = (B[1] - A[1]) / W, bx = (D[0] - A[0]) / H, by = (D[1] - A[1]) / H, k = Math.max(1, Math.min(4, Math.round(b.h / H))), iw = im.width, ih = im.height, d = im.data;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    let r = 0, g = 0, c = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const U = u + (i + 0.5) / k, V = v + (j + 0.5) / k, px = Math.min(iw - 1.001, Math.max(0, A[0] + U * ax + V * bx - 0.5)), py = Math.min(ih - 1.001, Math.max(0, A[1] + U * ay + V * by - 0.5));
      const X = px | 0, Y = py | 0, fx = px - X, fy = py - Y, p = 4 * (Y * iw + X), q = p + 4 * iw, a0 = (1 - fx) * (1 - fy), a1 = fx * (1 - fy), a2 = (1 - fx) * fy, a3 = fx * fy;
      r += d[p] * a0 + d[p + 4] * a1 + d[q] * a2 + d[q + 4] * a3; g += d[p + 1] * a0 + d[p + 5] * a1 + d[q + 1] * a2 + d[q + 5] * a3; c += d[p + 2] * a0 + d[p + 6] * a1 + d[q + 2] * a2 + d[q + 6] * a3;
    }
    const z = 127.5 * k * k, o = v * PW + u;
    x[o] = c / z - 1; x[o + n] = g / z - 1; x[o + 2 * n] = r / z - 1;
  }
  const t = new ort.Tensor('float32', x, [1, 3, H, PW]), out = (await rec.run({ [rec.inputNames[0]]: t }))[rec.outputNames[0]], [, T, C] = out.dims, y = out.data;
  let s = '', sum = 0, cnt = 0, prev = 0; const at = []; // at: 글자마다 [가로 위치, 또렷함]
  for (let i = 0; i < T; i++) {
    let m = 0, mv = -1; for (let j = 0, p = i * C; j < C; j++, p++) if (y[p] > mv) { mv = y[p]; m = j; }
    if (m && m !== prev) { const g = chars[m] ?? ''; s += g; for (const _ of g) at.push([(i + 0.5) * PW / T, mv]); sum += mv; cnt++; }
    prev = m;
  }
  // 글자(잉크)가 끝나는 자리: 칸 오른쪽 끝에서 거꾸로 찾습니다.
  const ink = (u) => { let a = 9, z = -9; for (let v = 6; v < H - 6; v++) { const g = x[v * PW + u + n]; if (g < a) a = g; if (g > z) z = g; } return z - a; };
  let top = 0, end = W - 1; for (let u = 0; u < W; u += 2) top = Math.max(top, ink(u)); while (end > 0 && ink(end) < top * 0.45) end--;
  return { t: s.trim(), c: cnt ? sum / cnt : 0, raw: s, at, end };
}
/** '85,20'처럼 금액 끝자리를 못 읽었는데 그 자리에 글자가 분명히 있으면 0으로 채웁니다(사선이 든 0을 자주 놓칩니다).
 *  흐린 끝자리 숫자도 0으로 봅니다. 짐작한 값이므로 또렷함(c)을 낮춰, 앱이 확인을 부탁하게 합니다. */
function mend(r) {
  const m = r.raw?.match(/(?<![\d./:])(\d{1,3}(?:[.,]\d{3})*[.,])(\d{0,3})(\s*)(원?)\s*$/);
  if (!m || (m[2].length === 3 && r.at.slice(m.index + m[1].length, m.index + m[1].length + 3).every(([, c]) => c >= 0.6))) return null;
  const i0 = m.index, last = i0 + m[1].length + m[2].length - 1, steps = [];
  for (let i = i0; i < last; i++) if (/\d\d/.test(r.raw.slice(i, i + 2))) steps.push(r.at[i + 1][0] - r.at[i][0]);
  let tail = m[2];
  if (tail.length < 3) {
    const pitch = median(steps) || 15, stop = m[4] ? r.at[last + m[3].length + 1][0] - 0.75 * pitch : r.end, gap = (stop - r.at[last][0]) / pitch - (/\d/.test(r.raw[last]) ? 0.5 : 0.3);
    if (Math.abs(gap - (3 - tail.length)) > 0.75) return null;
    tail = tail.padEnd(3, '0');
  }
  tail = [...tail].map((d, i) => (i > 0 && i < m[2].length && r.at[i0 + m[1].length + i][1] < 0.6 ? '0' : d)).join('');
  return { t: (r.raw.slice(0, i0) + m[1] + tail + m[4]).trim(), c: Math.min(r.c, 0.7) };
}
// 금액·날짜·번호가 섞인 칸인지, 그리고 '85,20'처럼 자릿수가 빠진 금액인지
const MONEY = /\d{1,3}(?:[.,]\d{3})+(?!\d)/, CUT = /(?<![\d./:-])\d{1,3}(?:[.,]\d{3})*[.,]\d{0,2}(?![\d.,/:-]|\s?[a-zA-Z%])/;
/** 숫자는 한 번 더 확인: 자릿수가 빠졌거나 흐리면 가로로 늘려 다시 읽고, 모양이 맞고 더 또렷한 쪽을 씁니다. */
async function careful(im, b) {
  let best = await read(im, b);
  const good = (r) => (/\d/.test(r.t) && MONEY.test(r.t) && !CUT.test(r.t.replace(MONEY, '')) ? 1 : 0) + r.c;
  if (!/\d/.test(best.t) || /[가-힣]{4}/.test(best.t) && !CUT.test(best.t)) return best;
  const first = best, m0 = CUT.test(best.t) && mend(best); if (m0) return m0;
  if (CUT.test(best.t) || (best.c < 0.9 && /\d{2}/.test(best.t))) for (const k of [1.4, 1.8, 1.2]) { const r = await read(im, b, false, k); if (good(r) > good(best) + (CUT.test(best.t) ? 0 : 0.02)) best = r; if (!CUT.test(best.t) && best.c > 0.93) break; }
  // 늘려 읽은 결과의 흐린 끝자리만 0으로 봅니다. 처음부터 제대로 읽힌 숫자는 건드리지 않습니다.
  return (best !== first && mend(best)) || best;
}
/** 사진을 시계 방향으로 90° 돌립니다. */
function rotate(im) {
  const { width: w, height: h } = im, a = new Uint32Array(im.data.buffer, im.data.byteOffset, w * h), b = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[x * h + (h - 1 - y)] = a[y * w + x];
  return { width: h, height: w, data: new Uint8ClampedArray(b.buffer) };
}
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
async function recognize(im) {
  await load(); postMessage({ step: 22 });
  const T0 = performance.now(), all = () => [0, 0, im.width, im.height];
  let area = all(), boxes = await detect(im, area, 1280), turned = 0;
  // 옆으로 찍힌 사진: 세로로 긴 글자 칸이 더 많으면 돌려서 다시 찾습니다.
  if (boxes.length > 3 && boxes.filter((b) => b.h > b.w * 1.3).length > boxes.length * 0.6) { im = rotate(im); turned = 90; area = all(); boxes = await detect(im, area, 1280); }
  // 거꾸로 찍힌 사진: 긴 줄 몇 개를 양쪽으로 읽어 보고 더 또렷한 쪽을 씁니다.
  let flip = false;
  if (boxes.length > 2) {
    const probe = boxes.filter((b) => b.w > b.h * 2).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 4), up = []; for (const b of probe) up.push((await read(im, b)).c);
    if (probe.length && median(up) < 0.85) { const dn = []; for (const b of probe) dn.push((await read(im, b, true)).c); flip = median(dn) > median(up) + 0.08; }
  }
  if (flip) { im = rotate(rotate(im)); turned += 180; area = all(); boxes = await detect(im, area, 1280); }
  postMessage({ step: 35 });
  // 영수증이 작게 찍혔거나 아주 길면, 글자 있는 부분만 확대해서 다시 찾습니다.
  if (boxes.length > 2) {
    const xs = boxes.flatMap((b) => b.box.map((p) => p[0])), ys = boxes.flatMap((b) => b.box.map((p) => p[1])), hh = median(boxes.map((b) => b.h)), x0 = Math.max(0, Math.min(...xs) - 2 * hh), y0 = Math.max(0, Math.min(...ys) - 2 * hh), w = Math.min(im.width, Math.max(...xs) + 2 * hh) - x0, h = Math.min(im.height, Math.max(...ys) + 2 * hh) - y0;
    const ph = median(boxes.map((b) => b.ph)), now = 1280 / Math.max(im.width, im.height), want = Math.min(2240, Math.max(960, Math.max(w, h) * now * Math.min(3, 13 / ph)));
    if (ph < 9.5 && want > Math.max(w, h) * now * 1.2) { const more = await detect(im, [x0, y0, w, h], want); if (more.length >= boxes.length * 0.8) boxes = more; }
  }
  last = im;
  const T1 = performance.now(), lines = [];
  boxes.sort((a, b) => a.box[0][1] - b.box[0][1]);
  for (let i = 0; i < boxes.length && i < 260; i++) {
    const b = boxes[i], r = await careful(im, b);
    if (r.t) lines.push({ t: r.t, c: Math.round(r.c * 1000) / 1000, box: b.box.map((p) => p.map(Math.round)) });
    if (i % 4 === 0) postMessage({ step: 40 + Math.round(58 * i / boxes.length) });
  }
  return { lines, width: im.width, height: im.height, turned, ms: [Math.round(T1 - T0), Math.round(performance.now() - T1)] };
}
/** 비스듬한 네모를 잘라 반듯한 그림으로 */
function crop(im, [A, B, D], W, H) {
  const o = new Uint8ClampedArray(4 * W * H);
  for (let v = 0, p = 0; v < H; v++) for (let u = 0; u < W; u++, p += 4) {
    const x = (A[0] + (B[0] - A[0]) * u / W + (D[0] - A[0]) * v / H) | 0, y = (A[1] + (B[1] - A[1]) * u / W + (D[1] - A[1]) * v / H) | 0, q = 4 * (Math.min(im.height - 1, Math.max(0, y)) * im.width + Math.min(im.width - 1, Math.max(0, x)));
    o[p] = im.data[q]; o[p + 1] = im.data[q + 1]; o[p + 2] = im.data[q + 2]; o[p + 3] = 255;
  }
  return { width: W, height: H, buffer: o.buffer };
}
let last = null;
onmessage = async ({ data }) => {
  const { id } = data;
  if (data.files) { give(data.files); return; }
  try { postMessage({ id, done: data.warm ? (await load(), true) : data.crop ? crop(last, data.crop, data.W, data.H) : await recognize({ width: data.width, height: data.height, data: new Uint8ClampedArray(data.buffer) }) }); } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
postMessage({ hello: true });
