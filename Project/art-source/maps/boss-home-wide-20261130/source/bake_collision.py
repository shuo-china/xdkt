"""Rasterize navigation from the painted floor; rails remain outside the walk mask."""
from collections import deque
from pathlib import Path
import json
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw, ImageFont
p=Path(__file__).parent
rgb=Image.open(p/'BOSS之家-加宽版底图.png').convert('RGB')
a=np.array(rgb,dtype=float); W,H=rgb.size
assert (W,H)==(1536,1024)
v=a@np.array([.2126,.7152,.0722])
sil=nd.binary_closing(v>45,iterations=3)
# Fill small dark mortar / fixture pixels, not the four enclosed voids.
l,n=nd.label(~sil)
counts=np.bincount(l.ravel()); small=(counts<800); small[0]=False
sil|=small[l]
l,n=nd.label(sil)
assert n>0
s=np.bincount(l.ravel());s[0]=0
sil=(l==np.argmax(s))
cl=nd.distance_transform_edt(sil)
walk=cl>=17
# One raster pixel represents 7/64 world units. Cell centres share that transform.
w,h,cw=168,112,.25
x=(np.arange(int(w/cw))+.5)*W*cw/w
y=(np.arange(int(h/cw))+.5)*H*cw/h
fits=nd.map_coordinates(cl, np.meshgrid(y,x,indexing='ij'),order=1,mode='constant')>=17
spawn=(768,509)
sites=[(290,177),(768,117),(1235,177),(1370,512),(1237,827),(768,908),(295,827),(165,512),(940,392),(610,617)]
def pt(i):
 return dict(zip(('x','y'),[round((int(i[0]*w/(W*cw))+.5)*cw-w/2,3),round(h/2-(int(i[1]*h/(H*cw))+.5)*cw,3)]))
# Check all points and route connectivity with the real clearance of 1.25 world units.
padded=np.pad(fits,1)
extra=nd.distance_transform_edt(padded)[1:-1,1:-1]*cw
clear=extra>=1.25
L,n=nd.label(clear); sy,sx=int(spawn[1]*h/(H*cw)),int(spawn[0]*w/(W*cw))
assert L[sy,sx]>0 and n==1
for sx,sy in sites:
 assert L[int(sy*h/(H*cw)),int(sx*w/(W*cw))]>0 and cl[sy,sx]-17>44
# All four voids remain collision holes.
for x0,y0 in [(765,320),(475,500),(1075,500),(765,690)]:
 assert not fits[int(y0*h/(H*cw)),int(x0*w/(W*cw))]
def rows(m): return [''.join(row) for row in np.where(m,'1','0')]
d=dict(width=w,height=h,heroSpawn=pt(spawn),sites=list(map(pt,sites)),collisionGrid=dict(columns=fits.shape[1],rows=fits.shape[0],cellWidth=cw,cellHeight=cw,originX=-w/2,originY=h/2,passable=rows(fits)))
(p/'runtime-layout.json').write_text(json.dumps(d,separators=(',',':')))
# Measure at the middle of the eight ring arms, the four central arms, and the alcove entries.
sections=[(311,422),(608,210),(928,210),(1226,422),(1226,608),(928,807),(608,807),(311,608),(600,405),(933,403),(600,617),(933,614),(368,236),(1168,236),(363,774),(1171,774)]
widths=[round(2*(float(cl[y-10:y+11,x-10:x+11].max())-17)*w/W,1) for x,y in sections]
dump={'worldExtent':[w,h],'collisionCellSize':cw,'walkableAreaPercent':round(100*fits.mean(),1),'walkableCells':int(fits.sum()),'connectedComponentsAt1_25Clearance':n,'bossSites':10,'siteSafeRadiusWorld':[round((cl[y,x]-17)*w/W,1) for x,y in sites],'corridorSampledDiametersWorld':widths}
assert min(widths)>6, widths
print(json.dumps(dump))
(p/'navigation-qa.json').write_text(json.dumps(dump,indent=2))
mini=Image.new('RGB',(W,H),(25,23,25)); mini.paste((180,163,130),(0,0,W,H),Image.fromarray(np.uint8(walk)*255))
# Use the normal minimap world aspect; the live map populates boss icons separately.
mini.resize((768,512),Image.Resampling.LANCZOS).save(p/'minimap.png',optimize=True)
overlay=rgb.convert('RGBA')
t=Image.new('RGBA',(W,H),(33,193,149,0));t.putalpha(Image.fromarray(np.uint8(walk)*52))
overlay=Image.alpha_composite(overlay,t)
dr=ImageDraw.Draw(overlay)
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',24)
for i,(x,y) in enumerate(sites,1):
 dr.ellipse((x-22,y-22,x+22,y+22),fill='#241f1a',outline='#f6cb82',width=3)
 dr.text((x,y),f'{i:02}',fill='#f6cb82',font=f,anchor='mm')
x,y=spawn
dr.ellipse((x-18,y-18,x+18,y+18),fill='#173c38',outline='#b9e8dc',width=3)
dr.text((x,y),'S',fill='#b9e8dc',font=f,anchor='mm')
overlay.convert('RGB').save(p/'BOSS之家-通行与刷点.png',optimize=True)
