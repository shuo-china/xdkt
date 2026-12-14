"""Verify installed frame resources against current built output and browser receipts."""
from pathlib import Path
import hashlib,json,sys
R=Path(__file__).resolve().parents[1];P=R/'reports/monster-frame-migration-20261110';B=R/'build/web-desktop/assets/resources'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def contains(value,target):
    if value==target:return True
    if isinstance(value,list):return any(contains(x,target) for x in value)
    if isinstance(value,dict):return any(contains(x,target) for x in value.values())
    return False
results=[]
active=read(R/'art-source/monsters/frame-animation-active.json')['monsters']
for mid in sys.argv[1:]:
    base=R/'assets/resources'/active[mid]['skeleton'];checks=[]
    for suffix in ('.png','Pixels.atlas','Pixels.json'):
        src=Path(str(base)+suffix);uid=read(Path(str(src)+'.meta'))['uuid']
        if suffix=='Pixels.json':
            compiled=next((B/'import').rglob(uid+'.json'));ok=contains(read(compiled),read(src))
        else:
            compiled=next((B/'native').rglob(uid+src.suffix));ok=src.read_bytes()==compiled.read_bytes()
        if not ok:raise ValueError(mid+' compiled mismatch '+suffix)
        checks.append({'source':str(src.relative_to(R)),'sha256':sha(src),'compiled':str(compiled.relative_to(R)),'passed':ok})
    result={'id':mid,'passed':True,'checks':checks};results.append(result)
    out=P/'batch-runtime'/mid/'compiled-validation.json';out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps(results,indent=2))
