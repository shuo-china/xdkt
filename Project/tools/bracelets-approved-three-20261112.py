from pathlib import Path
from PIL import Image
import json,hashlib,shutil
R=Path('E:/game/Project'); S=R/'art-source/ui/bracelets-approved-three-20261112'; S.mkdir(exist_ok=True)
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d): p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
idx=R/'art-source/ui/inventory-redesign-20261110/registration.json'; active=R/'art-source/ui/inventory-icons-active.json'; bounds=R/'reports/inventory-redesign-20261110/alpha-bounds.json'; cat=R/'assets/resources/data/backpack-catalog.json'
assert not (S/'registration.json').exists()
baseline={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()};save(S/'baseline.json',baseline)
reg=read(idx); b=read(bounds); rows=[]
for name,p in [('gold','bracelet-gold-v4-512.png'),('knight','bracelet-knight-v4-512.png'),('shengzhan','bracelet-shengzhan-v2-512.png')]:
 row=next(r for r in reg['receipts'] if r['id'].startswith('bracelet-'+name+'-'))
 old=json.loads(json.dumps(row));target=R/row['runtime'];assert sha(target)==row['sha256']
 raw=S/p;shutil.copy2(Path('C:/Users/Administrator')/p,raw)
 im=Image.open(raw).convert('RGBA');a=im.getchannel('A').point(lambda x:0 if x<=3 else x);im.putalpha(a);im=im.crop(a.getbbox());sz=tuple(round(v*420/max(im.size)) for v in im.size);im=im.convert('RGBa').resize(sz,Image.Resampling.LANCZOS).convert('RGBA');out=Image.new('RGBA',(512,512));out.alpha_composite(im,((512-sz[0])//2,(512-sz[1])//2))
 master=S/(name+'-runtime.png');out.save(master);box=list(out.getchannel('A').getbbox())
 backup=S/'before'/target.relative_to(R);backup.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(target,backup)
 row.update(source=raw.relative_to(R).as_posix(),sourceSha256=sha(raw),master=master.relative_to(R).as_posix(),output=master.relative_to(R).as_posix(),sha256=sha(master),alphaBounds=box,normalization='approved-bracelet-longest420',previousApprovedReceipt=old)
 shutil.copy2(master,target);b[row['id']]=[box[0]-256,256-box[3],box[2]-256,256-box[1]];rows.append(row)
for p in [idx,active,bounds,cat]:
 q=S/'before'/p.relative_to(R);q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
save(idx,reg);save(bounds,b);act=read(active);act['braceletsThreeOverrideSource']=(S/'registration.json').relative_to(R).as_posix();save(active,act);save(S/'registration.json',{'version':S.name,'receipts':rows})
changes=[p for p,h in baseline.items() if sha(R/p)!=h]
assert set(changes)=={r['runtime'] for r in rows},changes
print('Changed only',changes)

