from pathlib import Path
from PIL import Image
import json,hashlib,shutil,re
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\blood-zombie-video-install-20261113');S=O/'staged';B=P/'art-source/monsters/blood-zombie-video-install-20261113';R='assets/resources/spine/blood-zombie-frames/';rels=[R+n for n in ['BloodZombieFrames.png','BloodZombieFramesPixels.atlas','BloodZombieFramesPixels.json']];shared=['art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts'];sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert not (B/'receipt.json').exists()
for rel in rels+shared:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
old=read(P/rels[2]);new=read(S/'BloodZombieFramesPixels.json');assert old['animations']['die']==new['animations']['die']
def deathTiles(imPath,atlasPath):
 im=Image.open(imPath).convert('RGBA');out={}
 for m in re.finditer(r'(die_\d+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)',atlasPath.read_text()):
  x,y,w,h=map(int,m.groups()[1:]);out[m[1]]=im.crop((x,y,x+w,y+h)).tobytes()
 return out
assert deathTiles(P/rels[0],P/rels[1])==deathTiles(S/'BloodZombieFrames.png',S/'BloodZombieFramesPixels.atlas')
for rel in rels:shutil.copy2(S/Path(rel).name,P/rel)
p=P/'assets/scripts/DemoGame.ts';text=p.read_text(encoding='utf-8-sig');oldline="if(u.kind==='bloodZombie'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,0);}"
assert text.count(oldline)==1;text=text.replace(oldline,"if(u.kind==='bloodZombie'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}")
needle="if(generated)skeleton.setMix('attack','idle',(";assert text.count(needle)==1;text=text.replace(needle,needle+"u.kind==='bloodZombie'||")
needle="if(u.kind!=='zumaStatue'&&u.kind!=='orc'";assert text.count(needle)==1;text=text.replace(needle,"if(u.kind!=='bloodZombie'&&u.kind!=='zumaStatue'&&u.kind!=='orc'");p.write_text(text,encoding='utf-8')
# Shared JSON reread immediately before patch.
p=P/shared[0];active=read(p);a=active['monsters']['bloodZombie'];
for rel in rels:
 h=sha(P/rel);a['files'][rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);a['masters'][rel]=master.relative_to(P).as_posix()
a['videoActionsRevision']='art-source/monsters/blood-zombie-video-install-20261113';a['currentFrameCounts']={'idle':12,'move':12,'attack':12,'die':8};a['currentTiming']={'idle':107/24,'move':27/24,'attack':.8,'die':1.12};a['currentCalibration']={'legendBodyHeight':144,'textureBodyHeight':288,'textureToWorld':2,'deathPixelsGeometryTimingPreserved':True};save(p,active)
p=P/shared[1];manifest=read(p)
for e in manifest['resources']:
 rel=e.get('path','').replace('\\','/')
 if rel in rels:e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
save(p,manifest)
r={'installed':True,'revision':'blood-zombie-video-install-20261113','choices':read(O/'choices.json'),'actions':a['currentFrameCounts'],'calibration':a['currentCalibration'],'deathPreserved':True,'attackHitTime':.4,'attackDuration':.8,'runtimeFacing':'left (mirrored video, preserves existing renderer mapping)','changed':rels+shared,'hashes':{rel:sha(P/rel) for rel in rels},'sourceVideos':{k:sha(O/f'{k}.mp4') for k in ['idle','move','attack']},'sourceLibraries':{'idle':'libfile_fde3_f-f8c5da1e9d80819194920a8357cfbfa4_c3eb1d9e49c081918eb6e6fe9b0f4f91','move':'libfile_fde3_f-b5f5b0d2ae9c8191bf196fbc5e8d8df4_c3eb1d9e49c081918eb6e6fe9b0f4f91','attack':'libfile_fde3_f-39084f4e48008191a4ced2f06ecb3d80_c3eb1d9e49c081918eb6e6fe9b0f4f91'},'moveSelectionReason':'Only initial full left/right foot cycle 0..26; exclude later side-turning sections.'};save(B/'receipt.json',r);save(O/'receipt.json',r)
for f in ['stage.py','choices.json','attack-contact.jpg','move-contact.jpg','staged-contact.jpg']:shutil.copy2(O/f,B/f)
print(json.dumps(r))
