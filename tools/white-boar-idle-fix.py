from pathlib import Path
import json,hashlib,shutil,cv2,numpy as np,copy
from PIL import Image
P=Path(r'E:\game\Project');B=P/'art-source/monsters/white-boar-idle-fix-20261113';Q=P/'reports/white-boar-idle-fix-20261113';B.mkdir(exist_ok=True);read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf-8')
rel='assets/resources/spine/white-boar-frames/WhiteBoarFramesPixels.json';f=P/rel;d=read(f);before=copy.deepcopy(d);assert not (B/'receipt.json').exists()
anchors=[]
for i in range(12):
 a=np.array(Image.open(Q/f'idle_{i:03d}.png'));stats=cv2.connectedComponentsWithStats((a[248:264,155:260,3]>128).astype('uint8'))[2][1:];feet=sorted([x for x in stats if x[4]>100],key=lambda x:x[0]);assert len(feet)==2
 anchor=[float(np.mean([155+x[0]+(x[2]-1)/2 for x in feet])),float(np.mean([248+x[1]+x[3]-1 for x in feet]))];anchors.append(anchor)
target=anchors[0];deltas=[]
for i,a in enumerate(anchors):
 k=f'idle_{i:03d}';v=d['skins'][0]['attachments']['frame'][k];dx=(target[0]-a[0])*v['width']/506;dy=(a[1]-target[1])*v['height']/289;v['x']+=dx;v['y']+=dy;deltas.append([dx,dy])
for k,v in before['skins'][0]['attachments']['frame'].items():
 if not k.startswith('idle_'):assert d['skins'][0]['attachments']['frame'][k]==v
assert before['animations']==d['animations']
for r in [rel,'art-source/monsters/frame-animation-active.json','resource-manifest.json']:
 dest=B/'before'/r;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/r,dest)
original=sha(f);save(f,d);a=read(P/'art-source/monsters/frame-animation-active.json');m=a['monsters']['whiteBoar'];h=sha(f);master=P/'art-source/monsters/frame-runtime-masters'/h/f.name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,master);m['files'][rel]=h;m['masters'][rel]=master.relative_to(P).as_posix();m['idleAnchorRevision']=B.relative_to(P).as_posix();save(P/'art-source/monsters/frame-animation-active.json',a)
a=read(P/'resource-manifest.json')
for e in a['resources']:
 if e.get('path','').replace('\\','/')==rel:e.update(sha256=h,source=f.as_posix(),sourceSha256=h)
save(P/'resource-manifest.json',a)
r={'revision':B.name,'runtime':rel,'before':original,'after':h,'method':'Translate idle region attachments only using the midpoint of two opaque hoof components; exclude hanging weapon. No image changes/resampling. Preserve all other attachments and all timelines.','anchorsTexturePixels':anchors,'target':target,'offsetSpineUnits':deltas,'anchorRangeBefore':np.ptp(anchors,axis=0).tolist(),'anchorRangeAfter':[0,0],'frameCount':12,'duration':3.25,'nonIdleUnchanged':True};save(B/'receipt.json',r);save(Q/'receipt.json',r);print(json.dumps(r))
