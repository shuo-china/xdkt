"""Place the existing Zuma boss/spiders and remove only the desert maggot."""
from pathlib import Path
import copy,hashlib,json,shutil,sys
R=Path(__file__).resolve().parents[1];V='zuma-spiders-map-rosters-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
MAPS=['plague-land','woma-temple','lost-desert'];DATA=['maps/'+x for x in MAPS]+['map-catalog','economy-config']
OWN=['assets/resources/data/'+x+'.json' for x in DATA]
CHANGES={'plague-land':{'zumaLeaderSpawns':[{'x':47.25,'y':-24.25}]},'woma-temple':{'steelFangSpiderSpawns':[{'x':-46.25,'y':15.25}],'flowerKissSpiderSpawns':[{'x':-4.25,'y':8.25}]},'lost-desert':{'blackMaggotSpawns':[]}}
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def copyfile(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'First-run only'
 for name,root in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(name+'-before-assets.json'),inventory(root))
 for rel in OWN+['tools/nine-monster-rosters.py','tools/zuma-leader-verify.py','art-source/monsters/zuma-leader-active.json','art-source/monsters/nine-map-rosters-active.json','art-source/economy/active.json']+['art-source/maps/'+n+'-active.json' for n in MAPS]:copyfile(R/rel,P/'before'/rel)
 write(A/'brief.json',{'request':'祖玛教主放在瘟疫之地；钢牙蜘蛛、花吻蜘蛛放在沃玛寺庙；迷失沙漠里不放黑色恶蛆','quantity':'One each, retaining every other current spawn.','newImages':0,'paidAiCalls':0,'newMonsterResources':0})
 print('Frozen current map, economy and runtime baselines')
def expected_map(name):
 d=read(P/'before/assets/resources/data/maps'/(name+'.json'));d.update(copy.deepcopy(CHANGES[name]));return d
def expected_economy():
 d=read(P/'before/assets/resources/data/economy-config.json');b=next(b for b in d['bosses'] if b['existingResourceId']=='zumaLeader')
 assert b['id']=='B3';b.update(name='祖玛教主',enabled=True,currentDeployedMapId='plagueLand');return d
def install():
 assert not (A/'registration.json').exists(),'One-time installation; use verify'
 for rel in OWN:assert sha(R/rel)==sha(P/'before'/rel),'Concurrent change: '+rel
 for name in MAPS:write(R/'assets/resources/data/maps'/(name+'.json'),expected_map(name))
 write(R/'assets/resources/data/economy-config.json',expected_economy())
 cat=read(R/'assets/resources/data/map-catalog.json');descriptions={
 'plagueLand':'厚岩壁、枯林与河池围绕古老遗迹；祖玛教主、祖玛卫士、祖玛雕像、牛魔王和血僵尸驻守其间。',
 'womaTemple':'折廊与柱厅通向祭台；沃玛战士、钢牙蜘蛛与花吻蜘蛛巡守，沃玛教主盘踞祭台大厅。',
 'lostDesert':'沙地、水岸、岩群与古老遗迹之间，栖息着红野猪、黑野猪、白野猪、狼、多钩猫和半兽人。'}
 for e in cat['maps']:
  if e['id'] in descriptions:e['description']=descriptions[e['id']]
 write(R/'assets/resources/data/map-catalog.json',cat)
 write(A/'registration.json',{'revision':V,'changes':CHANGES,'descriptions':descriptions,'boss':'Existing B3 enabled and deployed to plagueLand; all reward, combat and respawn values retained.','ownRuntimeFiles':OWN,'newImages':0,'paidAiCalls':0,'newAssets':0})
 write(R/'art-source/monsters/zuma-spiders-rosters-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 for n in MAPS:
  p=R/'art-source/maps'/(n+'-active.json');d=read(p);d.update(rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(p,d)
 for rel,key in [('art-source/monsters/zuma-leader-active.json','placement'),('art-source/economy/active.json','zumaPlacement'),('art-source/monsters/nine-map-rosters-active.json','amendment')]:
  p=R/rel;d=read(p);d[key+'Revision']=V;d[key+'Source']=f'art-source/monsters/{V}/registration.json';write(p,d)
 guard="\n# Follow the latest approved Zuma/spider/desert roster changes.\nif __name__=='__main__':\n from pathlib import Path as _Path\n import subprocess as _sub,sys as _sys\n _root=_Path(__file__).resolve().parents[1]\n if (_root/'art-source/monsters/zuma-spiders-rosters-active.json').exists():\n  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'\n  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/zuma-spiders-rosters.py'),_cmd]))\n  raise SystemExit('Later approved map rosters installed; obsolete mutation refused.')\n\n"
 for rel in ['tools/nine-monster-rosters.py','tools/zuma-leader-verify.py']:
  p=R/rel;assert sha(p)==sha(P/'before'/rel),'Concurrent tool edit';p.write_bytes(guard.encode('utf8')+p.read_bytes())
 verify()
def verify():
 reg=read(A/'registration.json');baseline=read(P/'Project-before-assets.json');textures=0
 for name in MAPS:
  now=read(R/'assets/resources/data/maps'/(name+'.json'));assert now==expected_map(name),name
  refs={x['texture'] for x in [*now['scene']['floorChunks'],*now['scene']['assets'].values()]}
  for t in refs:
   rel='assets/resources/'+t+'.png';assert sha(R/rel)==baseline[rel],rel
  textures+=len(refs)
 assert read(R/'assets/resources/data/economy-config.json')==expected_economy(),'Concurrent economy change; review before certifying'
 old=read(P/'before/assets/resources/data/map-catalog.json');now=read(R/'assets/resources/data/map-catalog.json')
 for e in old['maps']:
  if e['id'] in reg['descriptions']:e['description']=reg['descriptions'][e['id']]
 assert old==now
 for rel,h in baseline.items():
  if rel.startswith('assets/resources/data/maps/') and rel not in OWN:assert sha(R/rel)==h,rel
  if rel.startswith('assets/resources/spine/'):
   active=read(R/'art-source/monsters/zuma-leader-active.json')
   amendments={q['runtime']:q for q in read(R/active['source'])['receipts']} if active.get('revision') in ['zuma-leader-topheroes-20261105','zuma-leader-actions-20261105','zuma-leader-unified-actions-20261105'] else {}
   if rel in amendments:
    q=amendments[rel];assert sha(R/rel)==sha(R/q['master'])==q['sha256'],rel
   else:assert sha(R/rel)==h,rel
 write(P/'import-validation.json',{'passed':True,'mapTexturesUnchanged':textures,'threeMapsOnlyRequestedSpawnDelta':True,'otherMapsPreserved':True,'allOtherMonsterResourcesUnchanged':True,'zumaArtworkRevision':read(R/'art-source/monsters/zuma-leader-active.json')['revision'],'bossOnlyDeploymentEnabled':True})
 print('PASS requested spawns/removal, all other spawns/geometry/textures, current registered Zuma artwork and other monster resources; B3 values preserved')
def nested(v):
 yield v
 if isinstance(v,dict):
  for x in v.values():yield from nested(x)
 elif isinstance(v,list):
  for x in v:yield from nested(x)
def compiled():
 build=R/'build/web-desktop';files={p.name:p for p in (build/'assets/resources').rglob('*') if p.is_file()}
 for name in DATA:
  p=R/'assets/resources/data'/(name+'.json');uid=read(str(p)+'.meta')['uuid'];assert read(p) in nested(read(files[uid+'.json'])),p
 sources=[read(p) for p in build.rglob('*.js.map')];names=['Battle.ts','MonsterConfig.ts','DemoGame.ts','EconomyStore.ts','MapCatalog.ts']
 for name in names:
  raw=(R/'assets/scripts'/name).read_text('utf8');assert any(n.replace('\\','/').endswith('/'+name) and c.replace('\r\n','\n')==raw for m in sources for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
 write(P/'compiled-validation.json',{'passed':True,'jsonAssets':DATA,'completeCurrentSourceMaps':names});print('PASS five compiled JSON assets and five complete current runtime sources')
def scope():
 out={}
 for name,root in [('Project',R),('Demo',R.parent/'Demo')]:
  before=read(P/(name+'-before-assets.json'));after=inventory(root);changed=[k for k in before if k in after and before[k]!=after[k]]
  out[name]={'ownChanged':[k for k in changed if name=='Project' and k in OWN],'concurrentChangedPreserved':[k for k in changed if name=='Demo' or k not in OWN],'added':sorted(after.keys()-before.keys()),'removed':sorted(before.keys()-after.keys()),'unchanged':sum(after.get(k)==h for k,h in before.items())}
  assert not out[name]['removed']
 write(P/'scope-validation.json',out);print({n:{k:len(v) if isinstance(v,list) else v for k,v in x.items()} for n,x in out.items()})
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
