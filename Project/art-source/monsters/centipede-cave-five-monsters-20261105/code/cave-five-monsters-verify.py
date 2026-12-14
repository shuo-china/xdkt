from pathlib import Path
from PIL import Image
import hashlib,json,sys
R=Path(__file__).resolve().parents[1];V='centipede-cave-five-monsters-20261105';P=R/'reports'/V;A=R/'art-source/monsters'/V
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(name,data):(P/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def nested(x):
    yield x
    if isinstance(x,dict):
        for v in x.values():yield from nested(v)
    elif isinstance(x,list):
        for v in x:yield from nested(v)
def verify():
    reg=read(A/'registration.json')
    for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
    old=read(P/'before/assets/resources/data/maps/centipede-cave.json');now=read(R/'assets/resources/data/maps/centipede-cave.json')
    for k in old:
        if not k.endswith('Spawns'):assert old[k]==now[k],k
    assert {k:v for k,v in now.items() if k.endswith('Spawns') and v}==reg['placements']
    atlas=Image.open(A/'centipede/Centipede.png').convert('RGBA')
    for n,(x,y,w,h) in read(A/'centipede/atlas-regions.json').items():
        assert atlas.crop((x,y,x+w,y+h)).tobytes()==Image.open(R.parent/'outputs/centipede-20261103/parts'/f'{n}.png').convert('RGBA').tobytes(),n
    seen={}
    for p in (R/'assets').rglob('*.meta'):
        uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
    save('import-validation.json',{'passed':True,'unchangedSourceAssets':len(reg['receipts']),'unchangedCentipedeParts':9,'uniqueRootUUIDs':len(seen),'fivePositionsPreserved':True,'sceneCollisionHeroUnchanged':True})
    print('PASS source bytes, nine RGBA parts, five original points, unchanged map geometry, unique metadata')
def compiled():
    reg=read(A/'registration.json');build=R/'build/web-desktop/assets/resources'
    files={p.name:p for p in build.rglob('*') if p.is_file()}
    for q in reg['receipts']:
        p=R/q['runtime'];uid=read(Path(str(p)+'.meta'))['uuid']
        if p.suffix!='.json':assert sha(files[uid+('.bin' if p.suffix=='.skel' else p.suffix)])==sha(p),p
        else:assert read(p) in list(nested(read(files[uid+'.json']))),p
    for name in ['monster-catalog','monster-pixels','map-catalog','maps/centipede-cave']:
        p=R/'assets/resources/data'/(name+'.json');uid=read(Path(str(p)+'.meta'))['uuid'];assert read(p) in list(nested(read(files[uid+'.json']))),name
    source_maps=list((R/'build/web-desktop').rglob('*.js.map'));verified=[]
    for name in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']:
        raw=(R/'assets/scripts'/name).read_text(encoding='utf-8');found=False
        for p in source_maps:
            m=read(p)
            for source,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
                if source.replace('\\','/').endswith('/'+name):assert content.replace('\r\n','\n')==raw;found=True
        assert found,name;verified.append(name)
    save('compiled-validation.json',{'passed':True,'nativeAssets':len(reg['receipts']),'jsonAssets':4,'sourceMaps':verified});print('PASS compiled assets, four catalogs/maps and three exact TS sources')
def scope():
    report={}
    for name in ['Project','Demo']:
        root=R if name=='Project' else R.parent/'Demo';before=read(P/(name+'-before-assets.json'));after={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
        report[name]={'changed':[k for k in before if k in after and after[k]!=before[k]],'added':sorted(after.keys()-before.keys()),'removed':sorted(before.keys()-after.keys()),'preserved':sum(after.get(k)==v for k,v in before.items())}
        assert not report[name]['removed']
    save('scope-validation.json',report);print(json.dumps({n:{k:(len(v) if isinstance(v,list) else v) for k,v in d.items()} for n,d in report.items()}))
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
