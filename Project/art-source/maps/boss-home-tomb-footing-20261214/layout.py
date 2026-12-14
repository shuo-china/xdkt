"""Compute mitered masonry, the signed distance field and inlay coordinates. No texture manipulation."""
import cv2, numpy as np, json, hashlib, math

from pathlib import Path
O=Path(__file__).resolve().parent
dest=O.parents[3]/'outputs'/O.name/'work'
dest.mkdir(parents=True,exist_ok=True)
old=json.loads((O/'before/boss-home-tomb.json').read_text(encoding='utf8'))
W,H=old['scene']['sourceWidth'],old['scene']['sourceHeight']
g=old['collisionGrid']
legacy=np.array([[i=='1' for i in row] for row in g['passable']],dtype=np.uint8)
# Screen projection, x from the centre to the east, v to the north. Vertices on face of coping.
Q=np.array([[90,2168],[701,1771],[701,1630],[1331,1220.5],[1397,1220.5],[1537,1311.5],[1537,1356.5],[1408,1440.35],[1990,1818.65],[2161,1818.65],[2666,1490.4],[2666,1381.9],[2123.08,1029],[1975,1029],[1831,935.4],[1831,905.15],[2472,488.5],[2660,488.5],[3296,75.1]],dtype=float)
def mirror_quadrant(Q):
 right=np.vstack([Q,Q[::-1]*[1,-1]])
 return np.vstack([right,right[::-1]*[-1,1]])*[1,-1]+[3360,2240]
def dirs(q,hole=False):
 delta=np.roll(q,-1,axis=0)-q
 l=np.linalg.norm(delta,axis=1)
 e=delta/l[:,None]; n=e[:,::-1]*[-1,1]*(-1 if hole else 1)
 b=np.roll(n,1,axis=0)
 return e,l,n,(b+n)/(1+(b*n).sum(axis=1))[:,None]
def offset(q,t,hole=False):
 return q+dirs(q,hole)[-1]*t

# Four identical chamfered vaults centred on the four original recesses.
centres=[[3336,1398],[2076,2216],[4644,2264],[3384,3082]]
rx=420/.65
vault=np.array([[-64,-378.4],[64,-378.4],[rx-62,-40.3],[rx-62,40.3],[64,378.4],[-64,378.4],[-rx+62,40.3],[-rx+62,-40.3]])
paths=[mirror_quadrant(Q)]+[vault+c for c in centres]
rings=[np.round(q,4).tolist() for q in paths]
visual=hashlib.sha256(json.dumps(rings).encode()).hexdigest()
# The sharp face is at 8 and its top is 34 pixels wide. Use the exact
# inward edge of that top. Only the game adds the body's .54 radius.
aligned=[offset(q,34,j>0).astype('float32') for j,q in enumerate(paths)]
reference=json.loads((O.parent/'boss-home-cut-stone-20261214'/'layout.json').read_text(encoding='utf8'))
assert visual==reference['visualContourSha256']
cell=g['cellWidth']*W/old['width']
assert cell==10 and g['cellHeight']*H/old['height']==cell
def allowed(col,row):
 p=((col+.5)*cell,(row+.5)*cell)
 return cv2.pointPolygonTest(aligned[0],p,False)>=0 and all(cv2.pointPolygonTest(r,p,False)<=0 for r in aligned[1:])
clear=np.fromiter((allowed(c,r) for r in range(g['rows']) for c in range(g['columns'])),np.uint8).reshape(legacy.shape)
assert np.all(clear>=legacy)
assert cv2.connectedComponents(clear,connectivity=4)[0]==2
assert len(cv2.findContours(clear,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)[0])==5
passable=[''.join(map(str,row)) for row in clear]
digest=hashlib.sha256(''.join(passable).encode('ascii')).hexdigest()
(dest/'passable.json').write_text(json.dumps(passable),encoding='utf8')
(dest/'walk-edges.json').write_text(json.dumps([q.tolist() for q in aligned]),encoding='utf8')
walk=np.repeat(np.repeat(clear,10,axis=0),10,axis=1)
guard=cv2.distanceTransform(1-walk,cv2.DIST_L2,5)
np.minimum(guard,255).astype('uint8').tofile(dest/'guard.u8')
del guard
fb=np.zeros_like(walk)
zones=np.zeros_like(fb)
for j,q in enumerate(paths):
 poly=np.round(q).astype(np.int32)
 cv2.fillPoly(fb,[poly],0 if j else 1)
 if j:
  cv2.fillPoly(zones,[poly],j)
  cv2.polylines(zones,[poly],True,j,472)
zones.tofile(dest/'zones.u8')
del zones
signed=8+cv2.distanceTransform(fb,cv2.DIST_L2,5)-cv2.distanceTransform(1-fb,cv2.DIST_L2,5)
atlas=np.zeros_like(signed)
# Planar, straight-sided capstone strips. The ends meet on an angle bisector.
# One integer number of stone blocks per side, so the joint lands directly on a corner.
def frame(a,b,pad):
 l,t=np.maximum(0,np.floor(np.minimum(a,b)-pad).astype(int))
 r,bm=np.minimum([W,H],np.ceil(np.maximum(a,b)+pad).astype(int))
 yy,xx=np.ogrid[t:bm,l:r]
 return np.s_[t:bm,l:r],xx+.5-a[0],yy+.5-a[1]
for j,q in enumerate(paths):
 e,l,n,m=dirs(q,j>0)
 for i,a in enumerate(q):
  k=(i+1)%len(q)
  roi,x,y=frame(a,q[k],145)
  u=x*e[i,0]+y*e[i,1]; t=x*n[i,0]+y*n[i,1]
  u0=t*(m[i]@e[i]); u1=l[i]+t*(m[k]@e[i])
  ok=(u>=u0-1e-5)&(u<=u1+1e-5)&(t>=-14)&(t<=63)
  signed[roi][ok]=t[ok]+8
  count=max(1,round((l[i]+17*((m[k]-m[i])@e[i]))/81.2))
  atlas[roi][ok]=((u[ok]-u0[ok])/(u1[ok]-u0[ok])*81.2*count+812)%812
idx=np.argmin(np.where(walk>0,signed,1e4)); m=signed.flat[idx]
print('min',float(m),'at',idx%W,idx//W,'pixels',int(np.sum((signed<=42)&(walk>0))))
# Quantisation error is bounded by half the diagonal of one cell. All
# four corners of the body stay on the paved side with the standard radius.
assert np.all(fb[walk==1])
slack=cell/np.sqrt(2)+.1
assert m>=42-slack and signed[walk==0].max()<=42+slack
full=signed.reshape(448,10,672,10).min(axis=(1,3))>=42
restored=int((full & (legacy==0)).sum())
assert not np.any(full & (clear==0))
edge=(cv2.dilate(legacy,np.ones((3,3),np.uint8))-legacy)>0
gap=np.percentile(signed[5::10,5::10][edge]-42,[0,25,50,75,95,100])
print('fully clear recovered',restored,'new',int(clear.sum()),'min signed',m,'max blocked',signed[walk==0].max())
np.clip(np.round(signed*16),-32760,32760).astype('<i2').tofile(dest/'dist.i16')
atlas.tofile(dest/'atlas.f32')
del atlas,fb
# The floor fillets use the same projection. End stops are hidden under the bi disks.
nw=(-33,21.7);ne=(33,21.7);sw=(-33,-21.7);se=(33,-21.7)
n=(0,43.4);e=(66,0);s=(0,-43.4);w=(-66,0)
inlays=[[nw,n,ne,e,se,s,sw,w],[nw,se],[sw,ne],[nw,(-52.6,34.6)],[ne,(52.6,34.6)],[sw,(-52.6,-34.6)],[se,(52.6,-34.6)]]
d=np.full((H,W),6000,np.float32)
for j,track in enumerate(inlays):
 pts=np.array(track)*[40,-40]+[W/2,H/2]
 if j==0:E,L,N,M=dirs(pts)
 for i,(a,b) in enumerate(zip(pts,np.roll(pts,-1,axis=0) if not j else pts[1:])):
  xx,yy=np.round(np.linspace(a,b,round(np.linalg.norm(b-a)*3)+1)).astype(int).T
  assert walk[yy,xx].all(),(j,i,xx[walk[yy,xx]==0][:8])
  length=np.linalg.norm(b-a)
  v=(b-a)/length
  roi,x,y=frame(a,b,225)
  u=x*v[0]+y*v[1]; t=y*v[0]-x*v[1]
  if j==0:
   ok=(u>=t*(M[i]@v))&(u<=length+t*(M[(i+1)%len(pts)]@v))
  else:ok=(u>=0)&(u<=length)
  np.minimum(d[roi],abs(t),out=d[roi],where=ok)
np.round(d*8).astype('<u2').tofile(dest/'path.u16')
meta=dict(world=[168,112],source=[W,H],loops=len(paths),contourSha256=visual,legacyRegistry=old['scene']['registrySha256'],collisionSha256=digest,visualContourSha256=visual,straightSegments=[len(q) for q in paths],groundCells=int(clear.sum()),sourceWalkPixels=int(walk.sum()),minMargin=float(m),copingWidth=34,fullyPavedRestored=restored,added=int(clear.sum()-legacy.sum()),legacy=int(legacy.sum()),oldBlockedEdgeGap=gap.tolist(),maxCellError=round(slack,2),centres=centres,inlays=inlays)
(O/'layout.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8')
(dest/'rings.json').write_text(json.dumps(rings),encoding='utf8')
print('Grid centres match the five stone edges.',meta['straightSegments'])
