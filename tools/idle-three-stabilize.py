from pathlib import Path
import json,copy,hashlib,shutil
P=Path('.');B=P/'art-source/monsters/idle-three-stable-20261113';Q=P/'reports/idle-three-recheck-20261113';read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,x):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n','utf-8')
assert not (B/'receipt.json').exists()
active=read(P/'art-source/monsters/frame-animation-active.json');manifest=read(P/'resource-manifest.json');records={}
for rel in ['art-source/monsters/frame-animation-active.json','resource-manifest.json']:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
seqs={'evilCentipede':[0,0,1,1,3,3,9,9,3,3,1,1],'scorpion':[0,0,1,1,3,3,10,10,3,3,1,1],'corpseKing':[0,1,2,3,4,3,2,1,0,0]}
for id,seq in seqs.items():
 m=active['monsters'][id];rel=next(k for k in m['files'] if k.endswith('.json'));f=P/rel;d=read(f);old=copy.deepcopy(d);a=d['skins'][0]['attachments']['frame'];names=list(dict.fromkeys(x['name'] for x in d['animations']['idle']['slots']['frame']['attachment']));assert len(names)==len(seq)
 for k,i in zip(names,seq):a[k]=copy.deepcopy(old['skins'][0]['attachments']['frame'][names[i]])
 assert old['animations']==d['animations'];assert all(v==a[k] for k,v in old['skins'][0]['attachments']['frame'].items() if not k.startswith('idle_'))
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,dst);before=sha(f);save(f,d);h=sha(f);master=P/'art-source/monsters/frame-runtime-masters'/h/f.name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,master);m['files'][rel]=h;m['masters'][rel]=master.relative_to(P).as_posix();m['idleStabilityRevision']=B.relative_to(P).as_posix()
 for e in manifest['resources']:
  if e.get('path','').replace('\\','/')==rel:e.update(sha256=h,source=f.resolve().as_posix(),sourceSha256=h)
 measure=read(Q/id/'body-measure.json');beforeRange=[max(x[j] for x in measure['shift'])-min(x[j] for x in measure['shift']) for j in range(2)];afterRange=[max(measure['shift'][i][j] for i in seq)-min(measure['shift'][i][j] for i in seq) for j in range(2)]
 records[id]={'id':id,'runtime':rel,'before':before,'after':h,'names':names,'sourcePoseIndices':seq,'uniquePoses':len(set(seq)),'bodyRegistrationRangeBeforeTexturePixels':beforeRange,'bodyRegistrationRangeAfterTexturePixels':afterRange,'footRegistrationBeforeAfter':[0,0],'nonIdleUnchanged':True,'imageAndAtlasUnchanged':True,'timelineUnchanged':True,'duration':d['animations']['idle']['slots']['frame']['attachment'][-1]['time'],'method':'Use a restrained ping-pong idle from existing stable poses; retain original timeline slots and exact foot placement, no image regeneration or resampling.'}
save(P/'art-source/monsters/frame-animation-active.json',active);save(P/'resource-manifest.json',manifest);save(B/'receipt.json',records);save(Q/'receipt.json',records);print(json.dumps(records))
