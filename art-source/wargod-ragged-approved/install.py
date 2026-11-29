from pathlib import Path
import json,hashlib,shutil
from PIL import Image
R=Path('E:/game/Project'); S=R/'art-source/wargod-ragged-approved'; B=S/'before'; B.mkdir(exist_ok=True)
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
src=S/'b64a7096-10e8-49a3-8dc3-80ae2bc355c9.png';h=sha(src);assert h=='b8fcd3afc138e1b743e7a6b8455ad1de48ce2d112a0d8430e3aaeafe1c982722'
id='outfit-war-god-armor-male-8x-20261030';regp=R/'art-source/ui/inventory-redesign-20261110/registration.json';ap=R/'art-source/ui/outfit-approved-512-20261110/registration.json';bp=R/'reports/inventory-redesign-20261110/alpha-bounds.json';reg=read(regp);row=next(r for r in reg['receipts'] if r['id']==id);approved=read(ap)
paths=[regp,ap,bp,R/row['runtime']]
assert not (B/'asset-hashes.json').exists(),'Already installed or partially run; inspect first'
save(B/'asset-hashes.json',{p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()})
for p in paths:
 q=B/p.relative_to(R);q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
checks=read(R/'reports/outfit-build-monster-remediation-20261110/validation.json')['checks'];seen={}
for c in checks:
 rel=c['path'];p=R/'build/web-desktop'/rel;assert sha(p)==c['sha256'],rel
 q=B/'compiled-monsters'/rel;q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q);seen[rel]=sha(p)
save(B/'compiled-monster-hashes.json',seen)
master=S/'wargod-ragged-512.png';shutil.copy2(src,master);shutil.copy2(master,R/row['runtime']);b=list(Image.open(src).getchannel('A').getbbox());assert max(b[2]-b[0],b[3]-b[1])==512
save(S/'receipt.json',{'id':id,'sha256':h,'previous':row.copy(),'approvedLocalSource':src.relative_to(R).as_posix(),'alphaBounds':b})
for k in ['source','master','output']:row[k]=master.relative_to(R).as_posix()
row.update(sourceSha256=h,sha256=h,alphaBounds=b)
for a in approved['records']:
 if a['id']==id:a['sha256']=h;a['latestApprovedSource']=master.relative_to(R).as_posix()
bounds=read(bp);bounds[id]=[b[0]-256,256-b[3],b[2]-256,256-b[1]]
save(regp,reg);save(ap,approved);save(bp,bounds)
print('Installed approved bytes only; backed up',len(seen),'compiled monster files')
