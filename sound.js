// 朋友版。由 gh/build.py 从 ../sound.js 生成，别直接改这份
// 玻璃后面的声音：平时隔着玻璃，闷的；人凑近、正对着缝时，声音变清楚。
// 做法：一段首尾相接的循环曲 → 两级低通（像隔着一层玻璃把高音吃掉）→ 音量。
// 「清楚程度」c（0 闷 ~ 1 清楚）= 凑得多近 × 正对缝多少。没人时一直是闷的。
// 网址参数：snd=1 很空的钢琴+大提琴（默认）/ 2 紧绷的大提琴 / 0 不要声音；vol 音量；mf 最闷时留多少赫兹；nr 凑到多近（米）最清楚
(() => {
  const Q = new URLSearchParams(location.search), num = (k, d) => Q.has(k) ? +Q.get(k) : d;
  const FILES = {1: 'sound.wav'};
  const pick = Q.get('snd') || '1';
  const S = window.SOUND = {c: 0, on: false, file: FILES[pick] || pick};
  if (pick === '0') return;
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  S.ac = ac;
  const lp1 = ac.createBiquadFilter(), lp2 = ac.createBiquadFilter(), out = ac.createGain();
  lp1.type = lp2.type = 'lowpass'; lp1.Q.value = .5; lp2.Q.value = .6;
  lp1.frequency.value = lp2.frequency.value = 400; out.gain.value = 0;
  lp1.connect(lp2); lp2.connect(out); out.connect(ac.destination);
  fetch(S.file).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(buf => {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(lp1); s.start(); S.on = true;
  }).catch(e => console.warn('声音没载入：', e));
  // 浏览器不让网页自己出声时：点一下或按任意键就开始（用「打开磨砂窗」启动的不需要）
  const wake = () => { if (ac.state !== 'running') ac.resume(); };
  addEventListener('pointerdown', wake); addEventListener('keydown', wake); wake();
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  setInterval(() => {
    const L = window.LISTEN; if (!L) return;
    let c = 0;
    const align = 1 - sm(.03, .15, Math.abs(L.x - L.sx));          // 眼睛离缝左右多远（画面里的米）：3 厘米内算正对，15 厘米外就偏了
    if (L.mode === 'head') {
      const nr = num('nr', .35), near = 1 - sm(nr, nr + .4, L.dist);   // 离屏幕的真实距离：nr 以内最清楚，再远 40 厘米就完全闷了
      c = near * align;
    } else if (L.mode === 'mouse') c = .7 * align;                  // 用鼠标时没有远近，最多到七成
    S.c += (c - S.c) * .25;
    const mf = num('mf', 380), f = mf * Math.pow(16000 / mf, S.c), now = ac.currentTime;
    lp1.frequency.setTargetAtTime(f, now, .12); lp2.frequency.setTargetAtTime(f * 1.4, now, .12);
    out.gain.setTargetAtTime(num('vol', .8) * (.55 + .45 * S.c), now, .2);   // 闷的时候也轻一点
  }, 50);
})();
