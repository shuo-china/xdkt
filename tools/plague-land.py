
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

"""Import the approved rebuilt Plague Land as an empty, safe Project map."""
from pathlib import Path
import copy,hashlib,json,shutil,sys,uuid
ROOT=Path(__file__).resolve().parents[1];DEMO=ROOT.parent/'Demo'
REV='plague-land-empty-installed-20261105';SOURCE_REV='plague-approved-full-rebuild-20261105'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV
RESOURCE='data/maps/plague-land.json';MAP=ROOT/'assets/resources'/RESOURCE;CAT=ROOT/'assets/resources/data/map-catalog.json'
ENTRY={'id':'plagueLand','name':'瘟疫之地','resource':'data/maps/plague-land','mode':'safe','description':'厚岩壁、枯林与河池围绕古老遗迹；当前无怪物，可自由探索。','background':[42,43,45]}
def read(p):return json.loads(Path(p).read_text(encoding='utf8'))
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def textures(d):return sorted({a['texture'] for a in [*d['scene']['floorChunks'],*d['scene']['assets'].values()]})
def meta(p,template):
    dst=Path(str(p)+'.meta')
    if dst.exists():return
    d=read(template);uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-plague-land/'+p.relative_to(ROOT).as_posix()))
    write(dst,json.loads(json.dumps(d).replace(d['uuid'],uid)))

def prepare():
    assert not (ART/'demo-source-map.json').exists() and not MAP.exists(),'First-run only; preserve existing Project map'
    for label,r in [('Project',ROOT),('Demo',DEMO)]:write(REPORT/f'before/{label}-runtime-sha256.json',inventory(r))
    for p in [CAT,*list((ROOT/'assets').rglob('*.meta'))]:
        target=REPORT/'before'/p.relative_to(ROOT);target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,target)
    src=DEMO/'assets/resources'/RESOURCE;d=read(src);active=read(DEMO/'art-source/maps/plague-land-active.json')
    assert active['revision']==d['revision']==SOURCE_REV
    assert len(d['scene']['props'])==6986 and len(d['scene']['floorChunks'])==123
    ART.mkdir(parents=True,exist_ok=True);shutil.copy2(src,ART/'demo-source-map.json');write(ART/'demo-active.json',active)
    write(ART/'source-assets.json',{t:sha(DEMO/'assets/resources'/(t+'.png')) for t in textures(d)})
    origin=DEMO/'art-source/maps'/SOURCE_REV
    for name in ['registration.json','map-overview.jpg','scene-preview.jpg','layout-compare.jpg','approved-concept.png','placements.json','boundary-segments.json','approved-trace.json','source.json']:
        shutil.copy2(origin/name,ART/('demo-'+name))
    write(ART/'brief.json',{'request':'接入到Project；用户明确选择先接空地图，怪物后续配置。','sourceRevision':SOURCE_REV,'policy':'Preserve all geometry, props, sprite bytes/size/pivot/depth, collision, hero spawn and common character scale. Clear every enemy spawn array; register safe map.','newImageCalls':0,'separatelyBilledApiCalls':0})
    print('Frozen current Demo map and both runtime baselines')

def expected_map():
    d=copy.deepcopy(read(ART/'demo-source-map.json'))
    for k in d:
        if k.endswith('Spawns'):d[k]=[]
    return d
def owned_paths():
    out={'assets/resources/data/map-catalog.json','assets/resources/'+RESOURCE,'assets/resources/'+RESOURCE+'.meta'}
    for t in read(ART/'source-assets.json'):out.update({'assets/resources/'+t+'.png','assets/resources/'+t+'.png.meta','assets/resources/'+Path(t).parent.as_posix()+'.meta'})
    return out
def install():
    assert sha(DEMO/'assets/resources'/RESOURCE)==sha(ART/'demo-source-map.json'),'Demo advanced; review new source first'
    for t,h in read(ART/'source-assets.json').items():
        src=DEMO/'assets/resources'/(t+'.png');dst=ROOT/'assets/resources'/(t+'.png');assert sha(src)==h
        if dst.exists():assert sha(dst)==h,'Preserve different existing Project asset: '+t
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dst)
        meta(dst,Path(str(src)+'.meta'));meta(dst.parent,Path(str(src.parent)+'.meta'))
    d=expected_map()
    if MAP.exists():assert read(MAP)==d,'Preserve later Project map changes'
    else:write(MAP,d)
    meta(MAP,DEMO/'assets/resources'/(RESOURCE+'.meta'))
    cat=read(CAT);matches=[m for m in cat['maps'] if m['id']==ENTRY['id']]
    if matches:assert matches==[ENTRY],'Preserve later catalog changes'
    else:cat['maps'].append(ENTRY);write(CAT,cat)
    write(ART/'registration.json',{'revision':REV,'sourceRevision':SOURCE_REV,'sourceMap':'Demo/assets/resources/'+RESOURCE,'sourceSha256':sha(ART/'demo-source-map.json'),'runtimeMap':'assets/resources/'+RESOURCE,'worldSize':[192,144],'groundChunks':123,'props':6986,'cliffs':6688,'pngCount':229,'heroSpawn':d['heroSpawn'],'monsters':0,'mode':'safe','generationCalls':0,'separatelyBilledApiCalls':0,'runtimeTSChanges':0,'sceneUnchanged':True,'collisionUnchanged':True})
    write(ROOT/'art-source/maps/plague-land-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','sourceRevision':SOURCE_REV,'mode':'safe','catalog':'assets/resources/data/map-catalog.json','tool':'tools/plague-land.py'})
    verify()
def verify():
    d=read(MAP);assert d==expected_map();hashes=read(ART/'source-assets.json');assert len(hashes)==229
    for t,h in hashes.items():assert sha(ROOT/'assets/resources'/(t+'.png'))==h,t
    old=read(REPORT/'before/assets/resources/data/map-catalog.json');cat=read(CAT)
    assert cat['defaultId']==old['defaultId']=='noviceCamp';assert all(m in cat['maps'] for m in old['maps']);assert [m for m in cat['maps'] if m['id']==ENTRY['id']]==[ENTRY]
    seen={}
    for p in (ROOT/'assets').rglob('*.meta'):
        uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
    write(REPORT/'import-validation.json',{'passed':True,'pngsByteIdentical':229,'propsIdentical':6986,'collisionIdentical':True,'heroSpawnIdentical':True,'monsters':0,'mode':'safe','existingMapsPreserved':len(old['maps']),'uniqueRootUUIDs':len(seen)});print('PASS 229 PNGs, entire scene/collision/hero spawn, empty safe map')

def compiled():
    build=ROOT/'build/web-desktop';native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
    for t,h in read(ART/'source-assets.json').items():
        m=read(ROOT/'assets/resources'/(t+'.png.meta'));ids=[m['uuid']]+[s['uuid'] for s in m['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),t
    def contains(o,want):
        if o==want:return True
        return any(contains(v,want) for v in (o.values() if isinstance(o,dict) else o)) if isinstance(o,(dict,list)) else False
    for p in [MAP,CAT]:
        uid=read(Path(str(p)+'.meta'))['uuid'];assert contains(read(next((build/'assets/resources/import').rglob(uid+'.json'))),read(p)),p
    maps=[read(p) for p in (build/'assets').rglob('*.js.map')];checked=[]
    for name in ['DemoGame.ts','SharedMapScene.ts','MapCatalog.ts','MapSelection.ts','ReturnToTown.ts']:
        source=(ROOT/'assets/scripts'/name).read_text(encoding='utf8').replace('\r\n','\n')
        assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==source for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
        checked.append(name)
    write(REPORT/'compiled-validation.json',{'passed':True,'pngs':229,'mapJsonAssetIdentical':True,'catalogIdentical':True,'fullSourceMapsIdentical':checked});print('PASS compiled 229 PNGs, map/catalog and five current runtime scripts')

def restore_metadata():
    def strip(v):
        if isinstance(v,dict):return {k:strip(x) for k,x in v.items() if k!='vertices'}
        if isinstance(v,list):return [strip(x) for x in v]
        return v
    baseline=read(REPORT/'before/Project-runtime-sha256.json');restored=[];other=[]
    for p in (REPORT/'before/assets').rglob('*.meta'):
        relative=p.relative_to(REPORT/'before');now=ROOT/relative
        if not now.exists() or sha(now)==sha(p):continue
        source=Path(str(now)[:-5]);key=source.relative_to(ROOT).as_posix()
        if source.is_file() and baseline.get(key)!=sha(source):other.append(relative.as_posix());continue
        if strip(read(p))==strip(read(now)):shutil.copy2(p,now);restored.append(relative.as_posix())
        else:other.append(relative.as_posix())
    write(REPORT/'metadata-restoration.json',{'restoredVertexOnlyOnUnchangedSource':restored,'otherChangesPreserved':other});print('Restored metadata',len(restored),'preserved other metadata',len(other))
def scope():
    out={}
    for label,r in [('Project',ROOT),('Demo',DEMO)]:
        before=read(REPORT/f'before/{label}-runtime-sha256.json');now=inventory(r);own=owned_paths() if label=='Project' else set();changed=[p for p,h in before.items() if p in now and h!=now[p]];added=sorted(now.keys()-before.keys())
        out[label]={'baseline':len(before),'unchanged':sum(now.get(p)==h for p,h in before.items()),'ownChanged':[p for p in changed if p in own],'ownAdded':[p for p in added if p in own],'otherChangedPreserved':[p for p in changed if p not in own],'otherAddedPreserved':[p for p in added if p not in own],'deleted':[p for p in before if p not in now]}
    assert out['Project']['ownChanged']==['assets/resources/data/map-catalog.json'];assert not out['Demo']['ownChanged'] and not out['Demo']['ownAdded']
    write(REPORT/'scope-validation.json',out);print(json.dumps({k:{n:len(v[n]) if isinstance(v[n],list) else v[n] for n in v} for k,v in out.items()}))
def reinstall():
    before=inventory(ROOT);install();after=inventory(ROOT);delta=[p for p in before.keys()|after.keys() if before.get(p)!=after.get(p)]
    write(REPORT/'reinstall-validation.json',{'passed':not delta,'differences':delta});assert not delta;print('PASS idempotent installation')
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
