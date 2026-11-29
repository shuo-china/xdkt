from pathlib import Path
import json,hashlib,shutil,copy,cv2,numpy as np
from PIL import Image
P=Path('.');O=P/'reports/idle-audit-four-20261113';B=P/'art-source/monsters/idle-audit-four-20261113';B.mkdir(exist_ok=True);read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf-8')
assert not (B/'receipt.json').exists();receipts=[]
for mid,xmin in [('zumaGuardian',90),('zumaStatue',205),('orc',180),('demonDragonBruiser',190)]:
 info=read(O/mid/'info.json');directory=P/info['directory'];f=next(directory.glob('*Pixels.json'));rel=f.as_posix();d=read(f);old=copy.deepcopy(d);y0=info['bbox'][3]-16;anchors=[]
 for n in info['names']:
  a=np.array(Image.open(O/mid/(n+'.png')));stats=cv2.connectedComponentsWithStats((a[y0:y0+20,:,3]>128).astype('uint8'))[2][1:];feet=sorted([s for s in stats if s[4]>100 and s[0]>=xmin],key=lambda s:s[0]);assert len(feet)==2,(mid,n,feet)
  anchors.append([float(np.mean([s[0]+(s[2]-1)/2 for s in feet])),float(np.mean([y0+s[1]+s[3]-1 for s in feet]))])
 target=anchors[0];offsets=[];w,h=info['imageSize']
 for n,a in zip(info['names'],anchors):
  v=d['skins'][0]['attachments']['frame'][n];dx=(target[0]-a[0])*v['width']/w;dy=(a[1]-target[1])*v['height']/h;v['x']+=dx;v['y']+=dy;offsets.append([dx,dy])
 assert d['animations']==old['animations'];assert all(v==d['skins'][0]['attachments']['frame'][k] for k,v in old['skins'][0]['attachments']['frame'].items() if k not in info['names'])
 backup=B/'before'/f;backup.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,backup);oldhash=sha(f);save(f,d)
 receipts.append({'id':mid,'runtime':rel,'before':oldhash,'after':sha(f),'anchorsTexturePixels':anchors,'names':info['names'],'target':target,'imageSize':info['imageSize'],'offsetSpineUnits':offsets,'anchorRangeBefore':np.ptp(anchors,axis=0).tolist(),'anchorRangeAfter':[0,0],'frameCount':12,'duration':info['duration'],'nonIdleUnchanged':True})
for rel in ['art-source/monsters/frame-animation-active.json','resource-manifest.json']:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
a=read(P/'art-source/monsters/frame-animation-active.json')
for r in receipts:
 f=P/r['runtime'];h=r['after'];m=a['monsters'][r['id']];master=P/'art-source/monsters/frame-runtime-masters'/h/f.name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,master);m['files'][r['runtime']]=h;m['masters'][r['runtime']]=master.as_posix();m['idleAnchorRevision']=B.as_posix()
save(P/'art-source/monsters/frame-animation-active.json',a);a=read(P/'resource-manifest.json');byrel={r['runtime']:r for r in receipts}
for e in a['resources']:
 rel=e.get('path','').replace('\\','/')
 if rel in byrel:e.update(sha256=byrel[rel]['after'],source=(P/rel).resolve().as_posix(),sourceSha256=byrel[rel]['after'])
save(P/'resource-manifest.json',a);save(B/'receipt.json',receipts);save(O/'receipt.json',receipts);print(json.dumps(receipts))
