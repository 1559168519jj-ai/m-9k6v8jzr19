# 离线版：给打不开 github.io 的朋友（国内）。双击 index.html 就能看，不用联网、不用装东西。
# 浏览器直接打开本地文件时不让读旁边的视频/声音文件（画到玻璃上会被拦），所以把视频和声音都转成文字塞进 data/*.js，
# 网页打开时再还原成视频和声音。没有摄像头这一套（本地文件也开不了），改成鼠标左右移动当作头的位置，不动时自己慢慢晃。
# 用法：先跑 build.py 更新 gh/，再 python3 build_offline.py → 生成 ../离线版/
import os, base64, shutil
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.normpath(os.path.join(here, '..', '离线版'))
shutil.rmtree(out, ignore_errors=True); os.makedirs(os.path.join(out, 'data'))
NAMES = ['teal', 'mist', 'light']   # 深青 → 晨雾 → 光带

for n in NAMES:
    for ext, mime in (('mp4', 'video/mp4'), ('m4a', 'audio/mp4')):
        b = base64.b64encode(open(os.path.join(here, f'{n}.{ext}'), 'rb').read()).decode()
        open(os.path.join(out, 'data', f'{n}-{ext}.js'), 'w').write(
            f"(window.__RAW=window.__RAW||{{}})['{n}.{ext}']=['{mime}','{b}'];\n")

shutil.copy(os.path.join(here, 'box.js'), out)
snd = open(os.path.join(here, 'sound.js')).read()
a = "list.map(u => ({file: dir + decodeURIComponent(u.split('/').pop()).replace(/\\.[^.]+$/, '.m4a'),"
assert a in snd, '找不到 sound.js 里取声音文件的那一行'
snd = snd.replace(a, "list.map((u, i) => ({file: window.__SNDLIST[i],")
open(os.path.join(out, 'sound.js'), 'w').write("// 离线版。由 gh/build_offline.py 生成\n" + snd)

html = open(os.path.join(here, 'index.html')).read()
a = "<script>window.__VLIST = ['teal.mp4', 'mist.mp4', 'light.mp4'];"
assert a in html
data = ''.join(f'<script src="data/{n}-{e}.js"></script>' for n in NAMES for e in ('mp4', 'm4a'))
html = html.replace(a, data + """
<script>/* 把塞在 data/*.js 里的文字还原成视频和声音（本机内部地址，同一个网页里用，不会被拦） */
const __url = k => { const [t, s] = window.__RAW[k], b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); delete window.__RAW[k]; return URL.createObjectURL(new Blob([u], {type: t})); };
window.__SNDLIST = ['teal.m4a', 'mist.m4a', 'light.m4a'].map(__url);
window.__VLIST = ['teal.mp4', 'mist.mp4', 'light.mp4'].map(__url);""")
import re; html = re.sub(r'<script src="face.js[^"]*"></script>', '', html); html = re.sub(r'(box|sound).js\?r=\d+', r'\1.js', html)
a = '请允许使用摄像头，然后坐在屏幕正前方，慢慢左右移动你的头'; assert a in html
html = html.replace(a, '慢慢左右移动鼠标，就像左右晃头；找到中间那条缝')
a = "else if (!on && dt > 15000) { tip.textContent = '没认到脸？也可以左右移动鼠标来看'; if (dt > 25000) { tip.style.opacity = 0; clearInterval(iv); } }"
assert a in html; html = html.replace(a, "else if (dt > 12000) { tip.style.opacity = 0; clearInterval(iv); }")
open(os.path.join(out, 'index.html'), 'w').write(html)
open(os.path.join(out, '先看我.txt'), 'w').write("""磨砂玻璃与一条缝（离线版）

1. 整个文件夹解压，双击 index.html，最好用 Chrome 或 Edge 打开（不用联网）。打不开的话，右键 index.html →「打开方式」选 Chrome 或 Edge。
2. 打开要等几秒：视频和声音都在文件里，要先读出来。
3. 点一下画面才有声音，戴耳机更好。右下角的按钮是全屏。
4. 慢慢左右移动鼠标，就像在玻璃前左右晃头。隔着磨砂只看得到模糊的颜色，中间那条缝里才看得清；
   鼠标对准缝的时候，声音也从闷变清楚。鼠标不动时，画面会自己慢慢晃。
5. 后面的影像有三段（深青 → 晨雾 → 光带），每段 30 秒，自然过渡，每段配自己的声音。
""")
tot = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(out) for f in fs)
print('离线版', out, round(tot / 1e6, 1), 'MB')

# 打成 Windows 也能直接解压的 zip：里面全是英文名（中文文件名在 Windows 自带解压里会出问题）
import subprocess, tempfile
tmp = tempfile.mkdtemp(); pkg = os.path.join(tmp, 'mosha-offline'); shutil.copytree(out, pkg)
t = open(os.path.join(pkg, '先看我.txt'), encoding='utf-8').read(); os.remove(os.path.join(pkg, '先看我.txt'))
open(os.path.join(pkg, 'README.txt'), 'w', encoding='utf-8-sig').write(t.replace('\n', '\r\n'))
z = os.path.normpath(os.path.join(here, '..', 'mosha-offline.zip'))
if os.path.exists(z): os.remove(z)
subprocess.run(['zip', '-qr', '-X', z, 'mosha-offline'], cwd=tmp, check=True); shutil.rmtree(tmp)
print('zip', z)
