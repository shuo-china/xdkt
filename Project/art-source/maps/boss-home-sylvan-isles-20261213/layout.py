"""Compute the original field and authored trail coordinates. No texture manipulation."""
import cv2, numpy as np, json, hashlib, math, random
from scipy.interpolate import CubicSpline
from pathlib import Path
O=Path(__file__).resolve().parent
dest=O.parents[3]/'outputs'/O.name/'work'
dest.mkdir(parents=True,exist_ok=True)
old=json.loads((O/'before/boss-home.json').read_text(encoding='utf8'))
W,H=old['scene']['sourceWidth'],old['scene']['sourceHeight']
# Same contour approximation and corner radii as boss-home-rounded-walls-20261130.
g=old['collisionGrid']
clear=np.array([[i=='1' for i in row] for row in g['passable']],dtype=np.uint8)
D=cv2.distanceTransform(1-clear,cv2.DIST_L2,5)
cont=cv2.findContours((D<=7.05).astype(np.uint8),cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)[0]
rawpaths=[cv2.approxPolyDP(c,4.25,True).reshape(-1,2).astype(float)*10+5 for c in cont if cv2.contourArea(c)>350]
rawpaths.sort(key=lambda q:-abs(cv2.contourArea(q.astype('float32'))))
def rounded(poly):
 out=[]
 for a,b,c in zip(np.roll(poly,1,axis=0),poly,np.roll(poly,-1,axis=0)):
  ba=a-b;bc=c-b
  a=b+ba*min(.43,127/np.linalg.norm(ba));c=b+bc*min(.43,127/np.linalg.norm(bc))
  out.extend((1-t)**2*a+2*(1-t)*t*b+t*t*c for t in np.linspace(0,1,20))
 return np.array(out)
paths=[rounded(q) for q in rawpaths]
digest=hashlib.sha256(json.dumps([q.tolist() for q in paths]).encode()).hexdigest()
assert len(paths)==5 and digest==old['scene']['registrySha256'],(len(paths),digest)
hi=np.zeros((H*2,W*2),np.uint8)
for i,q in enumerate(paths):cv2.fillPoly(hi,[np.round(q*2).astype(np.int32)],0 if i else 255)
fb=(cv2.resize(hi,(W,H),interpolation=cv2.INTER_AREA)>=128).astype('uint8')
del hi
assert np.all(fb[5::10,5::10][clear==1])
inside=cv2.distanceTransform(fb,cv2.DIST_L2,5)

# Resample boundary coordinates, in source pixels. Labels follow the unmodified grid.
signed=inside-cv2.distanceTransform(1-fb,cv2.DIST_L2,5)
del inside
signed=cv2.GaussianBlur(signed,(13,13),3)
np.clip(np.round(signed*16),-32760,32760).astype('<i2').tofile(dest/'dist.i16')
walk=np.repeat(np.repeat(clear,10,axis=0),10,axis=1)
guard=cv2.distanceTransform(1-walk,cv2.DIST_L2,5)
np.minimum(guard,255).astype('uint8').tofile(dest/'guard.u8')
# A continuous margin on the blocked side for visual shoreline sampling, never modifies collision.
buffered=cv2.GaussianBlur(np.minimum(guard,150),(69,69),11.5)
np.round(buffered*8).astype('<u2').tofile(dest/'safe.u16')
print('Shore safety distance',buffered[walk==1].max())
del buffered
# Distinguish internal lakes from the outer wood. Extend labels to include the margins.
zones=np.zeros_like(fb)
rings=[]
for j,q in enumerate(paths):
 delta=np.roll(q,-1,axis=0)-q
 ls=np.r_[0,np.cumsum(np.linalg.norm(delta,axis=1))]
 samples=np.arange(0,ls[-1],5)
 pts=np.column_stack([np.interp(samples,ls,np.r_[k,k[0]]) for k in q.T])
 rings.append(np.round(pts,2).tolist())
 if j:
  poly=np.round(q).astype(np.int32)
  cv2.fillPoly(zones,[poly],j)
  cv2.polylines(zones,[poly],True,j,472)
 print('ring',j,'center',(q.min(axis=0)+q.max(axis=0))/2)
zones.tofile(dest/'zones.u8')
# The four diagonal junctions and eight clearings. Controls are in world units.
nw=(-33,21.9);ne=(33,21.9);sw=(-33,-21.8);se=(33,-22)
n=(.125,43.125); e=(65.875,-.125); s=(.125,-43.375); w=(-65.875,-.125)
pathsWorld=[
 [nw,(-28,25.4),(-23.7,27.2),(-18,31.1),(-13,34.8),(-7.8,37.1),(-4.8,40.1),n],
 [n,(5.7,39.8),(10.6,36.1),(16,33.7),(21.7,29.8),(28,25.9),ne],
 [ne,(37.3,19.6),(42,15.45),(49,12.2),(54,9.55),(58.6,5.7),e],
 [e,(59,-4.9),(56.5,-7.6),(51.3,-10.6),(46.9,-14.4),(39,-17.7),se],
 [se,(27.9,-25.5),(22.1,-27.6),(15.5,-33),(10.6,-35.2),(5.5,-40),s],
 [s,(-5.1,-40.7),(-10,-36.6),(-16,-32.65),(-22.3,-29.8),(-27.4,-25.1),sw],
 [sw,(-38,-18.5),(-45,-15.3),(-50.5,-11.2),(-56.8,-8),(-61,-3.5),w],
 [w,(-61.8,3.5),(-54.7,7.6),(-49.7,12.3),(-43.6,15.5),(-38.7,19.1),nw],
 [nw,(-27.6,18.1),(-21.4,14.9),(-16.6,11.5),(-12,9.35),(-5.3,3.7),(0,0),(6.7,-4.7),(10.6,-8.5),(17.3,-11.8),(22.8,-16.3),(28,-18.6),se],
 [sw,(-27.9,-18.6),(-22.1,-14.1),(-17.375,-11.375),(-11.9,-7),(-5.3,-4.1),(0,0),(5.7,4.65),(12,7.7),(18.875,13.125),(24.2,16.1),(28,19.55),ne],
 [nw,(-38,24.55),(-42.6,29.15),(-47.3,31.9),(-52.375,36.625)],
 [ne,(38.8,25.6),(42.25,29.65),(47,32.15),(51.125,36.625)],
 [se,(38,-24.3),(43.6,-29.7),(48.25,-31.7),(51.375,-34.375)],
 [sw,(-38,-25.3),(-42.5,-27.8),(-46.5,-31.8),(-51.625,-34.375)]]
network=np.ones_like(fb);clearings=np.ones_like(fb);samples=0
for i,wp in enumerate(pathsWorld):
 pts=np.array(wp)*[40,-40]+[W/2,H/2]
 ls=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
 x,y=np.round(CubicSpline(ls,pts,bc_type='natural')(np.arange(0,ls[-1],.49))).astype(int).T
 assert walk[y,x].all(),(i,len(x),int((1-walk[y,x]).sum()))
 samples+=len(x);network[y,x]=0
 if i<8 or i>=10:clearings[y[-1],x[-1]]=0
clearings[H//2,W//2]=0
for t,name in [(network,'trails'),(clearings,'hubs')]:
 d=cv2.distanceTransform(t,cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
 np.clip(np.round(d*8),0,65535).astype('<u2').tofile(dest/(name+'.u16'))
# Foot traffic approaches the back of the eight glades. These are quiet material variations on grass.
tracks=[
 [(-52.375,36.625),(-52.8,38.6),(-51.95,40.4),(-52.8,42.3)],
 [(51.125,36.625),(50.6,38.66),(51.9,41.1),(52.8,42.45)],
 [n,(.78,45.55),(3.36,47.78),(4.25,49.74)],
 [e,(67.4,2.6),(67.2,5.3),(66,7),(66.12,9.25)],
 [w,(-67.45,2.8),(-67.2,5.15),(-68.3,8.45)],
 [(-51.625,-34.375),(-52,-31.9),(-53.55,-30.8),(-53.9,-28.35)],
 [(51.375,-34.375),(51.7,-31.7),(53.56,-30.4),(54.1,-28.35)],
 [s,(-1.23,-40.6),(-.46,-38),(-1.91,-35.44),(-1.1,-33.9)]]
approach=np.ones_like(fb);nodes=np.ones_like(fb)
for wp in tracks:
 pts=np.array(wp)*[40,-40]+[W/2,H/2]
 ls=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
 x,y=np.round(CubicSpline(ls,pts,bc_type='natural')(np.arange(0,ls[-1],.49))).astype(int).T
 assert walk[y,x].all(),wp
 approach[y,x]=0
 nodes[y[0],x[0]]=0
for t,name in [(approach,'track'),(nodes,'campHub')]:
 dist=cv2.distanceTransform(t,cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
 np.minimum(dist,255).astype('uint8').tofile(dest/(name+'.u8'))
meta=dict(tracks=tracks,world=[168,112],source=[W,H],loops=len(paths),contourSha256=digest,groundCells=int(clear.sum()),sourceWalkPixels=int(walk.sum()),clearanceMin=float(signed[walk==1].min()),trailSamples=samples,paths=pathsWorld)
(O/'layout.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8')
(dest/'rings.json').write_text(json.dumps(rings),encoding='utf8')
print('Trail coordinates verified:',samples,'min ground margin',meta['clearanceMin'])
