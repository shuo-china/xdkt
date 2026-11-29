from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,math
S=Path(__file__).resolve().parents[2]/'outputs/zuma-leader-unified-actions-20261105'
r=json.loads((S/'frame-registration.json').read_text(encoding='utf8'))
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22)
cache={}
for n,q in r['frames'].items():
 im=Image.open(S/q['source']).convert('RGBA').crop(q['cell']);scale=q['scale']*.44
 cache[n]=(im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS),tuple(a*scale for a in q['anchor']))
frames=[]
for k in range(80):
 canvas=Image.new('RGBA',(720,620),(239,239,229,255));draw=ImageDraw.Draw(canvas)
 for i,(clip,label) in enumerate([('walk','移动 · 前后迈步'),('attack','攻击 · 躯干带动挥爪'),('hurt','受击 · 后仰恢复'),('die','死亡 · 屈膝倒地')]):
  cx=(i%2)*360+180;cy=(i//2)*310+280;dur=r['durations'][clip];period=dur+(0 if clip=='walk' else .6);t=min(dur,(k*.075)%period)
  n=next(name for time,name in reversed(r['sequences'][clip]) if time<=t+1e-7);im,(ax,ay)=cache[n]
  canvas.alpha_composite(im,(round(cx-ax),round(cy-ay)))
  draw.text(((i%2)*360+20,(i//2)*310+12),label,font=font,fill=(42,62,46))
 frames.append(canvas.convert('RGB'))
frames[0].save(S/'actions.gif',save_all=True,append_images=frames[1:],duration=75,loop=0,optimize=True)
print('Saved four-action animated proof')

