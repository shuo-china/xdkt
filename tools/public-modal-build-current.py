"""Before publishing a shared build, ensure it will not roll back concurrent work."""
from pathlib import Path
import hashlib,json,sys
ROOT=Path(__file__).resolve().parents[1];BUILD=Path(sys.argv[1]).resolve()
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
scripts={p.name:p for p in (ROOT/'assets/scripts').rglob('*.ts')};checked=set();bad=[]
for p in BUILD.rglob('*.js.map'):
    d=read(p)
    for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
        base=Path(name).name
        if content is not None and base in scripts:
            checked.add(base)
            if content.replace('\r\n','\n')!=scripts[base].read_text(encoding='utf-8-sig').replace('\r\n','\n'):bad.append(base)
def contains(v,e):
    if v==e:return True
    if isinstance(v,list):return any(contains(x,e) for x in v)
    if isinstance(v,dict):return any(contains(x,e) for x in v.values())
    return False
imports={p.name:p for p in (BUILD/'assets/resources/import').rglob('*.json')};json_bad=[];json_ok=[]
for p in (ROOT/'assets/resources/data').rglob('*.json'):
    meta=Path(str(p)+'.meta')
    if not meta.exists():continue
    u=read(meta)['uuid'];f=imports.get(u+'.json')
    if not f or not contains(read(f),read(p)):json_bad.append(p.relative_to(ROOT).as_posix())
    else:json_ok.append(p.relative_to(ROOT).as_posix())
extra=read(ROOT/'art-source/ui/public-modal-paper-peach-20261113/preserved-concurrent-assets.json')['added']
natives={p.name:p for p in (BUILD/'assets/resources/native').rglob('*.png')};png_bad=[];png_ok=[]
for rel in extra:
    if not rel.endswith('.png'):continue
    u=read(Path(str(ROOT/rel)+'.meta'))['uuid'];f=natives.get(u+'.png')
    if not f or sha(f)!=sha(ROOT/rel):png_bad.append(rel)
    else:png_ok.append(rel)
result={'status':'pass' if len(checked)>20 and not bad and not json_bad and not png_bad else 'not-current','build':str(BUILD),'currentTS':len(checked),'tsMismatches':bad,'currentJsons':len(json_ok),'jsonMismatches':json_bad,'currentConcurrentPngs':len(png_ok),'pngMismatches':png_bad}
output=ROOT/'reports/public-modal-paper-peach-20261113'/('current-build-'+BUILD.parent.name+'.json')
output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:(v[:5] if isinstance(v,list) else v) for k,v in result.items()},ensure_ascii=False))
sys.exit(0 if result['status']=='pass' else 1)
