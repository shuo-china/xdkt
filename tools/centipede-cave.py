"""Install the approved Demo cave with existing Project cave monsters. No AI calls."""
from pathlib import Path
import copy,hashlib,json,shutil,sys,uuid

ROOT=Path(__file__).resolve().parents[1];DEMO=ROOT.parent/'Demo'
REV='centipede-cave-installed-20261104';SOURCE_REV='centipede-cave-approved-20261104'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV
RESOURCE='data/maps/centipede-cave.json';MAP=ROOT/'assets/resources'/RESOURCE
ENTRY={'id':'centipedeCave','name':'蜈蚣洞','resource':'data/maps/centipede-cave','mode':'field','description':'石笋洞壁与地下积水之间，栖息着钳虫、蠕虫和蜘蛛。'}
SPAWNS={'giantWormSpawns':[('wolfSpawns',0),('whiteBoarSpawns',0)],'steelFangSpiderSpawns':[('wolfSpawns',1)],'flowerKissSpiderSpawns':[('redBoarSpawns',0)],'evilCentipedeSpawns':[('wolfSpawns',2)]}

def read(p):return json.loads(Path(p).read_text(encoding='utf8'))
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def textures(d):return sorted({a['texture'] for a in d['scene']['floorChunks']}|{a['texture'] for a in d['scene']['assets'].values()})
def meta(p,template):
    target=Path(str(p)+'.meta')
    if target.exists():return
    d=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-centipede-cave/'+p.relative_to(ROOT).as_posix()))
    d=json.loads(json.dumps(d).replace(d['uuid'],ident));write(target,d)

def freeze():
    if (ART/'demo-source-map.json').exists():return
    active=read(DEMO/'art-source/maps/centipede-cave-active.json');source=read(DEMO/'assets/resources'/RESOURCE)
    assert active['revision']==source['revision']==SOURCE_REV
    assert len(source['scene']['floorChunks'])==256 and len(source['scene']['props'])==1740
    write(ART/'demo-source-map.json',source)
    write(ART/'source-assets.json',{t:sha(DEMO/'assets/resources'/(t+'.png')) for t in textures(source)})
    for name in ['registration.json','approved-concept.png','approved-concept-prompt.txt','map-overview.jpg','navigation-review.jpg']:
        shutil.copy2(DEMO/f'art-source/maps/{SOURCE_REV}'/name,ART/('demo-'+name))

def expected_map():
    source=read(ART/'demo-source-map.json');d=copy.deepcopy(source)
    for key in list(d):
        if key.endswith('Spawns'):d[key]=[]
    for key,points in SPAWNS.items():d[key]=[copy.deepcopy(source[k][i]) for k,i in points]
    return d

def install():
    assert (REPORT/'before/Project-runtime-sha256.json').exists(),'Capture the initial runtime baseline before installation'
    freeze();source=read(ART/'demo-source-map.json');checksums=read(ART/'source-assets.json')
    for texture,h in checksums.items():
        src=DEMO/'assets/resources'/(texture+'.png');dst=ROOT/'assets/resources'/(texture+'.png')
        assert sha(src)==h,'Demo source changed; review the new revision first: '+texture
        if dst.exists():assert sha(dst)==h,'Do not overwrite different Project artwork: '+texture
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
        meta(dst,Path(str(src)+'.meta'))
    folder=ROOT/'assets/resources/maps/centipede-cave';meta(folder,DEMO/'assets/resources/maps/centipede-cave.meta')
    d=expected_map()
    if MAP.exists():assert read(MAP)==d,'A later Project cave edit must not be overwritten by this installer'
    else:write(MAP,d)
    meta(MAP,DEMO/'assets/resources/data/maps/centipede-cave.json.meta')
    cp=ROOT/'assets/resources/data/map-catalog.json';catalog=read(cp);matches=[m for m in catalog['maps'] if m['id']==ENTRY['id']]
    if matches:assert matches==[ENTRY],'A later catalog definition must not be overwritten'
    else:catalog['maps'].append(ENTRY);write(cp,catalog)
    placements=[{'kind':key[:-6],'spawnKey':key,'sourceKey':k,'sourceIndex':i,'position':source[k][i]} for key,points in SPAWNS.items() for k,i in points]
    reg={'revision':REV,'sourceRevision':SOURCE_REV,'source':'Demo/assets/resources/'+RESOURCE,'frozenSource':'demo-source-map.json','sourceMapSha256':sha(ART/'demo-source-map.json'),'runtimeMap':'assets/resources/'+RESOURCE,'worldSize':[192,192],'sourcePixelsPerWorldUnit':64,'groundChunks':256,'props':len(d['scene']['props']),'pngCount':len(checksums),'spawnPlacements':placements,'heroSpawn':d['heroSpawn'],'newImageGeneration':0,'separatelyBilledAICalls':0,'runtimeTSChanges':0,'defaultMapUnchanged':catalog['defaultId'],'limitations':'Native modular cave copied from approved Demo, static water/fire; no cross-map portals. Physical phone not tested.'}
    write(ART/'registration.json',reg)
    write(ROOT/'art-source/maps/centipede-cave-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','catalog':'assets/resources/data/map-catalog.json','tool':'tools/centipede-cave.py'})
    verify()

def verify():
    d=read(MAP);source=read(ART/'demo-source-map.json');checksums=read(ART/'source-assets.json');assert d==expected_map()
    for key in source:
        if not key.endswith('Spawns'):assert d[key]==source[key],key
    assert len(checksums)==264
    for texture,h in checksums.items():assert sha(ROOT/'assets/resources'/(texture+'.png'))==h,texture
    cat=read(ROOT/'assets/resources/data/map-catalog.json');before=read(REPORT/'before/assets/resources/data/map-catalog.json')
    assert cat['defaultId']==before['defaultId']=='noviceCamp'
    assert [m for m in cat['maps'] if m['id']!='centipedeCave']==before['maps']
    assert [m for m in cat['maps'] if m['id']=='centipedeCave']==[ENTRY]
    catalog=read(ROOT/'assets/resources/data/monster-catalog.json')['monsters']
    assert all(any(m.get('spawnKey')==key for m in catalog) for key in SPAWNS)
    seen={}
    for p in (ROOT/'assets').rglob('*.meta'):
        ident=read(p)['uuid'];assert ident not in seen,(p,seen.get(ident));seen[ident]=str(p)
    write(REPORT/'import-validation.json',{'passed':True,'texturesByteIdentical':264,'propsIdentical':1740,'collisionIdentical':True,'heroSpawnIdentical':True,'sourceMonsterSpawnPositionsPreserved':5,'projectMonsters':{k[:-6]:len(v) for k,v in SPAWNS.items()},'uniqueRootUUIDs':len(seen),'newImageGeneration':0,'separatelyBilledAICalls':0})
    print('PASS import: 264 original PNGs, 1740 props, collision and all six authored positions; zero runtime TS edits')

def compiled():
    checksums=read(ART/'source-assets.json');native=ROOT/'build/web-desktop/assets/resources/native';files={p.name:p for p in native.rglob('*.png')}
    for texture,h in checksums.items():
        p=ROOT/'assets/resources'/(texture+'.png');m=read(Path(str(p)+'.meta'));ids=[m['uuid']]+[s['uuid'] for s in m['subMetas'].values()]
        assert any(i+'.png' in files and sha(files[i+'.png'])==h for i in ids),texture
    config=read(ROOT/'build/web-desktop/assets/resources/config.json');paths={v[0] for v in config['paths'].values()}
    assert 'data/maps/centipede-cave' in paths and 'data/maps/novice-camp' in paths
    assert not {'data/map','data/map-mengzhong'}&paths
    uid=read(Path(str(MAP)+'.meta'))['uuid'];imports=ROOT/'build/web-desktop/assets/resources/import';p=next(imports.rglob(uid+'.json'))
    def find(obj):
        if isinstance(obj,dict):
            if obj.get('id')=='centipedeCave' and 'scene' in obj:return obj
            for v in obj.values():
                r=find(v)
                if r is not None:return r
        elif isinstance(obj,list):
            for v in obj:
                r=find(v)
                if r is not None:return r
    assert find(read(p))==read(MAP),'Compiled map JsonAsset differs'
    write(REPORT/'compiled-validation.json',{'passed':True,'pngs':264,'mapJsonAssetIdentical':True,'forestResourcesRetained':True,'retiredMapsRemainAbsent':True})
    print('PASS compiled: 264 PNG bytes and map JsonAsset identical')

def scope():
    results={}
    for name,base in [('Project',ROOT),('Demo',DEMO)]:
        before=read(REPORT/'before'/f'{name}-runtime-sha256.json');now={p.relative_to(base).as_posix():sha(p) for p in (base/'assets').rglob('*') if p.is_file()}
        results[name]={'baseline':len(before),'preserved':sum(now.get(p)==h for p,h in before.items()),'changed':sorted(p for p,h in before.items() if p in now and now[p]!=h),'deleted':sorted(before.keys()-now.keys()),'added':sorted(now.keys()-before.keys())}
    own=results['Project'];assert not own['deleted']
    external=[p for p in own['changed'] if p!='assets/resources/data/map-catalog.json']
    red_snake_shared={'assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','assets/scripts/MonsterConfig.ts','assets/scripts/DemoGame.ts'}
    assert all(p.startswith('assets/resources/spine/red-snake') or p in red_snake_shared for p in external),external
    if 'assets/scripts/DemoGame.ts' in external:
        # The concurrent user-selected legacy snake changed only facing and hurt
        # timing. Undo those two expressions in memory to prove our baseline.
        raw=(ROOT/'assets/scripts/DemoGame.ts').read_bytes()
        original=raw.replace(b"const forward=(u.kind==='hero'||u.kind==='scarecrow'||u.kind==='sheep'||u.kind==='redSnake')?1:-1;",b"const forward=(u.kind==='hero'||u.kind==='scarecrow'||u.kind==='sheep')?1:-1;")
        original=original.replace(b"(target.kind==='steelFangSpider'||target.kind==='evilCentipede'",b"(target.kind==='redSnake'||target.kind==='steelFangSpider'||target.kind==='evilCentipede'")
        assert hashlib.sha256(original).hexdigest()==read(REPORT/'before/Project-runtime-sha256.json')['assets/scripts/DemoGame.ts'],'Inspect any shared TS changes beyond the documented red-snake update'
    assert 'assets/resources/data/map-catalog.json' in own['changed']
    own['taskChanged']=['assets/resources/data/map-catalog.json'];own['concurrentChangesPreserved']=external
    own['concurrentEvidence']=read(ROOT/'art-source/monsters/red-snake-active.json') if external else None
    added=[p for p in own['added'] if p.startswith('assets/resources/maps/centipede-cave') or p in ['assets/resources/data/maps/centipede-cave.json','assets/resources/data/maps/centipede-cave.json.meta']]
    concurrent_added=[p for p in own['added'] if p not in added]
    assert all(p.startswith('assets/resources/spine/red-snake') for p in concurrent_added),concurrent_added[:8]
    assert len(added)==531,len(added)
    own['taskAdded']=added;own['concurrentAdditionsPreserved']=concurrent_added
    demo=results['Demo'];demo['writtenByThisTask']=False
    sourcepaths=['assets/resources/'+RESOURCE]+['assets/resources/'+t+'.png' for t in read(ART/'source-assets.json')]
    baseline=read(REPORT/'before/Demo-runtime-sha256.json');assert all(sha(DEMO/p)==baseline[p] for p in sourcepaths)
    results.update({'passed':True,'runtimeTSChanges':0,'newImageGeneration':0,'separatelyBilledAICalls':0})
    write(REPORT/'scope-validation.json',results);print('PASS scope:',own['preserved'],'existing Project files preserved; 1 task catalog change; 531 task additions;',len(external),'concurrent red-snake changes retained; Demo source preserved')

def restore_metadata():
    restored=[];base=REPORT/'before/creator-meta'
    for old in base.rglob('*.meta'):
        relative=old.relative_to(base);current=ROOT/relative
        if not current.exists() or sha(old)==sha(current):continue
        a=read(old);b=read(current)
        for k,s in b.get('subMetas',{}).items():
            if s.get('importer')=='sprite-frame' and 'vertices' not in a.get('subMetas',{}).get(k,{}).get('userData',{}):s.get('userData',{}).pop('vertices',None)
        if a==b:current.write_bytes(old.read_bytes());restored.append(str(relative))
    write(REPORT/'creator-meta-restoration.json',{'restoredOnlyRedundantVertices':restored});print('Restored redundant Creator metadata only:',len(restored))

if __name__=='__main__':
    active=read(ROOT/'art-source/maps/centipede-cave-active.json')
    if active.get('revision') in ['centipede-cave-design-replica-20261115','centipede-cave-natural-integration-20261115']:
        if sys.argv[1] not in ['verify','compiled','scope','http_verify']:
            raise SystemExit('Refusing to restore the legacy cave over the current generated design replica.')
        import runpy
        runpy.run_path(str(ROOT/'tools'/('centipede-natural2.py' if active.get('revision')=='centipede-cave-natural-integration-20261115' else 'centipede-replica.py')),run_name='__main__')
    elif active.get('rosterRevision')=='centipede-cave-five-monsters-20261105' and sys.argv[1] in ['verify','compiled','scope']:
        import runpy
        runpy.run_path(str(ROOT/'tools/cave-five-monsters-verify.py'),run_name='__main__')
    else:globals()[sys.argv[1]]()
