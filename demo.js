// 연습 화면: 실제 게임이 아닌 단순한 도형 위에 숫자를 띄운다. 정답을 알고 있어 프로그램 점검에 쓴다.
const Demo = {
  on: false, truth: [],
  start() {
    const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
    const g = c.getContext('2d'), st = [0, 1, 2, 3].map(i => ({ s: 2 + i % 3, r: 1 + i, gold: 10 + i * 13, lv: 4 + i }));
    const draw = () => {
      this.truth = st.map(p => ({ stage: `${p.s}-${p.r}`, gold: String(p.gold), level: String(p.lv) }));
      st.forEach((p, i) => {
        const x = i % 2 * 960, y = (i >> 1) * 540;
        g.fillStyle = ['#1d3a3a', '#3a2a1d', '#23284a', '#33203a'][i]; g.fillRect(x, y, 960, 540);
        for (let k = 0; k < 28; k++) { g.fillStyle = `rgba(255,255,255,${.04 + (k * 7 % 5) / 60})`; g.beginPath(); g.arc(x + 260 + k % 7 * 70, y + 150 + (k / 7 | 0) * 60, 24, 0, 7); g.fill(); }
        for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .16})`; g.fillRect(x + 140 + Math.random() * 350, y + (k % 2 ? 0 : 430) + Math.random() * 24, 18, 10); } // 움직이는 배경
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x + 385, y + 2, 60, 18); g.fillRect(x + 420, y + 438, 60, 18); g.fillRect(x + 145, y + 438, 60, 18);
        g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = 'bold 14px sans-serif';
        g.fillStyle = '#f0e6d2'; g.fillText(this.truth[i].stage, x + 415, y + 12);
        g.fillStyle = '#ffe08a'; g.fillText(this.truth[i].gold, x + 450, y + 448);
        g.fillStyle = '#fff'; g.fillText(this.truth[i].level, x + 175, y + 448);
      });
    };
    draw(); this.on = true; this.a = setInterval(draw, 250);
    this.t = setInterval(() => { st.forEach(p => { p.gold = Math.floor(Math.random() * 101); if (Math.random() < .5 && ++p.r > 7) { p.r = 1; p.s = p.s % 7 + 1; } if (Math.random() < .3) p.lv = p.lv % 10 + 1; }); draw(); }, 3000);
    return c.captureStream(5);
  },
  stop() { clearInterval(this.t); clearInterval(this.a); this.on = false; },
  screens: [[0, 0], [.5, 0], [0, .5], [.5, .5]].map(([x, y]) => ({ x, y, w: .5, h: .5 })),
  fields: { stage: { x: 393 / 960, y: 3 / 540, w: 44 / 960, h: 17 / 540 }, gold: { x: 428 / 960, y: 439 / 540, w: 44 / 960, h: 17 / 540 }, level: { x: 160 / 960, y: 439 / 540, w: 30 / 960, h: 17 / 540 } }
};
