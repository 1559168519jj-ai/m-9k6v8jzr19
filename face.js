// 摄像头追脸：算出眼睛在屏幕前的真实位置（米），写进 window.EYE，画面按它重算视差。
// 画面不出这台电脑；认脸在后台线程跑（../face-worker.js，模型在 ../vision/）。
// 网址参数：nocam 不开摄像头  rw=真实屏幕宽(米，默认 0.30，笔记本)  fov=摄像头水平视角(度，默认 60)
// 按 D 键：左上角显示摄像头小窗和数字
const FACE = window.FACE = (() => {
  const Q = new URLSearchParams(location.search), num = (k, d) => Q.has(k) ? +Q.get(k) : d;
  const FAR = num('far', 1.0), RW = num('rw', .30), FOV = num('fov', 60) * Math.PI / 180, IPD = .063;
  const K = 0.60 / RW;                     // 画面按 60 厘米宽的玻璃设计；真实屏幕小几倍，就把眼睛位置放大几倍（等于整个世界一起缩放）
  const CAMY = RW * 9 / 16 / 2 + .008;     // 摄像头在屏幕上沿中间
  const vid = document.createElement('video'); vid.muted = true; vid.playsInline = true;
  const pv = document.createElement('canvas'); pv.width = 240; pv.height = 180;
  pv.style.cssText = 'position:fixed;left:12px;top:12px;z-index:9;display:none;border-radius:6px;opacity:.85';
  document.body.appendChild(pv); const g = pv.getContext('2d');
  let lock = null, chal = 0, others = [], worker, ready = false, busy = false, lastV = -1, seen = -1e9, stat = {ms: 0, z: 0, ok: false};
  const st = {face: false, x: 0, y: 0, z: .55};
  addEventListener('keydown', e => { if (e.key === 'd' || e.key === 'D') pv.style.display = pv.style.display === 'none' ? 'block' : 'none'; });
  function result(d) {
    busy = false; stat.ms += (d.ms - stat.ms) * .1;
    // 几个人同时在：只跟一个。先跟离屏幕最近的那个，之后一直跟着他（按位置连续认出是同一个人）；
    // 别人要明显更近（近两成以上）并持续 0.8 秒，才换成他。跟的人离开 1 秒后，重新挑最近的。
    const now = performance.now(), tx = Math.tan(FOV / 2), ty = tx * d.h / d.w;
    const C = (d.faces || []).filter(f => f.length > 473).map(f => { const a = f[468], b = f[473];
      return {f, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ipd: Math.hypot((a.x - b.x) * d.w, (a.y - b.y) * d.h) / d.w}; });
    // 围观的人：离屏幕超过 FAR 米（默认 1 米）的脸不算
    for (let i = C.length - 1; i >= 0; i--) if (IPD / (2 * tx * Math.max(C[i].ipd, 1e-3)) > FAR) C.splice(i, 1);
    let pick = null;
    if (C.length) {
      const near = C.reduce((m, c) => c.ipd > m.ipd ? c : m);
      if (lock && now - lock.t < 1000) {
        const same = C.reduce((m, c) => { const dd = Math.hypot(c.cx - lock.cx, c.cy - lock.cy); return dd < m.d ? {c, d: dd} : m; }, {c: null, d: .18}).c;
        if (same && near !== same && near.ipd > same.ipd * 1.2) { chal = chal || now; if (now - chal > 800) { pick = near; chal = 0; } else pick = same; }
        else { chal = 0; pick = same || null; }
      } else pick = near;
      if (pick) lock = {cx: pick.cx, cy: pick.cy, t: now};
    }
    stat.n = C.length; others = C.filter(c => c !== pick).map(c => c.f);
    const f = pick && pick.f;
    if (pick) {
      const z = IPD / (2 * tx * Math.max(pick.ipd, 1e-3));
      const x = -(pick.cx - .5) * 2 * z * tx;                // 摄像头看到的是镜像：人往自己右边走，画面里往左
      const y = CAMY - (pick.cy - .5) * 2 * z * ty;
      st.x = x * K; st.y = y * K; st.z = Math.max(.15, z * K); st.face = true; seen = now; stat.z = z;
    }
    if (pv.style.display !== 'none') draw(f);
  }
  function draw(f) {
    const W = pv.width, H = pv.height; g.save(); g.translate(W, 0); g.scale(-1, 1); g.drawImage(vid, 0, 0, W, H);
    g.fillStyle = '#888'; for (const o of others) for (const i of [468, 473]) { g.beginPath(); g.arc(o[i].x * W, o[i].y * H, 3, 0, 7); g.fill(); }
    if (f) { g.fillStyle = '#7fd8ff'; for (const i of [468, 473]) { g.beginPath(); g.arc(f[i].x * W, f[i].y * H, 4, 0, 7); g.fill(); } }
    g.restore(); g.fillStyle = '#fff'; g.font = '11px sans-serif';
    g.fillText(f ? `离屏幕 ${(stat.z * 100).toFixed(0)} 厘米　认脸 ${stat.ms.toFixed(0)} 毫秒` : '没看到脸', 6, H - 6);
  }
  function pump() {
    if (!ready || busy || vid.readyState < 2 || vid.currentTime === lastV) return;
    busy = true; lastV = vid.currentTime; const t = performance.now();
    createImageBitmap(vid).then(fr => worker.postMessage({type: 'frame', frame: fr, t}, [fr])).catch(() => busy = false);
  }
  async function start() {
    if (Q.has('nocam') || location.protocol === 'file:') return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({audio: false, video: {width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 30}, facingMode: 'user'}});
      vid.srcObject = s; await vid.play();
      worker = new Worker('./face-worker.js', {type: 'module'});
      worker.onmessage = ({data}) => { if (data.type === 'ready') ready = true; else if (data.type === 'result') result(data); else { console.error(data.message); busy = false; } };
      worker.onerror = e => console.error('认脸线程', e.message);
      worker.postMessage({type: 'init', gpu: Q.has('facegpu'), n: num('faces', 3)});   // 最多同时认几张脸
      (function tick() { pump(); requestAnimationFrame(tick); })();
    } catch (e) { console.warn('摄像头没打开：', e.name); }
  }
  start();
  // 有没有人：1.2 秒没看到脸就算走了
  return {get active() { return st.face && performance.now() - seen < 1200; }, st, stat};
})();
