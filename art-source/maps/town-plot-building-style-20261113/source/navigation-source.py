"""Conservative editor navigation with the runtime hero's 0.54 world radius."""
from pathlib import Path
import json, numpy as np
from scipy.ndimage import label
ROOT=Path(__file__).resolve().parents[1];REV='town-plot-building-style-20261113';OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV
s=json.loads((OUT/'editor/public/scene.json').read_text(encoding='utf8'));g=s['grid'];u=np.array(g['u']);v=np.array(g['v']);origin=np.array(g['origin']);M=np.column_stack([u,v]);step=.125;axis=np.arange(g['min'],g['max']+step/2,step);cols,rows=np.meshgrid(axis,axis);xy=origin+cols[:,:,None]*u+rows[:,:,None]*v;actor_radius=.54*64;radius=actor_radius+9
normal=abs(np.linalg.det(M))/np.linalg.norm(u);edge=radius/normal
free=(cols>=g['min']+edge)&(cols<=g['max']-edge)&(rows>=g['min']+edge)&(rows<=g['max']-edge)
actual_edge=actor_radius/normal;actual_free=(cols>=g['min']+actual_edge)&(cols<=g['max']-actual_edge)&(rows>=g['min']+actual_edge)&(rows<=g['max']-actual_edge)
obstacles=[];circles=[];colliders=[]
# The user's whole-sprite diamond is a placement envelope, not a solid wall.
# Walk collisions follow the visible ground base; trunks/lamps use small circles.
inverse=np.linalg.inv(M)
for e in s['entities']:
    if e['hidden']:continue
    if e.get('groundCollision'):
        p=e['placement'];q=e['groundCollision'];c=e['col']+p['width']/2+q['offset'][0]-q['width']/2;r=e['row']+p['depth']/2+q['offset'][1]-q['depth']/2
        obstacles.append((c,r,q['width'],q['depth'],e['id']));colliders.append({'id':e['id'],'kind':'grid-rect','col':c,'row':r,'width':q['width'],'depth':q['depth']});continue
    if e.get('courtyard'):continue
    p=e['placement'];n=p['width'];part=e['sprites'][0]
    if e['kind']=='npc' and not e.get('activitySprite'):
        q=origin+M@np.array([e['col']+.5,e['row']+.5]);circles.append((q,18));colliders.append({'id':e['id'],'kind':'circle','x':float(q[0]),'y':float(q[1]),'radius':18});continue
    w,h=part['width'],part['height'];bx=e['x']+part['dx']*(-1 if e['flip'] else 1)-w*.5;by=e['y']+part['dy']-h
    ground=np.array([bx+w*.5,by+h*.79]);center=inverse@(ground-origin)
    factor=.55 if e['kind']=='building' else .68 if e['kind']=='landmark' else .55
    size=min(n*factor,w/(2*np.linalg.norm(u))*.95)
    c,r=center-size/2;obstacles.append((float(c),float(r),size,size,e['id']));colliders.append({'id':e['id'],'kind':'grid-rect','col':float(c),'row':float(r),'width':size,'depth':size})
for i,p in enumerate(s['fixedProps']):
    if p['role'] in ['city-wall','flowers']:continue
    w,h=p['width']*p['scale'],p['height']*p['scale'];q=np.array([p['x']+w*(.5-p['pivot'][0]),p['y']+h*(.92-p['pivot'][1])]);rad=max(10,min(30,w*(.12 if p['role']=='tree' else .24)));circles.append((q,rad));colliders.append({'id':'fixed-'+str(i),'kind':'circle','x':float(q[0]),'y':float(q[1]),'radius':rad})
for p in g['blockedCells']:
    if p['reason']=='水面':obstacles.append((p['col'],p['row'],1,1,p['reason']));colliders.append({'id':'water','kind':'grid-rect','col':p['col'],'row':p['row'],'width':1,'depth':1})
for c,r,w,d,name in obstacles:
    inside=(cols>=c)&(cols<=c+w)&(rows>=r)&(rows<=r+d)
    pts=[origin+M@np.array(q) for q in [(c,r),(c+w,r),(c+w,r+d),(c,r+d)]]
    dist=np.full(cols.shape,np.inf)
    for a,b in zip(pts,pts[1:]+pts[:1]):
        delta=b-a;t=np.clip(np.sum((xy-a)*delta,axis=2)/np.dot(delta,delta),0,1);dist=np.minimum(dist,np.linalg.norm(xy-(a+t[:,:,None]*delta),axis=2))
    free&=~(inside|(dist<radius))
    actual_free&=~(inside|(dist<actor_radius))
for q,rad in circles:
    distances=np.linalg.norm(xy-q,axis=2);free&=distances>=radius+rad;actual_free&=distances>=actor_radius+rad
actual_components,actual_n=label(actual_free);actual_counts=np.bincount(actual_components.ravel());actual_counts[0]=0;actual_main=int(actual_counts.argmax())
# The fence's visible rails are solid; the gate opening is left clear.
for e in s['entities']:
    if not e.get('courtyard') or e['hidden']:continue
    offset=np.array(e['courtyard']['localOffsetPixels']);base=np.array([e['x'],e['y']])
    for aa,bb in e['courtyard']['localFenceSegments']:
        a=base+M@(np.array(aa)-2.5)+offset;b=base+M@(np.array(bb)-2.5)+offset;delta=b-a;t=np.clip(np.sum((xy-a)*delta,axis=2)/np.dot(delta,delta),0,1);distance=np.linalg.norm(xy-(a+t[:,:,None]*delta),axis=2)
        free&=distance>=radius+5;actual_free&=distance>=actor_radius+5;colliders.append({'id':e['id'],'kind':'segment','a':a.tolist(),'b':b.tolist(),'radius':5})
actual_components,actual_n=label(actual_free);actual_counts=np.bincount(actual_components.ravel());actual_counts[0]=0;actual_main=int(actual_counts.argmax())

components,n=label(free);counts=np.bincount(components.ravel());counts[0]=0;main=int(counts.argmax());islands=[]
for i in range(1,n+1):
    if i==main:continue
    rr,cc=np.nonzero(components==i);islands.append({'samples':len(rr),'center':[float(axis[cc].mean()),float(axis[rr].mean())]})
reachable=components==main;rr,cc=np.nonzero(reachable)
def nearest(c,r):
    ds=(axis[cc]-c)**2+(axis[rr]-r)**2;j=int(ds.argmin());return int(rr[j])*len(axis)+int(cc[j]),float(np.sqrt(ds[j]))
start,_=nearest(1.5,.5);parent={start:start};queue=[start];N=len(axis)
for idx in queue:
    row,col=divmod(idx,N)
    for dc,dr in [(1,0),(-1,0),(0,1),(0,-1)]:
        nc,nr=col+dc,row+dr;j=nr*N+nc
        if 0<=nc<N and 0<=nr<N and reachable[nr,nc] and j not in parent:parent[j]=idx;queue.append(j)
routes=[]
for name,c,r in [('membership', 3.5, -0.8), ('recycle', 6.5, -0.8), ('bloodstone', -0.8, -6.5), ('tailor', -1.8, 4.5), ('gems', -1.8, 9.5), ('strengthen', -1.3, -3.0), ('weaponshop', -1.3, -4.0), ('portal', 1.5, 0.5), ('pond', 8, -4), ('tailor-yard-gate', -1.5550075396162801, 3.5929502964429494), ('accessory-yard-gate', -1.5550075396162801, 8.592950296442948)]:
    goal,distance=nearest(c,r);ids=[];i=goal
    while i!=start:ids.append(i);i=parent[i]
    ids.append(start);ids.reverse();routes.append({'name':name,'target':[c,r],'approachDistanceTiles':distance,'path':ids})
report={'status':'pass' if actual_n==1 and all(r['approachDistanceTiles']<1.1 for r in routes) else 'needs-layout-fix','actorRadiusWorld':.54,'sourcePixelsPerWorldUnit':64,'radiusSourcePixels':actor_radius,'extraClearanceSourcePixels':9,'sampleStepTiles':step,'allBodyPassableSamples':int(actual_free.sum()),'reachableSamples':int(actual_counts[actual_main]),'isolatedAreasAtActualRadius':actual_n-1,'previewConservativeReachableSamples':int(reachable.sum()),'previewOnlyExcludedBoundarySamples':islands,'routes':routes,'scope':'editor ground-base navigation; actual-radius connectivity audited separately from padded preview graph; runtime game map unchanged'}
(REPORT/'navigation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
data={'columns':N,'min':g['min'],'step':step,'walkable':reachable.astype(int).ravel().tolist(),'start':start,'origin':g['origin'],'u':g['u'],'v':g['v'],'routes':routes,'colliders':colliders}
(OUT/'navigation-data.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf8');print(json.dumps({**report,'routes':[{**r,'path':len(r['path'])} for r in routes]},ensure_ascii=False))
