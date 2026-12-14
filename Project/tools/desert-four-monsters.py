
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

"""Install the existing Demo boar trio into the current Project desert."""
from pathlib import Path
import copy,hashlib,json,re,shutil,sys,uuid
R=Path(__file__).resolve().parents[1];D=R.parent/'Demo';V='lost-desert-four-monsters-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
FILES=['assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts','assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json','assets/resources/data/maps/lost-desert.json','assets/resources/data/map-catalog.json','tools/monster-actions-preview.cjs','tools/verify-resources.py','tools/lost-desert.py','tools/lost-desert-details.py','tools/cave-five-monsters-test.cjs']
def prepare():
    assert not (P/'Project-before-assets.json').exists(),'Baseline is first-run only'
    for name,r in [('Project',R),('Demo',D)]:write(P/(name+'-before-assets.json'),inventory(r))
    for f in FILES:
        dst=P/'before'/f;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(R/f,dst)
    write(A/'demo-source-map.json',read(D/'assets/resources/data/maps/lost-desert.json'))
    write(A/'previous-map-active.json',read(R/'art-source/maps/lost-desert-active.json'))
    write(A/'brief.json',{'request':'把红野猪 黑野猪 白野猪 黑色恶蛆放沙漠里','assumption':'As in prior request, one each at four existing authored points.','newImageGeneration':0})
def meta(dst,template,atlas=None):
    v=read(template);v=json.loads(json.dumps(v).replace(v['uuid'],str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))))
    if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
    write(Path(str(dst)+'.meta'),v)
def edit(rel,fn):
    p=R/rel;assert p.read_bytes()==(P/'before'/rel).read_bytes(),'Concurrent edit: '+rel
    p.write_bytes(fn(p.read_bytes().decode('utf-8')).encode('utf-8'))
def install():
    assert not (A/'registration.json').exists(),'Use verify after one-time installation'
    receipts=[];specs=[('redBoar','红野猪','red-boar','RedBoar','RED_BOAR'),('blackBoar','黑野猪','black-boar','BlackBoar','BLACK_BOAR'),('whiteBoar','白野猪','white-boar','WhiteBoar','WHITE_BOAR')]
    for ident,label,slug,base,const in specs:
        dest=R/'assets/resources/spine'/slug;assert not dest.exists();dest.mkdir(parents=True)
        meta(dest,D/'assets/resources/spine'/f'{slug}.meta')
        for suffix in ['Pixels.atlas','.png','Pixels.json']:
            src=D/'assets/resources/spine'/slug/(base+suffix);dst=dest/(base+suffix);shutil.copyfile(src,dst)
            master=A/'masters'/slug/dst.name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,master)
            meta(dst,Path(str(src)+'.meta'),dest/(base+'Pixels.atlas') if dst.suffix=='.json' else None)
            receipts.append({'runtime':dst.relative_to(R).as_posix(),'master':master.relative_to(R).as_posix(),'source':src.as_posix(),'sha256':sha(src)})
    catalog=read(R/'assets/resources/data/monster-catalog.json');demo=read(D/'assets/resources/data/monster-catalog.json')
    pixels=read(R/'assets/resources/data/monster-pixels.json');demo_pixels=read(D/'assets/resources/data/monster-pixels.json')
    for ident,*_ in specs:
        assert not any(m['id']==ident for m in catalog['monsters'])
        catalog['monsters'].append(next(m for m in demo['monsters'] if m['id']==ident));pixels['monsters'][ident]=demo_pixels['monsters'][ident]
    write(R/'assets/resources/data/monster-catalog.json',catalog);write(R/'assets/resources/data/monster-pixels.json',pixels)
    combat=(D/'assets/scripts/Battle.ts').read_text('utf-8');constants=[]
    for *_,name in specs:constants.append(re.search(r'export const '+name+r' = \{.*?\} as const;',combat,re.S).group(0))
    edit('assets/scripts/MonsterConfig.ts',lambda s:s.replace('export const MONSTERS={','/** Current Demo boar contracts copied without rebalance. */\n'+'\n'.join(constants)+'\nexport const MONSTERS={redBoar:RED_BOAR,blackBoar:BLACK_BOAR,whiteBoar:WHITE_BOAR,').replace('export const MONSTER_MOVE={',"export const MONSTER_MOVE={redBoar:'run',blackBoar:'run',whiteBoar:'run',"))
    edit('assets/scripts/Battle.ts',lambda s:s.replace("for(const kind of ['blackMaggot'","for(const kind of ['redBoar','blackBoar','whiteBoar','blackMaggot'"))
    source=read(A/'demo-source-map.json');mp=R/'assets/resources/data/maps/lost-desert.json';m=read(mp)
    placements={'redBoarSpawns':source['redBoarSpawns'],'blackBoarSpawns':[source['wolfSpawns'][1]],'whiteBoarSpawns':source['whiteBoarSpawns'],'blackMaggotSpawns':[source['wolfSpawns'][0]]}
    assert all(len(v)==1 for v in placements.values())
    for k in m:
        if k.endswith('Spawns'):m[k]=[]
    m.update(placements);write(mp,m)
    cp=R/'assets/resources/data/map-catalog.json';maps=read(cp)
    for x in maps['maps']:
        if x['id']=='lostDesert':x.update(mode='field',description='沙地、水岸、岩群与古老遗迹之间，栖息着红野猪、黑野猪、白野猪和黑色恶蛆。')
    write(cp,maps)
    edit('tools/monster-actions-preview.cjs',lambda s:s.replace('const monsters=[...specs,',"const monsters=[...specs,{id:'redBoar',label:'红野猪',dir:'red-boar',base:'RedBoar'},{id:'blackBoar',label:'黑野猪',dir:'black-boar',base:'BlackBoar'},{id:'whiteBoar',label:'白野猪',dir:'white-boar',base:'WhiteBoar'},"))
    edit('tools/verify-resources.py',lambda s:s.replace('sheep_registration=',"desert_registration=R/'art-source/monsters/desert-four-active.json'\nif desert_registration.exists():\n registration=read(R/read(desert_registration)['source'])\n owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})\n\nsheep_registration=",1))
    write(A/'registration.json',{'revision':V,'placements':placements,'receipts':receipts,'reusedBlackMaggot':'art-source/monsters/cave-five-active.json','quantityPolicy':'One each, following preceding user-approved cave pattern','unusedSourcePoint':source['wolfSpawns'][2],'newImageGeneration':0,'mapRevisionPreserved':m['revision'],'combat':'Exact Demo boar contracts and existing 4/3 attack playback; existing Project maggot, damage, drops and respawn rules unchanged.'})
    write(R/'art-source/monsters/desert-four-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
    active=R/'art-source/maps/lost-desert-active.json';d=read(active);d.update(rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(active,d)
    print('Installed current boar trio; desert has four named creatures, one each.')
def nested(x):
    yield x
    if isinstance(x,dict):
        for v in x.values():yield from nested(v)
    elif isinstance(x,list):
        for v in x:yield from nested(v)
def verify():
    reg=read(A/'registration.json');old=read(P/'before/assets/resources/data/maps/lost-desert.json');now=read(R/'assets/resources/data/maps/lost-desert.json')
    for k in old:
        if not k.endswith('Spawns'):assert old[k]==now[k],k
    assert {k:v for k,v in now.items() if k.endswith('Spawns') and v}==reg['placements']
    for x in reg['receipts']:assert sha(R/x['runtime'])==sha(R/x['master'])==sha(Path(x['source']))==x['sha256']
    for f in ['assets/resources/data/maps/centipede-cave.json','assets/resources/data/maps/novice-camp.json','assets/resources/data/maps/scorching-canyon.json','assets/scripts/DemoGame.ts']:
        assert sha(R/f)==read(P/'Project-before-assets.json')[f],f
    baseline=read(P/'Project-before-assets.json');textures={a['texture'] for a in now['scene']['floorChunks']}|{a['texture'] for a in now['scene']['assets'].values()}
    for t in textures:
        rel='assets/resources/'+t+'.png';assert sha(R/rel)==baseline[rel]
    seen=set()
    for p in (R/'assets').rglob('*.meta'):
        u=read(p)['uuid'];assert u not in seen,p;seen.add(u)
    write(P/'import-validation.json',{'passed':True,'copiedSourceAssets':9,'mapPngPreserved':len(textures),'allSceneCollisionHeroFieldsPreserved':True,'otherMapsAndDemoGamePreserved':True,'uniqueRootUUIDs':len(seen)})
    print('PASS original boar bytes; desert geometry/PNG/hero, other maps and DemoGame preserved')
def compiled():
    reg=read(A/'registration.json');build=R/'build/web-desktop';files={p.name:p for p in (build/'assets/resources').rglob('*') if p.is_file()}
    for x in reg['receipts']:
        p=R/x['runtime'];uid=read(Path(str(p)+'.meta'))['uuid']
        if p.suffix=='.json':assert read(p) in nested(read(files[uid+'.json']))
        else:assert sha(files[uid+p.suffix])==sha(p),p
    for n in ['monster-catalog','monster-pixels','map-catalog','maps/lost-desert']:
        p=R/'assets/resources/data'/(n+'.json');uid=read(Path(str(p)+'.meta'))['uuid'];assert read(p) in nested(read(files[uid+'.json'])),n
    checked=[]
    for n in ['Battle.ts','MonsterConfig.ts','DemoGame.ts']:
        raw=(R/'assets/scripts'/n).read_text('utf-8');found=False
        for p in build.rglob('*.js.map'):
            m=read(p)
            for source,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
                if source.replace('\\','/').endswith('/'+n):assert content.replace('\r\n','\n')==raw;found=True
        assert found,n;checked.append(n)
    write(P/'compiled-validation.json',{'passed':True,'assets':9,'jsonAssets':4,'sourceMaps':checked});print('PASS compiled nine assets, four JSON assets and three complete TS sources')
def scope():
    result={}
    for name,r in [('Project',R),('Demo',D)]:
        old=read(P/(name+'-before-assets.json'));new=inventory(r)
        result[name]={'changed':[k for k in old if k in new and old[k]!=new[k]],'added':sorted(new.keys()-old.keys()),'deleted':sorted(old.keys()-new.keys()),'preserved':sum(new.get(k)==v for k,v in old.items())};assert not result[name]['deleted']
    write(P/'scope-validation.json',result);print({n:{k:len(v) if isinstance(v,list) else v for k,v in d.items()} for n,d in result.items()})
if __name__=='__main__':globals()[sys.argv[1]]()
