from pathlib import Path
from PIL import Image
import json,hashlib,shutil,re
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\deer-single-attack-20261113');B=P/'art-source/monsters/deer-single-attack-20261113'; rel='assets/resources/spine/deer-frames/DeerFrames-h4-p000.png'; atlasRel='assets/resources/spine/deer-frames/DeerFramesPixels.atlas'; skRel='assets/resources/spine/deer-frames/DeerFramesPixels.json'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,o):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert not (B/'receipt.json').exists()
paths=[rel,atlasRel,skRel,'assets/resources/data/monster-pixels.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts','assets/scripts/MonsterConfig.ts']
for r in paths:
 dst=B/'before'/r;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/r,dst)
original=Image.open(P/rel).convert('RGBA');out=original.copy();atlas=(P/atlasRel).read_text();positions={}
for m in re.finditer(r'(\w+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)',atlas):positions[m[1]]=tuple(map(int,m.groups()[1:]))
ids=[0,24,27,30,36,45,51,57,81,84,87,106];K=Path(r'E:\game\outputs\deer-four-actions-20261113/keyed/attack')
for j,ix in enumerate(ids):
 im=Image.open(K/f'{ix:03d}.png');b=im.getbbox();f=96/470;cut=im.crop(b).resize((round((b[2]-b[0])*f),round((b[3]-b[1])*f)),Image.Resampling.LANCZOS);fr=Image.new('RGBA',(200,160));pos=(round(100+(b[0]-600)*f),round(144+(b[1]-650)*f));assert pos[0]>=0 and pos[1]>=0 and pos[0]+cut.width<=200 and pos[1]+cut.height<=160;fr.alpha_composite(cut,pos);fr.save(O/f'attack_{j:02d}.png');x,y,w,h=positions[f'attack_{j:02d}'];assert(w,h)==fr.size;out.paste(fr,(x,y))
# Prove every non-attack region and everything outside the attack regions is unchanged.
check=out.copy()
for n,(x,y,w,h) in positions.items():
 if n.startswith('attack_'):check.paste(original.crop((x,y,x+w,y+h)),(x,y))
 else:assert original.crop((x,y,x+w,y+h)).tobytes()==out.crop((x,y,x+w,y+h)).tobytes()
assert check.tobytes()==original.tobytes();out.save(P/rel);digest=sha(P/rel)
# Reload shared registries just before narrow patch.
aPath=P/'art-source/monsters/frame-animation-active.json';a=read(aPath);a['monsters']['deer']['files'][rel]=digest;master=P/'art-source/monsters/frame-runtime-masters'/digest/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);a['monsters']['deer']['masters'][rel]=master.relative_to(P).as_posix();a['monsters']['deer']['singleAttackRevision']='art-source/monsters/deer-single-attack-20261113';save(aPath,a)
mPath=P/'resource-manifest.json';m=read(mPath)
for e in m['resources']:
 if e.get('path','').replace('\\','/')==rel:e.update(sha256=digest,source=(P/rel).as_posix(),sourceSha256=digest)
save(mPath,m)
r={'revision':'deer-single-attack-20261113','sourceIndices':ids,'oldIndices':[0,25,31,38,46,53,63,74,83,91,98,106],'sourceVideo':str(K.parent.parent/'deer-attack.mp4'),'sourceVideoSha256':sha(K.parent.parent/'deer-attack.mp4'),'changedRuntime':[rel],'nonAttackPixelsUnchanged':True,'timingAndGeometryUnchanged':True,'duration':.8,'hitTime':.4,'textureToWorld':2,'attackFrames':12,'newHash':digest,'preservedHashes':{r:sha(P/r) for r in paths if r not in [rel,'art-source/monsters/frame-animation-active.json','resource-manifest.json']}}
save(B/'receipt.json',r);save(O/'receipt.json',r);print(json.dumps(r))
