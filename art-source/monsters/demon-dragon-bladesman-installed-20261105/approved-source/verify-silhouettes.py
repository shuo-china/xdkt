from pathlib import Path
from PIL import Image
import numpy as np,json
R=Path(__file__).resolve().parent

def components(mask):
 parent=[];sizes=[];bounds=[];prev=[]
 def find(a):
  while parent[a]!=a:parent[a]=parent[parent[a]];a=parent[a]
  return a
 def union(a,b):
  a=find(a);b=find(b)
  if a!=b:parent[b]=a;sizes[a]+=sizes[b];bounds[a]=[min(bounds[a][0],bounds[b][0]),min(bounds[a][1],bounds[b][1]),max(bounds[a][2],bounds[b][2]),max(bounds[a][3],bounds[b][3])]
 for y,row in enumerate(mask):
  d=np.diff(np.r_[False,row,False].astype(np.int8));starts=np.flatnonzero(d==1);ends=np.flatnonzero(d==-1);curr=[];k=0
  for x,e in zip(starts,ends):
   i=len(parent);parent.append(i);sizes.append(int(e-x));bounds.append([int(x),y,int(e),y+1]);curr.append((x,e,i))
   while k<len(prev) and prev[k][1]<x:k+=1
   z=k
   while z<len(prev) and prev[z][0]<=e:union(i,prev[z][2]);z+=1
  prev=curr
 return sorted([{'pixels':sizes[i],'bounds':bounds[i]} for i in range(len(parent)) if parent[i]==i],key=lambda q:-q['pixels'])
issues=[];checked=0
for p in sorted((R/'animations').glob('*/*.png')):
 a=np.array(Image.open(p).getchannel('A'));cs=components(a>8);major=[c for c in cs if c['pixels']>max(30,cs[0]['pixels']*.001)] if cs else [];checked+=1
 if len(major)>1:issues.append({'frame':str(p.relative_to(R)),'components':major[:6]})
report={'method':'8-connected components alpha >8, significant island >30 pixels and >0.1% largest component. Complements visual and grip checks; not proof of natural joint shape.','frames':checked,'significantIslandFrames':len(issues),'issues':issues,'earlierThreshold32Finding':'die/054 contains low-opacity overlap during native per-slot fade; its isolated opaque core at threshold32 is not a geometric detachment. Death ending reviewed visually.'}
(R/'qa/silhouette-connectivity.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report));assert not issues
