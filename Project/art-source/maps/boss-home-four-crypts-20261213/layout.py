"""Compute the original field and bronze inlay coordinates. No texture manipulation."""
import cv2, numpy as np, json, hashlib, math, random
from scipy.spatial import cKDTree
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
# A continuous margin on the blocked side for visual stone coping sampling, never modifies collision.
# Convolve the local clearance deficit along the rims to avoid cell-sized protrusions.
gaps=(np.maximum(0,46-signed)*walk).reshape(H//8,8,W//8,8).max(axis=(1,3))
envelope=cv2.dilate(gaps,np.ones((27,27),np.uint8))
buffered=cv2.GaussianBlur(envelope,(27,27),6)
signed+=cv2.resize(buffered,(W,H),interpolation=cv2.INTER_CUBIC)
signed=cv2.GaussianBlur(signed,(19,19),5)
assert signed[walk==1].min()>42
np.clip(np.round(signed*16),-32760,32760).astype('<i2').tofile(dest/'dist.i16')
del buffered
# Distinguish internal crypts from the cavern. Extend labels to include the margins.
zones=np.zeros_like(fb)
rings=[];anchors=[];uvs=[]
for j,q in enumerate(paths):
 delta=np.roll(q,-1,axis=0)-q
 ls=np.r_[0,np.cumsum(np.linalg.norm(delta,axis=1))]
 samples=np.arange(0,ls[-1],5)
 pts=np.column_stack([np.interp(samples,ls,np.r_[k,k[0]]) for k in q.T])
 fine=np.linspace(0,ls[-1],round(ls[-1]*3),endpoint=False)
 anchors.append(np.column_stack([np.interp(fine,ls,np.r_[k,k[0]]) for k in q.T]))
 uvs.append(fine*(round(ls[-1]/812)*812/ls[-1]))
 rings.append(np.round(pts,2).tolist())
 if j:
  poly=np.round(q).astype(np.int32)
  cv2.fillPoly(zones,[poly],j)
  cv2.polylines(zones,[poly],True,j,472)
 print('ring',j,'center',(q.min(axis=0)+q.max(axis=0))/2)
zones.tofile(dest/'zones.u8')

# Horizontal texture coordinates wrap each physical rim by an integral number of repeats.
tree=cKDTree(np.vstack(anchors)); u=np.hstack(uvs)
data=np.zeros((H,W),np.float32)
for y in range(0,H,256):
 iy,ix=np.where((signed[y:y+256]>-8)&(signed[y:y+256]<64));iy+=y
 _,ind=tree.query(np.column_stack([ix+.5,iy+.5]),workers=5)
 data[iy,ix]=u[ind]
data.tofile(dest/'atlas.f32')
del data
# A flat band in the pavement links the nine main nodes. No additional blockers.
nw=(-33,21.7);ne=(33,21.7);sw=(-33,-21.7);se=(33,-21.7)
n=(0,43.4);e=(66,0);s=(0,-43.4);w=(-66,0)
inlays=[[nw,n,ne,e,se,s,sw,w],[nw,se],[sw,ne],[nw,(-52.4,35.55)],[ne,(51.9,35.55)],[sw,(-51.9,-34.9)],[se,(51.9,-34.9)]]
band=np.ones_like(clear).repeat(10,0).repeat(10,1)
for j,track in enumerate(inlays):
 poly=np.array(track)*[40,-40]+[W/2,H/2]
 pts=rounded(poly) if not j else poly
 for a,b in zip(pts,np.roll(pts,-1,axis=0) if not j else pts[1:]):
  xx,yy=np.round(np.linspace(a,b,round(np.linalg.norm(b-a)*3)+1)).astype(int).T
  assert walk[yy,xx].all(),j
  band[yy,xx]=0
d=cv2.distanceTransform(band,cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
np.minimum(np.round(cv2.GaussianBlur(d,(5,5),.92)*8),65535).astype('<u2').tofile(dest/'path.u16')
meta=dict(world=[168,112],source=[W,H],loops=len(paths),contourSha256=digest,groundCells=int(clear.sum()),sourceWalkPixels=int(walk.sum()),minMargin=float(signed[walk==1].min()),inlays=inlays)
(O/'layout.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8')
(dest/'rings.json').write_text(json.dumps(rings),encoding='utf8')
print('Coping kept off all walkable pixels. Minimum',meta['minMargin'])
