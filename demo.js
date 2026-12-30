// 연습 화면: 실제 게임이 아니라, 꾸며 낸 운영을 빠르게 돌려 프로그램이 작동하는지 보는 용도다.
const Demo = {
  on: false, truth: [],
  start() {
    const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const g = c.getContext('2d');
    const need = { 3: 6, 4: 10, 5: 20, 6: 36, 7: 60, 8: 68, 9: 68 };
    const plan = [{ '2-5': 'L', '3-2': 'L', '4-1': 'L', '4-2': 'R', '5-1': 'L' }, { '2-5': 'L', '3-2': 'L', '3-3': 'R', '4-1': 'L', '4-5': 'R' }, { '3-1': 'L', '3-5': 'L', '4-2': 'L', '5-1': 'R' }, { '2-5': 'L', '3-2': 'L', '4-1': 'L', '4-6': 'L', '5-1': 'R' }];
    const st = plan.map(p => ({ p, s: 2, r: 1, gold: 12, lv: 4, xp: 0, q: [] }));
    const step = () => st.forEach(p => {
      if (p.q.length) return p.q.shift()();
      if (++p.r > 6) { p.r = 1; p.s++; } if (p.s > 5) Object.assign(p, { s: 2, r: 1, gold: 12, lv: 4, xp: 0 });
      p.gold += 5 + Math.min(5, p.gold / 10 | 0); p.xp += 2; if (p.xp >= need[p.lv]) { p.xp -= need[p.lv]; p.lv++; }
      const a = p.p[`${p.s}-${p.r}`]; if (a === 'L') { const n = Math.min(Math.ceil((need[p.lv] - p.xp) / 4), p.gold / 4 | 0); p.q.push(() => { p.gold -= n * 4; p.xp += n * 4; while (p.xp >= need[p.lv]) { p.xp -= need[p.lv]; p.lv++; } }); }
      if (a === 'R') p.q.push(() => p.gold -= Math.min(16, p.gold), () => p.gold -= Math.min(14, p.gold)); p.q.push(() => { });
    });
    const draw = () => {
      this.truth = st.map(p => ({ stage: `${p.s}-${p.r}`, gold: String(p.gold), level: String(p.lv), xp: `${p.xp}/${need[p.lv]}` }));
      st.forEach((p, i) => { const x = i % 2 * 960, y = (i >> 1) * 540, t = this.truth[i];
        g.fillStyle = ['#1d3a3a', '#3a2a1d', '#23284a', '#33203a'][i]; g.fillRect(x, y, 960, 540);
        for (let k = 0; k < 28; k++) { g.fillStyle = `rgba(255,255,255,${.05 + (k * 7 % 5) / 60})`; g.beginPath(); g.arc(x + 270 + k % 7 * 70, y + 150 + (k / 7 | 0) * 60, 24, 0, 7); g.fill(); }
        g.fillStyle = '#101c22'; g.fillRect(x + 340, y, 280, 22); g.fillRect(x + 170, y + 434, 600, 26); g.textBaseline = 'middle'; g.fillStyle = '#f0e6d2'; g.font = '600 14px "Gill Sans","Gill Sans MT","Malgun Gothic",sans-serif';
        g.textAlign = 'center'; g.fillText(t.stage, x + 390, y + 11); g.textAlign = 'left'; g.fillText('레벨', x + 176, y + 448); g.fillText(t.level, x + 208, y + 448); g.fillText(t.gold, x + 512, y + 448); g.font = '600 12px "Gill Sans","Gill Sans MT","Malgun Gothic",sans-serif'; g.fillStyle = '#9fd8dc'; g.fillText(t.xp, x + 236, y + 448); g.fillStyle = '#e0b64a'; g.beginPath(); g.ellipse(x + 500, y + 448, 7, 4.5, -.4, 0, 7); g.fill(); });
    };
    draw(); this.on = true; this.a = setInterval(draw, 200); this.t = setInterval(step, 2500); return c.captureStream(5);
  },
  stop() { clearInterval(this.t); clearInterval(this.a); this.on = false; },
  screens: [[0, 0], [.5, 0], [0, .5], [.5, .5]].map(([x, y]) => ({ x, y, w: .5, h: .5 })),
  fields: { stage: { x: 372 / 960, y: 3 / 540, w: 36 / 960, h: 17 / 540 }, gold: { x: 508 / 960, y: 439 / 540, w: 32 / 960, h: 18 / 540 }, level: { x: 174 / 960, y: 439 / 540, w: 50 / 960, h: 18 / 540 }, xp: { x: 233 / 960, y: 440 / 540, w: 40 / 960, h: 16 / 540 } }
};
