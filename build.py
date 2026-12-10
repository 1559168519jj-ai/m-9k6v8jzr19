# 从 ../box.js 生成朋友版 gh/box.js：摄像头追头优先，鼠标兜底，没人时自己晃；视频固定 teal.mp4
import os
here = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(here, '..', 'box.js')).read()
rep = {"} else if (Q.has('v')) {": "} else if (window.__VSINGLE || Q.has('v')) {",
       "src.src = Q.get('v');": "src.src = window.__VSINGLE || Q.get('v');",
       "Math.min(2560, Math.round(innerWidth * Math.min(2, devicePixelRatio)))": "Math.min(1920, Math.round(innerWidth * Math.min(2, devicePixelRatio)))"}
for a, b in rep.items():
    assert a in s, a; s = s.replace(a, b)
open(os.path.join(here, 'box.js'), 'w').write("// 朋友版（GitHub 网页）。由 gh/build.py 从 ../box.js 生成，别直接改这份\n" + s)
print('ok')
