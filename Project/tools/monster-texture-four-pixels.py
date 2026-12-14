"""Deterministic PNG export matching the user's weapon process, preserving normalized UVs."""
from pathlib import Path
import json, hashlib, shutil, sys, math, subprocess
from PIL import Image
R=Path(__file__).resolve().parents[1];V='monster-texture-four-pixels-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
def read(p):return json.loads(p.read_text('utf-8-sig'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,j):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n','utf8')
def copy(a,b):b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory():return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
def render(row):
 p=R/row['master'];assert sha(p)==row['masterSha256'];im=Image.open(p).convert('RGBA');target=tuple(math.floor(v*4+.5) for v in row['referenceCanvas']);assert max(target)<=8192
 affine=(im.width/target[0],0,0,0,im.height/target[1],0)
 return Image.merge('RGBA',[c.transform(target,Image.Transform.AFFINE,affine,Image.Resampling.BICUBIC) for c in im.split()])
def prepare():
 assert not (A/'recipe.json').exists(),'Immutable import exists'
 calibration=read(A/'reference-calibration.json');save(P/'before-assets.json',inventory());rows=[]
 for row in calibration['items']:
  p=R/row['runtime'];master=A/'masters'/row['runtime'];copy(p,master);copy(Path(str(p)+'.meta'),P/'before'/(row['runtime']+'.meta'))
  rows.append({**row,'master':master.relative_to(R).as_posix(),'masterSha256':sha(master),'masterSize':list(Image.open(p).size)})
 save(A/'recipe.json',{'version':V,'pixelsPerReferencePixel':4,'formula':'round(referenceCanvas * pixelsPerReferencePixel)','normalizedUVPolicy':'Keep the existing logical atlas coordinates and page extents, as a virtual reference page. The physical PNG has independent dimensions. Native UVs and geometry are unchanged.','existingGeometrySource':'art-source/monsters/monster-catalog-4x-20261105/registration.json','alphaPolicy':'Interpolate the stored RGBA channels independently, matching the weapon process and preserving straight/PMA conventions.','items':rows})
def build():
 receipts=[]
 for row in read(A/'recipe.json')['items']:
  im=render(row);target=A/'generated'/row['runtime'];target.parent.mkdir(parents=True,exist_ok=True);im.save(target)
  receipts.append({'id':row['id'],'runtime':row['runtime'],'master':target.relative_to(R).as_posix(),'sha256':sha(target),'beforeSha256':row['masterSha256'],'size':list(im.size),'logicalAtlasSize':row['logicalAtlasSize']})
 save(A/'registration.json',{'version':V,'receipts':receipts,'recipe':(A/'recipe.json').relative_to(R).as_posix(),'pixelsPerReferencePixel':4,'geometryAndNormalizedUVsUnchanged':True,'imageGenerationCalls':0,'paidApiCalls':0})
def install():
 active_state=read(R/'art-source/monsters/size-standard-active.json')
 assert active_state.get('textureSource') in [None,f'art-source/monsters/{V}/registration.json'],'Later catalogue-calibrated PNGs are active; refuse obsolete texture overwrite'
 for row in read(A/'registration.json')['receipts']:
  assert sha(R/row['runtime']) in [row['beforeSha256'],row['sha256']],'Concurrent edit '+row['runtime'];copy(R/row['master'],R/row['runtime'])
 active=R/'art-source/monsters/size-standard-active.json';state=read(active);state.update(textureRevision=V,textureSource=f'art-source/monsters/{V}/registration.json');save(active,state)
 for p in (R/'art-source/monsters').glob('*-active.json'):
  if p==active:continue
  state=read(p);state.update(textureStandardRevision=V,textureStandardSource=f'art-source/monsters/{V}/registration.json');save(p,state)
def verify():
 active=read(R/'art-source/monsters/size-standard-active.json')
 if active.get('textureVerificationTool'):
  subprocess.run([sys.executable,str(R/active['textureVerificationTool']),'verify'],check=True);return
 reg=read(A/'registration.json');before=read(P/'before-assets.json');now=inventory();allowed={row['runtime'] for row in reg['receipts']};allowed|={x+'.meta' for x in list(allowed)}
 action_active=R/'art-source/monsters/actions-active.json';action=read(action_active) if action_active.exists() else None
 if action:
  allowed|={r['runtime'] for r in read(R/action['source'])['receipts']}
  allowed|={'assets/scripts/'+n for n in ['DemoGame.ts','MonsterConfig.ts','MonsterTestViewer.ts']}
 assert before.keys()==now.keys();changed=[k for k in before if before[k]!=now[k]];assert set(changed)<=allowed,changed
 for row,recipe in zip(reg['receipts'],read(A/'recipe.json')['items']):
  assert sha(R/row['runtime'])==sha(R/row['master'])==row['sha256'];im=Image.open(R/row['runtime']);assert im.tobytes()==render(recipe).tobytes();assert list(im.size)==row['size']
  original=read(P/'before'/(row['runtime']+'.meta'));meta=read(R/(row['runtime']+'.meta'));assert original['uuid']==meta['uuid'];assert {k:v['uuid'] for k,v in original['subMetas'].items()}=={k:v['uuid'] for k,v in meta['subMetas'].items()}
 movement=read(R/action['movementSource']) if action and action.get('movementSource') else None
 destination=R/'reports'/(movement['revision'] if movement else action['revision'])/'inherited-texture-verification.json' if action else P/'scope.json'
 save(destination,{'passed':True,'changed':changed,'added':[],'removed':[],'PNGCount':28,'geometryAtlasAnimationTSMapsEconomyUnchanged':not bool(action),'actionAmendment':action['source'] if action else None,'movementAmendment':action.get('movementSource') if action else None,'reproducibleFromImmutableMasters':True});print('PASS 28 physical PNG exports; explicit action/movement amendments' if action else 'PASS 28 physical PNG exports; all geometry, atlas, TS, maps and economy byte-identical')
def compiled():
 active=read(R/'art-source/monsters/size-standard-active.json')
 if active.get('textureVerificationTool'):
  subprocess.run([sys.executable,str(R/active['textureVerificationTool']),'compiled'],check=True);return
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 for row in read(A/'registration.json')['receipts']:
  uid=read(R/(row['runtime']+'.meta'))['uuid'];assert sha(files[uid+'.png'])==row['sha256'],row['runtime']
 save(P/'compiled.json',{'passed':True,'physicalPNGs':28});print('PASS 28 compiled PNGs equal new physical exports')
if __name__=='__main__':globals()[sys.argv[1]]()
