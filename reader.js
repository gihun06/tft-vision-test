// 게임 숫자 전용 인식기. 게임 글꼴과 비슷한 글자로 학습한 작은 신경망을 브라우저 안에서 직접 계산한다.
const Reader = (() => {
  const H = 24, W = 96, AB = '0123456789-/', C = AB.length + 1; let L = null;
  const XP = [2, 6, 10, 20, 36, 60, 68], CAND = {
    stage: [1, 2, 3, 4, 5, 6, 7, 8].flatMap(a => [1, 2, 3, 4, 5, 6, 7].map(b => `${a}-${b}`)),
    gold: [...Array(200).keys()].map(String), level: [...Array(11).keys()].map(i => String(i + 1)),
    xp: XP.flatMap(d => (d > 2 ? [d, d - 2] : [d]).flatMap(m => [...Array(m).keys()].map(n => `${n}/${m}`)))
  };
  async function init() {
    if (L) return; const meta = await (await fetch('model/reader.json')).json(), buf = new Float32Array(await (await fetch('model/reader.bin')).arrayBuffer());
    let p = 0; L = {}; for (const [n, s] of meta) { const k = s.reduce((a, b) => a * b, 1); L[n] = { s, d: buf.subarray(p, p + k) }; p += k; }
  }
  function crop(src, r) { const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(r.w)); c.height = Math.max(4, Math.round(r.h)); c.getContext('2d', { willReadFrequently: true }).drawImage(src, Math.round(r.x), Math.round(r.y), c.width, c.height, 0, 0, c.width, c.height); return c; }
  function gray(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0; i < g.length; i++) g[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return g; }
  function prep(g, w, h) { // 학습 때와 같은 방식으로 24×96 크기에 맞춘다
    const k = Math.min(H / h, 84 / w), nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k)), t = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) { const sy = Math.min(h - 1, Math.max(0, (y + .5) * h / nh - .5)), y0 = sy | 0, y1 = Math.min(h - 1, y0 + 1), fy = sy - y0; for (let x = 0; x < nw; x++) { const sx = Math.min(w - 1, Math.max(0, (x + .5) * w / nw - .5)), x0 = sx | 0, x1 = Math.min(w - 1, x0 + 1), fx = sx - x0; t[y * nw + x] = (g[y0 * w + x0] * (1 - fx) + g[y0 * w + x1] * fx) * (1 - fy) + (g[y1 * w + x0] * (1 - fx) + g[y1 * w + x1] * fx) * fy; } }
    const s = Float32Array.from(t).sort(), q = (s.length - 1) * .02, lo = s[q | 0] + (s[Math.min(s.length - 1, (q | 0) + 1)] - s[q | 0]) * (q % 1), den = Math.max(20, s[s.length - 1] - lo), o = new Float32Array(H * W), oy = Math.floor((H - nh) / 2), ox = Math.floor((W - nw) / 2);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) o[(y + oy) * W + x + ox] = Math.min(1, Math.max(0, (t[y * nw + x] - lo) / den)); return o;
  }
  function conv(x, ci, h, w, n, padY) { // 3×3 합성곱 + ReLU
    const { s, d } = L[n + '.weight'], b = L[n + '.bias'].d, co = s[0], oh = h - 2 + 2 * padY, o = new Float32Array(co * oh * w);
    for (let c = 0; c < co; c++) { const oc = c * oh * w; o.fill(b[c], oc, oc + oh * w);
      for (let i = 0; i < ci; i++) for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) { const v = d[((c * ci + i) * 3 + ky) * 3 + kx], dx = kx - 1, xa = Math.max(0, -dx), xb = Math.min(w, w - dx);
        for (let y = 0; y < oh; y++) { const sy = y + ky - padY; if (sy < 0 || sy >= h) continue; const si = (i * h + sy) * w + dx, oi = oc + y * w; for (let q = xa; q < xb; q++) o[oi + q] += v * x[si + q]; } } }
    for (let i = 0; i < o.length; i++) if (o[i] < 0) o[i] = 0; return o;
  }
  function pool(x, c, h, w, pw) { const oh = h >> 1, ow = w / pw | 0, o = new Float32Array(c * oh * ow); for (let k = 0; k < c; k++) for (let y = 0; y < oh; y++) for (let q = 0; q < ow; q++) { let m = -1e9; for (let a = 0; a < 2; a++) for (let b = 0; b < pw; b++) m = Math.max(m, x[(k * h + y * 2 + a) * w + q * pw + b]); o[(k * oh + y) * ow + q] = m; } return o; }
  function net(x) {
    x = pool(conv(x, 1, 24, 96, 'c1', 1), 16, 24, 96, 2); x = pool(conv(x, 16, 12, 48, 'c2', 1), 32, 12, 48, 1); x = conv(x, 32, 6, 48, 'c3', 1); x = pool(conv(x, 48, 6, 48, 'c4', 1), 64, 6, 48, 1); x = conv(x, 64, 3, 48, 'c5', 0);
    const w = L['o.weight'].d, b = L['o.bias'].d, P = []; for (let t = 3; t < 45; t++) { const r = new Float64Array(C); let mx = -1e9; for (let k = 0; k < C; k++) { let s = b[k]; for (let i = 0; i < 96; i++) s += w[k * 96 + i] * x[i * 48 + t]; r[k] = s; mx = Math.max(mx, s); } let z = 0; for (let k = 0; k < C; k++) z += r[k] = Math.exp(r[k] - mx); for (let k = 0; k < C; k++) r[k] /= z; P.push(r); } return P;
  }
  function prob(P, s) { // 이 글자열일 확률 (CTC)
    const y = [0]; for (const ch of s) y.push(AB.indexOf(ch) + 1, 0); let a = new Float64Array(y.length); a[0] = P[0][0]; if (y.length > 1) a[1] = P[0][y[1]];
    for (let t = 1; t < P.length; t++) { const n = new Float64Array(y.length); for (let j = 0; j < y.length; j++) { let v = a[j] + (j ? a[j - 1] : 0); if (j > 1 && y[j] && y[j] !== y[j - 2]) v += a[j - 2]; n[j] = v * P[t][y[j]]; } a = n; } return a[y.length - 1] + (y.length > 1 ? a[y.length - 2] : 0);
  }
  function free(P) { let o = '', l = 0; for (const r of P) { let k = 0; for (let i = 1; i < C; i++) if (r[i] > r[k]) k = i; if (k && k !== l) o += AB[k - 1]; l = k; } return o; }
  function read(c, field) {
    const P = net(prep(gray(c), c.width, c.height)), raw = free(P); let best = '', bp = 0, sum = 0; for (const s of CAND[field]) { const p = prob(P, s); sum += p; if (p > bp) { bp = p; best = s; } }
    const other = Math.max(prob(P, ''), raw && !CAND[field].includes(raw) ? prob(P, raw) : 0), conf = bp / (sum + other || 1); return { raw, value: conf >= .6 ? best : null, conf: Math.round(conf * 100) };
  }
  const changed = (g, p) => { if (!p || p.length !== g.length) return true; let n = 0; for (let i = 0; i < g.length; i++) if (Math.abs(g[i] - p[i]) > 24) n++; return n > Math.max(1, g.length * .004); };
  return { init, crop, gray, read, changed };
})();
