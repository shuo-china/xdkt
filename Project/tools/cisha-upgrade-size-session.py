from pathlib import Path
from PIL import Image
import numpy as np

root=Path('E:/game')
raw=Image.open(root/'Project/art-source/skills/gongsha-cisha-redesign-20261116/cisha-original.png').convert('RGBA')
raw=raw.crop(raw.getchannel('A').getbbox())
atlas=Image.new('RGBA',(2172,1448))
anchors=[(350.7449333333334,390.1966677830981),(248.96317757009348,370.889292382376),(128.35561403508774,372.589253141994)]
for f,(width,forward) in enumerate([(460,80),(560,130),(620,280)]):
    h=round(raw.height*width/raw.width)
    p=raw.resize((width,h),Image.Resampling.LANCZOS)
    a=np.asarray(p); ys,xs=np.nonzero((a[:,:,:3].min(2)>220)&(a[:,:,3]>128))
    cx=float(xs.mean()); cy=float(ys.mean())
    x=round(anchors[f][0]+forward-cx); y=round(anchors[f][1]-cy)
    assert x>=0 and y>=0 and x+width<=724 and y+h<=724, (f,x,y,width,h)
    cell=Image.new('RGBA',(724,724));cell.alpha_composite(p,(x,y))
    atlas.paste(cell,(724*f,0));atlas.paste(cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(724*f,724))
out=root/'outputs/gongsha-cisha-review-session/cisha-expanded.png'
atlas.save(out)
print(out)
