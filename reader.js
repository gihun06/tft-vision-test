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
      for (let i = 0; i < ci; i++) for (let ky = 0; ky < 3; ky++) { const wi = ((c * ci + i) * 3 + ky) * 3, l = d[wi], m = d[wi + 1], r = d[wi + 2];
        for (let y = 0; y < oh; y++) { const sy = y + ky - padY; if (sy < 0 || sy >= h) continue; let p = (i * h + sy) * w, q = oc + y * w, x0 = 0, x1 = x[p]; const e = q + w - 1; for (; q < e; q++) { const x2 = x[++p]; o[q] += l * x0 + m * x1 + r * x2; x0 = x1; x1 = x2; } o[q] += l * x0 + m * x1; } } }
    for (let i = 0; i < o.length; i++) if (o[i] < 0) o[i] = 0; return o;
  }
  function pool(x, c, h, w, pw) { const oh = h >> 1, ow = w / pw | 0, o = new Float32Array(c * oh * ow); for (let k = 0; k < c; k++) for (let y = 0; y < oh; y++) for (let q = 0; q < ow; q++) { let m = -1e9; for (let a = 0; a < 2; a++) for (let b = 0; b < pw; b++) m = Math.max(m, x[(k * h + y * 2 + a) * w + q * pw + b]); o[(k * oh + y) * ow + q] = m; } return o; }
  function net(x, wide = W) { const n = wide >> 1;
    x = pool(conv(x, 1, 24, wide, 'c1', 1), 16, 24, wide, 2); x = pool(conv(x, 16, 12, n, 'c2', 1), 32, 12, n, 1); x = conv(x, 32, 6, n, 'c3', 1); x = pool(conv(x, 48, 6, n, 'c4', 1), 64, 6, n, 1); x = conv(x, 64, 3, n, 'c5', 0);
    const w = L['o.weight'].d, b = L['o.bias'].d, P = []; for (let t = 3; t < n - 3; t++) { const r = new Float64Array(C); let mx = -1e9; for (let k = 0; k < C; k++) { let s = b[k]; for (let i = 0; i < 96; i++) s += w[k * 96 + i] * x[i * n + t]; r[k] = s; mx = Math.max(mx, s); } let z = 0; for (let k = 0; k < C; k++) z += r[k] = Math.exp(r[k] - mx); for (let k = 0; k < C; k++) r[k] /= z; P.push(r); } return P;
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
  /* 넓은 범위에서 숫자를 찾는다. 높이를 바꿔 가며 가로 한 줄씩 훑고, 찾은 자리는 바짝 잘라 다시 읽어 확인한다 */
  const RX = { stage: /[1-8]-[1-7]/g, xp: /\d{1,2}\/\d{1,2}/g, gold: /\d{1,3}/g, level: /1[01]|[1-9]/g }, CHARS = { stage: 3, xp: 5, gold: 3, level: 2 };
  function line(g, w, h, y, bh) { // 한 줄을 높이 24로 줄여 읽고, 붙어 있는 글자끼리 묶는다
    const k = H / bh, nw = Math.round(w * k), wide = (nw + 13) & ~1, o = new Float32Array(H * wide), t = new Float32Array(H * nw), y0 = Math.round(y);
    for (let r = 0; r < H; r++) { const a = Math.max(0, Math.min(h - 1, Math.floor(y0 + r / k))), b = Math.max(a + 1, Math.min(h, Math.floor(y0 + (r + 1) / k))); for (let q = 0; q < nw; q++) { const c = Math.min(w - 1, Math.floor(q / k)), d = Math.max(c + 1, Math.min(w, Math.floor((q + 1) / k))); let v = 0; for (let i = a; i < b; i++) for (let j = c; j < d; j++) v += g[i * w + j]; t[r * nw + q] = v / ((b - a) * (d - c)); } }
    // 밝기 기준을 주변 폭 96칸 단위로 맞춘다
    for (let s0 = 0; s0 < nw; s0 += 48) { const lo0 = Math.max(0, s0 - 24), hi0 = Math.min(nw, s0 + 72), v = []; for (let r = 0; r < H; r += 2) for (let q = lo0; q < hi0; q += 2) v.push(t[r * nw + q]); v.sort((a, b) => a - b); const lo = v[v.length * .05 | 0], den = Math.max(40, v[v.length - 1] - lo); for (let r = 0; r < H; r++) for (let q = s0; q < Math.min(nw, s0 + 48); q++) o[r * wide + q + 6] = Math.min(1, Math.max(0, (t[r * nw + q] - lo) / den)); }
    const P = net(o, wide), ch = []; let l = 0; P.forEach((r, i) => { let m = 0; for (let c = 1; c < C; c++) if (r[c] > r[m]) m = c; if (m && m !== l) ch.push({ c: AB[m - 1], a: i, b: i }); else if (m) ch.at(-1).b = i; l = m; });
    const G = []; for (const c of ch) { const p = G.at(-1); if (p && c.a - p.at(-1).b <= 7) p.push(c); else G.push([c]); } return G.map(q => ({ s: q.map(c => c.c).join(''), at: q.map(c => [c.a * 2 / k, (c.b * 2 + 2) / k]) }));
  }
  function tight(g, w, h, x0, x1, y0, y1) { // 글자 획의 위아래 끝
    x0 = Math.max(0, x0 | 0); x1 = Math.min(w, Math.ceil(x1)); y0 = Math.max(0, y0 | 0); y1 = Math.min(h, Math.ceil(y1)); const v = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v.push(g[y * w + x]); if (!v.length) return null; v.sort((a, b) => a - b); const th = (v[v.length * .3 | 0] + v[v.length * .985 | 0]) / 2, on = []; for (let y = y0; y < y1; y++) { let n = 0; for (let x = x0; x < x1; x++) if (g[y * w + x] > th) n++; on.push(n > 0 && n < (x1 - x0) * .9); }
    const mid = on.length >> 1; let c = -1; for (let d = 0; d <= mid; d++) { if (on[mid - d]) { c = mid - d; break; } if (on[mid + d]) { c = mid + d; break; } } if (c < 0) return null; let a = c, b = c; while (a > 0 && on[a - 1]) a--; while (b < on.length - 1 && on[b + 1]) b++; return [y0 + a, y0 + b + 1];
  }
  // src 안의 범위 r에서 field를 찾는다. 결과: 확신 순으로 정렬한 후보
  async function find(src, r, field, dMin, dMax) {
    let tick = performance.now();
    const c = crop(src, r), g = gray(c), w = c.width, h = c.height, out = []; dMax = Math.min(dMax || h * .95, h); dMin = Math.max(7, dMin || h * .17);
    for (let d = dMin; d <= dMax * 1.01; d *= 1.5) { const bh = Math.min(h * 1.6, d * 1.75); for (let y = (h < bh ? (h - bh) / 2 : 0); y <= Math.max(0, h - bh) + 1; y += Math.max(1, d * .55)) { if (performance.now() - tick > 60) { await new Promise(r => setTimeout(r)); tick = performance.now(); } for (const q of line(g, w, h, y, bh)) { RX[field].lastIndex = 0; let m; while (m = RX[field].exec(q.s)) {
      const i = m.index, j = i + m[0].length - 1; if (field !== 'stage' && field !== 'xp' && (/[-\/]/.test(q.s) || m[0].length !== q.s.length)) continue; if (/\d/.test(q.s[i - 1] || '') || /\d/.test(q.s[j + 1] || '')) continue;
      const xa = q.at[i][0] - d * .3, xb = q.at[j][1] + d * .3, yy = tight(g, w, h, xa, xb, y, y + bh); if (!yy) continue; const dh = yy[1] - yy[0]; if (dh < 5 || dh > bh) continue;
      const f = (l, rr) => ({ x: xa + d * .3 - dh * l, y: yy[0] - dh * .4, w: xb - xa - d * .6 + dh * (l + rr), h: dh * 1.8 }), b = f(.45, .45), v = read(sub(c, b), field); if (!v.value || v.conf < 80) continue;
      const seen = out.find(o => o.value === v.value && Math.abs(o.box.x + o.box.w / 2 - b.x - b.w / 2) < dh * 1.2 && Math.abs(o.box.y - b.y) < dh); const it = { value: v.value, conf: v.conf, dh, n: m[0].length, box: b, hits: 1 }; if (seen) { seen.hits++; if (v.conf > seen.conf) Object.assign(seen, { conf: v.conf, box: b, dh }); } else out.push(it); } } } }
    // 27의 7만 잡힌 것처럼, 더 긴 숫자의 일부인 후보는 뺀다
    const part = (o, p) => p !== o && p.value.length > o.value.length && p.value.includes(o.value) && Math.abs(p.box.y - o.box.y) < o.dh && o.box.x + o.box.w / 2 > p.box.x && o.box.x + o.box.w / 2 < p.box.x + p.box.w, whole = out.filter(o => !out.some(p => part(o, p) && (p.hits += .5)));
    out.length = 0; out.push(...whole); out.forEach(o => { o.box = { x: o.box.x + r.x, y: o.box.y + r.y, w: o.box.w, h: o.box.h }; }); return out.sort((a, b) => b.hits * b.conf - a.hits * a.conf);
  }
  function sub(c, b) { const o = document.createElement('canvas'); o.width = Math.max(4, Math.round(b.w)); o.height = Math.max(4, Math.round(b.h)); const q = o.getContext('2d', { willReadFrequently: true }); q.drawImage(c, Math.round(b.x), Math.round(b.y), o.width, o.height, 0, 0, o.width, o.height); return o; }
  // 자릿수가 늘어나도 들어가도록 폭을 넓힌다
  function roomy(o, field) { const e = (CHARS[field] - o.n) * o.dh * .62, L = { xp: .5, stage: 0, gold: .12, level: 0 }[field], b = o.box; return { x: b.x - e * L, y: b.y, w: b.w + e, h: b.h }; }
  const changed = (g, p) => { if (!p || p.length !== g.length) return true; let n = 0; for (let i = 0; i < g.length; i++) if (Math.abs(g[i] - p[i]) > 24) n++; return n > Math.max(1, g.length * .004); };
  return { init, crop, gray, read, changed, find, roomy };
})();
