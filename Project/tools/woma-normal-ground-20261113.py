# Preserve the accepted natural square layout and its broad travel lanes.
if __name__=='__main__':
 from pathlib import Path as _NaturalP
 import json as _NaturalJ,sys as _NaturalS,subprocess as _NaturalSub
 _naturalRoot=_NaturalP(__file__).resolve().parents[1]
 _naturalActive=_naturalRoot/'art-source/maps/zuma-temple-active.json'
 _naturalMeta=_NaturalJ.loads(_naturalActive.read_text('utf8')) if _naturalActive.exists() else {}
 if _naturalMeta.get('layoutRevision',_naturalMeta.get('revision'))=='zuma-natural-design-installed-20261115':
  _naturalCmd=_NaturalS.argv[1] if len(_NaturalS.argv)>1 else 'verify'
  if _naturalCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_NaturalSub.call([_NaturalS.executable,'-X','utf8',str(_naturalRoot/'tools/zuma-natural-design-install.py'),_naturalCmd]))
  raise SystemExit('Natural square layout owns the scene; obsolete mutation refused.')

# Preserve the selected square lava-rhythm design now installed with native tiles.
if __name__=='__main__':
 from pathlib import Path as _SquareP
 import json as _SquareJ,sys as _SquareS,subprocess as _SquareSub
 _squareRoot=_SquareP(__file__).resolve().parents[1]
 _squareActive=_squareRoot/'art-source/maps/zuma-temple-active.json'
 if _squareActive.exists() and _SquareJ.loads(_squareActive.read_text('utf8')).get('revision')=='zuma-square-design-installed-20261115':
  _squareCmd=_SquareS.argv[1] if len(_SquareS.argv)>1 else 'verify'
  if _squareCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_SquareSub.call([_SquareS.executable,'-X','utf8',str(_squareRoot/'tools/zuma-square-design-install.py'),_squareCmd]))
  raise SystemExit('Selected square design owns this scene; obsolete mutation refused.')

# Preserve the native-size tiled reconstruction; historical writers cannot restore oversized art.
if __name__=='__main__':
 from pathlib import Path as _ScalePath
 import json as _ScaleJson,sys as _ScaleSys,subprocess as _ScaleSub
 _scaleRoot=_ScalePath(__file__).resolve().parents[1]
 _scaleActive=_scaleRoot/'art-source/maps/woma-temple-active.json'
 if _scaleActive.exists() and _ScaleJson.loads(_scaleActive.read_text('utf8')).get('revision')=='zuma-native-tile-scale-20261114':
  _scaleCmd=_ScaleSys.argv[1] if len(_ScaleSys.argv)>1 else 'verify'
  if _scaleCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_ScaleSub.call([_ScaleSys.executable,'-X','utf8',str(_scaleRoot/'tools/zuma-native-tile-scale.py'),_scaleCmd]))
  raise SystemExit('Native-size map owns the scene. Historical map mutation refused; use tools/zuma-native-tile-scale.py verify.')

# The approved new layout owns its terrain; this historical one-shot cannot
# overwrite it. Read-only legacy invocations follow the authoritative owner.
if __name__=='__main__':
 from pathlib import Path as _GuardPath
 import json as _GuardJson,sys as _GuardSys,subprocess as _GuardSub
 _guardRoot=_GuardPath(__file__).resolve().parents[1]
 _guardActive=_guardRoot/'art-source/maps/woma-temple-active.json'
 if _guardActive.exists() and _GuardJson.loads(_guardActive.read_text('utf8')).get('revision')=='zuma-open-sanctuary-installed-20261113':
  _guardCmd=_GuardSys.argv[1] if len(_GuardSys.argv)>1 else 'verify'
  if _guardCmd in ['verify','compiled','scope']:raise SystemExit(_GuardSub.call([_GuardSys.executable,'-X','utf8',str(_guardRoot/'tools/zuma-open-sanctuary.py'),_guardCmd]))
  raise SystemExit('The current open sanctuary owns this terrain; historical ground mutation refused.')
from pathlib import Path
import json,hashlib,shutil,importlib.util,copy
import numpy as np
from PIL import Image
R=Path(r'E:\game\Project'); rev='woma-normal-ground-20261113'; A=R/'art-source/maps'/rev; O=R/'reports'/rev
A.mkdir(parents=True,exist_ok=True); O.mkdir(parents=True,exist_ok=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text('utf8'))
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
T=R/'tools/woma-square-newassets.py'; M=R/'assets/resources/data/maps/woma-temple.json'; G=R/'art-source/maps/woma-square-newassets-20261112/registration.json'; Active=R/'art-source/maps/woma-temple-active.json'
m=read(M); before=copy.deepcopy(m); allbefore={p.relative_to(R).as_posix():sha(p) for p in (R/'assets/resources/maps').rglob('*') if p.is_file()}
assert not (A/'completion.json').exists()
files=[T,M,G,Active,R/'art-source/maps/woma-square-newassets-20261112/assembled-ground.png']+[R/'assets/resources'/(c['texture']+'.png') for c in m['scene']['floorChunks']]
for p in files:
 d=A/'before'/p.relative_to(R);d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,d)
s=T.read_text('utf8'); old="    paving=Image.open(ART/'reference-region-paving-mask.png').convert('L')\n    slate=tiled(texture('slate',(120,122,116),.4));slate.putalpha(paving.point(lambda a:round(a*.72)));ground.alpha_composite(slate);del slate\n"
assert s.count(old)==1
s=s.replace(old,"    # 2026-11-13: user requested removal of the pale brick paving.\n    # Keep the underlying normal earth/dust; water and all props stay unchanged.\n")
T.write_text(s,encoding='utf8')
spec=importlib.util.spec_from_file_location('woma',T); mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
ground,_=mod.render_ground()
mask=np.asarray(Image.open(mod.ART/'reference-region-paving-mask.png').convert('L'))>0
oldimg=np.asarray(Image.open(A/'before/art-source/maps/woma-square-newassets-20261112/assembled-ground.png').convert('RGBA'));newimg=np.asarray(ground)
diff=np.any(oldimg!=newimg,axis=2)
assert not (diff&~mask).any(),'Unexpected changes outside paving layer'
changed=[]; reg=read(G)
for c in m['scene']['floorChunks']:
 p=R/'assets/resources'/(c['texture']+'.png'); x,y,w,h=[c[k] for k in ['x','y','width','height']]
 crop=ground.crop((x,y,x+w,y+h))
 if np.array_equal(np.asarray(Image.open(p).convert('RGBA')),np.asarray(crop)):continue
 crop.save(p,compress_level=7);c['sha256']=sha(p);reg['runtimeTextures'][p.relative_to(R).as_posix()]=sha(p);changed.append(p.relative_to(R).as_posix())
reg['floorAppearanceRevision']=rev;write(G,reg);write(M,m)
active=read(Active);active['floorAppearanceRevision']=rev;write(Active,active)
tmp=copy.deepcopy(m)
for c,b in zip(tmp['scene']['floorChunks'],before['scene']['floorChunks']):c['sha256']=b['sha256']
assert tmp==before
allafter={p.relative_to(R).as_posix():sha(p) for p in (R/'assets/resources/maps').rglob('*') if p.is_file()}
assert set(allbefore)==set(allafter)
assert {p for p in allbefore if allbefore[p]!=allafter[p]}==set(changed)
ground.resize((1536,1536)).convert('RGB').save(O/'ground-after.jpg',quality=94)
fore=Image.new('RGBA',ground.size)
for p in sorted(m['scene']['props'],key=lambda p:p['depth']):
 a=m['scene']['assets'][p['assetId']];im=Image.open(R/'assets/resources'/(a['texture']+'.png')).convert('RGBA');w=round(a['width']*p['scale']);h=max(1,round(im.height*w/im.width));im=im.convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA');fore.alpha_composite(im,(round(p['x']-w*p['pivot'][0]),round(p['y']-h*p['pivot'][1])))
Image.alpha_composite(ground,fore).resize((1800,1800)).convert('RGB').save(O/'map-after.jpg',quality=94)
record={'revision':rev,'changedPngs':changed,'changedPixels':int(diff.sum()),'outsidePavingPixelsChanged':0,'mapStructurePreserved':True,'otherMapTexturesPreserved':True,'backup':str(A/'before')};write(A/'completion.json',record);print(json.dumps(record))
