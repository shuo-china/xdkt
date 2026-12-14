"""Rebuild ONLY the archived footprint, wall UV coordinates and detail anchors. No art is drawn here."""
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
# Recover the legacy decorative loci using the same deterministic point selector.
placed=[]; front=[]; rear=[]; rng=random.Random(64518)
for j,path in enumerate(rawpaths):
 for a,b in zip(path,np.roll(path,-1,axis=0)):
  vx,vy=b-a;L=math.hypot(vx,vy)
  if L<225:continue
  count=max(1,round(L/(360 if j==0 else 349)))
  for k in range(count):
   f=(k+.5)/count; x,y=a+(b-a)*f
   options=[(x+vy/L*i,y-vx/L*i) for i in [42,-42,48,-48,54,-54,59,-59]]
   option=next(((u,v) for u,v in options if 6<u<W-6 and 6<v<H-6 and inside[int(v),int(u)]>21 and 2.1<=D[int(v)//10,int(u)//10]<=5.7),None)
   if not option:continue
   x,y=option
   if any(math.hypot(x-u,y-v)<180 for u,v in placed):continue
   placed.append((x,y)); key=['torch','cluster1','urns','stone','torch','broken','cluster2','slab'][(len(placed)+2*j)%8]
   scale=rng.uniform(.86,1.24)
   if key in ('torch','broken','urns'):front.append((key,round(float(x),3),round(float(y),3)))
   else:rear.append([key,x,y,scale,False])
   for ii in range(2):
    u,v=x+vx/L*(38+42*ii),y+vy/L*(38+42*ii)
    if 4<u<W-4 and 4<v<H-4 and inside[int(v),int(u)]>27 and not clear[int(v)//10,int(u)//10]:
     rear.append([['moss','cobble','rock','gravel'][(len(placed)+ii)%4],u,v,rng.uniform(.66,.95),bool(ii)])
assert sorted(front)==sorted((p['assetId'],p['x'],p['y']) for p in old['scene']['props'])
assert len(rear)==155
# The signed distance and tangent parameter are independent of every material.
signed=inside-cv2.distanceTransform(1-fb,cv2.DIST_L2,5)
del inside,fb
samples=[];lengths=[];uv=[]
for i,q in enumerate(paths):
 delta=np.roll(q,-1,axis=0)-q
 lens=np.linalg.norm(delta,axis=1);s=np.r_[0,np.cumsum(lens)]
 L=s[-1];lengths.append(float(L))
 t=np.linspace(0,L,round(L*4),endpoint=False)
 segment=np.searchsorted(s,t,side='right')-1
 samples.append(q[segment]+delta[segment]*((t-s[segment])/lens[segment])[:,None])
 uv.append(t*(round(L/1296)*1296/L)+i*197)
U=np.concatenate(uv).astype(np.float32);tree=cKDTree(np.vstack(samples))
along=np.zeros_like(signed)
for y in range(0,H,320):
 yy,xx=np.where(np.abs(signed[y:y+320])<46);yy+=y
 dist,ii=tree.query(np.column_stack([xx+.5,yy+.5]),workers=6)
 along[yy,xx]=U[ii]
 signed[yy,xx]=np.sign(signed[yy,xx])*dist
# Blend between exact sub-pixel curves and the coarse field only far outside the cap.
signed=cv2.GaussianBlur(signed,(5,5),.84)
walk=np.repeat(np.repeat(clear,10,axis=0),10,axis=1)
guard=cv2.distanceTransform(1-walk,cv2.DIST_L2,5)
foot=(signed>=6.5)&(signed<=32)&(guard>.75)
assert not np.any(foot&walk.astype(bool))
info=dict(world=[168,112],source=[W,H],loops=len(paths),contourSha256=digest,wallHeight=54,foot=[6.5,32],lengths=lengths,
           groundCells=int(clear.sum()),footOverWalkPixels=int(np.sum(foot&walk.astype(bool))),clearanceMin=float(signed[walk==1].min()),props=len(front),details=len(rear))
print(info)
(O/'layout.json').write_text(json.dumps(dict(info=info,rear=rear,paths=[q.tolist() for q in paths]),indent=2),encoding='utf8')
np.clip(signed*32,-32000,32000).astype('<i2').tofile(dest/'dist.i16')
np.minimum(guard,12).astype('uint8').tofile(dest/'clearance.u8')
along.astype('<f4').tofile(dest/'along.f32')

# At a few turns binary collision guards had left saw-tooth cuts in the painted
# inner lip. Constrain the inside edge by a smooth envelope below the old guard.
limit=np.full((H,W),32.,np.float32)
yy,xx=np.ogrid[-156:157,-156:157]
spread=np.clip(1-(xx*xx+yy*yy).astype(np.float32)/156**2,0,1)**3
for y,x in zip(*np.where((guard==0)&(signed<33))):
 region=limit[max(0,y-156):y+157,max(0,x-156):x+157]
 a,b=max(0,156-y),max(0,156-x)
 np.minimum(region,32-(33.1-signed[y,x])*spread[a:a+region.shape[0],b:b+region.shape[1]],out=region)
assert not np.any((signed>=6.5)&(signed<limit+.85)&(walk==1))
info.update(minVisualInnerLimit=float(limit.min()),contourFit=True)
(O/'layout.json').write_text(json.dumps(dict(info=info,rear=rear,paths=[q.tolist() for q in paths]),indent=2),encoding='utf8')
np.rint(limit*32).astype('<u2').tofile(dest/'lip.u16')

