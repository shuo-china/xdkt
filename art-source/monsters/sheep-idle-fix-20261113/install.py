from pathlib import Path
import json,hashlib,shutil
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\sheep-idle-fix-20261113');S=O/'staged';B=P/'art-source/monsters/sheep-idle-fix-20261113';read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf-8')
assert not (B/'receipt.json').exists();base='assets/resources/spine/sheep-frames/SheepFrames';rels=[base+'.png',base+'Pixels.atlas',base+'Pixels.json'];shared=['art-source/monsters/frame-animation-active.json','resource-manifest.json']
for rel in rels+shared:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
for rel in rels:
 assert sha(P/rel)==read(S/'report.json')['sourceHashes'][Path(rel).name];shutil.copy2(S/Path(rel).name,P/rel)
a=read(P/shared[0]);m=a['monsters']['sheep']
for rel in rels:
 h=sha(P/rel);m['files'][rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);m['masters'][rel]=master.relative_to(P).as_posix()
m['idleSmoothRevision']='art-source/monsters/sheep-idle-fix-20261113';save(P/shared[0],a);manifest=read(P/shared[1])
for e in manifest['resources']:
 rel=e.get('path','').replace('\\','/')
 if rel in rels:e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
save(P/shared[1],manifest);r=read(S/'report.json');r.update(installed=True,hashes={rel:sha(P/rel) for rel in rels});save(B/'receipt.json',r)
for name in ['stage.py','diagnosis.json']:shutil.copy2(O/name,B/name)
print('installed idle51; nonidle preserved; shared record updated')
