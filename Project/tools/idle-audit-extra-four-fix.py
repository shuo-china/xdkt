from pathlib import Path
import json,copy,hashlib,shutil,cv2,numpy as np
from PIL import Image
P=Path(r'E:\game\Project');B=P/'art-source/monsters/idle-audit-extra-four-20261113';B.mkdir(exist_ok=True);Q=P/'reports/idle-audit-20261113';read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,x):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n','utf-8')
assert not (B/'receipt.json').exists();active=read(P/'art-source/monsters/frame-animation-active.json');manifest=read(P/'resource-manifest.json');records={}
for rel in ['art-source/monsters/frame-animation-active.json','resource-manifest.json']:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
for id,roi in [('redBoar',(165,235,270,252)),('niumoKing',(305,340,450,362)),('demonDragonBladesman',(200,310,350,330)),('magicDragonLord',(370,640,610,670))]:
 m=active['monsters'][id];rel=next(k for k in m['files'] if k.endswith('.json'));f=P/rel;d=read(f);old=copy.deepcopy(d);a=d['skins'][0]['attachments']['frame'];names=sorted(set(x['name'] for x in d['animations']['idle']['slots']['frame']['attachment']));anchors=[];world=[];sizes=[]
 for k in names:
  im=Image.open(Q/id/(k+'.png'));ar=np.array(im);x,y,r,b=roi;stats=cv2.connectedComponentsWithStats((ar[y:b,x:r,3]>128).astype('uint8'))[2][1:];feet=sorted([v for v in stats if v[4]>100],key=lambda v:v[0]);assert len(feet)==2,(id,k,feet)
  anchor=[float(np.mean([x+v[0]+(v[2]-1)/2 for v in feet])),float(np.mean([y+v[1]+v[3]-1 for v in feet]))];anchors.append(anchor);w,h=im.size;sizes.append([w,h]);v=a[k];world.append([v['x']+(anchor[0]-w/2)*v['width']/w,v['y']+(h/2-anchor[1])*v['height']/h])
 target=world[0];deltas=[]
 for k,pt in zip(names,world):
  dx=target[0]-pt[0];dy=target[1]-pt[1];a[k]['x']+=dx;a[k]['y']+=dy;deltas.append([dx,dy])
 assert old['animations']==d['animations'];assert all(v==a[k] for k,v in old['skins'][0]['attachments']['frame'].items() if not k.startswith('idle_'));dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,dst);before=sha(f);save(f,d);h=sha(f);master=P/'art-source/monsters/frame-runtime-masters'/h/f.name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,master);m['files'][rel]=h;m['masters'][rel]=master.relative_to(P).as_posix();m['idleAnchorRevision']=B.relative_to(P).as_posix()
 for e in manifest['resources']:
  if e.get('path','').replace('\\','/')==rel:e.update(sha256=h,source=f.as_posix(),sourceSha256=h)
 records[id]={'runtime':rel,'before':before,'after':h,'names':names,'anchorsTexturePixels':anchors,'canvasSizes':sizes,'targetWorld':target,'offsetSpineUnits':deltas,'anchorRangeBeforeWorld':np.ptp(world,axis=0).tolist(),'anchorRangeAfterWorld':[0,0],'nonIdleUnchanged':True,'imageAndAtlasUnchanged':True,'duration':d['animations']['idle']['slots']['frame']['attachment'][-1]['time']}
save(P/'art-source/monsters/frame-animation-active.json',active);save(P/'resource-manifest.json',manifest);save(B/'receipt.json',records);save(Q/'receipt-extra-four.json',records);print(json.dumps({k:v['anchorRangeBeforeWorld'] for k,v in records.items()}))
