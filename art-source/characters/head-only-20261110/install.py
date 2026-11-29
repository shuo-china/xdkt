from pathlib import Path
import json,hashlib,shutil,sys
from PIL import Image,ImageDraw,ImageChops
R=Path('E:/game/Project');A=Path(__file__).resolve().parent;P=A.parent/'legends-default-male-20261110'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,j):p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
active=R/'art-source/characters/default-appearance-active.json'
rel=lambda p:p.relative_to(R).as_posix()
if len(sys.argv)>1 and sys.argv[1]=='restore':
 for x in read(A/'registration.json')['receipts']:
  assert sha(R/x['runtime'])==x['sha256']
 for x in read(A/'registration.json')['receipts']:shutil.copyfile(A/'before'/x['runtime'],R/x['runtime'])
 shutil.copyfile(A/'before/active.json',active)
 print('Previous appearance restored; rebuild required.');sys.exit()
assert not (A/'registration.json').exists(),'Already installed'
assert read(A/'preview-results.json')['passed']
for x in read(P/'registration.json')['receipts']:assert sha(R/x['runtime'])==x['sha256']
sys.path.insert(0,'E:/game/Demo/tools')
from export_character_parts import read_atlas
old=P/'before/assets/resources/spine/outfits/cloth-male-r2-20261028'
entries=read_atlas((old/'human.atlas').read_text());orig=Image.open(old/'human.png').convert('RGBA');new=Image.open(A/'candidate/human.png').convert('RGBA')
mask=Image.new('L',orig.size,255);d=ImageDraw.Draw(mask)
for x in read(A/'candidate-registration.json')['changes']:
 e=entries[x['region']];px,py=e['xy'];w,h=e['size']
 if e.get('rotate') in ('true',True):w,h=h,w
 d.rectangle((px,py,px+w-1,py+h-1),fill=0)
for channel in ImageChops.difference(orig,new).split():assert not ImageChops.multiply(channel,mask).getbbox(),'Body pixels changed'
protection={rel(p):sha(p) for p in (R/'assets/resources').rglob('*') if p.is_file() and p.suffix!='.meta'}
(A/'before').mkdir(exist_ok=True);shutil.copyfile(active,A/'before/active.json');save(A/'before-resource-hashes.json',protection)
receipts=[]
for name in ['human.png','human.skel']:
 dest=R/'assets/resources/spine/outfits/cloth-male-r2-20261028'/name;source=A/'candidate'/name;backup=A/'before'/rel(dest);backup.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(dest,backup);shutil.copyfile(source,dest)
 receipts.append({'runtime':rel(dest),'master':rel(source),'sha256':sha(source),'beforeSha256':sha(backup)})
save(A/'registration.json',{'revision':'head-only-20261110','scope':'Default male head only; original body/clothes/gloves/shoes restored','receipts':receipts,'originalNonHeadPixelsExact':True,'animationsByteIdentical':True,'limitations':['Combined head has no independent blinking or mouth swaps.'],'restore':'python art-source/characters/head-only-20261110/install.py restore; npm run build'})
save(active,{'enabled':True,'source':rel(A/'registration.json')})
changed=[p for p,h in protection.items() if sha(R/p)!=h];assert set(changed)=={x['runtime'] for x in receipts}
save(A/'installed-scope.json',{'changed':changed,'allOtherResourceFilesUnchanged':True,'checkedResourceFiles':len(protection),'originalNonHeadPixelsExact':True})
html=(P/'character-remake-preview.html').read_text(encoding='utf-8').replace('手绘重制','只换头，原身体保留').replace('手绘重制动作预览','只换头动作预览')
(A/'character-remake-preview.html').write_text(html,encoding='utf-8')
print('Installed head-only. Original body pixels exact; only two runtime files changed.')
