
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

"""Import the approved Demo forest without regenerating its art or changing Demo.
install freezes the selected source revision on first use; verify/compiled are read-only.
"""
from pathlib import Path
import copy, hashlib, json, math, shutil, sys, uuid

ROOT=Path(__file__).resolve().parents[1]
DEMO=ROOT.parent/'Demo'
REV='forest-only-sheep-20261103'
ART=ROOT/'art-source/maps'/REV
REPORT=ROOT/'reports'/REV
RESOURCE='data/maps/novice-camp.json'
SOURCE=DEMO/'assets/resources'/RESOURCE

def read(p):return json.loads(p.read_text(encoding='utf-8'))
def write(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def textures(m):return sorted({a['texture'] for a in m['scene']['floorChunks']}|{a['texture'] for a in m['scene']['assets'].values()})
def meta(p,template=None):
    dest=Path(str(p)+'.meta')
    if dest.exists():return
    ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-forest/'+p.relative_to(ROOT).as_posix()))
    if template:
        d=read(template);d=json.loads(json.dumps(d).replace(d['uuid'],ident))
    else:
        kind='directory' if p.is_dir() else 'typescript' if p.suffix=='.ts' else 'json'
        d={'ver':{'directory':'1.2.0','typescript':'4.0.24','json':'2.0.1'}[kind],
           'importer':kind,'imported':True,'uuid':ident,'files':['.json'] if kind=='json' else [],'subMetas':{},'userData':{}}
    write(dest,d)
    parent=p.parent
    if parent!=ROOT/'assets' and parent.is_relative_to(ROOT/'assets'):meta(parent)

def can_stand(g,x,y,r=.65):
    for row in range(math.floor((g['originY']-y-r)/g['cellHeight']),math.floor((g['originY']-y+r)/g['cellHeight'])+1):
        for col in range(math.floor((x-r-g['originX'])/g['cellWidth']),math.floor((x+r-g['originX'])/g['cellWidth'])+1):
            if 0<=row<g['rows'] and 0<=col<g['columns'] and g['passable'][row][col]=='1':continue
            left=g['originX']+col*g['cellWidth'];top=g['originY']-row*g['cellHeight']
            nx=max(left,min(x,left+g['cellWidth']));ny=max(top-g['cellHeight'],min(y,top))
            if (x-nx)**2+(y-ny)**2<r*r-1e-9:return False
    return True

def install():
    if not (ART/'demo-source-map.json').exists():
        source=read(SOURCE)
        assert source['surfaceRevision']=='forest-shore-native-transition-20261103','Review newer Demo surface before importing'
        write(ART/'demo-source-map.json',source)
        reg=read(DEMO/'art-source/maps/forest-approved-v4-20261103/registration.json')
        write(ART/'landmarks.json',reg['landmarks'])
        write(ART/'source-assets.json',{t:sha(DEMO/'assets/resources'/(t+'.png')) for t in textures(source)})
    source=read(ART/'demo-source-map.json');expected=read(ART/'source-assets.json')
    for texture,checksum in expected.items():
        src=DEMO/'assets/resources'/(texture+'.png');dst=ROOT/'assets/resources'/(texture+'.png')
        assert sha(src)==checksum,'Demo source changed; review before reimport: '+texture
        if dst.exists():assert sha(dst)==checksum,'Existing Project texture differs: '+texture
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
        meta(dst,Path(str(src)+'.meta'))
    m=copy.deepcopy(source);m['name']='新手森林'
    for key in list(m):
        if key.endswith('Spawns'):m[key]=[]
    roster=read(ART/'spawn-offsets.json');g=m['collisionGrid'];used=[m['heroSpawn']];placements=[]
    candidates=[{'x':g['originX']+(c+.5)*g['cellWidth'],'y':g['originY']-(r+.5)*g['cellHeight']}
                for r in range(g['rows']) for c in range(g['columns']) if g['passable'][r][c]=='1']
    for key in roster:
        m[key]=[]
        for p in roster[key]:
            target={axis:m['heroSpawn'][axis]+p[axis] for axis in ['x','y']}
            ordered=sorted(candidates,key=lambda q:(q['x']-target['x'])**2+(q['y']-target['y'])**2)
            pos=next(q for q in ordered if can_stand(g,**q) and all(math.hypot(q['x']-u['x'],q['y']-u['y'])>=1.5 for u in used))
            assert math.hypot(pos['x']-target['x'],pos['y']-target['y'])<8
            m[key].append(pos);used.append(pos);placements.append({'kind':key,'requested':target,'actual':pos})
    write(ROOT/'assets/resources'/RESOURCE,m);meta(ROOT/'assets/resources'/RESOURCE)
    catalog_path=ROOT/'assets/resources/data/map-catalog.json'
    catalog=read(catalog_path) if catalog_path.exists() else {'version':1,'defaultId':'noviceCamp','maps':[]}
    entry={'id':'noviceCamp','name':'新手森林','resource':'data/maps/novice-camp','mode':'field','description':'湖泊与林间道路相连，栖息着鸡、鹿、红蛇和羊。'}
    catalog['maps']=[entry if x['id']=='noviceCamp' else x for x in catalog['maps']]
    if not any(x['id']=='noviceCamp' for x in catalog['maps']):catalog['maps'].append(entry)
    write(catalog_path,catalog);meta(catalog_path)
    for name in ['MapCatalog','MapSelection']:meta(ROOT/'assets/scripts'/(name+'.ts'))
    write(ART/'registration.json',{'revision':REV,'source':'Demo/assets/resources/'+RESOURCE,'sourceRevision':source['revision'],
        'surfaceRevision':source['surfaceRevision'],'sourceMapSha256':sha(ART/'demo-source-map.json'),'runtimeMap':RESOURCE,
        'worldSize':[m['width'],m['height']],'textures':len(expected),'props':len(m['scene']['props']),
        'spawnPlacements':placements,'notes':'Independent Project map; original Project actor density, monster stats and drop behavior retained. No new image generation.'})
    write(ROOT/'art-source/maps/forest-map-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','catalog':'assets/resources/data/map-catalog.json','tool':'tools/forest-map.py'})
    verify()

def verify():
    m=read(ROOT/'assets/resources'/RESOURCE);source=read(ART/'demo-source-map.json');expected=read(ART/'source-assets.json')
    for key in source:
        if key!='name' and not key.endswith('Spawns'):assert m[key]==source[key],key
    for texture,checksum in expected.items():assert sha(ROOT/'assets/resources'/(texture+'.png'))==checksum,texture
    points=[m['heroSpawn']]+sum([m[k] for k in ['chickenSpawns','deerSpawns','redSnakeSpawns','sheepSpawns']],[])
    assert len(points)==9 and all(can_stand(m['collisionGrid'],**p) for p in points)
    assert not m['wolfSpawns'] and not m['redBoarSpawns'] and not m['whiteBoarSpawns']
    uuids={}
    for p in (ROOT/'assets').rglob('*.meta'):
        ident=read(p)['uuid'];assert ident not in uuids,(p,uuids.get(ident));uuids[ident]=str(p)
    result={'texturesByteIdentical':len(expected),'propsIdentical':len(m['scene']['props']),'collisionIdentical':True,'safeSpawnCount':len(points),'uniqueRootUuids':len(uuids)}
    write(REPORT/'import-validation.json',result);print(json.dumps(result))

def compiled():
    expected=read(ART/'source-assets.json');native=ROOT/'build/web-desktop/assets/resources/native'
    compiled_hashes={sha(p) for p in native.rglob('*.png')}
    assert all(s in compiled_hashes for s in expected.values())
    config=read(ROOT/'build/web-desktop/assets/resources/config.json')
    paths={p[0] for p in config['paths'].values()}
    map_folders={p.split('/')[1] for p in paths if p.startswith('maps/')}
    registered_folders=set()
    for entry in read(ROOT/'assets/resources/data/map-catalog.json')['maps']:
        data=read(ROOT/'assets/resources'/(entry['resource']+'.json'))
        if data.get('scene'):registered_folders.update(t.split('/')[1] for t in textures(data))
    assert map_folders==registered_folders,map_folders
    assert not {'data/map','data/map-mengzhong'}&paths
    assert 'data/maps/novice-camp' in paths
    assert not (ROOT/'build/web-desktop/mengzhong-preview.html').exists()
    for p in (REPORT/'before/removed/assets').rglob('*.meta'):
        assert read(p)['uuid'] not in config['uuids'],p
    result={'texturesByteIdentical':len(expected),'registeredMapResourceFolders':sorted(map_folders),'retiredUuidsRemoved':True,'oldOverviewRemoved':True}
    write(REPORT/'compiled-validation.json',result);print('PASS compiled',json.dumps(result))

def scope():
    results={}
    for name,base in [('Project',ROOT),('Demo',DEMO)]:
        before=read(REPORT/'before'/f'{name}-runtime-sha256.json')
        now={p.relative_to(base).as_posix():sha(p) for p in (base/'assets').rglob('*') if p.is_file()}
        results[name]={'before':len(before),'unchanged':sum(now.get(p)==s for p,s in before.items()),
            'changed':sorted(p for p,s in before.items() if p in now and now[p]!=s),
            'deleted':sorted(before.keys()-now.keys()),'added':sorted(now.keys()-before.keys())}
    demo_before=read(REPORT/'before/Demo-runtime-sha256.json')
    protected=['assets/resources/'+RESOURCE]+['assets/resources/'+t+'.png' for t in read(ART/'source-assets.json')]
    assert all(sha(DEMO/p)==demo_before[p] for p in protected)
    results['Demo']['protectedForestFilesUnchanged']=len(protected)
    results['Demo']['outsideTaskChangesPreserved']=results['Demo']['changed']+results['Demo']['added']
    removed_root=REPORT/'before/removed'
    assert all((removed_root/p).exists() for p in results['Project']['deleted'])
    task_changes=['assets/scripts/DemoGame.ts','assets/scripts/ProjectDebug.ts','assets/resources/data/map-catalog.json','assets/resources/data/maps/novice-camp.json']
    results['Project']['mapTaskChanged']=task_changes
    results['Project']['otherChangesPreserved']=[p for p in results['Project']['changed'] if p not in task_changes]
    write(REPORT/'scope-validation.json',results)
    print(json.dumps({n:{k:len(v) if isinstance(v,list) else v for k,v in r.items()} for n,r in results.items()}))

if __name__=='__main__':{'install':install,'verify':verify,'compiled':compiled,'scope':scope}[sys.argv[1]]()
