// 朋友版。由 gh/build.py 从 ../sound.js 生成，别直接改这份
// 玻璃后面的声音：平时隔着玻璃，闷的；人凑近、正对着缝时，声音变清楚。
// 做法：一段首尾相接的循环曲 → 两级低通（像隔着一层玻璃把高音吃掉）→ 音量。
// 「清楚程度」c（0 闷 ~ 1 清楚）= 凑得多近 × 正对缝多少。没人时一直是闷的。
// 网址参数：snd 不写 = 多段视频时每段放自己的声音（声音/深青.wav 等，和视频同名），跟着视频一起换、一起淡化；单段视频时放 1
//   snd=1 很空的钢琴+大提琴 / 2 紧绷的大提琴 / 0 不要声音；vol 音量；mf 最闷时留多少赫兹；nr 凑到多近（米）最清楚
(() => {
  const Q = new URLSearchParams(location.search), num = (k, d) => Q.has(k) ? +Q.get(k) : d;
  const FILES = {1: 'sound.wav'};
  const multi = !Q.has('snd') && (window.__VLIST || (Q.get('v') || '').includes(','));
  const pick = Q.get('snd') || '1';
  const S = window.SOUND = {c: 0, on: false, file: multi ? '跟着视频' : FILES[pick] || pick, w: []};
  if (pick === '0') return;
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  S.ac = ac;
  const lp1 = ac.createBiquadFilter(), lp2 = ac.createBiquadFilter(), out = ac.createGain();
  lp1.type = lp2.type = 'lowpass'; lp1.Q.value = .5; lp2.Q.value = .6;
  lp1.frequency.value = lp2.frequency.value = 400; out.gain.value = 0;
  lp1.connect(lp2); lp2.connect(out); out.connect(ac.destination);
  const load = f => fetch(f).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b));
  if (!multi) load(S.file).then(buf => {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(lp1); s.start(); S.on = true;
  }).catch(e => console.warn('声音没载入：', e));
  else {
    // 每段视频一段声音：文件名和视频一样（深青.mp4 → 声音/深青.wav）。哪段视频在放，就放哪段声音，从视频放到的那一秒开始；
    // 两段视频交叉淡化时，两段声音也按同样的比例交叉（等功率，不会中间变小声）。
    const list = window.__VLIST || Q.get('v').split(','), dir = '';
    const T = list.map(u => ({file: dir + decodeURIComponent(u.split('/').pop()).replace(/\.[^.]+$/, '.m4a'), buf: null, src: null, g: ac.createGain(), t0: 0, off: 0}));
    T.forEach(x => { x.g.gain.value = 0; x.g.connect(lp1); load(x.file).then(b => { x.buf = b; S.on = true; }).catch(e => console.warn('声音没载入：', x.file, e)); });
    const stop = x => { if (x.src) { try { x.src.stop(); } catch (e) {} x.src = null; } };
    setInterval(() => {
      const M = window.__mix; if (!M || !M.vids) return;
      const k = M.a * M.a * (3 - 2 * M.a), nx = (M.i + 1) % T.length;
      T.forEach((x, j) => {
        const w = j === M.i ? Math.cos(k * Math.PI / 2) : j === nx && k > 0 ? Math.sin(k * Math.PI / 2) : 0, v = M.vids[j];
        S.w[j] = w;
        x.g.gain.setTargetAtTime(w, ac.currentTime, .08);
        const playing = v && !v.paused && v.readyState >= 2;
        if (w > 0 && playing && x.buf) {
          const pos = x.src ? ac.currentTime - x.t0 + x.off : -9;
          if (!x.src || Math.abs(pos - v.currentTime) > .25) {     // 没在放，或者和视频差了 0.25 秒以上：从视频这一秒重新对上
            stop(x); const s = ac.createBufferSource(); s.buffer = x.buf; s.connect(x.g);
            x.off = Math.min(v.currentTime, x.buf.duration - .05); x.t0 = ac.currentTime; s.start(0, x.off); x.src = s;
          }
        } else if (w === 0 && x.src) stop(x);
      });
    }, 50);
  }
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
