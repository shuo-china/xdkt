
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


# Follow the latest approved map rosters; reject obsolete installations.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json, subprocess as _subprocess, sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _active=_root/'art-source/monsters/plague-zuma-active.json'
 if _active.exists() and _json.loads(_active.read_text('utf8')).get('revision')=='dragon-plague-rosters-20261105':
  _command=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _command in ['verify','compiled','scope']:
   raise SystemExit(_subprocess.call([_sys.executable,'-X','utf8',str(_root/'tools/dragon-plague-rosters.py'),_command]))
  raise SystemExit('Later dragon/plague rosters installed; obsolete mutating entry point refused.')

"""Install the approved Demo closed-loop/native-thickness map in Project unchanged."""
from pathlib import Path
import hashlib, json, shutil, sys, uuid

ROOT=Path(__file__).resolve().parents[1]
DEMO=ROOT.parent/'Demo'
REV='demon-dragon-wasteland-installed-20261105'
SOURCE_REV='demon-dragon-edge-thickness-20261105'
ART=ROOT/'art-source/maps'/REV
REPORT=ROOT/'reports'/REV
RESOURCE='data/maps/demon-dragon-wasteland.json'
MAP=ROOT/'assets/resources'/RESOURCE
CAT=ROOT/'assets/resources/data/map-catalog.json'
ENTRY={'id':'demonDragonWasteland','name':'魔龙荒原','resource':'data/maps/demon-dragon-wasteland','mode':'safe','description':'厚岩带围住两片荒地，中央通路与东南回路联通；当前无怪物，可自由探索。','background':[34,38,39]}

def read(p):return json.loads(Path(p).read_text('utf8'))
def write(p,v):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def textures(d):return sorted({a['texture'] for a in [*d['scene']['floorChunks'],*d['scene']['assets'].values()]})
def meta(path,template):
    target=Path(str(path)+'.meta')
    if target.exists():return
    d=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-demon-dragon/'+path.relative_to(ROOT).as_posix()))
    write(target,json.loads(json.dumps(d).replace(d['uuid'],ident)))

def prepare():
    assert not (REPORT/'baseline.json').exists() and not MAP.exists(),'First-run only; preserve existing map'
    write(REPORT/'baseline.json',{name:inventory(root) for name,root in [('Project',ROOT),('Demo',DEMO)]})
    for p in [CAT,*list((ROOT/'assets').rglob('*.meta'))]:
        dst=REPORT/'before'/p.relative_to(ROOT);dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dst)
    source=DEMO/'assets/resources'/RESOURCE;d=read(source);active=read(DEMO/'art-source/maps/demon-dragon-wasteland-active.json')
    assert active['revision']==d['revision']==SOURCE_REV
    assert d['safeZone'] and all(not v for k,v in d.items() if k.endswith('Spawns'))
    assert len(d['scene']['props'])==7665 and len(d['scene']['floorChunks'])==194
    ART.mkdir(parents=True,exist_ok=True);shutil.copy2(source,ART/'demo-source-map.json')
    write(ART/'demo-active.json',active);write(ART/'source-assets.json',{t:sha(DEMO/'assets/resources'/(t+'.png')) for t in textures(d)})
    origin=DEMO/'art-source/maps'/SOURCE_REV
    for name in ['registration.json','map-overview.jpg','approved-concept.png','navigation-review.jpg','edge-comparison.jpg','topheroes-edge-reference.json','topheroes-field-map-7.jpg','source.json','production-notes.md']:
        shutil.copy2(origin/name,ART/('demo-'+name))
    refs=ART/'references';refs.mkdir(exist_ok=True)
    base=DEMO/'art-source/maps/demon-dragon-closed-loop-20261105'
    for name in ['generation-record.json','references.json','asset-sources.json','prompt-set.txt','geology-generated.png','props-generated.png','ground-generated.png']:
        shutil.copy2(base/name,refs/name)
    write(ART/'brief.json',{'request':'接入到 Project','sourceRevision':SOURCE_REV,'policy':'Copy approved map JSON and 208 PNGs unchanged; retain empty exploration, closed loop and native-thickness edge band. Register one safe map; preserve all existing maps and default.','newImageCalls':0,'separatelyBilledApiCalls':0})

def owned_paths():
    out={'assets/resources/data/map-catalog.json','assets/scripts/DemoGame.ts','assets/scripts/MapCatalog.ts','assets/resources/'+RESOURCE,'assets/resources/'+RESOURCE+'.meta'}
    for t in read(ART/'source-assets.json'):out.update({'assets/resources/'+t+'.png','assets/resources/'+t+'.png.meta','assets/resources/'+Path(t).parent.as_posix()+'.meta'})
    return out

def install():
    srcmap=DEMO/'assets/resources'/RESOURCE
    assert sha(srcmap)==sha(ART/'demo-source-map.json'),'Demo map advanced since capture'
    for t,h in read(ART/'source-assets.json').items():
        src=DEMO/'assets/resources'/(t+'.png');dst=ROOT/'assets/resources'/(t+'.png');assert sha(src)==h
        if dst.exists():assert sha(dst)==h,'Preserve existing different asset: '+t
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dst)
        meta(dst,Path(str(src)+'.meta'));meta(dst.parent,Path(str(src.parent)+'.meta'))
    if MAP.exists():assert sha(MAP)==sha(ART/'demo-source-map.json'),'Preserve later Project map'
    else:shutil.copy2(ART/'demo-source-map.json',MAP)
    meta(MAP,Path(str(srcmap)+'.meta'))
    cat=read(CAT);matches=[m for m in cat['maps'] if m['id']==ENTRY['id']]
    if matches:assert matches==[ENTRY],'Preserve later catalog changes'
    else:cat['maps'].append(ENTRY);write(CAT,cat)
    write(ART/'registration.json',{'revision':REV,'sourceRevision':SOURCE_REV,'layoutRevision':'demon-dragon-closed-loop-20261105','boundaryRevision':SOURCE_REV,'sourceMap':'Demo/assets/resources/'+RESOURCE,'sourceSHA256':sha(ART/'demo-source-map.json'),'runtimeMap':'assets/resources/'+RESOURCE,'worldSize':[336,224],'floorChunks':194,'props':7665,'wallInstances':6579,'pngCount':208,'heroSpawn':read(MAP)['heroSpawn'],'monsters':0,'mode':'safe','background':[34,38,39],'newImageCalls':0,'separatelyBilledApiCalls':0,'runtimeTSChanges':2})
    write(ROOT/'art-source/maps/demon-dragon-wasteland-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','sourceRevision':SOURCE_REV,'layoutRevision':'demon-dragon-closed-loop-20261105','boundaryRevision':SOURCE_REV,'mode':'safe','catalog':'assets/resources/data/map-catalog.json','tool':'tools/demon-dragon-wasteland.py'})
    verify()

def verify():
    assert sha(MAP)==sha(ART/'demo-source-map.json')
    hashes=read(ART/'source-assets.json');assert len(hashes)==208
    for t,h in hashes.items():assert sha(ROOT/'assets/resources'/(t+'.png'))==h,t
    old=read(REPORT/'before/assets/resources/data/map-catalog.json');cat=read(CAT)
    assert cat['defaultId']==old['defaultId']=='noviceCamp'
    assert all(m in cat['maps'] for m in old['maps'])
    assert [m for m in cat['maps'] if m['id']==ENTRY['id']]==[ENTRY]
    ids={}
    for p in (ROOT/'assets').rglob('*.meta'):
        uid=read(p)['uuid'];assert uid not in ids,(p,ids.get(uid));ids[uid]=str(p)
    result={'passed':True,'mapJSONByteIdentical':True,'pngsByteIdentical':208,'propsIdentical':7665,'wallInstances':6579,'collisionIdentical':True,'spawnIdentical':True,'emptySafeMap':True,'existingMapsUnchanged':len(old['maps']),'defaultMapUnchanged':True,'uniqueUUIDs':len(ids)}
    write(REPORT/'import-validation.json',result);print(json.dumps(result))

def compiled():
    build=ROOT/'build/web-desktop';native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
    for t,h in read(ART/'source-assets.json').items():
        m=read(ROOT/'assets/resources'/(t+'.png.meta'));ids=[m['uuid']]+[v['uuid'] for v in m['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),t
    def contains(obj,want):
        if obj==want:return True
        return any(contains(x,want) for x in (obj.values() if isinstance(obj,dict) else obj)) if isinstance(obj,(dict,list)) else False
    for p in [MAP,CAT]:
        uid=read(Path(str(p)+'.meta'))['uuid'];compiled=next((build/'assets/resources/import').rglob(uid+'.json'));assert contains(read(compiled),read(p)),p
    maps=[read(p) for p in (build/'assets').rglob('*.js.map')];checked=[]
    for name in ['DemoGame.ts','SharedMapScene.ts','MapCatalog.ts','MapSelection.ts','ReturnToTown.ts']:
        source=(ROOT/'assets/scripts'/name).read_text('utf8')
        assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==source for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
        checked.append(name)
    result={'passed':True,'pngs':208,'mapJsonAssetIdentical':True,'catalogIdentical':True,'fullSourceMapsIdentical':checked};write(REPORT/'compiled-validation.json',result);print(json.dumps(result))

def scope():
    result={}
    for name,old in read(REPORT/'baseline.json').items():
        root=ROOT.parent/name;now=inventory(root);own=owned_paths() if name=='Project' else set()
        changed=[p for p,h in old.items() if p in now and now[p]!=h];added=[p for p in now if p not in old]
        result[name]={'baseline':len(old),'unchanged':sum(now.get(p)==h for p,h in old.items()),'ownChanged':[p for p in changed if p in own],'ownAdded':[p for p in added if p in own],'concurrentChanged':[p for p in changed if p not in own],'concurrentAdded':[p for p in added if p not in own],'deleted':[p for p in old if p not in now]}
        assert not result[name]['deleted']
    existing={'assets/resources/data/map-catalog.json','assets/scripts/DemoGame.ts','assets/scripts/MapCatalog.ts'}
    assert set(result['Project']['ownChanged'])==existing
    assert set(result['Project']['ownAdded'])==owned_paths()-existing
    write(REPORT/'scope-validation.json',result);print(json.dumps({k:{a:len(b) if isinstance(b,list) else b for a,b in v.items()} for k,v in result.items()}))

def restore_metadata():
    def strip(v):
        if isinstance(v,dict):return {k:strip(x) for k,x in v.items() if k!='vertices'}
        return [strip(x) for x in v] if isinstance(v,list) else v
    restored=[];other=[]
    for old in (REPORT/'before/assets').rglob('*.meta'):
        rel=old.relative_to(REPORT/'before');cur=ROOT/rel
        if cur.exists() and sha(cur)!=sha(old):
            if strip(read(cur))==strip(read(old)):shutil.copy2(old,cur);restored.append(rel.as_posix())
            else:other.append(rel.as_posix())
    write(REPORT/'creator-meta-restoration.json',{'restoredOnlyRedundantVertices':restored,'otherChangesPreserved':other})

def reinstall():
    old=inventory(ROOT);install();new=inventory(ROOT);assert old==new
    write(REPORT/'reinstall-validation.json',{'passed':True,'runtimeByteIdentical':True})

if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 active=read(ROOT/'art-source/maps/demon-dragon-wasteland-active.json')
 if active.get('rosterRevision')=='demon-dragon-bladesman-installed-20261105':
  if command in ['verify','compiled','scope']:
   import subprocess
   raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/demon-dragon-bladesman.py'),command]))
  if command in ['prepare','install','reinstall']:raise SystemExit('Approved bladesman roster installed; refusing old empty-map restoration.')
 globals()[command]()
