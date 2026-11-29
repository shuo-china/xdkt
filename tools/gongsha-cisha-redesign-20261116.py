from PIL import Image
import numpy as np, json, math, re
from pathlib import Path
root=Path('E:/game'); out=root/'outputs/gongsha-redesign-20261116'; src=root/'Project/art-source/skills/gongsha-cisha-redesign-20261116'
im=Image.open(out/'generation/generated.png').convert('RGB')
boxes=[(170,275,400,450),(590,210,1000,510),(1070,150,1620,550),(1700,210,2040,510)]
def key(crop):
 a=np.asarray(crop).astype(float); alpha=np.clip((np.max(a,axis=2)-3)*1.04,0,255); rgb=np.clip(a*255/np.maximum(alpha[:,:,None],1),0,255); return Image.fromarray(np.uint8(np.dstack((rgb,alpha))),'RGBA')
phases=[key(im.crop(b)) for b in boxes]
for i,p in enumerate(phases): p.save(out/f'phase-{i}.png')
raw=(root/'Project/assets/scripts/GongshaRegistration.ts').read_text(encoding='utf8'); seg=json.loads(re.search(r'GONGSHA_SEGMENTS = (.*) as const;',raw).group(1))
atlas=Image.open(src/'gongsha-before.png').convert('RGBA')
for f,phase in enumerate([0,1,1,2,2,3]):
 p=phases[phase]; w,h=p.size
 ax,ay,bx,by=seg[2][f]; ax=(128+ax)*2; ay=(128+ay)*2; bx=(128+bx)*2; by=(128+by)*2
 # Map the trailing and leading ends of the painted arc to the registered blade axis.
 sx,sy=w*.16,h*.73; tx,ty=w*.82,h*.55
 dx,dy=tx-sx,ty-sy; ex,ey=bx-ax,by-ay
 den=dx*dx+dy*dy; a=(ex*dx+ey*dy)/den; b=(ey*dx-ex*dy)/den
 det=a*a+b*b
 # output-to-input similarity transform
 c=ax-a*sx+b*sy; d=ay-b*sx-a*sy
 transform=(a/det,b/det,(-a*c-b*d)/det,-b/det,a/det,(b*c-a*d)/det)
 cell=p.transform((512,512),Image.Transform.AFFINE,transform,Image.Resampling.BICUBIC)
 atlas.paste(cell,(2*512,f*512)); atlas.paste(cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(6*512,f*512))
atlas.save(out/'gongsha-candidate.png')
# Build three cisha extension frames around the existing hit-line registration.
raw=Image.open(src/'cisha-original.png').convert('RGBA'); bbox=raw.getchannel('A').getbbox(); raw=raw.crop(bbox)
cisha=Image.new('RGBA',(2172,1448)); anchors=[(350.7449333333334,390.1966677830981),(248.96317757009348,370.889292382376),(128.35561403508774,372.589253141994)]
for f,(width,forward) in enumerate([(260,80),(370,130),(430,180)]):
 h=round(raw.height*width/raw.width); p=raw.resize((width,h),Image.Resampling.LANCZOS)
 ar=np.asarray(p); bright=(ar[:,:,:3].min(2)>220)&(ar[:,:,3]>128); ys,xs=np.nonzero(bright)
 cx=float(xs.mean()) if len(xs) else width*.65; cy=float(ys.mean()) if len(ys) else h*.5
 x=round(anchors[f][0]+forward-cx); y=round(anchors[f][1]-cy)
 cell=Image.new('RGBA',(724,724));cell.alpha_composite(p,(x,y)); cisha.paste(cell,(724*f,0));cisha.paste(cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(724*f,724))
cisha.save(out/'cisha-candidate.png')
