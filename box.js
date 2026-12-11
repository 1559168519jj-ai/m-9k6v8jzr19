// 朋友版（GitHub 网页）。由 gh/build.py 从 ../box.js 生成，别直接改这份
// 屏幕里的磨砂玻璃盒子：最里面那面是屏幕（放视频），最前面那面中间一条缝，其余都是磨砂玻璃。
// 屏幕当窗户：按眼睛位置算画面（摄像头追脸 / 鼠标 / 没人时自己慢慢晃）。
// 网址参数：w 内部宽  v=视频文件（不给就用光带图）  th 磨砂散射角(度)  room=0 暗房间 / 1 白展厅
//           ex ey 固定眼睛  sx sw 缝位置宽度(米)  n 每像素采样数
const Q = new URLSearchParams(location.search), num = (k, d) => Q.has(k) ? +Q.get(k) : d;
// 建画面：先请浏览器用好显卡；有的 Windows 双显卡电脑这样请求反而建不出来（朋友电脑上就是），就换普通方式、省电方式再试
let cv = document.getElementById('out'), gl = null, GLMODE = ''; const GLWHY = [];
for (const [name, opt] of [['默认', {}], ['省电', {powerPreference: 'low-power'}], ['默认·不保留画面', {keep: false}], ['高性能', {powerPreference: 'high-performance'}]]) {
  const o = Object.assign({preserveDrawingBuffer: opt.keep !== false, antialias: false}, opt); delete o.keep;
  cv.addEventListener('webglcontextcreationerror', e => GLWHY.push(name + '：' + (e.statusMessage || '没说原因')));   // 浏览器拒绝时会说为什么
  try { gl = cv.getContext('webgl2', o); } catch (e) { gl = null; }
  if (gl) { GLMODE = name; break; }
  const c2 = cv.cloneNode(); cv.replaceWith(c2); cv = c2;   // 建失败的画布换一张新的再试
}
// 画面出不来时在屏幕上说清楚原因（不然只有声音、一片黑，看不出是哪里坏了）
const NOTE = t => { let n = document.getElementById('note'); if (!n) { n = document.createElement('div'); n.id = 'note'; n.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:#cfd6da;font:15px/1.8 -apple-system,"PingFang SC",sans-serif;pointer-events:none;z-index:9'; document.body.appendChild(n); } n.innerHTML = '<span style="background:rgba(0,0,0,.78);padding:14px 20px;border-radius:8px;max-width:760px">' + t + '</span>'; return n; };
if (!gl) { NOTE('这个浏览器画不出画面（WebGL2 建不起来）。<br>如果别的网页 WebGL 正常：多半是浏览器之前显卡出过事，暂时禁止了这个网站——<br>完全退出浏览器（右下角托盘里的也退掉）再打开，或者重启电脑。<br><small style="opacity:.7">浏览器给的原因：' + (GLWHY.join('；') || '没说').replace(/</g, '&lt;') + '</small>'); throw new Error('没有 WebGL2'); }
const LOADING = NOTE('影像加载中…'), T_LOAD = performance.now();
const slowNote = setInterval(() => { if (performance.now() - T_LOAD > 12000) LOADING.innerHTML = '影像还在加载（视频比较大，网络慢时要等一会儿）…'; }, 1000);
const W = num('w', Math.min(1600, Math.round(innerWidth * Math.min(2, devicePixelRatio))));   // 视频本身就是 1600 宽，再大只是让显卡多算；集成显卡算太久会被 Windows 重置
cv.width = W; cv.height = Math.round(W * 9 / 16);
const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0, 1); }`;
const FS = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D V; uniform vec2 R, VR; uniform vec3 E; uniform float TAN, SX, SW, T, ROOM, EM, GS, GA; uniform int NS;
const vec2 SM = vec2(.6, .3375);                 // 屏幕当作 60 厘米宽的窗户
uniform vec3 B0, B1;   // 盒子（米）。整屏版：前面那块玻璃就是屏幕，盒子往里伸 D 米
uniform float SP; uniform int FULL;
const float FLOOR = -.22, WALLZ = -1.6, TH = .004;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return s; }
// 磨砂表面的小鼓包
float H(vec2 p){ vec2 q = p + (vec2(fbm(p*.3), fbm(p*.3+7.3)) - .5)*2.4; q *= vec2(1., 1.7); return vn(q) + .45*vn(q*2.03 + 5.) + .15*vn(q*4.1 + 9.); }
vec2 bump(vec2 p){ float e = .04; return vec2(H(p+vec2(e,0)) - H(p-vec2(e,0)), H(p+vec2(0,e)) - H(p-vec2(0,e)))/(2.*e); }
vec3 vid(vec2 uv, float lod){               // 视频铺满后墙（保持比例裁切）
  float a = (B1.x-B0.x)/(B1.y-B0.y), va = VR.x/VR.y; vec2 s = a > va ? vec2(1., va/a) : vec2(a/va, 1.);
  return textureLod(V, (uv-.5)*s + .5, lod).rgb*EM;
}
vec3 glow(){ return textureLod(V, vec2(.5), 11.).rgb; }
#ifndef FULLONLY
// 房间：地面 + 远墙 + 上方一盏柔光
vec3 room(vec3 ro, vec3 rd){
  vec3 wallC = mix(vec3(.035,.037,.042), vec3(.80,.80,.79), ROOM), flC = mix(vec3(.022,.023,.026), vec3(.50,.50,.49), ROOM);
  vec3 g = glow();
  float tw = (WALLZ - ro.z)/rd.z; vec3 pw = ro + rd*tw;
  if(pw.y < FLOOR){
    float t = (FLOOR - ro.y)/rd.y; vec3 p = ro + rd*t;
    vec2 c = vec2(clamp(p.x, B0.x, B1.x), clamp(p.z, B0.z, B1.z)); float d = length(p.xz - c);
    vec3 col = flC*(.9 + .2*fbm(p.xz*30.))*mix(.9, 1., smoothstep(WALLZ, -.4, p.z))*(.6 + .4*smoothstep(WALLZ, WALLZ + .8, p.z));
    col *= 1. - .5*exp(-d*70.)*ROOM;                         // 白展厅里盒子脚下的影子
    col += g*EM*(1.3 - ROOM)*1.1*exp(-d*7.);                  // 盒子的光落在地上
    return col;
  }
  float far = clamp((pw.y - FLOOR)/.5, 0., 1.);
  vec3 col = mix(flC*.9*.6, wallC, smoothstep(0., 1., far))*(1. - .25*smoothstep(.3, 1., far)) * (1. - .25*abs(pw.x));
  col += g*EM*(1.3 - ROOM)*.3*exp(-length(pw.xy - vec2(0., -.12))*2.)*smoothstep(0., .6, far);
  return col;
}
// 光线和盒子：返回 进入点 t、离开点 t、进入面法线、离开面法线
bool boxHit(vec3 ro, vec3 rd, out float tn, out float tf, out vec3 nn, out vec3 nf){
  vec3 inv = 1./rd, a = (B0 - ro)*inv, b = (B1 - ro)*inv, mn = min(a, b), mx = max(a, b);
  tn = max(max(mn.x, mn.y), mn.z); tf = min(min(mx.x, mx.y), mx.z);
  nn = tn == mn.x ? vec3(-sign(rd.x),0,0) : tn == mn.y ? vec3(0,-sign(rd.y),0) : vec3(0,0,-sign(rd.z));
  nf = tf == mx.x ? vec3(sign(rd.x),0,0) : tf == mx.y ? vec3(0,sign(rd.y),0) : vec3(0,0,sign(rd.z));
  return tf > max(tn, 0.);
}
// 在盒子里面：从 p 往 d 走，碰到哪一面。后墙 = 视频；其它面从里面看是磨砂玻璃，透进一点房间的光、反着一点视频的光
vec3 inside(vec3 p, vec3 d, float spread){
  vec3 inv = 1./d, a = (B0 - p)*inv, b = (B1 - p)*inv, mx = max(a, b);
  float t = min(min(mx.x, mx.y), mx.z); vec3 q = p + d*t;
  if(t == mx.z && d.z < 0.){
    vec2 uv = (q.xy - B0.xy)/(B1.xy - B0.xy);
    float r = (t*spread + .0004)/(B1.x - B0.x)*VR.x;               // 这一束光在视频上散开多少像素
    return vid(uv, log2(max(r, 1.)));
  }
  vec3 g = glow();
  vec3 sz = B1 - B0;
  float dz = (q.z - B0.z)/sz.z;                                    // 0 在视频那头，1 在玻璃那头
  vec2 ub = clamp((q.xy - B0.xy)/sz.xy, .02, .98);
  vec3 spill = vid(ub, 5. + dz*4.)*.55 + g*EM*.25;                 // 视频的光照到内壁上，越靠近视频越亮
  vec3 c = spill*exp(-dz*1.3)*.95 + g*EM*.12;
  // 内壁的棱（四个角往里收的线 + 和视频那面相接的框）
  vec3 lo = q - B0, hi = B1 - q;
  float ex = min(lo.x, hi.x), ey = min(lo.y, hi.y), ez = lo.z;
  float k = min(min(max(ex, ey), max(ex, ez)), max(ey, ez));
  c += vec3(.55,.76,.7)*smoothstep(.0035, .0, k)*(.1 + .35*exp(-dz*2.))*(.4 + EM*dot(g, vec3(.4)));
  return c + mix(vec3(.004), vec3(.2), ROOM)*.5;
}
// 一面玻璃：缝里直接看进去；其余是磨砂，往里散开 NS 条光，再叠上表面的反光和奶白
vec3 glass(vec3 p, vec3 rd, vec3 n, vec2 px){
  vec3 ax = abs(n.x) > .5 ? vec3(0,0,1) : vec3(1,0,0), ay = abs(n.y) > .5 ? vec3(0,0,1) : vec3(0,1,0);
  vec2 f = vec2(dot(p, ax), dot(p, ay));                         // 面上的坐标（米）
  // 这一面的边框：玻璃的断面，看起来是一条绿色细线
  vec3 lo = B0, hi = B1;
  float e = min(min(dot(p, ax) - dot(lo, ax), dot(hi, ax) - dot(p, ax)), min(dot(p, ay) - dot(lo, ay), dot(hi, ay) - dot(p, ay)));
  bool front = n.z > .5;
  float sd = front ? abs(p.x - SX) - SW*.5 : 1.;
  if(front && sd < 0.) return inside(p, rd, 0.);                  // 缝：清楚的
  vec2 gb = bump(f/GS);
  vec3 c = vec3(0);
  float a0 = h1(px)*6.283;
  vec3 u = normalize(cross(rd, ay + ax*.1)), v = cross(rd, u);
  for(int i=0;i<16;i++){ if(i >= NS) break;
    float a = a0 + float(i)*2.3999, r = sqrt((float(i)+.5)/float(NS));
    vec3 d = normalize(rd + (u*cos(a) + v*sin(a))*r*TAN*1.25 + (ax*gb.x + ay*gb.y)*GA);
    c += inside(p, d, TAN*1.7/sqrt(float(NS)));
  }
  c /= float(NS);
  // 表面：一点奶白（房间的光照在磨砂面上）+ 菲涅尔反光
  float cs = abs(dot(rd, n)), F = .04 + .96*pow(1. - cs, 5.);
  vec3 env = mix(vec3(.02), vec3(.9), ROOM) * (n.y > .5 ? 1.2 : .8);
  c = c*(1. - F)*.94 + env*(.05 + F*.6) + glow()*.04;
  // 断面绿线：盒子的棱、缝的两边
  float lw = FULL == 1 ? .0012 : TH*.6;
  float edge = max(FULL == 1 && front ? 0. : smoothstep(lw, lw*.3, e), front ? smoothstep(lw, lw*.3, sd) : 0.);
  vec3 nb = normalize(n + (ax*gb.x + ay*gb.y)*.5);
  float sp = pow(max(dot(reflect(rd, nb), normalize(vec3(-.3, .5, 1.))), 0.), 80.);
  c += sp*SP*(.08 + dot(c, vec3(.4)));
  c = mix(c, vec3(.5,.74,.66)*(.25 + 1.2*EM*dot(glow(), vec3(.33))) + env*.25, edge*.75);
  return c;
}
#endif
// 整屏版：画面照波纹版（满屏、只靠折射切碎），但视频真的放在玻璃后面 D 米、比屏幕大 M 倍，晃头时真错开
uniform float DD, MM, GPX, LF, PG, THK;
vec3 deep(vec3 P, vec3 d, float lod){
  float t = DD/max(-d.z, .05); vec3 q = P + d*t;
  vec2 uv = q.xy/(SM*MM) + .5;
  vec2 out2 = max(abs(uv - .5) - .5, 0.);
  vec3 c = textureLod(V, clamp(uv, 0., 1.), lod).rgb*EM;
  return c*exp(-length(out2)*40.);                       // 晃得很大时，视频外面是暗的内壁
}
vec3 slitView(vec3 P){                                    // 缝里看到的：视差放大 PG 倍（只放大左右），超出视频就镜像接上
  vec3 rs = normalize(P - vec3(E.x*PG*E.z/.55, E.y, E.z));   // 乘 E.z/.55：人坐得近或远，缝扫过的范围都一样（之前坐远了扫得少）
  vec3 q = P + rs*(DD/max(-rs.z, .05));
  vec2 su = q.xy/(SM*MM) + .5; su = 1. - abs(1. - mod(su, 2.));
  return textureLod(V, su, 0.).rgb*EM;
}
vec3 frost(vec3 P, vec3 rd, vec2 n){                      // 磨砂（波纹）区看到的
  float near = smoothstep(.28, .7, dot(deep(P, rd, 5.), vec3(.3,.5,.2)));   // 亮的光带碎得少
  float amp = GPX*(SM.x/1920.)/DD*mix(1., .35, near);
  return deep(P, normalize(rd + vec3(n*amp, 0.)), mix(LF, .2, near))*.9
       + deep(P, normalize(rd + vec3(n*amp*1.7, 0.)), LF + 1.)*.1;
}
const vec3 GREEN = vec3(.94,.955,.965);                   // 玻璃断面：白、几乎不带色（用户不要绿）
vec3 fullGlass(vec2 px, vec2 uv, vec3 P, vec3 rd){
  float k = R.x/1920., mpp = SM.x/R.x;                    // mpp：一个像素多少米
  float hw = SW*.5, sd = abs(P.x - SX) - hw;
  vec3 rg = refract(rd, vec3(0,0,1), 1./1.5);             // 进了玻璃以后的方向（更陡）
  vec2 n = bump(P.xy/GS);
  vec3 c;
  if(sd < 0.){
    // 缝里：光线穿过这道有厚度的缝，可能先撞到缝的侧壁（玻璃的切面）
    float xb = P.x + rd.x/(-rd.z)*THK;                    // 走到玻璃背面那一层时的位置
    if(abs(xb - SX) > hw){
      float xw = SX + sign(xb - SX)*hw;
      float f = clamp((xw - P.x)/(xb - P.x), 0., 1.);     // 0 = 切面前沿，1 = 切面后沿
      // 切面：抛光的玻璃侧壁，透过它看到的是被玻璃体染绿、压暗的后面
      c = deep(P, normalize(rd + vec3(sign(xb - SX)*.25, 0., 0.)), 2.)*GREEN*.85 + GREEN*.03;
      c += vec3(.95)*(exp(-f*THK/mpp/1.2) + .6*exp(-(1. - f)*THK/mpp/1.2))*.45;   // 切面前后两条亮棱
      c *= .8 + .4*f;
    } else c = slitView(P);
  } else {
    c = frost(P, rd, n);
    // 缝旁边：光进了玻璃，从侧壁穿出到缝里 → 一条带绿的「玻璃厚度」
    float xb = P.x + rg.x/(-rg.z)*THK;
    bool through = abs(xb - SX) < hw || sign(xb - SX) != sign(P.x - SX);
    if(through){
      vec3 inside = slitView(P + vec3(xb - P.x, 0., 0.))*GREEN*.9;
      c = mix(c*.92, inside, .4);
      float eb = abs(abs(xb - SX) - hw)/mpp;               // 离背面那条棱几像素
      c += vec3(.95)*exp(-eb/1.3)*.22;
    }
    // 表面：波纹上的小亮点；厚玻璃背面再反一次，同一批亮点错开一点、淡一点
    vec3 nn = normalize(vec3(-n*.55, 1.));
    vec3 L = normalize(vec3(-.35, .45, 1.));
    float sp = pow(max(dot(nn, L), 0.), 90.);
    vec2 n2 = bump((P.xy + rg.xy/(-rg.z)*THK*2.)/GS);
    float sp2 = pow(max(dot(normalize(vec3(-n2*.55, 1.)), L), 0.), 90.);
    c += (sp + sp2*.35*smoothstep(0., .02, THK))*SP*(.1 + dot(c, vec3(.3,.5,.2)))*vec3(1., .98, .95);
        c = mix(c, vec3(.55,.6,.68), .035);
    float e = sd/mpp;                                      // 离缝口（前沿）几像素
    c += vec3(.92)*exp(-e/(1.1*k))*.5;
    c *= 1. - .25*exp(-e/(6.*k));
  }
  vec2 v = uv - .5; c *= 1. - .35*dot(v, v);
  return c + (h1(px + T) - .5)*.012;
}
void main(){
  vec2 px = gl_FragCoord.xy, uv = px/R;
  vec3 P = vec3((uv - .5)*SM, 0.), ro = E, rd = normalize(P - E);
#ifdef FULLONLY
  o = vec4(fullGlass(px, uv, P, rd), 1);
#else
  if(FULL == 1){ o = vec4(fullGlass(px, uv, P, rd), 1); return; }
  float tn, tf; vec3 nn, nf, c;
  if(boxHit(ro, rd, tn, tf, nn, nf)){
    vec3 p = ro + rd*tn;
    c = glass(p, rd, nn, px);
  } else c = room(ro, rd);
  vec2 q = uv - .5; c *= 1. - .3*dot(q, q);
  c = c/(1. + .15*c);
  c += (h1(px + T) - .5)*.01;
  o = vec4(pow(max(c, 0.), vec3(1./1.0)), 1);
#endif
}`;
function sh(t, s) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(x) || '（没有说明）'; NOTE('画面程序在这台电脑的显卡上编译失败：<br><small>' + e.slice(0, 400).replace(/</g, '&lt;') + '</small>'); window.__DBG && (__DBG.err = e); throw e; } return x; }
const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, num('full', 1) ? FS.replace('precision highp float;', '#define FULLONLY\nprecision highp float;') : FS)); gl.linkProgram(P);
if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { const e = gl.getProgramInfoLog(P); NOTE('画面程序连接失败：<br><small>' + String(e).slice(0, 400) + '</small>'); throw e; }
let LOST = 0; cv.addEventListener('webglcontextlost', e => {   // 显卡被系统重置：2 秒后自动重新打开；连着出事就降到 1280 宽；三次还不行就停下说明
  e.preventDefault(); LOST++;
  const k = +(sessionStorage.getItem('glLost') || 0) + 1; sessionStorage.setItem('glLost', k);
  if (k > 3) { NOTE('这台电脑的显卡一直把画面重置。<br>如果电脑有独立显卡：Windows 设置 → 系统 → 屏幕 → 显示卡（图形），把浏览器设成「高性能」，再重开浏览器。'); return; }
  NOTE('显卡把画面重置了，马上自动重新打开…');
  setTimeout(() => { const q = new URLSearchParams(location.search); if (!q.has('w') || +q.get('w') > 960) q.set('w', k >= 2 ? '960' : '1280'); location.search = q.toString(); }, 2000);
});
setTimeout(() => sessionStorage.removeItem('glLost'), 120000);   // 稳定跑了两分钟就清零
const U = n => gl.getUniformLocation(P, n);
const tex = gl.createTexture();
let src, srcW = 16, srcH = 9, isVideo = false, lastVT = -1;
const eye0y = num('full', 1) ? 0 : .1;
let eye = [num('ex', 0), num('ey', num('full', 1) ? 0 : .1), .55], goal = eye.slice(), mouseT = -1e9, T0 = performance.now();
// 鼠标：按整个窗口算，而且放大 1.6 倍——不用移到窗口边上，走到六成就到头了（缝里扫到视频最左/最右）
addEventListener('pointermove', e => { if (e.target.closest && e.target.closest('#panel')) return; const cl = v => Math.max(-1, Math.min(1, v));
  goal[0] = cl((e.clientX / innerWidth - .5) * 2 * num('mg', 1)) * .25; goal[1] = eye0y - cl((e.clientY / innerHeight - .5) * 2 * num('mg', 1)) * .1; mouseT = performance.now(); });
function upload() {
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
}
function draw() {
  const now = performance.now(), t = (now - T0) / 1000;
  let kf = .18;
  // 谁决定眼睛位置：默认摄像头追头优先（看到脸就只听头的）；网址 ctl=mouse 只用鼠标；都没有时自己慢慢晃
  const ctl = Q.get('ctl') || 'head', faceOn = window.FACE && FACE.active;
  if (ctl === 'mouse' ? now - mouseT < 1e9 : (!faceOn && now - mouseT < 2500)) { goal[2] = .55; }
  else if (ctl !== 'mouse' && faceOn) { const hg = num('hg', 1.1); goal[0] = Math.max(-.3, Math.min(.3, FACE.st.x * hg)); goal[1] = Math.max(-.15, Math.min(.15, FACE.st.y * (1 + (hg - 1) * .5))); goal[2] = FACE.st.z; kf = .5; }   // hg：追头灵敏度，头左右动一点，眼睛位置放大几倍
  else { goal[0] = Math.sin(t * .35) * .2; goal[1] = eye0y + Math.sin(t * .23) * .03; goal[2] = .55; kf = .05; }
  if (!Q.has('ex')) for (let i = 0; i < 3; i++) eye[i] += (goal[i] - eye[i]) * kf;
  // 给声音用（sound.js）：现在谁在看、眼睛在哪、缝在哪、离屏幕多远
  window.LISTEN = {mode: ctl === 'mouse' || (!faceOn && now - mouseT < 2500) ? 'mouse' : faceOn ? 'head' : 'auto', x: eye[0], sx: num('sx', .075), dist: faceOn ? FACE.stat.z : 1};
  if (isVideo === 'mix') { if (__mixStep()) upload(); }
  else if (isVideo && src.readyState >= 2 && src.currentTime !== lastVT) { lastVT = src.currentTime; upload(); }
  gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(P);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U('V'), 0);
  gl.uniform2f(U('R'), cv.width, cv.height); gl.uniform2f(U('VR'), srcW, srcH); gl.uniform3f(U('E'), eye[0], eye[1], eye[2]);
  gl.uniform1f(U('TAN'), Math.tan(num('th', num('full', 1) ? 1.2 : 3.5) * Math.PI / 180)); gl.uniform1f(U('SX'), num('sx', num('full', 1) ? .075 : .025)); gl.uniform1f(U('SW'), num('sw', num('full', 1) ? .02 : .006));
  gl.uniform1f(U('T'), t % 100); gl.uniform1f(U('ROOM'), num('room', 0)); gl.uniform1i(U('NS'), num('n', 12)); const FULL = num('full', 1), D = num('d', .03);
  gl.uniform1i(U('FULL'), FULL); gl.uniform1f(U('SP'), num('sp', FULL ? .14 : 0.));
  if (FULL) { gl.uniform3f(U('B0'), -.3, -.16875, -D); gl.uniform3f(U('B1'), .3, .16875, 0.); }
  else { gl.uniform3f(U('B0'), -.16, -.22, -.44); gl.uniform3f(U('B1'), .16, .02, -.2); }
  gl.uniform1f(U('EM'), num('em', FULL ? 1. : 1.6)); gl.uniform1f(U('DD'), D); 
  gl.uniform1f(U('GPX'), num('a', 47)); gl.uniform1f(U('THK'), num('th2', .006)); gl.uniform1f(U('LF'), num('lf', .9));
  // 默认放大倍数：眼睛在左右 0.25 米（鼠标到屏幕边）时，缝正好看到视频的边
  const MMv = num('m', 1.07); gl.uniform1f(U('MM'), MMv);
  window.PG_AUTO = (MMv * .3 * .92 - num('sx', .075)) / (.25 * D / .55); gl.uniform1f(U('PG'), num('pg', PG_AUTO)); gl.uniform1f(U('GS'), num('gs', num('full', 1) ? .0028125 : .0011)); gl.uniform1f(U('GA'), num('ga', num('full', 1) ? .07 : .03));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function ready() {
  LOADING.remove(); clearInterval(slowNote);
  gl.bindTexture(gl.TEXTURE_2D, tex); upload();
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // 最多每秒画 fps 次（默认 60）：高刷屏（120/240 Hz）上不限速会多画好几倍，核显扛不住会被系统重置
  const FPS = num('fps', 60); let lastDraw = -1e9; window.__drawN = 0;
  (function loop(t) { if (!(t - lastDraw < 1000 / FPS - 2)) { lastDraw = t || performance.now(); draw(); __drawN++; } requestAnimationFrame(loop); })();
  window.__next = () => draw();
}
if (window.__VLIST) { // 多段视频轮流放：每段放完前 XF 秒，下一段慢慢叠进来（自然过渡）
  const XF = num('xf', 5), list = window.__VLIST;
  const vids = list.map(u => { const v = document.createElement('video'); v.src = u; v.muted = true; v.loop = false; v.playsInline = true; v.preload = 'auto'; return v; });
  const mix = document.createElement('canvas'), mx = mix.getContext('2d');
  const M = window.__mix = {i: 0, a: 0, vids};
  let lastSig = '';
  window.__mixStep = () => {               // 每帧：把当前段（和正在进来的下一段）画到一张画布上
    const a = vids[M.i], b = vids[(M.i + 1) % vids.length], d = a.duration || 30, t = a.currentTime;
    M.a = Math.min(1, Math.max(0, (t - (d - XF)) / (XF - .2))); /* 最后一帧比时长少一点，留 0.2 秒余量保证走到 1 */ const k = M.a * M.a * (3 - 2 * M.a);
    if (M.a > 0 && b.paused) { b.currentTime = 0; b.play(); }
    mx.globalAlpha = 1; mx.drawImage(a, 0, 0, mix.width, mix.height);
    if (k > 0) { mx.globalAlpha = k; mx.drawImage(b, 0, 0, mix.width, mix.height); }
    if (M.a >= 1 || a.ended) { a.pause(); M.i = (M.i + 1) % vids.length; window.__vid = vids[M.i]; }
    const sig = M.i + ':' + a.currentTime + ':' + b.currentTime; if (sig === lastSig) return false; lastSig = sig; return true;
  };
  window.__vid = vids[0];
  vids[0].addEventListener('loadeddata', () => { mix.width = vids[0].videoWidth; mix.height = vids[0].videoHeight; srcW = mix.width; srcH = mix.height;
    src = mix; __mixStep(); isVideo = 'mix'; ready(); }, {once: true});
  vids[0].play();
} else if (window.__VSINGLE || Q.has('v')) { // 视频：静音循环
  src = window.__vid = document.createElement('video'); src.src = window.__VSINGLE || Q.get('v'); src.muted = true; src.loop = true; src.playsInline = true;
  src.addEventListener('loadeddata', () => { srcW = src.videoWidth; srcH = src.videoHeight; isVideo = true; ready(); }, {once: true}); src.play();
} else { src = new Image(); src.onload = () => { srcW = src.width; srcH = src.height; ready(); }; src.src = Q.get('img') || window.BG; } // img=图片 换玻璃后面的静图
// 排查用：网址加 ?debug，左上角显示显卡、画布、视频、摄像头、每秒几帧、画面中心是什么颜色（朋友电脑出问题时截这个图）
if (Q.has('debug')) {
  const d = document.createElement('pre'); d.style.cssText = 'position:fixed;left:8px;top:8px;margin:0;padding:10px 12px;background:rgba(0,0,0,.82);color:#9fe;font:12px/1.5 Menlo,Consolas,monospace;z-index:10;white-space:pre-wrap;max-width:46vw;pointer-events:none';
  document.body.appendChild(d);
  const ri = gl.getExtension('WEBGL_debug_renderer_info'), gpu = ri ? gl.getParameter(ri.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  let n = 0, fps = 0, dps = 0, d0 = 0, t0 = performance.now(); (function f() { n++; const t = performance.now(); if (t - t0 > 1000) { fps = n * 1000 / (t - t0); dps = ((window.__drawN || 0) - d0) * 1000 / (t - t0); d0 = window.__drawN || 0; n = 0; t0 = t; } requestAnimationFrame(f); })();
  const px = new Uint8Array(4);
  setInterval(() => {
    gl.readPixels(cv.width >> 1, cv.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const vs = (window.__mix ? __mix.vids : window.__vid ? [__vid] : []).map((v, i) => `  视频${i}: 状态${v.readyState} ${v.videoWidth}×${v.videoHeight} ${v.currentTime.toFixed(1)}秒 ${v.paused ? '停' : '放'}${v.error ? ' 错误' + v.error.code : ''}`).join('\n');
    const F = window.FACE;
    d.textContent = `建画面方式: ${GLMODE}\n显卡: ${gpu}${/nvidia|geforce|rtx|radeon rx/i.test(gpu) ? '  ✓ 独立显卡' : '  （像是集成显卡）'}\n浏览器: ${navigator.userAgent.replace(/.*\) /, '')}\n画布: ${cv.width}×${cv.height}  屏幕倍数 ${devicePixelRatio}\n屏幕刷新: ${fps.toFixed(0)}  实际每秒画: ${dps.toFixed(0)}  显卡重置: ${LOST} 次\n画面中心颜色: ${px.join(',')}\n${vs || '  还没有视频'}\n摄像头认脸: ${F ? (F.active ? '认到了' : '没认到') + ' ' + JSON.stringify(F.stat || {}) : '没开'}\n声音: ${window.SOUND ? (SOUND.on ? '已载入' : '没载入') + ' ' + (SOUND.ac ? SOUND.ac.state : '') : '无'}`;
  }, 500);
}
