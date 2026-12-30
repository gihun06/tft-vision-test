const $ = id => document.getElementById(id), KEYS = Object.keys(FIELDS), video = $('v');
const S = { stream: null, n: 1, screens: [], fields: {}, target: null, frame: null, running: false, busy: false, casts: [], log: [], samples: [], loaded: [], m: null };
const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; };
const store = { get() { try { return JSON.parse(localStorage.getItem('regions2')); } catch { return null; } }, set(v) { try { localStorage.setItem('regions2', JSON.stringify(v)); } catch { } } };
// 게임 화면 안에서의 대략적인 위치. 실제 화면 한 장을 보고 잡은 값이라 확인이 필요하다
const GUESS = { stage: { x: .388, y: .002, w: .034, h: .03 }, level: { x: .178, y: .813, w: .038, h: .033 }, xp: { x: .238, y: .814, w: .034, h: .031 }, gold: { x: .527, y: .81, w: .031, h: .036 } };

/* 1. 화면 고르기 */
$('share').onclick = async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) return say('이 브라우저는 화면 공유를 지원하지 않습니다. 최신 크롬이나 엣지로 열어 주세요.', true);
  let s;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false, monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude', surfaceSwitching: 'include' }); }
  catch (e) { return say(e.name === 'NotAllowedError' ? '화면 공유가 취소됐거나 이 PC에서 막혀 있습니다. 선택 창이 뜨지 않았다면 막혀 있는 것입니다.' : `화면 공유를 시작하지 못했습니다 (${e.name}).`, true); }
  if (s.getVideoTracks()[0].getSettings().displaySurface === 'monitor') { s.getTracks().forEach(t => t.stop()); return say('전체 화면이 선택되어 바로 중단했습니다. 방송 탭이나 창만 골라 주세요.', true); }
  begin(s);
};
$('demo').onclick = () => begin(Demo.start(), true);
$('stop').onclick = () => end('공유를 끝냈습니다.');
async function begin(stream, demo) {
  if (S.stream) { S.stream.getTracks().forEach(t => t.stop()); if (S.running) halt(); } if (!demo) Demo.stop(); S.demo = !!demo;
  S.stream = stream; stream.getVideoTracks()[0].onended = () => end('화면 공유가 끝났습니다.'); video.srcObject = stream; await video.play();
  while (!video.videoWidth) await new Promise(r => setTimeout(r, 50));
  try { await Reader.init(); } catch { return say('숫자 인식기를 불러오지 못했습니다. 새로고침한 뒤 다시 해 주세요.', true); }
  $('stop').hidden = false; $('s2').hidden = false; say(`화면을 받고 있습니다. ${video.videoWidth}×${video.videoHeight}`);
  const o = S.demo ? { n: 4, screens: Demo.screens, fields: Demo.fields } : store.get();
  if (o) { Object.assign(S, { n: o.n, screens: o.screens.map(r => ({ ...r })), fields: { ...o.fields }, target: null }); freeze(); } else { freeze(); setCount(1); }
}
function end(t) { if (S.running) halt(); S.stream?.getTracks().forEach(t => t.stop()); S.stream = null; Demo.stop(); $('stop').hidden = true; if (t) say(t); }

/* 2. 위치 */
const grid = n => n === 1 ? [{ x: 0, y: 0, w: 1, h: 1 }] : n === 2 ? [0, .5].map(x => ({ x, y: 0, w: .5, h: 1 })) : Demo.screens.map(r => ({ ...r }));
const grab = () => { const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0); return c; };
const area = (p, q, W, H) => ({ x: (p.x + q.x * p.w) * W, y: (p.y + q.y * p.h) * H, w: q.w * p.w * W, h: q.h * p.h * H });
function freeze() { S.frame = grab(); paint(); preview(); }
function setCount(n) { job++; $('found').textContent = ''; S.fields = {}; S.n = n; S.screens = []; S.target = 'p0'; paint(); preview(); }
document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => setCount(+b.dataset.n));
$('refreeze').onclick = () => S.stream && freeze();
const isP = t => /^p\d$/.test(t), targets = () => [...Array(S.n).keys()].map(i => 'p' + i).concat(KEYS);
const has = t => isP(t) ? !!S.screens[+t[1]] : !!S.fields[t], label = t => isP(t) ? `방송 ${+t[1] + 1}의 게임 화면` : FIELDS[t];
const ready = () => targets().filter(t => t !== 'xp').every(has), nextTarget = () => targets().find(t => isP(t) && !has(t)) || null;
const view = () => S.target && !isP(S.target) && S.screens[0] ? S.screens[0] : { x: 0, y: 0, w: 1, h: 1 };
let drag = null;
function placed() { if (S.screens.filter(Boolean).length !== S.n) return; for (const k of KEYS) S.fields[k] ||= { ...GUESS[k] }; locate(); }
/* 화면에서 숫자 자리를 스스로 찾는다. 경험치(12/20)가 가장 알아보기 쉬워 먼저 찾고, 그 왼쪽에서 레벨을 찾는다 */
let job = 0; const toField = (b, p, W, H) => ({ x: (b.x / W - p.x) / p.w, y: (b.y / H - p.y) / p.h, w: b.w / W / p.w, h: b.h / H / p.h });
async function locate() {
  const F = S.frame, p = S.screens[0], me = ++job; if (!F || !p) return; const W = F.width, H = F.height, sh = p.h * H, got = {}, t = m => { if (me === job) $('found').textContent = m; };
  const seek = async (k, x0, y0, x1, y1, a, b, near) => { const r = area(p, { x: Math.max(0, x0), y: Math.max(0, y0), w: x1 - Math.max(0, x0), h: y1 - Math.max(0, y0) }, W, H), c = await Reader.find(F, r, k, a * sh, b * sh); if (near) c.sort((m, n) => near(m) - near(n)); return c[0] || null; };
  t('숫자 자리를 찾고 있습니다.'); let xp = await seek('xp', .14, .8, .36, .862, .011, .022); if (me !== job) return;
  if (!xp) { t('처음 자리에 없어 더 넓게 찾고 있습니다. 10초쯤 걸립니다.'); xp = await seek('xp', 0, .74, .5, .96, .011, .024); if (me !== job) return; }
  if (xp) { got.xp = xp; const q = toField(xp.box, p, W, H), dh = xp.dh / sh, u = dh * sh / (p.w * W); got.level = await seek('level', q.x - 9 * u, q.y - dh, q.x + .2 * u, q.y + q.h + dh, dh * .8, dh * 2, o => Math.abs(xp.box.x - o.box.x) / o.hits); if (me !== job) return;
    got.gold = await seek('gold', Math.max(.38, q.x + 8 * u), q.y - dh, .66, q.y + q.h + dh, dh * .9, dh * 2, o => Math.abs((o.box.x / W - p.x) / p.w - .535) / Math.sqrt(o.hits)); }
  else { got.level = await seek('level', .16, .8, .24, .86, .013, .026); got.gold = await seek('gold', .5, .8, .58, .86, .013, .026); }
  if (me !== job) return; got.stage = await seek('stage', .33, 0, .48, .05, .012, .026); if (me !== job) return;
  for (const k of KEYS) if (got[k]) S.fields[k] = toField(Reader.roomy(got[k], k), p, W, H);
  const no = KEYS.filter(k => !got[k]).map(k => FIELDS[k]); t(no.length ? `${no.join(', ')}은(는) 못 찾았습니다. 그 항목을 누르고 숫자 주변을 네모로 그려 주세요. 넉넉하게 그려도 됩니다.` : '네 가지 숫자를 모두 찾았습니다. 아래 값이 맞는지만 확인하세요.'); S.target = null; paint(); preview();
}
async function snap(k) { // 손으로 그린 네모 안에서 숫자를 찾아 딱 맞춘다
  const F = S.frame, p = S.screens[0], me = ++job, a = area(p, S.fields[k], F.width, F.height); $('found').textContent = '네모 안에서 숫자를 찾고 있습니다.'; const c = (await Reader.find(F, a, k))[0]; if (me !== job) return;
  if (c) S.fields[k] = toField(Reader.roomy(c, k), p, F.width, F.height); $('found').textContent = c ? `${FIELDS[k]} ${c.value}을(를) 찾아 네모를 맞췄습니다.` : `네모 안에서 ${FIELDS[k]} 숫자를 찾지 못했습니다. 숫자가 보이는 장면인지 확인하고, 그래도 안 되면 아래 "안 읽히는 부분 그림 저장"을 눌러 보내 주세요.`; paint(); preview();
}
$('auto2').onclick = () => { if (S.stream && S.screens[0]) { freeze(); locate(); } };
// 게임 아래쪽 띠와 네 칸 주변만 잘라 그림 한 장으로 만든다
$('diag').onclick = () => {
  const F = S.frame, p = S.screens[0]; if (!F || !p) return; const L = [{ x: 0, y: .78, w: .7, h: .12 }, { x: .3, y: 0, w: .25, h: .06 }, ...KEYS.filter(k => S.fields[k]).map(k => { const f = S.fields[k]; return { x: Math.max(0, f.x - f.w), y: Math.max(0, f.y - f.h), w: f.w * 3, h: f.h * 3 }; })].map(q => Reader.crop(F, area(p, q, F.width, F.height)));
  const c = el('canvas', { width: Math.max(...L.map(q => q.width)), height: L.reduce((a, q) => a + q.height + 6, 0) }), g = c.getContext('2d'); g.fillStyle = '#f0f'; g.fillRect(0, 0, c.width, c.height); let y = 0; for (const q of L) { g.drawImage(q, 0, y); y += q.height + 6; } el('a', { href: c.toDataURL(), download: 'tft-check.png' }).click();
};
function paint() {
  const c = $('pick'), g = c.getContext('2d'), v = view(), F = S.frame; if (!F) return;
  c.width = 1600; c.height = Math.round(1600 * v.h * F.height / (v.w * F.width)); g.imageSmoothingQuality = 'high'; g.drawImage(F, v.x * F.width, v.y * F.height, v.w * F.width, v.h * F.height, 0, 0, c.width, c.height);
  const box = (r, col, t) => { const x = (r.x - v.x) / v.w * c.width, y = (r.y - v.y) / v.h * c.height, h = r.h / v.h * c.height; g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(x, y, r.w / v.w * c.width, h); if (t) { g.font = 'bold 22px sans-serif'; g.fillStyle = col; g.fillText(t, x, y > 30 ? y - 8 : y + h + 24); } };
  S.screens.forEach((p, i) => { if (!p) return; if (v.w === 1) box(p, '#ff5a2c'); KEYS.forEach(k => { const f = S.fields[k]; if (f) box({ x: p.x + f.x * p.w, y: p.y + f.y * p.h, w: f.w * p.w, h: f.h * p.h }, k === S.target ? '#fff' : '#ffd400', i ? '' : FIELDS[k]); }); });
  if (drag) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(drag.x, drag.y, drag.w, drag.h); }
  document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === S.n));
  $('targets').replaceChildren(...targets().map(t => { const b = el('button', { textContent: label(t), className: has(t) ? 'done' : '', disabled: !isP(t) && !S.screens[0], onclick: () => { S.target = t; paint(); } }); b.setAttribute('aria-pressed', t === S.target); return b; }));
  if (S.target === 'p0' && !S.screens.length) $('targets').append(el('button', { id: 'auto', textContent: S.n === 1 ? '화면 전체가 게임입니다' : `똑같이 ${S.n}등분`, onclick: () => { S.screens = grid(S.n); S.target = null; placed(); paint(); preview(); } }));
  $('guide').textContent = !S.target ? '노란 네모가 숫자를 감싸는지 보세요. 아니면 항목을 누르고 다시 그리면 됩니다.' : isP(S.target) ? `${label(S.target)}만 감싸도록 끌어서 네모를 그리세요. 바깥쪽 채팅창과 여백은 빼 주세요.` : { stage: '3-2 같은 스테이지 숫자 주변을 넉넉하게 그리세요. 스테이지 2 이후 장면이어야 합니다.', gold: '골드 숫자 주변을 넉넉하게 그리세요. 프로그램이 숫자에 맞춥니다.', level: '레벨 숫자 주변을 넉넉하게 그리세요. 프로그램이 숫자에 맞춥니다.', xp: '레벨 옆의 12/20 같은 경험치 숫자 주변을 넉넉하게 그리세요. 이것만 읽혀도 레벨을 알 수 있습니다.' }[S.target];
  $('s3').hidden = $('s4').hidden = !ready(); if (ready() && !S.demo) store.set({ n: S.n, screens: S.screens, fields: S.fields });
}
function preview() {
  const F = S.frame, o = []; if (F) for (let i = 0; i < S.n; i++) if (S.screens[i]) for (const k of KEYS) { if (!S.fields[k]) continue; const c = Reader.crop(F, area(S.screens[i], S.fields[k], F.width, F.height)), r = Reader.read(c, k), d = el('div', { className: 'pv' + (r.value ? '' : ' bad') }, el('small', { textContent: `${S.n > 1 ? `방송 ${i + 1} ` : ''}${FIELDS[k]}` }), el('img', { src: c.toDataURL(), alt: '' }), el('b', { textContent: r.value ?? '못 읽음' })); if (c.height < 13) d.append(el('small', { textContent: '너무 작습니다. 방송을 키우세요.' })); o.push(d); }
  $('preview').replaceChildren(...o);
}
const at = e => { const c = $('pick'), b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
$('pick').onpointerdown = e => { if (!S.target) return; const [x, y] = at(e); drag = { x0: x, y0: y, x, y, w: 0, h: 0 }; $('pick').setPointerCapture(e.pointerId); };
$('pick').onpointermove = e => { if (!drag) return; const [x, y] = at(e); Object.assign(drag, { x: Math.min(x, drag.x0), y: Math.min(y, drag.y0), w: Math.abs(x - drag.x0), h: Math.abs(y - drag.y0) }); paint(); };
$('pick').onpointerup = () => {
  const d = drag; drag = null; if (!d) return; if (d.w < 6 || d.h < 6) return paint(); const c = $('pick'), v = view(), r = { x: v.x + d.x / c.width * v.w, y: v.y + d.y / c.height * v.h, w: d.w / c.width * v.w, h: d.h / c.height * v.h };
  if (isP(S.target)) { S.screens[+S.target[1]] = r; placed(); S.target = nextTarget(); } else { const p = S.screens[0]; const k = S.target; S.fields[k] = { x: (r.x - p.x) / p.w, y: (r.y - p.y) / p.h, w: r.w / p.w, h: r.h / p.h }; paint(); preview(); return snap(k); } paint(); preview();
};

/* 3. 기록 */
const timer = new Worker('timer.js'); timer.onmessage = tick;
$('run').onclick = () => {
  if (S.running) return halt();
  if (S.casts.length !== S.n || S.wasDemo !== S.demo) { S.casts = [...Array(S.n)].map((_, i) => new Tracker(i + 1, e => S.log.push(e))); S.log = []; S.samples = []; cur = null; S.m = { t0: performance.now(), startedAt: new Date().toISOString(), ticks: 0, skipped: 0, reads: 0, empty: 0, ms: 0, tests: 0, hits: 0, miss: [] }; S.wasDemo = S.demo; cards(); }
  S.cache = S.casts.map(() => ({})); S.running = true; $('run').textContent = '기록 멈추기'; $('s5').hidden = $('s6').hidden = false; nextCard(); timer.postMessage(500);
};
function halt() { S.running = false; timer.postMessage(0); $('run').textContent = '이어서 기록'; report(); }
const now = () => +((performance.now() - S.m.t0) / 1000).toFixed(1);
function tick() {
  if (!S.running || !video.videoWidth) return; const m = S.m; if (S.busy) return void m.skipped++; S.busy = true; const t0 = performance.now(), f = grab(), T = S.demo ? structuredClone(Demo.truth) : null; m.ticks++; let any = false;
  for (let i = 0; i < S.n; i++) { const vals = {};
    for (const k of KEYS) { if (!S.fields[k]) continue; const c = Reader.crop(f, area(S.screens[i], S.fields[k], f.width, f.height)), g = Reader.gray(c), h = S.cache[i][k] ||= {};
      if (Reader.changed(g, h.g)) { h.g = g; h.r = Reader.read(c, k); m.reads++; if (!h.r.value) m.empty++; if (T) { m.tests++; h.r.value === T[i][k] ? m.hits++ : m.miss.push([k, T[i][k], h.r.raw]); } const id = h.r.value ?? '?' + h.r.raw; if (id !== h.id && S.samples.length < 500) { h.id = id; S.samples.push({ i, k, value: h.r.value, raw: h.r.raw, url: c.toDataURL() }); if (!cur) nextCard(); } }
      vals[k] = h.r.value; }
    for (const k of ['stage', 'gold', 'xp', 'level']) any = S.casts[i].feed(k, k === 'level' ? S.casts[i].levelFrom(vals[k]) : vals[k], now()) || any; }
  if (any) S.casts.forEach(draw); m.ms += performance.now() - t0; S.busy = false; const s = Math.round(now()); $('clock').textContent = `${s / 60 | 0}분 ${s % 60}초 · 한 번 읽는 데 ${(m.ms / m.ticks / 1000).toFixed(2)}초`;
  const off = m.reads > 40 && m.empty / m.reads > .4; $('warn').hidden = !off; if (off) $('warn').textContent = '못 읽는 숫자가 많습니다. 2번에서 "장면 다시 잡기"를 누르고 네모 위치를 확인해 주세요.';
}
function cards() {
  $('live').replaceChildren(...S.casts.map((k, i) => {
    const f = (name, key, cls, type = 'text') => { const n = el('input', { type, id: `${key}${i}`, autocomplete: 'off', onchange: e => { k.setInfo(key, e.target.value.trim()); draw(k); } }); if (type === 'number') { n.min = 1; n.max = 100; } return el('label', { className: cls }, name, n); };
    const sel = el('select', { id: `place${i}` }, el('option', { value: '', textContent: '순위' }), ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => el('option', { value: n, textContent: `${n}등` })));
    const done = el('button', { textContent: '판 끝내기', onclick: () => { k.end(+sel.value || null); sel.value = ''; $(`deck${i}`).value = $(`hp${i}`).value = ''; draw(k); decks(); report(); } });
    return el('div', { className: 'cast', id: `cast${i}` }, el('div', { className: 'nums' }, ...KEYS.map(q => el('div', {}, el('small', { textContent: `${S.n > 1 && q === 'stage' ? `방송 ${i + 1} · ` : ''}${FIELDS[q]}` }), el('b', { id: `v${i}${q}`, textContent: '-' })))), el('div', { className: 'inp' }, f('선수', 'player', 'num2'), f('지금 덱 (바뀌면 다시 입력)', 'deck', 'deck'), f('체력', 'hp', 'num', 'number'), el('label', {}, '최종 순위', sel), done), el('div', { className: 'flow', id: `flow${i}` }));
  })); S.casts.forEach(draw);
}
function draw(k) {
  const i = k.id - 1; KEYS.forEach(q => $(`v${i}${q}`).textContent = k.cur[q] ?? '-'); const g = k.game || k.games.at(-1), box = $(`flow${i}`); if (!g || !g.rounds.length) return box.replaceChildren(el('p', { className: 'none', textContent: '스테이지가 바뀌면 기록이 쌓입니다.' }));
  const R = g.rounds, W = 640, HH = 210, x = n => 34 + n * (W - 50) / Math.max(12, R.length), bw = Math.min(26, (W - 50) / Math.max(12, R.length) - 5), y = v => 165 - Math.min(100, v) * 1.4, X = [];
  for (const v of [0, 50, 100]) X.push(`<line x1="30" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#d5d5d2"/><text x="24" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
  R.forEach((r, n) => { const a = r.gold0 ?? 0, b = r.gold1 ?? 0, up = g.levels.filter(l => l.stage === r.stage).at(-1); X.push(`<rect x="${x(n)}" y="${y(a)}" width="${bw}" height="${165 - y(a)}" fill="#dedcd4"/><rect x="${x(n)}" y="${y(b)}" width="${bw}" height="${165 - y(b)}" fill="#141414"/>`); if (up) X.push(`<text x="${x(n) + bw / 2}" y="${y(Math.max(a, b)) - 6}" text-anchor="middle" class="up">${+up.to}렙</text>`); if (R.length < 20 || n % 2 === 0) X.push(`<text x="${x(n) + bw / 2}" y="183" text-anchor="middle">${r.stage}</text>`); });
  X.push(`<text x="34" y="204">연한 막대: 라운드 시작 골드, 검은 막대: 쓰고 남은 골드</text>`); const w = el('div'); w.innerHTML = `<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="라운드별 골드와 레벨업">${X.join('')}</svg>`;
  const M = moments(g); box.replaceChildren(w, el('ol', {}, ...(M.length ? M.map(m => el('li', { className: m.type }, el('strong', { textContent: m.s }), el('span', { textContent: m.text + (m.hp ? ` (체력 ${m.hp})` : '') }), el('span', { textContent: m.gold }))) : [el('li', { className: 'none' }, '', '아직 레벨업이나 큰 지출이 없습니다.', '')])));
}

/* 4. 덱별 */
const allGames = () => S.loaded.concat(...S.casts.map(k => k.games));
function decks() { const D = byDeck(allGames()); $('decks').replaceChildren(el('thead', {}, el('tr', {}, ...['덱', '판', '평균 순위', '6렙', '7렙', '8렙', '9렙', '첫 집중 사용'].map(t => el('th', { textContent: t })))), el('tbody', {}, ...(D.length ? D.map(d => el('tr', {}, ...[d.deck, d.n, d.place, ...d.lv, d.roll].map(t => el('td', { textContent: t })))) : [el('tr', {}, el('td', { colSpan: 8, className: 'none', textContent: '판을 끝내면 여기에 쌓입니다.' }))]))); }
$('load').onchange = async e => { let n = 0, bad = 0, dup = 0; for (const f of e.target.files) try { const j = JSON.parse(await f.text()); if (!Array.isArray(j.games)) throw 0; S.files ||= new Set(); const id = j.startedAt; if (S.files.has(id) || id === S.m?.startedAt || (j.demo && !S.demo)) { dup++; continue; } S.files.add(id); S.loaded.push(...j.games.filter(g => Array.isArray(g.rounds) && Array.isArray(g.levels) && Array.isArray(g.decks))); n++; } catch { bad++; } $('loaded').textContent = `파일 ${n}개를 더했습니다.${bad ? ` ${bad}개는 이 페이지의 기록이 아닙니다.` : ''}${dup ? ` ${dup}개는 이미 들어 있거나 연습 기록이라 뺐습니다.` : ''}`; e.target.value = ''; decks(); };

/* 5. 정확도 */
let cur = null;
function nextCard() {
  const seen = k => S.samples.filter(s => s.k === k && s.mark).length, q = S.samples.filter(s => !s.mark).sort((a, b) => seen(a.k) - seen(b.k)), same = q.filter(s => s.k === q[0].k); cur = same[Math.random() * same.length | 0] || null;
  $('cimg').hidden = !cur; if (cur) $('cimg').src = cur.url; $('cfield').textContent = cur ? FIELDS[cur.k] : '아직 확인할 숫자가 없습니다'; $('cval').textContent = cur ? cur.value ?? '못 읽음' : ''; $('fix').hidden = true; ['ok', 'no', 'na'].forEach(b => $(b).disabled = !cur);
  const a = tally(); $('score').textContent = a.n ? `${a.n}개 확인, ${a.ok}개 맞음 (${pct(a.ok, a.n)})` : ''; if (S.m) report();
}
const pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '-', tally = k => { const s = S.samples.filter(s => (!k || s.k === k) && (s.mark === 'ok' || s.mark === 'no')); return { n: s.length, ok: s.filter(s => s.mark === 'ok').length }; };
$('ok').onclick = () => { cur.mark = 'ok'; nextCard(); }; $('na').onclick = () => { cur.mark = 'na'; nextCard(); };
$('no').onclick = () => { $('fix').hidden = false; $('right').value = ''; $('right').focus(); };
$('fix').onsubmit = e => { e.preventDefault(); cur.mark = 'no'; cur.right = $('right').value.trim(); nextCard(); };

/* 6. 저장 */
function report() {
  const m = S.m, p = S.screens[0], games = allGames().length;
  $('sum').textContent = [`[TFT 운영 기록]${S.demo ? ' 연습 화면' : ''}`, `받은 화면: ${video.videoWidth}×${video.videoHeight}, 방송 ${S.n}개, 방송 하나당 너비 약 ${Math.round(p.w * video.videoWidth)}픽셀`, `기록 시간: ${Math.round(now() / 60)}분, 끝난 판 ${games}개`, `못 읽은 비율: ${pct(m.empty, m.reads)} (${m.empty}/${m.reads}), 한 번 읽는 데 ${(m.ms / Math.max(1, m.ticks) / 1000).toFixed(2)}초`, ...KEYS.map(k => { const t = tally(k), bad = S.samples.filter(s => s.k === k && s.mark === 'no').slice(0, 5).map(s => `${s.right || '?'}을(를) ${s.value ?? s.raw ?? ''}(으)로`); return `${FIELDS[k]}: ${t.n ? `${t.ok}/${t.n}` : '확인 안 함'}${bad.length ? ` · ${bad.join(', ')}` : ''}`; })].join('\n');
}
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('sum').textContent); $('copy').textContent = '복사했습니다'; } catch { getSelection().selectAllChildren($('sum')); $('copy').textContent = '선택했습니다. Ctrl+C를 누르세요'; } setTimeout(() => $('copy').textContent = '결과 복사', 2500); };
$('save').onclick = () => {
  const d = new Date(), z = n => String(n).padStart(2, 0), img = $('withimg').checked;
  const out = { version: 2, startedAt: S.m.startedAt, savedAt: d.toISOString(), demo: S.demo, summary: $('sum').textContent, regions: { n: S.n, screens: S.screens, fields: S.fields }, games: S.casts.flatMap(k => k.games), unfinished: S.casts.map(k => k.game).filter(Boolean), marks: S.samples.filter(s => s.mark).map(({ k, raw, value, mark, right, url }) => ({ k, raw, value, mark, right, ...(img && mark === 'no' ? { url } : {}) })), events: S.log };
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })), download: `tft-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json` }); a.click();
};
decks();
