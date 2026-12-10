# 从 ../box.js、../sound.js 生成朋友版：摄像头追头优先，鼠标兜底，没人时自己晃；视频按 index.html 的 __VLIST 三段轮流；声音用 gh/sound.wav
import os
here = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(here, '..', 'box.js')).read()
rep = {"if (Q.has('v') && Q.get('v').includes(',')) {": "if (window.__VLIST) {",
       "list = Q.get('v').split(',');": "list = window.__VLIST;",
       "} else if (Q.has('v')) {": "} else if (window.__VSINGLE || Q.has('v')) {",
       "src.src = Q.get('v');": "src.src = window.__VSINGLE || Q.get('v');",
       "Math.min(2560, Math.round(innerWidth * Math.min(2, devicePixelRatio)))": "Math.min(1920, Math.round(innerWidth * Math.min(2, devicePixelRatio)))"}
for a, b in rep.items():
    assert a in s, a; s = s.replace(a, b)
open(os.path.join(here, 'box.js'), 'w').write("// 朋友版（GitHub 网页）。由 gh/build.py 从 ../box.js 生成，别直接改这份\n" + s)
print('ok')
snd = open(os.path.join(here, '..', 'sound.js')).read()
a = "const FILES = {1: '../声音/sound.wav', 2: '../声音/sound2.wav'};"; assert a in snd
snd = snd.replace(a, "const FILES = {1: 'sound.wav'};")
open(os.path.join(here, 'sound.js'), 'w').write("// 朋友版。由 gh/build.py 从 ../sound.js 生成，别直接改这份\n" + snd)
print('sound ok')
