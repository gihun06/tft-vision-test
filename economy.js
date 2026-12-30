// 읽은 숫자를 게임 규칙에 맞춰 거르고, 레벨업과 골드 사용 시점으로 바꾼다.
const FIELDS = { stage: '스테이지', gold: '골드', level: '레벨', xp: '경험치' };
const CUM = { 1: 0, 2: 2, 3: 4, 4: 10, 5: 20, 6: 40, 7: 76, 8: 136, 9: 204, 10: 272 }; // 세트 19 누적 경험치
const LV_OF = { 6: 3, 10: 4, 20: 5, 36: 6, 60: 7 }; // 필요 경험치만 봐도 레벨을 알 수 있는 구간
const HEAVY = 20, HOLD = 2, FIX = 16;
const sIdx = s => { const [a, b] = s.split('-').map(Number); return a * 10 + b; };
class Tracker {
  constructor(id, log) { this.id = id; this.log = log; this.info = { player: '', deck: '', hp: '' }; this.games = []; this.fresh(); }
  fresh() { this.cur = { stage: null, gold: null, level: null, xp: null }; this.seen = {}; this.game = null; }
  open(t) { this.game = { stream: this.id, player: this.info.player, deck: this.info.deck, place: null, startedAt: t, rounds: [], levels: [], decks: this.info.deck ? [{ stage: this.cur.stage, deck: this.info.deck }] : [] }; }
  // 매 순간의 값을 넣는다. 같은 값이 연달아 나와야 인정한다
  feed(k, v, t) {
    if (v == null) return false; const s = this.seen[k]; if (s && s.v === v) s.n++; else this.seen[k] = { v, n: 1 };
    const n = this.seen[k].n, c = this.cur[k]; if (v === c || n < HOLD) return false; let ok = true;
    if (k === 'stage' && c) { const a = sIdx(c), b = sIdx(v); if (b < a) { if (b <= 21 && a >= 31 && n >= 6) { this.finish(); this.fresh(); this.seen.stage = { v, n }; } else ok = n >= FIX * 2; } else if (Math.floor(b / 10) - Math.floor(a / 10) > 1) ok = n >= FIX; }
    if (k === 'level') { const x = this.xpLevel(); if (x && x !== +v) ok = n >= FIX; else if (c && (+v < +c || +v > +c + 2)) ok = n >= FIX; }
    if (k === 'xp' && this.cur.level) { const m = +v.split('/')[1], l = LV_OF[m] || LV_OF[m + 2]; if (l && l < +this.cur.level) ok = n >= FIX; }
    if (!ok) return false; const old = this.cur[k]; this.cur[k] = v; this.log({ t, p: this.id, k, from: old, to: v }); this.apply(k, old, v, t); return true;
  }
  // 레벨 숫자를 못 읽어도 필요 경험치(20이면 5레벨)로 채운다
  levelFrom(v) { if (v != null) return v; const x = this.xpLevel(); return x ? String(x) : null; }
  xpLevel() { const x = this.seen.xp; if (!x || x.n < HOLD) return null; const m = +x.v.split('/')[1]; return LV_OF[m] || LV_OF[m + 2] || null; }
  total() { const { level: l, xp } = this.cur; if (!l || !xp || CUM[l] == null) return null; const [a, m] = xp.split('/').map(Number), e = LV_OF[m] || LV_OF[m + 2]; return e && e !== +l ? null : CUM[l] + a; }
  apply(k, old, v, t) {
    if (k === 'stage') { if (!this.game) this.open(t); const g = this.game, last = g.rounds.at(-1); if (last) this.close(last, t);
      g.rounds.push({ stage: v, t, gold0: this.cur.gold == null ? null : +this.cur.gold, gold1: this.cur.gold == null ? null : +this.cur.gold, spent: 0, got: 0, lv0: +this.cur.level || null, lv1: +this.cur.level || null, xp0: this.total(), hp: +this.info.hp || null }); return; }
    const r = this.game?.rounds.at(-1); if (!r) return;
    if (k === 'gold') { const a = old == null ? null : +old, b = +v; if (a == null) r.gold0 = b; else if (b > a) { r.got += b - a; if (t - r.t < 8 && !r.spent) r.gold0 = b; } else r.spent += a - b; r.gold1 = b; r.min = Math.min(r.min ?? b, b); }
    if (k === 'level') { r.lv1 = +v; if (r.lv0 == null) r.lv0 = +v; else if (old != null && +v > +old) this.game.levels.push({ stage: r.stage, from: +old, to: +v, gold0: r.gold0, gold1: r.gold1, hp: +this.info.hp || null, deck: this.info.deck, t }); }
    if (r.xp0 == null) r.xp0 = this.total();
  }
  close(r, t) { r.end = t; const x = this.total(); if (x != null && r.xp0 != null) r.xpGold = Math.max(0, Math.floor((x - r.xp0) / 4) * 4); r.other = r.xpGold == null ? null : Math.max(0, r.spent - r.xpGold); r.hp = +this.info.hp || r.hp; }
  setInfo(k, v) { this.info[k] = v; const g = this.game; if (!g) return; if (k === 'player') g.player = v; if (k === 'deck' && v && g.decks.at(-1)?.deck !== v) { g.decks.push({ stage: this.cur.stage, deck: v }); g.deck = v; } if (k === 'hp') { const r = g.rounds.at(-1); if (r) r.hp = +v || null; } }
  finish(place) { const g = this.game; if (!g || !g.rounds.length) return null; const r = g.rounds.at(-1); if (r.end == null) this.close(r, r.t); g.place = place ?? g.place; if (!this.games.includes(g)) this.games.push(g); return g; }
  end(place) { const g = this.finish(place); this.fresh(); this.info.deck = this.info.hp = ''; return g; }
}
// 한 판에서 눈에 띄는 순간을 문장으로
function moments(g) {
  const out = g.levels.map(l => ({ s: l.stage, o: 0, type: 'lv', text: `레벨 ${l.from} → ${l.to}`, gold: `${l.gold0 ?? '?'} → ${l.gold1 ?? '?'}`, hp: l.hp }));
  for (const r of g.rounds) { const x = r.other ?? r.spent; if (x >= HEAVY && !(r.other == null && g.levels.some(l => l.stage === r.stage))) out.push({ s: r.stage, o: 1, type: 'roll', text: `레벨 ${r.lv1 ?? '?'}에서 리롤·구매에 ${x}골드`, gold: `${r.gold0 ?? '?'} → ${r.gold1 ?? '?'}`, hp: r.hp });
    else if (x >= HEAVY) out.push({ s: r.stage, o: 1, type: 'roll', text: `레벨업 포함 ${x}골드 사용`, gold: `${r.gold0 ?? '?'} → ${r.gold1 ?? '?'}`, hp: r.hp }); }
  g.decks.slice(1).forEach(d => out.push({ s: d.stage || '-', o: 2, type: 'deck', text: `덱 변경: ${d.deck}`, gold: '', hp: null }));
  return out.sort((a, b) => (a.s === '-' ? 0 : sIdx(a.s)) - (b.s === '-' ? 0 : sIdx(b.s)) || a.o - b.o);
}
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };
const sName = i => i == null ? '-' : `${Math.floor(i / 10)}-${i % 10}`;
function byDeck(games) {
  const m = new Map(); for (const g of games) { const k = g.deck || '덱 이름 없음'; m.has(k) || m.set(k, []); m.get(k).push(g); }
  return [...m].map(([deck, gs]) => { const pl = gs.map(g => g.place).filter(Boolean), first = gs.map(g => g.rounds.find(r => (r.other ?? -1) >= HEAVY)).filter(Boolean);
    return { deck, n: gs.length, place: pl.length ? (pl.reduce((a, b) => a + b, 0) / pl.length).toFixed(2) : '-', lv: [6, 7, 8, 9].map(L => { const a = gs.map(g => g.levels.find(l => l.to >= L && l.from < L)).filter(Boolean).map(l => sIdx(l.stage)); return a.length ? `${sName(median(a))} (${a.length})` : '-'; }), roll: first.length ? `${sName(median(first.map(r => sIdx(r.stage))))}, 레벨 ${median(first.map(r => r.lv1 || 0)) || '?'} (${first.length})` : '-' }; }).sort((a, b) => b.n - a.n);
}
if (typeof module !== 'undefined') module.exports = { Tracker, moments, byDeck };
