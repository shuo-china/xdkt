"""Install native bank/road edge repair without relocating the approved town."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures,subprocess
ROOT=Path(__file__).resolve().parents[1];REV='town-native-terrain-edges-20261112';PARENT='town-natural-approved-20261112'
ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV
MAP='assets/resources/data/maps/mengzhong.json';ACTIVE='art-source/maps/mengzhong-active.json'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,v):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory(root):
    paths=[p for p in (root/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(root).as_posix(),sha(p)),paths))
def freeze(rel):
    p=ROOT/rel;dst=ART/'before'/rel;assert not dst.exists(),'Before is immutable: '+rel
    dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,dst)
def prepare():
    assert not ART.exists(),'Prepare once; before may not be overwritten'
    assert read(ROOT/ACTIVE)['revision']==PARENT,'Reconcile active town before terrain repair'
    ART.mkdir(parents=True);REPORT.mkdir(parents=True,exist_ok=True)
    save(ART/'Project-before-assets.json',inventory(ROOT));save(ART/'Demo-before-assets.json',inventory(ROOT.parent/'Demo'))
    data=read(ROOT/MAP);rels=[MAP,MAP+'.meta',ACTIVE,'resource-manifest.json','assets/resources/data/mengzhong-npcs.json']
    for chunk in data['scene']['floorChunks']:
        rel='assets/resources/'+chunk['texture']+'.png';rels.extend([rel,rel+'.meta'])
    rels.extend('tools/'+n for n in ['town-natural-approved.py','mengzhong-map.py','return-to-town.py','town-interactions.py'])
    for rel in rels:freeze(rel)
    save(ART/'before-receipts.json',{rel:sha(ROOT/rel) for rel in rels})
    print('Frozen current town, all runtime baselines and original terrain PNG/meta.')
def expected_map():
    old=read(ART/'before'/MAP);new=deepcopy(old);new['revision']=REV;new['terrainEdgeRevision']=REV;new['scene']['terrainSourceRevision']=REV
    generated=ART/'generated/ground-chunks' if (ART/'generated/ground-chunks').exists() else OUT/'ground-chunks'
    for q in new['scene']['floorChunks']:q['sha256']=sha(generated/(Path(q['texture']).name+'.png'))
    return new
def install():
    assert (ART/'before-receipts.json').exists() and not (ART/'registration.json').exists(),'Install once; current repair must not be reinstalled'
    for rel,h in read(ART/'before-receipts.json').items():assert sha(ROOT/rel)==h,'Concurrent target change: '+rel
    new=read(OUT/'map.json');assert new==expected_map(),'Unexpected geometry/layout changes'
    baseline=read(ART/'Project-before-assets.json');changes={};all_pngs={}
    for chunk in new['scene']['floorChunks']:
        rel='assets/resources/'+chunk['texture']+'.png';src=OUT/'ground-chunks'/(Path(rel).name);all_pngs[rel]=sha(src)
        if sha(src)!=baseline[rel]:changes[rel]=sha(src)
    for folder in ['sources','layers','ground-chunks']:
        shutil.copytree(OUT/folder,ART/'generated'/folder,dirs_exist_ok=False)
    for name in ['repair_terrain.py','source-assets.json','design-record.json','map-bundle.json']:
        shutil.copyfile(OUT/name,ART/name)
    for rel,h in changes.items():shutil.copyfile(OUT/'ground-chunks'/Path(rel).name,ROOT/rel)
    save(ROOT/MAP,new);changes[MAP]=sha(ROOT/MAP)
    for rel in changes:
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    previous=read(ROOT/ACTIVE);active=deepcopy(previous)
    active.update(revision=REV,source=f'art-source/maps/{REV}/registration.json',sourceRevision=REV,tool='tools/town-terrain-edges.py',previousSource=previous)
    save(ROOT/ACTIVE,active)
    manifest=read(ROOT/'resource-manifest.json');rows={v['path']:v for v in manifest['resources']}
    for rel,h in changes.items():
        rows[rel]={'path':rel,'sha256':h,'source':str(ART/'runtime'/rel),'sourceSha256':h,'artSource':REV,'previousSource':rows[rel]}
    manifest['resources']=sorted(rows.values(),key=lambda v:v['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    # Historical installers must neither restore the old ground nor replace pointers.
    for name in ['mengzhong-map.py','return-to-town.py','town-interactions.py']:
        p=ROOT/'tools'/name;text=p.read_text(encoding='utf8');needle=".get('revision')=='"+PARENT+"'"
        assert needle in text,name;text=text.replace(needle,".get('revision') in ('"+PARENT+"','"+REV+"')");p.write_text(text,encoding='utf8')
    p=ROOT/'tools/town-natural-approved.py';text=p.read_text(encoding='utf8')
    for action in ['verify','compiled']:
        needle=f'def {action}():\n';assert needle in text
        guard="    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='"+REV+"':\n        import subprocess\n        subprocess.run([sys.executable,str(ROOT/'tools/town-terrain-edges.py'),'"+action+"'],check=True)\n        return\n"
        text=text.replace(needle,needle+guard,1)
    p.write_text(text,encoding='utf8')
    save(ART/'registration.json',{'revision':REV,'previousRevision':PARENT,'runtimeHashes':changes,'floorHashes':all_pngs,'ownChanged':list(changes),'ownAdded':[],
     'layoutUnchanged':True,'propsUnchanged':True,'collisionUnchanged':True,'waterAlphaUnchanged':True,'imageGenerationCalls':0,'externalApiCalls':0,'estimateUsd':0})
    verify();print('Installed native terrain edge repair.')
def verify():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-editor-layout-install.py'),'verify'],check=True);return
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='town-reference-interior-20261112':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-reference-interior.py'),'verify'],check=True)
        return
    reg=read(ART/'registration.json');before=read(ART/'Project-before-assets.json');now=inventory(ROOT)
    for rel,h in reg['runtimeHashes'].items():assert sha(ROOT/rel)==h,rel
    actual=read(ROOT/MAP);assert actual==expected_map(),'Unexpected live map change'
    old=read(ART/'before'/MAP)
    for key in ['approvedLayout','collisionGrid','heroSpawn','landscape','width','height','safeZone']:
        assert old[key]==actual[key],key
    assert old['scene']['props']==actual['scene']['props'] and old['scene']['assets']==actual['scene']['assets']
    assert sha(ROOT/'assets/resources/data/mengzhong-npcs.json')==sha(ART/'before/assets/resources/data/mengzhong-npcs.json')
    added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));changed={p for p in before if p in now and before[p]!=now[p]}
    concurrent=read(ART/'concurrent-observed.json') if (ART/'concurrent-observed.json').exists() else {}
    assert not added and not deleted and changed==set(reg['ownChanged'])|set(concurrent),{'unexpected':sorted(changed-set(reg['ownChanged'])-set(concurrent)),'added':added,'deleted':deleted}
    # These eight UI sources are owned by concurrent work. Record their current
    # bytes, but do not pin that work in progress to our first observed snapshot.
    # Every path outside this explicit receipt set remains guarded by the scope.
    concurrent_current={rel:sha(ROOT/rel) for rel in concurrent}
    for p in reg['ownChanged']:
        if (ROOT/(p+'.meta')).exists():assert sha(ROOT/(p+'.meta'))==before[p+'.meta'],'UUID/meta '+p
    assert inventory(ROOT.parent/'Demo')==read(ART/'Demo-before-assets.json'),'Demo changed'
    rows={v['path']:v for v in read(ROOT/'resource-manifest.json')['resources']}
    for rel,h in reg['runtimeHashes'].items():assert rows[rel]['sha256']==h and sha(rows[rel]['source'])==h,'Manifest '+rel
    for key,record in read(ART/'source-assets.json')['originals'].items():assert sha(ART/'generated'/record['copy'])==record['sha256'],key
    save(REPORT/'verification.json',{'status':'pass','changed':reg['ownChanged'],'concurrentChangesPreserved':list(concurrent),'concurrentCurrentSha256':concurrent_current,'concurrentSourceFunctionsCertified':False,'added':0,'deleted':0,'otherProjectAssetsPreserved':len(before)-len(changed),'demoAssetsPreserved':len(read(ART/'Demo-before-assets.json')),
     'layoutUnchanged':True,'collisionUnchanged':True,'propsUnchanged':True,'npcFunctionsUnchanged':True,'sourceGenerationCalls':0,'externalApiCalls':0})
    print('PASS native terrain repair; layout/collision/props fixed; unrelated assets and recorded concurrent sources preserved.')
def compiled():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-editor-layout-install.py'),'compiled'],check=True);return
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='town-reference-interior-20261112':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-reference-interior.py'),'compiled'],check=True)
        return
    build=ROOT/'build/web-desktop';data=read(ROOT/MAP);textures={v['texture'] for v in data['scene']['floorChunks']}|{v['texture'] for v in data['scene']['assets'].values()}|{'art/mengzhong-square-icons/recycle'}
    for texture in textures:
        p=ROOT/'assets/resources'/(texture+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'))
        assert len(files)==1 and sha(files[0])==sha(p),texture
    def contains(o,w):
        if o==w:return True
        if isinstance(o,dict):return any(contains(v,w) for v in o.values())
        return isinstance(o,list) and any(contains(v,w) for v in o)
    uid=read(ROOT/(MAP+'.meta'))['uuid'];files=list((build/'assets/resources').rglob(uid+'.json'));assert len(files)==1 and contains(read(files[0]),data)
    source_map={}
    for p in build.rglob('*.js.map'):
        m=read(p)
        for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[])):
            if c is not None:source_map[Path(n).name]=c.replace('\r\n','\n')
    for n in ['DemoGame','PopupManager','TownInteractionUi','SharedMapScene','MengzhongNpcDialogue','MengzhongWorldMap']:
        assert source_map.get(n+'.ts')==(ROOT/f'assets/scripts/{n}.ts').read_text(encoding='utf8').replace('\r\n','\n'),n
    save(REPORT/'compiled.json',{'status':'pass','nativePngs':len(textures),'mapJson':True,'completeTsSources':6})
    print('PASS compiled',len(textures),'native PNGs, exact map JSON and six complete TS sources.')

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
