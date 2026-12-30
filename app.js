const $ = id => document.getElementById(id), KEYS = Object.keys(FIELDS), video = $('v');
const S = { stream: null, n: 4, screens: [], fields: {}, target: null, frame: null, running: false, busy: false, state: [], log: [], samples: [], marks: {}, m: null };
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; };
const store = { get() { try { return JSON.parse(localStorage.getItem('regions')); } catch { return null; } }, set(v) { try { localStorage.setItem('regions', JSON.stringify(v)); } catch { } } };

/* 1. 화면 고르기 */
$('share').onclick = async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) return say('이 브라우저는 화면 공유를 지원하지 않습니다. 최신 크롬이나 엣지로 열어 주세요.', true);
  let s;
  try {
    s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false, monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude', surfaceSwitching: 'include' });
  } catch (e) {
    return say(e.name === 'NotAllowedError' ? '화면 공유가 취소됐거나 이 PC에서 막혀 있습니다. 선택 창이 뜨지 않았다면 막혀 있는 것입니다.' : `화면 공유를 시작하지 못했습니다 (${e.name}).`, true);
  }
  if (s.getVideoTracks()[0].getSettings().displaySurface === 'monitor') { s.getTracks().forEach(t => t.stop()); return say('전체 화면이 선택되어 바로 중단했습니다. 방송 탭이나 창만 골라 주세요.', true); }
  begin(s);
};
$('demo').onclick = () => { S.n = 4; begin(Demo.start()); };
$('stop').onclick = () => end('공유를 끝냈습니다.');

async function begin(stream) {
  if (S.stream) end('');
  if (stream.getVideoTracks()[0] instanceof CanvasCaptureMediaStreamTrack) Demo.on = true; else Demo.stop();
  S.stream = stream; stream.getVideoTracks()[0].onended = () => end('화면 공유가 끝났습니다.');
  video.srcObject = stream; await video.play();
  while (!video.videoWidth) await new Promise(r => setTimeout(r, 50));
  $('stop').hidden = false; $('s2').hidden = false;
  say(`화면을 받고 있습니다. ${video.videoWidth}×${video.videoHeight}`);
  const old = Demo.on ? { n: 4, screens: Demo.screens, fields: Demo.fields } : store.get();
  if (old) Object.assign(S, { n: old.n, screens: old.screens.map(r => ({ ...r })), fields: { ...old.fields } });
  freeze(); if (!old) setCount(S.n); else { S.target = null; paint(); }
}
function end(t) {
  if (S.running) halt();
  S.stream?.getTracks().forEach(t => t.stop()); S.stream = null; video.srcObject = null; Demo.stop();
  $('stop').hidden = true; if (t) say(t);
  if (S.log.length || S.samples.length) report();
}

/* 2. 위치 표시 */
const grid = n => n === 1 ? [{ x: 0, y: 0, w: 1, h: 1 }] : n === 2 ? [0, .5].map(x => ({ x, y: 0, w: .5, h: 1 })) : [[0, 0], [.5, 0], [0, .5], [.5, .5]].map(([x, y]) => ({ x, y, w: .5, h: .5 }));
function freeze() { const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0); S.frame = c; paint(); }
function setCount(n) { S.n = n; S.screens = []; S.fields = {}; S.target = 'p0'; paint(); }
document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => setCount(+b.dataset.n));
$('refreeze').onclick = () => { if (S.stream) freeze(); };
const targets = () => [...Array(S.n).keys()].map(i => 'p' + i).concat(KEYS);
const has = t => t[0] === 'p' && t.length === 2 ? !!S.screens[+t[1]] : !!S.fields[t];
const label = t => t.length === 2 ? `방송 ${+t[1] + 1}의 게임 화면` : FIELDS[t].name;
const ready = () => targets().every(has);
const nextTarget = () => targets().find(t => !has(t)) || null;
// 지금 보여 줄 범위: 숫자를 고를 때는 첫 방송만 크게
const view = () => S.target && S.target.length > 2 && S.screens[0] ? S.screens[0] : { x: 0, y: 0, w: 1, h: 1 };
let drag = null;
function paint() {
  const c = $('pick'), g = c.getContext('2d'), v = view(), F = S.frame; if (!F) return;
  c.width = 1600; c.height = Math.round(1600 * (v.h * F.height) / (v.w * F.width));
  g.imageSmoothingQuality = 'high'; g.drawImage(F, v.x * F.width, v.y * F.height, v.w * F.width, v.h * F.height, 0, 0, c.width, c.height);
  const box = (r, col, t) => { const x = (r.x - v.x) / v.w * c.width, y = (r.y - v.y) / v.h * c.height; g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(x, y, r.w / v.w * c.width, r.h / v.h * c.height); if (t) { g.font = 'bold 22px sans-serif'; g.fillStyle = col; const ty = y > 30 ? y - 8 : y + r.h / v.h * c.height + 24; g.fillText(t, x, ty); } };
  S.screens.forEach((p, i) => { if (!p) return; if (v.w === 1 && v.h === 1) box(p, '#ff5a2c'); KEYS.forEach(k => { const f = S.fields[k]; if (f) box({ x: p.x + f.x * p.w, y: p.y + f.y * p.h, w: f.w * p.w, h: f.h * p.h }, '#ffd400', i ? '' : FIELDS[k].name); }); });
  if (drag) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(drag.x, drag.y, drag.w, drag.h); }
  document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === S.n));
  $('targets').replaceChildren(...targets().map(t => { const b = document.createElement('button'); b.textContent = label(t); b.className = has(t) ? 'done' : ''; b.setAttribute('aria-pressed', t === S.target); b.disabled = t.length > 2 && !S.screens[0]; b.onclick = () => { S.target = t; paint(); }; return b; }));
  if (S.target === 'p0' && S.n > 1 && !S.screens.length) { const b = document.createElement('button'); b.textContent = `화면을 똑같이 ${S.n}등분`; b.id = 'auto'; b.onclick = () => { S.screens = grid(S.n); S.target = nextTarget(); paint(); }; $('targets').append(b); }
  $('guide').textContent = !S.target ? '표시가 끝났습니다. 아래에서 읽기를 시작하세요.' : S.target.length === 2 ? `${label(S.target)}만 감싸도록 끌어서 네모를 그리세요. 캠과 채팅창은 빼 주세요.` : `${label(S.target)} 숫자를 바짝 감싸도록 네모를 그리세요. 아이콘은 빼고, 두세 자리도 들어갈 만큼만 넓게 잡으세요.${S.target === 'stage' ? ' 스테이지 2 이후 장면에서 표시해야 위치가 맞습니다.' : ''}`;
  $('s3').hidden = !ready(); if (ready() && !Demo.on) store.set({ n: S.n, screens: S.screens, fields: S.fields });
}
const at = e => { const c = $('pick'), b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
$('pick').onpointerdown = e => { if (!S.target) return; const [x, y] = at(e); drag = { x0: x, y0: y, x, y, w: 0, h: 0 }; $('pick').setPointerCapture(e.pointerId); };
$('pick').onpointermove = e => { if (!drag) return; const [x, y] = at(e); Object.assign(drag, { x: Math.min(x, drag.x0), y: Math.min(y, drag.y0), w: Math.abs(x - drag.x0), h: Math.abs(y - drag.y0) }); paint(); };
$('pick').onpointerup = () => {
  const d = drag; drag = null; if (!d) return; if (d.w < 6 || d.h < 6) return paint();
  const c = $('pick'), v = view(), r = { x: v.x + d.x / c.width * v.w, y: v.y + d.y / c.height * v.h, w: d.w / c.width * v.w, h: d.h / c.height * v.h };
  if (S.target.length === 2) S.screens[+S.target[1]] = r;
  else { const p = S.screens[0]; S.fields[S.target] = { x: (r.x - p.x) / p.w, y: (r.y - p.y) / p.h, w: r.w / p.w, h: r.h / p.h }; }
  S.target = nextTarget(); paint();
};

/* 3. 읽기 */
const timer = new Worker('timer.js');
timer.onmessage = tick;
$('run').onclick = async () => {
  if (S.running) { halt(); return report(); }
  $('run').disabled = true; $('run').textContent = '준비하는 중';
  try { await Vision.init(); } catch (e) { $('run').disabled = false; $('run').textContent = '읽기 시작'; $('warn').hidden = false; $('warn').textContent = '글자 인식 프로그램을 불러오지 못했습니다. 이 PC의 인터넷 제한 때문일 수 있습니다.'; return; }
  S.state = [...Array(S.n)].map(() => Object.fromEntries(KEYS.map(k => [k, { value: null, cand: null, sig: null }])));
  cur = null; S.log = []; S.samples = []; S.marks = {}; S.m = { t0: Date.now(), ticks: 0, skipped: 0, reads: 0, empty: 0, ms: 0, hidden: 0, size: `${video.videoWidth}×${video.videoHeight}`, tests: 0, hits: 0 };
  $('live').innerHTML = '<thead><tr><th>방송</th>' + KEYS.map(k => `<th>${FIELDS[k].name}</th>`).join('') + '</tr></thead><tbody>' + S.state.map((_, i) => `<tr><th>${i + 1}</th>${KEYS.map(k => `<td><b id="v${i}${k}">·</b> <img id="i${i}${k}" alt=""></td>`).join('')}</tr>`).join('') + '</tbody>';
  S.running = true; $('run').disabled = false; $('run').textContent = '읽기 멈추기'; $('s4').hidden = false; $('s5').hidden = true; nextCard(); timer.postMessage(1000);
};
function halt() { S.running = false; S.m.end = Date.now(); timer.postMessage(0); $('run').textContent = '다시 읽기'; }
function commit(i, k, r) {
  const st = S.state[i][k]; if (!r.value || r.value === st.value) return;
  S.log.push({ t: +((Date.now() - S.m.t0) / 1000).toFixed(1), p: i + 1, k, from: st.value, to: r.value, conf: r.conf }); st.value = r.value; $(`v${i}${k}`).textContent = r.value;
}
async function tick() {
  if (!S.running) return; const m = S.m;
  if (document.hidden) { m.hidden++; $('warn').hidden = false; $('warn').textContent = '이 페이지가 가려지면 읽기가 느려질 수 있습니다. 방송과 다른 창에 나란히 띄워 주세요.'; }
  if (S.busy) { m.skipped++; return; }
  S.busy = true; const t0 = performance.now();
  try {
    const W = video.videoWidth, H = video.videoHeight, f = document.createElement('canvas'); f.width = W; f.height = H;
    f.getContext('2d').drawImage(video, 0, 0); const truth = Demo.on ? structuredClone(Demo.truth) : null; m.ticks++;
    for (const k of KEYS) for (let i = 0; i < S.n; i++) {
      const p = S.screens[i], q = S.fields[k], st = S.state[i][k];
      const c = Vision.crop(f, { x: (p.x + q.x * p.w) * W, y: (p.y + q.y * p.h) * H, w: q.w * p.w * W, h: q.h * p.h * H });
      const [ch, sig] = Vision.changed(c, st.sig);
      if (ch) {
        st.sig = sig; const r = await Vision.read(c, k); m.reads++; if (!r.value) m.empty++;
        if (truth) { m.tests++; if (r.value === truth[i][k]) m.hits++; else (m.miss ||= []).push([k, truth[i][k], r.raw]); }
        // 배경이 계속 움직이는 방송도 있어, 두 번 연속 같은 값이면 확정한다
        const same = st.cand && st.cand.value === r.value; st.cand = r; if (same) commit(i, k, r);
        const url = c.toDataURL(); $(`i${i}${k}`).src = url;
        if (S.samples.length < 400 && st.shown !== (r.value ?? r.raw)) { st.shown = r.value ?? r.raw; S.samples.push({ i, k, value: r.value, raw: r.raw, url }); if (!cur) nextCard(); }
      } else if (st.cand) { commit(i, k, st.cand); st.cand = null; } // 같은 그림이 1초 이상 유지됨
    }
  } catch (e) { m.err = String(e); console.error(e); }
  m.ms += performance.now() - t0; S.busy = false; if (S.running || !m.shown) stats();
}
function stats() {
  const m = S.m, sec = Math.round((Date.now() - m.t0) / 1000); $('clock').textContent = `${Math.floor(sec / 60)}분 ${sec % 60}초`;
  const d = [['한 번 처리 시간', `${(m.ms / Math.max(1, m.ticks) / 1000).toFixed(2)}초`], ['놓친 비율', `${pct(m.skipped, m.skipped + m.ticks)}`], ['못 읽은 비율', `${pct(m.empty, m.reads)}`], ['기록된 변화', `${S.log.length}건`]];
  $('stats').innerHTML = d.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
const pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '-';

/* 4. 채점 */
let cur = null; const queue = () => S.samples.filter(s => !s.mark);
function nextCard() {
  const seen = k => S.samples.filter(s => s.k === k && s.mark).length;
  const q = queue().sort((a, b) => seen(a.k) - seen(b.k)); // 세 항목을 고르게
  cur = q.length ? q[Math.floor(Math.random() * Math.min(q.length, q.filter(s => s.k === q[0].k).length))] : null;
  $('cimg').hidden = !cur; if (cur) $('cimg').src = cur.url; $('cfield').textContent = cur ? `${FIELDS[cur.k].name} · 방송 ${cur.i + 1}` : '아직 채점할 숫자가 없습니다'; $('cval').textContent = cur ? cur.value ?? '못 읽음' : '';
  ['ok', 'no', 'na'].forEach(b => $(b).disabled = !cur);
  const a = tally(); $('score').textContent = a.n ? `${a.n}개 채점, ${a.ok}개 맞음 (${pct(a.ok, a.n)})` : '';
  if (!$('s5').hidden) report();
}
const tally = k => { const s = S.samples.filter(s => (!k || s.k === k) && (s.mark === 'ok' || s.mark === 'no')); return { n: s.length, ok: s.filter(s => s.mark === 'ok').length }; };
['ok', 'no', 'na'].forEach(b => $(b).onclick = () => { if (cur) { cur.mark = b; nextCard(); } });

/* 5. 결과 */
function report() {
  const m = S.m; if (!m) return; $('s5').hidden = false; const p = S.screens[0], a = tally();
  $('sum').textContent = [
    `[화면 숫자 인식 시험 결과]${Demo.on ? ' 연습 화면' : ''}`,
    `받은 화면: ${m.size || (m.size = `${video.videoWidth}×${video.videoHeight}`)}, 방송 ${S.n}개, 방송 하나당 약 ${Math.round(p.w * parseInt(m.size))}픽셀 너비`,
    `읽은 시간: ${Math.round(((m.end || Date.now()) - m.t0) / 1000)}초, 기록된 변화 ${S.log.length}건`,
    `한 번 처리 시간: ${(m.ms / Math.max(1, m.ticks) / 1000).toFixed(2)}초, 놓친 비율 ${pct(m.skipped, m.skipped + m.ticks)}`,
    `못 읽은 비율: ${pct(m.empty, m.reads)} (${m.empty}/${m.reads})`,
    `채점: ${a.n ? `${a.ok}/${a.n} (${pct(a.ok, a.n)})` : '아직 안 함'}`,
    ...KEYS.map(k => { const t = tally(k); return `  ${FIELDS[k].name}: ${t.n ? `${t.ok}/${t.n}` : '-'}`; }),
    ...(m.err ? [`오류: ${m.err}`] : [])
  ].join('\n');
}
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('sum').textContent); $('copy').textContent = '복사했습니다'; } catch { getSelection().selectAllChildren($('sum')); $('copy').textContent = '선택했습니다. Ctrl+C를 누르세요'; } setTimeout(() => $('copy').textContent = '결과 복사', 2500); };
$('save').onclick = () => {
  const r = v => +v.toFixed(5), box = b => ({ x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) }), d = new Date();
  const out = { version: 1, savedAt: d.toISOString(), summary: $('sum').textContent, regions: { n: S.n, screens: S.screens.map(box), fields: Object.fromEntries(KEYS.map(k => [k, box(S.fields[k])])) }, marks: S.samples.filter(s => s.mark).map(({ k, raw, value, mark }) => ({ k, raw, value, mark })), events: S.log };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })); a.download = `reading-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, 0)}${String(d.getDate()).padStart(2, 0)}.json`; a.click();
};
