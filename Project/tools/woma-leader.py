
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

"""Install and audit the hip-corrected Woma Leader in Project's Woma Temple."""
from pathlib import Path
import json,hashlib,shutil,uuid,sys
R=Path(__file__).resolve().parents[1];V='woma-leader-temple-installed-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
S=R.parent/'outputs/woma-leader-letsgo-20261105';D=R/'assets/resources/spine/woma-leader'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
OWN={'assets/scripts/'+n for n in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']}|{'assets/resources/data/'+n+'.json' for n in ['monster-catalog','monster-pixels','map-catalog','maps/woma-temple']}
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def edit(rel,old,new):
 p=R/rel;s=p.read_bytes().decode('utf8');assert old in s,(rel,old)
 if not (P/'before'/rel).exists():copy(p,P/'before'/rel)
 p.write_bytes(s.replace(old,new).encode('utf8'))
def meta(dst,template,atlas=None):
 v=read(template);v=json.loads(json.dumps(v).replace(v['uuid'],str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))).replace('Centipede','WomaLeader'))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'Baseline only once'
 for name,r in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(name+'-before-assets.json'),inventory(r))
 for rel in OWN|{'art-source/maps/woma-temple-active.json'}:copy(R/rel,P/'before'/rel)
 for p in (R/'assets').rglob('*.meta'):copy(p,P/'before'/p.relative_to(R))
 for name in ['WomaLeader.json','WomaLeader.atlas','WomaLeader.png','part-map.json','rig.json','rig.mjs','master.png','assembled-idle.png','measurement.json','prompt-hip-continuity.txt','lower-body-generated.png','parts-atlas.png','effects-generated.png','prompt-set.txt']:
  copy(S/name,A/'source'/name)
 for p in (S/'parts').glob('*.png'):copy(p,A/'source/parts'/p.name)
 copy(S/'qa/native-validation.json',A/'source/native-validation.json')
 copy(S/'qa/joint-validation.json',A/'source/joint-validation.json')
 write(A/'brief.json',{'request':'接入到Project的沃玛寺庙','quantity':1,'placement':'祭台大厅，祭台前侧通行地面','revision':'hip-continuity','generationCallsThisRepair':1,'paidApiCalls':0})
 print('Prepared immutable baseline and corrected source')
def install():
 assert not (A/'registration.json').exists(),'Installation is one-time; use verify'
 D.mkdir(parents=True,exist_ok=True);template=R/'assets/resources/spine/centipede';meta(D,Path(str(template)+'.meta'));receipts=[]
 for source,target in [('WomaLeader.png','WomaLeader.png'),('WomaLeader.atlas','WomaLeaderPixels.atlas'),('WomaLeader.json','WomaLeaderPixels.json')]:
  dst=D/target;copy(A/'source'/source,dst);copy(dst,A/'masters'/target);meta(dst,template/(target.replace('WomaLeader','Centipede')+'.meta'),D/'WomaLeaderPixels.atlas' if dst.suffix=='.json' else None)
  receipts.append({'runtime':dst.relative_to(R).as_posix(),'master':(A/'masters'/target).relative_to(R).as_posix(),'source':str(S/source),'sha256':sha(dst)})
 cat=read(R/'assets/resources/data/monster-catalog.json');assert not any(x['id']=='womaLeader' for x in cat['monsters'])
 cat['monsters'].append({'id':'womaLeader','name':'沃玛教主','skeleton':'spine/woma-leader/WomaLeader','spawnKey':'womaLeaderSpawns'});write(R/'assets/resources/data/monster-catalog.json',cat)
 pixels=read(R/'assets/resources/data/monster-pixels.json');pixels['monsters']['womaLeader']={'height':518,'width':419,'shadowX':0,'shadowWidth':260,'previewBounds':[-260,-50,590,650]};write(R/'assets/resources/data/monster-pixels.json',pixels)
 mp=R/'assets/resources/data/maps/woma-temple.json';m=read(mp);spawn={'x':55.25,'y':-9.75};m['womaLeaderSpawns']=[spawn];m['safeZone']=False;write(mp,m)
 cp=R/'assets/resources/data/map-catalog.json';cat=read(cp);entry=next(x for x in cat['maps'] if x['id']=='womaTemple');entry.update(mode='field',description='折廊与柱厅通向祭台，沃玛教主盘踞在祭台大厅。');write(cp,cat)
 edit('assets/scripts/MonsterConfig.ts','export const MONSTERS={',"/** Existing integration baseline; boss balance is not newly invented. */\nexport const WOMA_LEADER = { unitId:610034, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,\n    skill:{id:610034,range:110,delayTime:400,reloadTime:800,bullets:[61003401]},\n    bullet:{id:61003401,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;\nexport const MONSTERS={womaLeader:WOMA_LEADER,")
 edit('assets/scripts/MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={womaLeader:'move',")
 edit('assets/scripts/Battle.ts','export interface MapConfig { magicDragonLordSpawns?', 'export interface MapConfig { womaLeaderSpawns?: Point[]; magicDragonLordSpawns?')
 edit('assets/scripts/Battle.ts','export type UnitKind = ',"export type UnitKind = 'womaLeader' | ")
 edit('assets/scripts/Battle.ts',"for(const kind of ['magicDragonLord'","for(const kind of ['womaLeader','magicDragonLord'")
 for old,new in [
  ("const generated=u.kind===","const generated=u.kind==='womaLeader'||u.kind==="),
  ("root,u.kind==='magicDragonLord'?'魔龙教主'","root,u.kind==='womaLeader'?'沃玛教主':u.kind==='magicDragonLord'?'魔龙教主'"),
  ("if(u.kind==='magicDragonLord'||","if(u.kind==='womaLeader'||u.kind==='magicDragonLord'||"),
  ("if((target.kind==='magicDragonLord'||","if((target.kind==='womaLeader'||target.kind==='magicDragonLord'||"),
  ("tv.hitAge=target.kind==='magicDragonLord'?.35:","tv.hitAge=target.kind==='womaLeader'?.4:target.kind==='magicDragonLord'?.35:"),
  ("(u.kind==='magicDragonLord'?754:","(u.kind==='womaLeader'?518:u.kind==='magicDragonLord'?754:"),
  ("(u.kind==='magicDragonLord'?350:","(u.kind==='womaLeader'?245:u.kind==='magicDragonLord'?350:"),
  ("(u.kind==='magicDragonLord'||u.kind==='hero'","(u.kind==='womaLeader'||u.kind==='magicDragonLord'||u.kind==='hero'"),
  ("(u.kind==='magicDragonLord'?2.8:1.8)","(u.kind==='womaLeader'?2.4:u.kind==='magicDragonLord'?2.8:1.8)")]:edit('assets/scripts/DemoGame.ts',old,new)
 edit('assets/scripts/DemoGame.ts',"if(u.kind==='magicDragonLord'&&name==='attack')entry.timeScale=1.18;", "if(u.kind==='magicDragonLord'&&name==='attack')entry.timeScale=1.18;\n        // Woma impact at source .6s maps to the existing 400ms damage event.\n        if(u.kind==='womaLeader'&&name==='attack'){entry.timeScale=1.5;v.skeleton.addAnimation(0,'idle',true,0);}")
 edit('assets/scripts/DemoGame.ts',"for(const from of ['idle','walk','run'])skeleton.setMix(from,'hurt',.04);","for(const from of ['idle','walk','run'])skeleton.setMix(from,'hurt',.04);\n            if(u.kind==='womaLeader')skeleton.setMix('move','hurt',.04);")
 edit('tools/monster-actions-preview.cjs','const monsters=[...specs,',"const monsters=[...specs,{id:'womaLeader',label:'沃玛教主',dir:'woma-leader',base:'WomaLeader'},")
 edit('tools/verify-resources.py','owned_assets={**owned_ui,**owned_weapons,**owned_drop}',"owned_assets={**owned_ui,**owned_weapons,**owned_drop}\nwoma_active=R/'art-source/monsters/woma-leader-active.json'\nif woma_active.exists():\n for item in read(R/read(woma_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])")
 reg={'revision':V,'sourceRevision':'woma-leader-hip-continuity-20261105','receipts':receipts,'map':'womaTemple','spawns':[spawn],'bodyTarget':[419,518],'assembledBody':[428,509],'bones':26,'bodyTextures':10,'effectTextures':2,'animationMapping':{'idle':'idle','move':'move','attack':'attack','hurt':'hurt','die':'die'},'attackPlayback':1.5,'contactSeconds':.4,'death':'1.4s animation, holds until1.7s, fades by2.4s','combat':'Existing HP150/attack8/speed1.55/400ms contact/5s respawn and drops; no new boss balance.','hipRepair':'One generated continuous pelvis and both legs; 26 new weighted bones. Upper body RGBA preserved.','nativeValidation':read(S/'qa/native-validation.json'),'newImageCalls':1,'paidApiCalls':0}
 write(A/'registration.json',reg);write(R/'art-source/monsters/woma-leader-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 p=R/'art-source/maps/woma-temple-active.json';a=read(p);a.update(mode='field',rosterRevision=V,rosterSource=f'art-source/monsters/{V}/registration.json');write(p,a)
 # Old installation checks must follow the user-authorized roster, never restore safe mode.
 edit('tools/woma-temple.py',"if __name__=='__main__':", "if __name__=='__main__':\n    active=read(ROOT/'art-source/maps/woma-temple-active.json')\n    if active.get('rosterRevision')=='woma-leader-temple-installed-20261105':\n        if sys.argv[1] in ['verify','compiled','scope']:\n            import runpy\n            runpy.run_path(str(ROOT/'tools/woma-leader.py'),run_name='__main__')\n            raise SystemExit(0)\n        if sys.argv[1] in ['install','reinstall','finish']:\n            raise SystemExit('Preserve current Woma Leader roster; use tools/woma-leader.py verify/compiled/scope.')\n    ")
 print('Installed Woma Leader at',spawn)
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def verify():
 reg=read(A/'registration.json')
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==sha(Path(q['source']))==q['sha256'],q
 old=read(P/'before/assets/resources/data/maps/woma-temple.json');now=read(R/'assets/resources/data/maps/woma-temple.json');assert now.pop('womaLeaderSpawns')==reg['spawns'];assert now.pop('safeZone') is False;old.pop('safeZone');assert now==old
 baseline=read(P/'Project-before-assets.json');mapfiles=[k for k in baseline if k.startswith('assets/resources/maps/') or k.startswith('assets/resources/data/maps/') and k!='assets/resources/data/maps/woma-temple.json']
 for k in mapfiles:assert sha(R/k)==baseline[k],k
 before=read(P/'before/assets/resources/data/map-catalog.json');after=read(R/'assets/resources/data/map-catalog.json');assert after['defaultId']==before['defaultId']
 for old in before['maps']:
  new=next(x for x in after['maps'] if x['id']==old['id'])
  if old['id']=='womaTemple':assert new['mode']=='field';new={**new,'mode':old['mode'],'description':old['description']}
  assert new==old,old['id']
 seen=set()
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in seen,p;seen.add(uid)
 write(P/'import-validation.json',{'passed':True,'exactSourceResources':3,'mapGeometryCollisionHeroUnchanged':True,'otherMapFilesPreserved':len(mapfiles),'uniqueUUIDs':len(seen),'newHipImageCalls':1});print('PASS source pixels, native skeleton, map scene/collision/hero and other maps')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 entries=[R/q['runtime'] for q in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in ['monster-catalog','monster-pixels','map-catalog','maps/woma-temple']]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in nested(read(f)),p
  else:assert sha(f)==sha(p),p
 maps=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')];names=['Battle.ts','DemoGame.ts','MonsterConfig.ts']
 for name in names:
  expected=(R/'assets/scripts'/name).read_text('utf8');assert any(src.replace('\\','/').endswith('/'+name) and content.replace('\r\n','\n')==expected for m in maps for src,content in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
 write(P/'compiled-validation.json',{'passed':True,'resources':len(entries),'fullSourceMaps':names});print('PASS seven compiled resources and three full TS sources')
def scope():
 result={}
 for name,r in [('Project',R),('Demo',R.parent/'Demo')]:
  old=read(P/(name+'-before-assets.json'));new=inventory(r);changed=[p for p in old if p in new and new[p]!=old[p]];added=sorted(new.keys()-old.keys());own=OWN if name=='Project' else set()
  result[name]={'ownChanged':[p for p in changed if p in own],'ownAdded':[p for p in added if name=='Project' and p.startswith('assets/resources/spine/woma-leader')],'concurrentChanged':[p for p in changed if p not in own],'concurrentAdded':[p for p in added if name=='Demo' or not p.startswith('assets/resources/spine/woma-leader')],'deleted':sorted(old.keys()-new.keys()),'preserved':sum(new.get(p)==h for p,h in old.items())}
 write(P/'scope-validation.json',result);print({k:{a:len(b) if isinstance(b,list) else b for a,b in v.items()} for k,v in result.items()})
def restore_metadata():
 def strip(v):return {k:strip(x) for k,x in v.items() if k!='vertices'} if isinstance(v,dict) else [strip(x) for x in v] if isinstance(v,list) else v
 restored=[]
 for old in (P/'before/assets').rglob('*.meta'):
  rel=old.relative_to(P/'before');cur=R/rel
  if cur.exists() and sha(cur)!=sha(old) and strip(read(cur))==strip(read(old)):copy(old,cur);restored.append(rel.as_posix())
 write(P/'creator-meta-restoration.json',{'restoredRedundantVerticesOnly':restored})
if __name__=='__main__':globals()[sys.argv[1]]()
