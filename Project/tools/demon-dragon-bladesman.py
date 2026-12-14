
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

"""Install the approved body-fit-v3 rig without changing its PNG, atlas or JSON bytes."""
from pathlib import Path
import hashlib, json, shutil, sys, uuid
R=Path(__file__).resolve().parents[1]; V='demon-dragon-bladesman-installed-20261105'
A=R/'art-source/monsters'/V; P=R/'reports'/V
S=R.parent/'outputs/demon-dragon-bladesman-srbb-20261105'
D=R/'assets/resources/spine/demon-dragon-bladesman'
MAP='assets/resources/data/maps/demon-dragon-wasteland.json'
SPAWN={'x':-86.75,'y':-52.25}
OWN={'assets/scripts/'+n for n in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']}|{'assets/resources/data/'+n+'.json' for n in ['monster-catalog','monster-pixels','map-catalog','maps/demon-dragon-wasteland']}
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def copy(p,q):
 q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def edit(rel,old,new):
 p=R/rel;s=p.read_bytes().decode('utf-8');assert old in s,rel+': missing anchor'
 if not (P/'before'/rel).exists():copy(p,P/'before'/rel)
 p.write_bytes(s.replace(old,new).encode('utf-8'))
def meta(dst,template,atlas=None):
 v=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))
 v=json.loads(json.dumps(v).replace(v['uuid'],ident).replace('Centipede','DemonDragonBladesman'))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'First-run only'
 assert read(S/'part-map.json')['revision']=='body-fit-v3'
 assert read(S/'qa/body-fit-validation.json')['passed']
 for name,root in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(name+'-before-assets.json'),inventory(root))
 for rel in sorted(OWN|{'art-source/maps/demon-dragon-wasteland-active.json','tools/monster-actions-preview.cjs','tools/demon-dragon-wasteland.py','tools/verify-resources.py'}):copy(R/rel,P/'before'/rel)
 records={}
 for p in S.rglob('*'):
  rel=p.relative_to(S)
  if not p.is_file() or rel.parts[0] in ['frames','revisions','animations','qa','spritesheets'] or p.suffix in ['.zip','.gif'] or p.name=='data.js':continue
  copy(p,A/'approved-source'/rel);records[rel.as_posix()]=sha(p)
 for n in ['validation.json','native-validation.json','body-fit-validation.json','body-fit-coverage.json','camera.json']:
  copy(S/'qa'/n,A/'approved-source/qa'/n);records['qa/'+n]=sha(S/'qa'/n)
 write(A/'source-sha256.json',records);copy(R.parent/'prompts/怪物生成公共规则.txt',A/'rules.txt')
 print('Frozen source body-fit-v3 and Project/Demo baselines')
def install():
 assert (P/'Project-before-assets.json').exists() and not (A/'registration.json').exists(),'One-time installer only'
 D.mkdir(parents=True,exist_ok=True);template=R/'assets/resources/spine/centipede';meta(D,Path(str(template)+'.meta'));receipts=[]
 for original,name in [('DemonDragonBladesman.png','DemonDragonBladesman.png'),('DemonDragonBladesman.atlas','DemonDragonBladesmanPixels.atlas'),('DemonDragonBladesman.json','DemonDragonBladesmanPixels.json')]:
  master=A/'approved-source'/original;p=D/name;assert sha(master)==sha(S/original);copy(master,p)
  meta(p,template/(name.replace('DemonDragonBladesman','Centipede')+'.meta'),D/'DemonDragonBladesmanPixels.atlas' if p.suffix=='.json' else None)
  receipts.append({'runtime':p.relative_to(R).as_posix(),'master':master.relative_to(R).as_posix(),'sha256':sha(p)})
 cat=read(R/'assets/resources/data/monster-catalog.json');assert not any(x['id']=='demonDragonBladesman' for x in cat['monsters'])
 cat['monsters'].append({'id':'demonDragonBladesman','name':'魔龙刀兵','skeleton':'spine/demon-dragon-bladesman/DemonDragonBladesman','spawnKey':'demonDragonBladesmanSpawns'});write(R/'assets/resources/data/monster-catalog.json',cat)
 pixels=read(R/'assets/resources/data/monster-pixels.json');pixels['monsters']['demonDragonBladesman']={'height':437,'width':475,'shadowX':0,'shadowWidth':300,'previewBounds':read(S/'qa/camera.json')['globalBounds']};write(R/'assets/resources/data/monster-pixels.json',pixels)
 m=read(R/MAP);assert not any(v for k,v in m.items() if k.endswith('Spawns'));m['safeZone']=False;m['demonDragonBladesmanSpawns']=[SPAWN];write(R/MAP,m)
 cat=read(R/'assets/resources/data/map-catalog.json');entry=next(x for x in cat['maps'] if x['id']=='demonDragonWasteland');entry['mode']='field';entry['description']='厚岩带围住两片荒地，中央通路与东南回路联通；魔龙刀兵在荒原巡守。';write(R/'assets/resources/data/map-catalog.json',cat)
 edit('assets/scripts/MonsterConfig.ts','export const MONSTERS={',"/** Approved SRBB rig; retain the existing creature combat baseline. */\nexport const DEMON_DRAGON_BLADESMAN = { unitId:610213, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,\n    skill:{id:610213,range:110,delayTime:400,reloadTime:800,bullets:[61021301]},\n    bullet:{id:61021301,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;\nexport const MONSTERS={demonDragonBladesman:DEMON_DRAGON_BLADESMAN,")
 edit('assets/scripts/MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={demonDragonBladesman:'walk',")
 edit('assets/scripts/Battle.ts','export interface MapConfig { womaLeaderSpawns?', 'export interface MapConfig { demonDragonBladesmanSpawns?: Point[]; womaLeaderSpawns?')
 edit('assets/scripts/Battle.ts','export type UnitKind = ',"export type UnitKind = 'demonDragonBladesman' | ")
 edit('assets/scripts/Battle.ts',"for(const kind of ['womaLeader'","for(const kind of ['demonDragonBladesman','womaLeader'")
 for old,new in [
  ('const generated=u.kind===',"const generated=u.kind==='demonDragonBladesman'||u.kind==="),
  ("root,u.kind==='womaLeader'?'沃玛教主'","root,u.kind==='demonDragonBladesman'?'魔龙刀兵':u.kind==='womaLeader'?'沃玛教主'"),
  ("const forward=(u.kind===","const forward=(u.kind==='demonDragonBladesman'||u.kind==="),
  ("if((u.kind==='magicDragonLord'||u.kind==='zumaLeader'","if((u.kind==='demonDragonBladesman'||u.kind==='magicDragonLord'||u.kind==='zumaLeader'"),
  ("(u.kind==='womaLeader'?518:","(u.kind==='demonDragonBladesman'?437:u.kind==='womaLeader'?518:"),
  ("(u.kind==='womaLeader'?245:","(u.kind==='demonDragonBladesman'?210:u.kind==='womaLeader'?245:"),
  ("((u.kind==='womaLeader'?2.4:","((u.kind==='demonDragonBladesman'?2.5333334:u.kind==='womaLeader'?2.4:")]:edit('assets/scripts/DemoGame.ts',old,new)
 # Native attack stays at 1x; the existing 400ms hit falls within its .30-.53s slash.
 # Native die alpha completes at 1.8333s. Root/shadow fading begins only afterwards.
 edit('tools/monster-actions-preview.cjs','const monsters=[...specs,',"const monsters=[...specs,{id:'demonDragonBladesman',label:'魔龙刀兵',dir:'demon-dragon-bladesman',base:'DemonDragonBladesman'},")
 edit('tools/monster-actions-preview.cjs',"const activeColumns=spec.id==='magicDragonLord'?", "const activeColumns=spec.id==='demonDragonBladesman'?[['idle','待机'],['walk','行走'],['run','奔跑'],['attack','攻击'],['skill0','技能动作'],['stun','眩晕'],['die','死亡']]:spec.id==='magicDragonLord'?")
 p=R/'tools/monster-actions-preview.cjs'
 with p.open('a',encoding='utf-8') as f:f.write("\n// Approved seven-clip SRBB export, read directly from the installed runtime files.\nconst bladesman=monsters.find(m=>m.id==='demonDragonBladesman');\nif(bladesman){\n const b=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-pixels.json'),'utf8')).monsters.demonDragonBladesman.previewBounds;\n const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[bladesman]})).replaceAll('Project · 怪物全部动作','Project · 魔龙刀兵动作').replace(\":'deer';\",\":'demonDragonBladesman';\").replace(/<nav aria-label=\"选择怪物\">[\\s\\S]*?<\\/nav>/,'<nav aria-label=\"选择怪物\"><a href=\"#demonDragonBladesman\">魔龙刀兵</a></nav>');\n fs.writeFileSync(path.join(root,'build/web-desktop/demon-dragon-bladesman-preview.html'),single);\n}\n")
 edit('tools/verify-resources.py','owned_assets={**owned_ui,**owned_weapons,**owned_drop}',"owned_assets={**owned_ui,**owned_weapons,**owned_drop}\nbladesman_active=R/'art-source/monsters/demon-dragon-bladesman-active.json'\nif bladesman_active.exists():\n for item in read(R/read(bladesman_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])")
 reg={'revision':V,'approvedSource':str(S),'sourceRevision':'body-fit-v3','receipts':receipts,'body':[475,437],'trainerBase':320,'jointNodes':32,'slots':15,'legIK':2,'transformConstraints':2,'rgbaParts':9,'conversion':'None: JSON/atlas/PNG copied byte-for-byte; filenames only adapted to Project Pixels loader.','map':'demonDragonWasteland','spawns':[SPAWN],'unitId':610213,'combat':{'hp':150,'attack':8,'speed':1.55,'hitDelayMs':400,'respawnMs':5000,'attackTimeScale':1,'move':'walk','hurt':'Existing flash only; stun is dizziness, not hurt.','special':'skill0/stun/run retained without new skill rules.','death':'Native alpha completes at 1.833333s; root/shadow fade from1.8333334 to2.5333334s.'},'newImageGenerationCalls':0,'separatelyBilledApiCalls':0}
 write(A/'registration.json',reg);write(R/'art-source/monsters/demon-dragon-bladesman-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 active=read(R/'art-source/maps/demon-dragon-wasteland-active.json');active.update(mode='field',rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(R/'art-source/maps/demon-dragon-wasteland-active.json',active)
 edit('tools/demon-dragon-wasteland.py',"if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()", "if __name__=='__main__':\n command=sys.argv[1] if len(sys.argv)>1 else 'verify'\n active=read(ROOT/'art-source/maps/demon-dragon-wasteland-active.json')\n if active.get('rosterRevision')=='"+V+"':\n  if command in ['verify','compiled','scope']:\n   import subprocess\n   raise SystemExit(subprocess.call([sys.executable,'-X','utf8',str(ROOT/'tools/demon-dragon-bladesman.py'),command]))\n  if command in ['prepare','install','reinstall']:raise SystemExit('Approved bladesman roster installed; refusing old empty-map restoration.')\n globals()[command]()")
 print('Installed one body-fit-v3 bladesman in Demon Dragon Wasteland at',SPAWN)
def verify():
 reg=read(A/'registration.json')
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
 for rel,h in read(A/'source-sha256.json').items():assert sha(A/'approved-source'/rel)==sha(S/rel)==h,rel
 old=read(P/'before'/MAP);cur=read(R/MAP);assert cur.pop('demonDragonBladesmanSpawns')==[SPAWN];assert cur['safeZone']==False;cur['safeZone']=old['safeZone'];assert cur==old
 before=read(P/'before/assets/resources/data/map-catalog.json');after=read(R/'assets/resources/data/map-catalog.json');assert before['defaultId']==after['defaultId']
 for old in before['maps']:
  cur=next(m for m in after['maps'] if m['id']==old['id'])
  if old['id']=='demonDragonWasteland':assert cur['mode']=='field';cur={**cur,'mode':old['mode'],'description':old['description']}
  assert cur==old,old['id']
 baseline=read(P/'Project-before-assets.json');maps=[k for k in baseline if k.startswith('assets/resources/maps/') or (k.startswith('assets/resources/data/maps/') and k!=MAP)]
 for rel in maps:assert sha(R/rel)==baseline[rel],rel
 seen={}
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
 j=read(D/'DemonDragonBladesmanPixels.json');assert len(j['bones'])==32 and len(j['slots'])==15 and len(j['ik'])==2
 assert set(j['animations'])=={'idle','walk','run','attack','skill0','stun','die'}
 result={'passed':True,'sourceRigByteIdentical':True,'sourceRevision':'body-fit-v3','mapSceneCollisionHeroUnchanged':True,'onlyMapChanges':['safeZone false','demonDragonBladesmanSpawns'],'otherMapFilesPreserved':len(maps),'uniqueUUIDs':len(seen),'parts':9,'bones':32,'slots':15,'actions':list(j['animations']),'newImageCalls':0}
 write(P/'import-validation.json',result);print(json.dumps(result))
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 entries=[R/q['runtime'] for q in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in ['monster-catalog','monster-pixels','map-catalog','maps/demon-dragon-wasteland']]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in list(nested(read(f))),p
  else:assert sha(f)==sha(p),p
 maps=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')];checked=[]
 for name in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']:
  expected=(R/'assets/scripts'/name).read_text(encoding='utf-8');found=False
  for m in maps:
   for src,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
    if src.replace('\\','/').endswith('/'+name):assert content.replace('\r\n','\n')==expected;found=True
  assert found,name;checked.append(name)
 write(P/'compiled-validation.json',{'passed':True,'resources':len(entries),'exactCompiledSources':checked});print('PASS seven compiled resources and three exact TS source maps')
def scope():
 result={}
 for name,root in [('Project',R),('Demo',R.parent/'Demo')]:
  before=read(P/(name+'-before-assets.json'));after=inventory(root);changed=[k for k in before if k in after and after[k]!=before[k]];added=sorted(after.keys()-before.keys())
  result[name]={'ownChanged':[k for k in changed if name=='Project' and k in OWN],'ownAdded':[k for k in added if name=='Project' and k.startswith('assets/resources/spine/demon-dragon-bladesman')],'otherChangedPreserved':[k for k in changed if name=='Demo' or k not in OWN],'otherAddedPreserved':[k for k in added if name=='Demo' or not k.startswith('assets/resources/spine/demon-dragon-bladesman')],'removed':sorted(before.keys()-after.keys()),'preserved':sum(after.get(k)==v for k,v in before.items())}
 write(P/'scope-validation.json',result);print(json.dumps({n:{k:len(v) if isinstance(v,list) else v for k,v in d.items()} for n,d in result.items()}))
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
