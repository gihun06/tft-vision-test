// 화면 조각을 글자 인식에 맞게 다듬고 읽는다. 모든 처리는 브라우저 안에서 끝난다.
const FIELDS = {
  stage: { name: '스테이지', chars: '0123456789-', parse: s => { const m = s.match(/^([1-9])-?([1-7])$/); return m ? `${m[1]}-${m[2]}` : null; } },
  gold: { name: '골드', chars: '0123456789', parse: s => /^\d{1,3}$/.test(s) ? String(+s) : null },
  level: { name: '레벨', chars: '0123456789', parse: s => /^\d{1,2}$/.test(s) && +s >= 1 && +s <= 12 ? String(+s) : null }
};
const Vision = {
  worker: null,
  async init() {
    if (this.worker) return;
    const base = new URL('vendor/', location.href).href;
    this.worker = await Tesseract.createWorker('eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base.slice(0, -1),
      workerBlobURL: false, cacheMethod: 'none', gzip: true
    });
    await this.worker.setParameters({ tessedit_pageseg_mode: '7', user_defined_dpi: '200' });
  },
  // 원본 조각: 채점용 그림과 변화 감지에 쓴다
  crop(src, r) {
    const c = document.createElement('canvas');
    c.width = Math.max(4, Math.round(r.w)); c.height = Math.max(4, Math.round(r.h));
    c.getContext('2d', { willReadFrequently: true }).drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c;
  },
  changed(c, prev) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const sig = new Uint8Array(d.length / 4);
    for (let i = 0; i < sig.length; i++) sig[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    if (!prev || prev.length !== sig.length) return [true, sig];
    let n = 0;
    for (let i = 0; i < sig.length; i++) if (Math.abs(sig[i] - prev[i]) > 40) n++;
    return [n > Math.max(3, sig.length * 0.012), sig];
  },
  prepare(c, H = 56) {
    const pad = 22, k = H / c.height, w = Math.max(8, Math.round(c.width * k));
    const o = document.createElement('canvas'); o.width = w + pad * 2; o.height = H + pad * 2;
    const g = o.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(c, pad, pad, w, H);
    const im = g.getImageData(pad, pad, w, H), d = im.data, n = w * H, L = new Uint8Array(n), hist = new Float64Array(256);
    for (let i = 0; i < n; i++) { L[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); hist[L[i]]++; }
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wb = 0, sb = 0, best = 0, th = 127;
    for (let t = 0; t < 256; t++) { wb += hist[t]; if (!wb || wb === n) continue; sb += t * hist[t]; const v = wb * (n - wb) * (sb / wb - (sum - sb) / (n - wb)) ** 2; if (v > best) { best = v; th = t; } }
    let light = 0; for (let i = 0; i < n; i++) if (L[i] > th) light++;
    const flip = light > n * 0.6; // 밝은 바탕에 어두운 글자
    // 완전 흑백 대신 경계만 부드럽게 남겨 작은 글자의 모양을 지킨다
    for (let i = 0; i < n; i++) { let v = 255 - Math.max(0, Math.min(255, (L[i] - th) * 4 + 128)); if (flip) v = 255 - v; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.putImageData(im, pad, pad);
    return o;
  },
  async read(c, field) {
    const f = FIELDS[field];
    if (this.last !== field) { await this.worker.setParameters({ tessedit_char_whitelist: f.chars }); this.last = field; }
    const once = async H => { const { data } = await this.worker.recognize(this.prepare(c, H)); const raw = data.text.replace(/\s/g, ''); return { raw, value: f.parse(raw), conf: Math.round(data.confidence) }; };
    let r = await once(56);
    // '11', '4-4'처럼 같은 숫자가 겹치면 한 글자를 빠뜨리는 버릇이 있어, 의심되면 다른 크기로 다시 읽는다
    if (!r.value || r.raw.length < 2) for (const H of [36, 80]) { const q = await once(H); if (q.value && (!r.value || q.raw.length > r.raw.length && q.raw.includes(r.raw))) { r = q; break; } }
    return r;
  }
};
