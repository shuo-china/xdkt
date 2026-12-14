from pathlib import Path
import json,shutil,hashlib
R=Path('E:/game/Project');A=Path(__file__).resolve().parent;F=A.parent/'face-animation-20261110';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));rel=lambda p:p.relative_to(R).as_posix()
def save(p,j):p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert not (A/'registration.json').exists()
assert read(A/'preview-results.json')['passed'] and read(A/'facial-preview-results.json')['passed']
reg=read(F/'registration.json');active=R/'art-source/characters/default-appearance-active.json';assert read(active)['source']==rel(F/'registration.json')
for x in reg['receipts']:assert sha(R/x['runtime'])==x['sha256']
for name in ['human.png','human.atlas']:assert (A/'candidate'/name).read_bytes()==(F/'candidate'/name).read_bytes()
(A/'before').mkdir(exist_ok=True);shutil.copyfile(active,A/'before/active.json');target=R/'assets/resources/spine/outfits/cloth-male-r2-20261028/human.skel';shutil.copyfile(target,A/'before/human.skel')
protection={rel(p):sha(p) for p in (R/'assets/resources').rglob('*') if p.is_file() and p.suffix!='.meta'}
shutil.copyfile(A/'candidate/human.skel',target)
receipts=[]
for x in reg['receipts']:
 x=dict(x)
 if x['runtime']==rel(target):x.update(master=rel(A/'candidate/human.skel'),sha256=sha(target),beforeSha256=sha(A/'before/human.skel'))
 receipts.append(x)
save(A/'registration.json',{'revision':'head-left-20261110','headLocalXShift':-8,'scope':'Default head and all facial pieces move left together; all body pixels, other actors and animations unchanged','receipts':receipts,'restore':'Restore before/human.skel and before/active.json, then rebuild'})
save(active,{'enabled':True,'source':rel(A/'registration.json')});changed=[p for p,h in protection.items() if sha(R/p)!=h];assert changed==[rel(target)],changed;save(A/'installed-scope.json',{'changed':changed,'unchangedResources':len(protection)-1,'pngAndAtlasByteIdentical':True});print('Installed head-left: only default human.skel changed')
