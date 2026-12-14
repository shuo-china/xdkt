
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


# Follow the later approved statue appearance while retaining the recorded rosters.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json,subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _a=_root/'art-source/monsters/zuma-statue-active.json'
 if _a.exists() and _json.loads(_a.read_text('utf8')).get('revision')=='zuma-statue-forward-plague-20261105':
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/zuma-statue-forward.py'),_cmd]))
  raise SystemExit('Current forward-stride statue installed; obsolete installer refused.')

"""Move the existing dragon boss and import the two approved Demo Zuma creatures."""
from pathlib import Path
import hashlib,json,re,shutil,sys,uuid

R=Path(__file__).resolve().parents[1];D=R.parent/'Demo'
V='dragon-plague-rosters-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
MAPS=['scorching-canyon','demon-dragon-wasteland','plague-land']
DATA=['monster-catalog','monster-pixels','map-catalog','economy-config']+['maps/'+n for n in MAPS]
OWN=['assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts']+['assets/resources/data/'+n+'.json' for n in DATA]
TOOLS=['monster-actions-preview.cjs','economy-test.cjs','plague-land.py','scorching-canyon.py','demon-dragon-wasteland.py','demon-dragon-bladesman.py','magic-dragon-verify.py']
SPECS=[('zumaGuardian','祖玛卫士','zuma-guardian','ZumaGuardian','ZUMA_GUARDIAN'),('zumaStatue','祖玛雕像','zuma-statue','ZumaStatue','ZUMA_STATUE')]
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def copy(src,dst):dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'First-run snapshot only'
 for name,root in [('Project',R),('Demo',D)]:write(P/(name+'-before-assets.json'),inventory(root))
 for rel in OWN+['tools/'+n for n in TOOLS]+['assets/scripts/DemoGame.ts']:
  copy(R/rel,P/'before'/rel)
 for n in MAPS:copy(R/'art-source/maps'/(n+'-active.json'),P/'before/art-source/maps'/(n+'-active.json'))
 for rel in ['art-source/monsters/magic-dragon-lord-active.json','art-source/economy/active.json']:
  copy(R/rel,P/'before'/rel)
 for rel in ['art-source/monsters/zuma-guardian/active-art.json','art-source/monsters/zuma-statue/active-version.json','assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','assets/scripts/Battle.ts','assets/scripts/DemoGame.ts','assets/resources/data/maps/plague-land.json']:
  copy(D/rel,A/'demo-source'/rel)
 copy(R.parent/'prompts/怪物生成公共规则.txt',A/'monster-rules.txt')
 write(A/'brief.json',{'request':'魔龙教主 放在魔龙地图 demo里做的祖玛和祖玛雕像放在瘟疫之地','interpretation':'Move Magic Dragon Lord from fire canyon to demon-dragon wasteland. Import current Demo Zuma Guardian and Zuma Statue, one each, to plague land. Preserve bladesman, geometry, hero spawns, and current economy rules.','newImageGeneration':0,'paidApiCalls':0})
 print('Frozen current Project/Demo resources and source records')
def edit(rel,fn):
 p=R/rel;assert p.read_bytes()==(P/'before'/rel).read_bytes(),'Concurrent edit: '+rel
 p.write_bytes(fn(p.read_bytes().decode('utf8')).encode('utf8'))
def meta(dst,template,atlas=None):
 v=read(template);v=json.loads(json.dumps(v).replace(v['uuid'],str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
def install():
 assert not (R/'art-source/monsters/fire-dragon-god-active.json').exists(),'Newer fire dragon roster installed; obsolete installation refused'
 assert not (A/'registration.json').exists(),'Installation is one-time; use verify for current state'
 for rel in OWN:assert sha(R/rel)==sha(P/'before'/rel),'Concurrent edit: '+rel
 receipts=[]
 for ident,label,slug,base,const in SPECS:
  dest=R/'assets/resources/spine'/slug;assert not dest.exists();dest.mkdir(parents=True)
  meta(dest,D/'assets/resources/spine'/(slug+'.meta'))
  for suffix in ['Pixels.atlas','.png','Pixels.skel']:
   src=D/'assets/resources/spine'/slug/(base+suffix);dst=dest/src.name;copy(src,dst)
   master=A/'masters'/slug/src.name;copy(src,master)
   meta(dst,Path(str(src)+'.meta'),dest/(base+'Pixels.atlas') if suffix.endswith('.skel') else None)
   receipts.append({'runtime':dst.relative_to(R).as_posix(),'master':master.relative_to(R).as_posix(),'source':src.as_posix(),'sha256':sha(src)})
 catalog=read(R/'assets/resources/data/monster-catalog.json');demo=read(A/'demo-source/assets/resources/data/monster-catalog.json')
 pixels=read(R/'assets/resources/data/monster-pixels.json');dp=read(A/'demo-source/assets/resources/data/monster-pixels.json')
 for ident,*_ in SPECS:
  assert not any(x['id']==ident for x in catalog['monsters']);catalog['monsters'].append(next(x for x in demo['monsters'] if x['id']==ident));pixels['monsters'][ident]=dp['monsters'][ident]
 write(R/'assets/resources/data/monster-catalog.json',catalog);write(R/'assets/resources/data/monster-pixels.json',pixels)
 source=(A/'demo-source/assets/scripts/Battle.ts').read_text('utf8')
 constants=[re.search(r'export const '+s[-1]+r' = \{.*?\} as const;',source,re.S).group(0) for s in SPECS]
 edit('assets/scripts/MonsterConfig.ts',lambda s:s.replace('export const MONSTERS={','/** Current Demo Zuma contracts, including guardian 500ms / statue 400ms contacts. */\n'+'\n'.join(constants)+'\nexport const MONSTERS={zumaGuardian:ZUMA_GUARDIAN,zumaStatue:ZUMA_STATUE,').replace('export const MONSTER_MOVE={',"export const MONSTER_MOVE={zumaGuardian:'run',zumaStatue:'run',"))
 edit('assets/scripts/Battle.ts',lambda s:s.replace("for(const kind of ['demonDragonBladesman'","for(const kind of ['zumaGuardian','zumaStatue','demonDragonBladesman'"))
 fire=read(R/'assets/resources/data/maps/scorching-canyon.json');assert len(fire['magicDragonLordSpawns'])==1
 fire['magicDragonLordSpawns']=[];fire['safeZone']=True
 dragon=read(R/'assets/resources/data/maps/demon-dragon-wasteland.json');dragon['magicDragonLordSpawns']=[{'x':-76.75,'y':-49.25}];dragon['safeZone']=False
 plague=read(R/'assets/resources/data/maps/plague-land.json');source_map=read(A/'demo-source/assets/resources/data/maps/plague-land.json')
 plague['zumaGuardianSpawns']=[source_map['wolfSpawns'][0]];plague['zumaStatueSpawns']=[source_map['wolfSpawns'][1]];plague['safeZone']=False
 for name,value in zip(MAPS,[fire,dragon,plague]):write(R/'assets/resources/data/maps'/(name+'.json'),value)
 cat=read(R/'assets/resources/data/map-catalog.json')
 updates={'scorchingCanyon':('safe','熔岩尖岩环绕暗红峡谷，首尾相连；当前无怪物，可自由探索。'),'demonDragonWasteland':('field','厚岩带围住两片荒地，中央通路与东南回路联通；魔龙刀兵巡守，魔龙教主盘踞其中。'),'plagueLand':('field','厚岩壁、枯林与河池围绕古老遗迹；祖玛卫士和祖玛雕像驻守其间。')}
 for m in cat['maps']:
  if m['id'] in updates:m['mode'],m['description']=updates[m['id']]
 write(R/'assets/resources/data/map-catalog.json',cat)
 economy=read(R/'assets/resources/data/economy-config.json');boss=next(b for b in economy['bosses'] if b['existingResourceId']=='magicDragonLord');assert boss['currentDeployedMapId']=='scorchingCanyon';boss['currentDeployedMapId']='demonDragonWasteland';write(R/'assets/resources/data/economy-config.json',economy)
 edit('tools/economy-test.cjs',lambda s:s.replace("n%2?'scorchingCanyon':'womaTemple'","n%2?'demonDragonWasteland':'womaTemple'"))
 edit('tools/monster-actions-preview.cjs',lambda s:s.replace('const monsters=[...specs,',"const monsters=[...specs,{id:'zumaGuardian',label:'祖玛卫士',dir:'zuma-guardian',base:'ZumaGuardian'},{id:'zumaStatue',label:'祖玛雕像',dir:'zuma-statue',base:'ZumaStatue'},"))
 placements={name:{k:v for k,v in m.items() if k.endswith('Spawns') and v} for name,m in zip(MAPS,[fire,dragon,plague])}
 write(A/'registration.json',{'revision':V,'receipts':receipts,'placements':placements,'sourceVersions':{s[0]:read(A/'demo-source/art-source/monsters'/s[2]/('active-art.json' if s[0]=='zumaGuardian' else 'active-version.json'))['revision'] for s in SPECS},'movedBoss':'magicDragonLord','bossEconomyMap':'demonDragonWasteland','normalEconomy':'Existing Project per-map reward/respawn configuration used unchanged.','sourceAnimations':'All eight source clips preserved; battle idle/run/attack/die, hurt flashes as in Demo.','ownRuntimeFiles':OWN,'newImageGeneration':0,'paidApiCalls':0})
 for name in MAPS:
  p=R/'art-source/maps'/(name+'-active.json');v=read(p);v.update(mode='safe' if name==MAPS[0] else 'field',rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(p,v)
 write(R/'art-source/monsters/plague-zuma-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 for rel in ['art-source/monsters/magic-dragon-lord-active.json','art-source/economy/active.json']:
  v=read(R/rel);v.update(placementRevision=V,placementSource=f'art-source/monsters/{V}/registration.json');write(R/rel,v)
 # Old entry points must validate the current roster and must never reinstall old placement.
 for name in TOOLS[2:]:
  guard="\n# Follow the latest approved map rosters; reject obsolete installations.\nif __name__=='__main__':\n from pathlib import Path as _Path\n import json as _json, subprocess as _subprocess, sys as _sys\n _root=_Path(__file__).resolve().parents[1]\n _active=_root/'art-source/monsters/plague-zuma-active.json'\n if _active.exists() and _json.loads(_active.read_text('utf8')).get('revision')=='"+V+"':\n  _command=_sys.argv[1] if len(_sys.argv)>1 else 'verify'\n  if _command in ['verify','compiled','scope']:\n   raise SystemExit(_subprocess.call([_sys.executable,'-X','utf8',str(_root/'tools/dragon-plague-rosters.py'),_command]))\n  raise SystemExit('Later dragon/plague rosters installed; obsolete mutating entry point refused.')\n\n"
  edit('tools/'+name,lambda s,g=guard:g+s)
 verify()
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def verify():
 reg=read(A/'registration.json');baseline=read(P/'Project-before-assets.json')
 for item in reg['receipts']:assert sha(R/item['runtime'])==sha(R/item['master'])==sha(Path(item['source']))==item['sha256']
 texture_count=0
 for name in MAPS:
  rel='assets/resources/data/maps/'+name+'.json';old=read(P/'before'/rel);new=read(R/rel)
  clean=lambda d:{k:v for k,v in d.items() if not k.endswith('Spawns') and k!='safeZone'}
  assert clean(old)==clean(new),name
  expected_placements=reg['placements'][name]
  fire_active=R/'art-source/monsters/fire-dragon-god-active.json'
  if name=='scorching-canyon' and fire_active.exists():
   fire_reg=read(R/read(fire_active)['source']);expected_placements={'fireDragonGodSpawns':fire_reg['spawns']}
  assert {k:v for k,v in new.items() if k.endswith('Spawns') and v}==expected_placements
  textures={x['texture'] for x in [*new['scene']['floorChunks'],*new['scene']['assets'].values()]}
  for t in textures:assert sha(R/('assets/resources/'+t+'.png'))==baseline['assets/resources/'+t+'.png']
  texture_count+=len(textures)
 for rel,h in baseline.items():
  if rel.startswith('assets/resources/data/maps/') and not rel in OWN:assert sha(R/rel)==h,rel
 old=read(P/'before/assets/resources/data/economy-config.json');current=read(R/'assets/resources/data/economy-config.json')
 boss=next(b for b in current['bosses'] if b['existingResourceId']=='magicDragonLord');assert boss['currentDeployedMapId']=='demonDragonWasteland';boss['currentDeployedMapId']='scorchingCanyon';assert current==old,'Unrelated economy rules changed'
 old=read(P/'before/assets/resources/data/map-catalog.json');current=read(R/'assets/resources/data/map-catalog.json');assert old['defaultId']==current['defaultId']
 for prior,now in zip(old['maps'],current['maps']):
  assert {k:v for k,v in prior.items() if k not in ['mode','description']}=={k:v for k,v in now.items() if k not in ['mode','description']}
  if now['resource'].split('/')[-1] not in MAPS:assert prior==now
 ids=set()
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in ids,p;ids.add(uid)
 assert sha(R/'assets/scripts/DemoGame.ts')==baseline['assets/scripts/DemoGame.ts'],'DemoGame changed concurrently; review required'
 write(P/'import-validation.json',{'passed':True,'sourceAssetsByteIdentical':6,'mapPngsPreserved':texture_count,'geometryCollisionHeroPreserved':True,'onlyEconomyChange':'B5 deployed map -> demonDragonWasteland','uniqueUUIDs':len(ids)})
 print('PASS six original assets, three map rosters, terrain/collision/hero, other maps and economy preservation')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 entries=[R/x['runtime'] for x in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in DATA]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];suffix='.bin' if p.suffix=='.skel' else p.suffix;f=files[uid+suffix]
  if p.suffix=='.json':assert read(p) in nested(read(f)),p
  else:assert sha(f)==sha(p),p
 sources=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')];checked=[]
 for name in ['Battle.ts','MonsterConfig.ts','DemoGame.ts','EconomyStore.ts']:
  expected=(R/'assets/scripts'/name).read_text('utf8');found=False
  for m in sources:
   for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[])):
    if n.replace('\\','/').endswith('/'+name):assert c.replace('\r\n','\n')==expected,name;found=True
  assert found,name;checked.append(name)
 write(P/'compiled-validation.json',{'passed':True,'compiledResources':len(entries),'fullCurrentSourceMaps':checked});print('PASS compiled assets, maps/catalogs/economy and full current runtime source maps')
def scope():
 result={}
 for name,root in [('Project',R),('Demo',D)]:
  old=read(P/(name+'-before-assets.json'));now=inventory(root);changed=[k for k in old if k in now and old[k]!=now[k]];added=sorted(now.keys()-old.keys())
  result[name]={'ownChanged':[k for k in changed if name=='Project' and k in OWN],'ownAdded':[k for k in added if name=='Project' and any((k.startswith('assets/resources/spine/'+s[2]+'/') or k=='assets/resources/spine/'+s[2]+'.meta') for s in SPECS)],'otherChangedPreserved':[k for k in changed if name!='Project' or k not in OWN],'otherAddedPreserved':[k for k in added if name!='Project' or not any((k.startswith('assets/resources/spine/'+s[2]+'/') or k=='assets/resources/spine/'+s[2]+'.meta') for s in SPECS)],'removed':sorted(old.keys()-now.keys()),'unchanged':sum(now.get(k)==v for k,v in old.items())}
  assert not result[name]['removed']
 write(P/'scope-validation.json',result);print(json.dumps({n:{k:len(v) if isinstance(v,list) else v for k,v in x.items()} for n,x in result.items()}))
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
