# Follow the individually generated 160-world desert; never reinstall old source art.
if __name__=='__main__':
 from pathlib import Path as _Path
 import subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 if (_root/'art-source/maps/lost-desert-individual-installed-20261114/registration.json').exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/lost-desert-individual.py'),_cmd]))
  raise SystemExit('Current independent compact desert installed; obsolete mutation refused.')

# Respect the later nine-creature roster and reject older mutating installers.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json,subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _a=_root/'art-source/monsters/nine-map-rosters-active.json'
 if _a.exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/nine-monster-rosters.py'),_cmd]))
  raise SystemExit('Current nine-creature rosters installed; obsolete mutating entry point refused.')

"""Install the current Demo Lost Desert as an empty safe exploration map."""
from pathlib import Path
import copy,hashlib,json,shutil,sys,uuid

ROOT=Path(__file__).resolve().parents[1];DEMO=ROOT.parent/'Demo'
REV='lost-desert-empty-installed-20261104';SOURCE_REV='lost-desert-native-square-20261104'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV
RESOURCE='data/maps/lost-desert.json';MAP=ROOT/'assets/resources'/RESOURCE
CAT=ROOT/'assets/resources/data/map-catalog.json'
ENTRY={'id':'lostDesert','name':'迷失沙漠','resource':'data/maps/lost-desert','mode':'safe','description':'沙地、水岸、岩群与古老遗迹相连；无怪物，自由探索。'}
def read(p):return json.loads(Path(p).read_text('utf8'))
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def textures(d):return sorted({a['texture'] for a in d['scene']['floorChunks']}|{a['texture'] for a in d['scene']['assets'].values()})
def meta(p,template):
    target=Path(str(p)+'.meta')
    if target.exists():return
    d=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-lost-desert/'+p.relative_to(ROOT).as_posix()))
    d=json.loads(json.dumps(d).replace(d['uuid'],ident));write(target,d)

def prepare():
    assert not (REPORT/'before/Project-runtime-sha256.json').exists(),'First-run only'
    for name,root in [('Project',ROOT),('Demo',DEMO)]:write(REPORT/f'before/{name}-runtime-sha256.json',inventory(root))
    target=REPORT/'before/assets/resources/data/map-catalog.json';target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(CAT,target)
    for p in (ROOT/'assets').rglob('*.meta'):
        target=REPORT/'before/creator-meta'/p.relative_to(ROOT);target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,target)
    active=read(DEMO/'art-source/maps/lost-desert-active.json');source=read(DEMO/'assets/resources'/RESOURCE)
    assert active['revision']==source['revision']==SOURCE_REV
    assert len(source['scene']['floorChunks'])==256 and len(source['scene']['props'])==1872
    write(ART/'demo-source-map.json',source);write(ART/'source-assets.json',{t:sha(DEMO/'assets/resources'/(t+'.png')) for t in textures(source)})
    for name in ['registration.json','source.json','map-overview.jpg','original-reference.jpg','navigation-review.jpg']:
        shutil.copy2(DEMO/f'art-source/maps/{SOURCE_REV}'/name,ART/('demo-'+name))
    write(ART/'brief.json',{'request':'接入 Project；用户明确不要怪物。','sourceRevision':SOURCE_REV,'policy':'Copy native textures, scenery, collision and hero spawn unchanged; clear every monster spawn array; register via existing safe-map mode.','generationCalls':0,'separatelyBilledAiApiCalls':0})
    print('Captured Project/Demo baselines and frozen native desert source')

def expected_map():
    d=copy.deepcopy(read(ART/'demo-source-map.json'))
    for key in d:
        if key.endswith('Spawns'):d[key]=[]
    return d

def install():
    assert (ART/'demo-source-map.json').exists(),'Run prepare first'
    source=read(ART/'demo-source-map.json');checksums=read(ART/'source-assets.json')
    for texture,h in checksums.items():
        src=DEMO/'assets/resources'/(texture+'.png');dst=ROOT/'assets/resources'/(texture+'.png')
        assert sha(src)==h,'Source changed; review a new revision first'
        if dst.exists():assert sha(dst)==h,'Preserve different Project artwork'
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
        meta(dst,Path(str(src)+'.meta'))
    folder=ROOT/'assets/resources/maps/lost-desert-native';meta(folder,DEMO/'assets/resources/maps/lost-desert-native.meta')
    d=expected_map()
    if MAP.exists():assert read(MAP)==d,'Preserve later Project map edits'
    else:write(MAP,d)
    meta(MAP,DEMO/'assets/resources'/Path(RESOURCE+'.meta'))
    catalog=read(CAT);matches=[m for m in catalog['maps'] if m['id']==ENTRY['id']]
    if matches:assert matches==[ENTRY],'Preserve later catalog edits'
    else:catalog['maps'].append(ENTRY);write(CAT,catalog)
    write(ART/'registration.json',{'revision':REV,'sourceRevision':SOURCE_REV,'sourceMap':'Demo/assets/resources/'+RESOURCE,'frozenSource':'demo-source-map.json','sourceSha256':sha(ART/'demo-source-map.json'),'runtimeMap':'assets/resources/'+RESOURCE,'worldSize':[256,256],'sourcePixelsPerWorldUnit':64,'groundChunks':256,'props':1872,'pngCount':330,'heroSpawn':d['heroSpawn'],'monsters':0,'mode':'safe','generationCalls':0,'separatelyBilledAiApiCalls':0,'runtimeTSChanges':0,'defaultMapUnchanged':catalog['defaultId'],'limitations':'Static water/dust/fire inherited from Demo; no original quests or cross-map portals. No physical-phone testing.'})
    write(ROOT/'art-source/maps/lost-desert-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','catalog':'assets/resources/data/map-catalog.json','tool':'tools/lost-desert.py'})
    verify()

def verify():
    d=read(MAP);source=read(ART/'demo-source-map.json');checksums=read(ART/'source-assets.json');assert d==expected_map()
    for key in source:
        if not key.endswith('Spawns'):assert d[key]==source[key],key
    assert len(checksums)==330
    for texture,h in checksums.items():assert sha(ROOT/'assets/resources'/(texture+'.png'))==h,texture
    cat=read(CAT);before=read(REPORT/'before/assets/resources/data/map-catalog.json')
    assert cat['defaultId']==before['defaultId']=='noviceCamp'
    assert [m for m in cat['maps'] if m['id']!='lostDesert']==before['maps']
    assert [m for m in cat['maps'] if m['id']=='lostDesert']==[ENTRY]
    seen={}
    for p in (ROOT/'assets').rglob('*.meta'):
        ident=read(p)['uuid'];assert ident not in seen,(p,seen.get(ident));seen[ident]=str(p)
    result={'passed':True,'texturesByteIdentical':330,'propsIdentical':1872,'collisionIdentical':True,'heroSpawnIdentical':True,'monsters':0,'mode':'safe','uniqueRootUUIDs':len(seen),'runtimeTSChanges':0}
    write(REPORT/'import-validation.json',result);print(json.dumps(result))

def compiled():
    roots=[ROOT/'build/web-desktop']
    if (REPORT/'build-snapshot').exists():roots.append(REPORT/'build-snapshot')
    checksums=read(ART/'source-assets.json')
    def find(o):
        if isinstance(o,dict):
            if o.get('id')=='lostDesert' and 'scene' in o:return o
            for v in o.values():
                q=find(v)
                if q is not None:return q
        if isinstance(o,list):
            for v in o:
                q=find(v)
                if q is not None:return q
    uid=read(Path(str(MAP)+'.meta'))['uuid']
    for build in roots:
        files={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
        for texture,h in checksums.items():
            m=read(ROOT/'assets/resources'/(texture+'.png.meta'));ids=[m['uuid']]+[s['uuid'] for s in m['subMetas'].values()]
            assert any(i+'.png' in files and sha(files[i+'.png'])==h for i in ids),texture
        assert find(read(next((build/'assets/resources/import').rglob(uid+'.json'))))==read(MAP)
        config=read(build/'assets/resources/config.json');paths={v[0] for v in config['paths'].values()}
        assert {'data/maps/lost-desert','data/maps/novice-camp','data/maps/centipede-cave','data/map-catalog'}<=paths
        assert not {'data/map','data/map-mengzhong'}&paths
    write(REPORT/'compiled-validation.json',{'passed':True,'pngs':330,'mapJsonAssetIdentical':True,'existingMapsRetained':True,'builds':[str(b) for b in roots]})
    print('PASS compiled: 330 PNGs and map JsonAsset identical')

def scope():
    result={}
    for label,root in [('Project',ROOT),('Demo',DEMO)]:
        before=read(REPORT/f'before/{label}-runtime-sha256.json');now=inventory(root)
        own=lambda p:label=='Project' and (p=='assets/resources/data/map-catalog.json' or p.startswith('assets/resources/maps/lost-desert-native') or p.startswith('assets/resources/data/maps/lost-desert.json'))
        changed=[p for p,h in before.items() if p in now and h!=now[p]];added=sorted(now.keys()-before.keys())
        result[label]={'baseline':len(before),'unchanged':sum(now.get(p)==h for p,h in before.items()),'ownChanged':[p for p in changed if own(p)],'ownAdded':[p for p in added if own(p)],'otherChangedPreserved':[p for p in changed if not own(p)],'otherAddedPreserved':[p for p in added if not own(p)],'deleted':sorted(before.keys()-now.keys())}
        assert not result[label]['deleted']
    assert result['Project']['ownChanged']==['assets/resources/data/map-catalog.json']
    assert len(result['Project']['ownAdded'])==663
    demo_before=read(REPORT/'before/Demo-runtime-sha256.json')
    for texture in read(ART/'source-assets.json'):
        p='assets/resources/'+texture+'.png';assert sha(DEMO/p)==demo_before[p]
    assert sha(DEMO/'assets/resources'/RESOURCE)==demo_before['assets/resources/'+RESOURCE]
    result['passed']=True;result['runtimeTSChanges']=0;result['DemoWritesByThisTask']=0
    write(REPORT/'scope-validation.json',result)
    print(json.dumps({k:{n:len(v[n]) if isinstance(v[n],list) else v[n] for n in v} if isinstance(v,dict) else v for k,v in result.items()}))

def restore_metadata():
    restored=[];other=[];base=REPORT/'before/creator-meta'
    def strip(v):
        if isinstance(v,dict):return {k:strip(x) for k,x in v.items() if k!='vertices'}
        if isinstance(v,list):return [strip(x) for x in v]
        return v
    for old in base.rglob('*.meta'):
        relative=old.relative_to(base);p=ROOT/relative
        if not p.exists() or sha(p)==sha(old):continue
        if strip(read(old))==strip(read(p)):shutil.copyfile(old,p);restored.append(str(relative))
        else:other.append(str(relative))
    write(REPORT/'creator-meta-restoration.json',{'restoredOnlyRedundantVertices':restored,'otherChangesPreserved':other})
    print('Restored vertex-only metadata:',len(restored),'other changes preserved:',len(other))

def reinstall():
    before=inventory(ROOT);install();after=inventory(ROOT)
    result={'passed':before==after,'runtimeFiles':len(before),'differences':[p for p in before.keys()|after.keys() if before.get(p)!=after.get(p)]}
    write(REPORT/'reinstall-validation.json',result);assert result['passed'],result;print(json.dumps(result))

if __name__=='__main__':
    current=ROOT/'art-source/maps/lost-desert-active.json'
    if current.exists() and read(current).get('rosterRevision')=='lost-desert-four-monsters-20261105' and sys.argv[1] in ['verify','compiled','scope']:
        import runpy
        runpy.run_path(str(ROOT/'tools/desert-four-monsters.py'),run_name='__main__')
    elif current.exists() and read(current)['revision']=='lost-desert-ground-details-20261104' and sys.argv[1] in ['verify','compiled','scope','reinstall']:
        import importlib.util
        spec=importlib.util.spec_from_file_location('desert_details',Path(__file__).with_name('lost-desert-details.py'))
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        getattr(module,'rebuildcheck' if sys.argv[1]=='reinstall' else sys.argv[1])()
    else:globals()[sys.argv[1]]()
