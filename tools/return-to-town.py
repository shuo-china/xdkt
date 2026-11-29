"""Install the approved return icon and its existing Mengzhong destination."""
from pathlib import Path
import copy,hashlib,json,shutil,sys,uuid

ROOT=Path(__file__).resolve().parents[1]
DEMO=ROOT.parent/'Demo'
REV='return-to-mengzhong-installed-20261105'
ART=ROOT/'art-source/ui'/REV
OUT=ROOT/'reports'/REV
MAP='assets/resources/data/maps/mengzhong.json'
CAT='assets/resources/data/map-catalog.json'
ENTRY={'id':'mengzhong','name':'盟重土城','resource':'data/maps/mengzhong','mode':'safe','description':'盟重安全主城，可自由探索；回城目的地。'}
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,data):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory(root):
    return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def meta(dst,src):
    target=Path(str(dst)+'.meta')
    if target.exists():return
    obj=read(Path(str(src)+'.meta'));ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-return-to-town:'+dst.relative_to(ROOT).as_posix()))
    obj=json.loads(json.dumps(obj).replace(obj['uuid'],ident));write(target,obj)
def prepare():
    assert not (OUT/'before').exists(),'Prepare once only'
    assert not (ROOT/MAP).exists(),'Review existing town before installing'
    for name,root in [('Project',ROOT),('Demo',DEMO)]:write(OUT/'before'/f'{name}-runtime-sha256.json',inventory(root))
    for name in [CAT,'assets/scripts/DemoGame.ts']:
        dst=OUT/'before'/name;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/name,dst)
    ART.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(DEMO/MAP,ART/'demo-source-map.json')
    for name in ['source.json','source-metrics.json']:
        shutil.copyfile(DEMO/'art-source/ui/return-to-mengzhong-20261105'/name,ART/('demo-'+name))
    shutil.copytree(DEMO/'art-source/ui/return-to-mengzhong-20261105/references',ART/'references')
    write(ART/'demo-map-active.json',read(DEMO/'art-source/maps/mengzhong-active.json'))
    d=read(DEMO/MAP);textures=sorted({a['texture'] for a in d['scene']['floorChunks']}|{a['texture'] for a in d['scene']['assets'].values()})
    receipts=[{'source':'assets/resources/'+t+'.png','runtime':'assets/resources/'+t+'.png','sha256':sha(DEMO/'assets/resources'/(t+'.png'))} for t in textures]
    receipts.append({'source':'assets/resources/art/mengzhong-square-icons/portal.png','runtime':'assets/resources/art/return-to-town/portal.png','sha256':sha(DEMO/'assets/resources/art/mengzhong-square-icons/portal.png')})
    write(ART/'receipts.json',receipts)
    print('Captured current Project/Demo baselines and approved source')
def expected_map():
    d=read(ART/'demo-source-map.json')
    for k in d:
        if k.endswith('Spawns'):d[k]=[]
    return d
def install():
    if json.loads((ROOT/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8')).get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        raise RuntimeError('Current approved town is protected; use tools/town-natural-approved.py verify.')
    for item in read(ART/'receipts.json'):
        src=DEMO/item['source'];dst=ROOT/item['runtime'];assert sha(src)==item['sha256']
        if dst.exists():assert sha(dst)==item['sha256'],str(dst)
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
        meta(dst,src);meta(dst.parent,src.parent)
    if (ROOT/MAP).exists():assert read(ROOT/MAP)==expected_map()
    else:write(ROOT/MAP,expected_map())
    meta(ROOT/MAP,DEMO/MAP)
    cat=read(ROOT/CAT);matches=[m for m in cat['maps'] if m['id']=='mengzhong']
    if matches:assert matches==[ENTRY]
    else:cat['maps'].append(ENTRY);write(ROOT/CAT,cat)
    write(ROOT/'art-source/ui/return-to-town-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/return-to-town.py'})
    write(ROOT/'art-source/maps/mengzhong-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/source.json','sourceRevision':expected_map()['revision'],'mode':'safe','tool':'tools/return-to-town.py'})
    verify()
def verify():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-natural-approved.py'),'verify'],check=True)
        return
    assert read(ROOT/MAP)==expected_map()
    cat=read(ROOT/CAT);before=read(OUT/'before'/CAT)
    assert cat['defaultId']==before['defaultId'] and all(m in cat['maps'] for m in before['maps'])
    assert [m for m in cat['maps'] if m['id']=='mengzhong']==[ENTRY]
    for item in read(ART/'receipts.json'):assert sha(ROOT/item['runtime'])==item['sha256'],item
    seen={}
    for p in (ROOT/'assets').rglob('*.meta'):
        ident=read(p)['uuid'];assert ident not in seen,(p,seen.get(ident));seen[ident]=str(p)
    write(OUT/'verification.json',{'passed':True,'pngBytesPreserved':len(read(ART/'receipts.json')),'mapSceneCollisionSpawnPreserved':True,'safeTown':True,'oldCatalogPreserved':True,'uniqueRootUUIDs':len(seen)})
    print('PASS current map, collision, spawn, catalog and original PNGs')
def compiled():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-natural-approved.py'),'compiled'],check=True)
        return
    def contains(obj,wanted):
        if obj==wanted:return True
        if isinstance(obj,dict):obj=list(obj.values())
        return isinstance(obj,list) and any(contains(v,wanted) for v in obj)
    build=ROOT/'build/web-desktop';found={n:[] for n in ['DemoGame.ts','ReturnToTown.ts']}
    for p in (build/'assets').rglob('*.js.map'):
        d=read(p)
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            name=name.rsplit('/',1)[-1]
            if name in found:
                assert content==(ROOT/'assets/scripts'/name).read_bytes().decode('utf-8'),name
                found[name].append(p.relative_to(ROOT).as_posix())
    assert all(found.values())
    files={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
    for item in read(ART/'receipts.json'):
        m=read(ROOT/(item['runtime']+'.meta'));ids=[m['uuid']]+[s['uuid'] for s in m['subMetas'].values()]
        assert any(i+'.png' in files and sha(files[i+'.png'])==item['sha256'] for i in ids),item
    for name in [MAP,CAT]:
        uid=read(ROOT/(name+'.meta'))['uuid'];payload=read(next((build/'assets/resources/import').rglob(uid+'.json')))
        assert contains(payload,read(ROOT/name)),name
    write(OUT/'compiled.json',{'passed':True,'fullSourceMaps':found,'pngs':len(read(ART/'receipts.json')),'mapAndCatalog':True})
    print('PASS two full TS source maps, PNGs, map and catalog compiled data')
def scope():
    results={}
    for label,root in [('Project',ROOT),('Demo',DEMO)]:
        before=read(OUT/'before'/f'{label}-runtime-sha256.json');after=inventory(root)
        results[label]={'changed':[n for n,h in before.items() if n in after and h!=after[n]],'added':sorted(set(after)-set(before)),'deleted':sorted(set(before)-set(after))}
    write(OUT/'scope.json',results)
    print(json.dumps(results,ensure_ascii=False))

# The current accepted town supersedes historical runtime installers.

# Latest road floor artwork extends and preserves the accepted greenery scene.
if __name__ == '__main__':
    import sys as _road_sys, subprocess as _road_sub, json as _road_json
    from pathlib import Path as _RoadPath
    _road_root = _RoadPath(__file__).resolve().parents[1]
    _road_active = _road_json.loads((_road_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _road_active.get('revision') == 'town-road-ground-dressing-20261115':
        _road_cmd = _road_sys.argv[1] if len(_road_sys.argv)>1 else 'verify'
        if _road_cmd in ('verify','compiled','http_verify','scope','installed'):
            _road_cmd = 'verify' if _road_cmd in ('scope','installed') else _road_cmd
            _road_sys.exit(_road_sub.call([_road_sys.executable,'-X','utf8',str(_road_root/'tools/town-road-dressing.py'),_road_cmd]))
        raise SystemExit('Historical town writing disabled: preserve town-road-ground-dressing-20261115; use current source workflow.')

if __name__ == '__main__':
    import sys as _town_sys, subprocess as _town_sub
    from pathlib import Path as _TownPath
    import json as _town_json
    _town_root = _TownPath(__file__).resolve().parents[1]
    _town_active = _town_json.loads((_town_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _town_active.get('revision') == 'town-greenery-decoration-20261115':
        _town_cmd = _town_sys.argv[1] if len(_town_sys.argv)>1 else 'verify'
        if _town_cmd in ('verify','compiled','http_verify','scope','installed'):
            _town_cmd = 'verify' if _town_cmd in ('scope','installed') else _town_cmd
            _town_sys.exit(_town_sub.call([_town_sys.executable,'-X','utf8',str(_town_root/'tools/town-decoration.py'),_town_cmd]))
        raise SystemExit('Historical town writing is disabled: preserve town-greenery-decoration-20261115; use the current authoring workflow.')

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
