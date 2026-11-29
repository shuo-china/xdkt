from pathlib import Path
import json,shutil,hashlib,sys
R=Path('E:/game/Project');A=Path(__file__).resolve().parent;H=A.parent/'head-only-20261110'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,j):p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
rel=lambda p:p.relative_to(R).as_posix()
active=R/'art-source/characters/default-appearance-active.json'
if len(sys.argv)>1 and sys.argv[1]=='restore':
 reg=read(A/'registration.json')
 for x in reg['receipts']:assert sha(R/x['runtime'])==x['sha256']
 assert sha(R/'assets/scripts/DemoGame.ts')==reg['scriptSha256']
 for x in reg['receipts']:shutil.copyfile(A/'before'/x['runtime'],R/x['runtime'])
 shutil.copyfile(A/'before/DemoGame.ts',R/'assets/scripts/DemoGame.ts');shutil.copyfile(A/'before/active.json',active);shutil.copyfile(H/'character-remake-preview.html',R/'build/web-desktop/character-remake-preview.html');print('Restored prior head-only revision. Rebuild required.');sys.exit()
assert not (A/'registration.json').exists()
for x in read(H/'registration.json')['receipts']:assert sha(R/x['runtime'])==x['sha256']
assert read(A/'preview-results.json')['passed']
protection={rel(p):sha(p) for p in (R/'assets/resources').rglob('*') if p.is_file() and p.suffix!='.meta'};save(A/'before-resource-hashes.json',protection)
receipts=[]
for name in ['human.png','human.skel','human.atlas']:
 dest=R/'assets/resources/spine/outfits/cloth-male-r2-20261028'/name;source=A/'candidate'/name;backup=A/'before'/rel(dest);backup.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(dest,backup);shutil.copyfile(source,dest);receipts.append({'runtime':rel(dest),'master':rel(source),'sha256':sha(source),'beforeSha256':sha(backup)})
save(A/'registration.json',{'revision':'face-animation-20261110','scope':'Default head lower neck seam; independent eye slots, mouth slot and looping blink track','receipts':receipts,'scriptSha256':sha(R/'assets/scripts/DemoGame.ts'),'originalBodyPixelsPreserved':True,'originalClipsByteIdentical':25,'addedClip':'face_blink','restore':'python art-source/characters/face-animation-20261110/install.py restore; npm run build'})
save(active,{'enabled':True,'source':rel(A/'registration.json')});changed=[p for p,h in protection.items() if sha(R/p)!=h];assert set(changed)=={x['runtime'] for x in receipts};save(A/'installed-scope.json',{'changed':changed,'allOtherResourceFilesUnchanged':True,'checkedResourceFiles':len(protection)})
print('Installed default facial animation and lowered head. Other resources unchanged.')
