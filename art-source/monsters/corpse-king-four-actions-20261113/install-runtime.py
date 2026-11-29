from pathlib import Path
import json,hashlib,shutil,uuid,sys
P=Path('E:/game/Project');O=Path(__file__).parent;S=Path(sys.argv[1]);B=P/'art-source/monsters/corpse-king-four-actions-20261113';R=P/'assets/resources/spine/corpse-king-frames';BASE='CorpseKingFrames';MID='corpseKing'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
def edit(rel,a,b):
 p=P/rel;s=p.read_text('utf8');assert a in s,(rel,a);p.write_text(s.replace(a,b,1),encoding='utf8')
assert not R.exists(),'corpse king already exists'
assert not (B/'receipt.json').exists(),'already installed'
cfg=read(S/'integration.json');m=cfg['metrics'];sk=read(S/(BASE+'Pixels.json'));assert set(sk['animations'])=={'idle','move','attack','die'}
counts={};timing={}
for a,v in sk['animations'].items():
 t=v['slots']['frame']['attachment'];counts[a]=len(set(x['name'] for x in t));assert 2<=counts[a]<=12;timing[a]=t[-1]['time'];assert t[-1]['name']==t[0 if a in ['idle','move'] else -2]['name']
shared=['assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts','assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts']
protected=[*list((P/'assets/resources/data/maps').glob('*.json')),P/'assets/scripts/MonsterRoster.ts',*list((P/'assets/resources/spine/scorpion-frames').glob('*'))]
protected={p.relative_to(P).as_posix():sha(p) for p in protected if p.is_file()}
for rel in shared:copy(P/rel,B/'before'/rel)
for ext in ['.png','Pixels.atlas','Pixels.json']:copy(S/(BASE+ext),R/(BASE+ext))
uid=lambda role:str(uuid.uuid5(uuid.NAMESPACE_URL,'corpseKing/20261113/'+role))
tpl=P/'assets/resources/spine/black-jaw-spider-frames';old='BlackJawSpiderFrames'
mapping={read(tpl/(old+ext+'.meta'))['uuid']:uid(ext) for ext in ['.png','Pixels.atlas','Pixels.json']}
for ext in ['.png','Pixels.atlas','Pixels.json']:
 s=(tpl/(old+ext+'.meta')).read_text('utf8').replace(old,BASE)
 for a,b in mapping.items():s=s.replace(a,b)
 (R/(BASE+ext+'.meta')).write_text(s,encoding='utf8')
d=read(Path(str(tpl)+'.meta'));d['uuid']=uid('dir');save(Path(str(R)+'.meta'),d)
p=P/shared[0];d=read(p);assert MID not in d['monsters'];d['monsters'][MID]=m;save(p,d)
p=P/shared[1];d=read(p);assert not any(x['id']==MID for x in d['monsters']);d['monsters'].append({'id':MID,'name':'尸王','skeleton':'spine/corpse-king-frames/'+BASE,'spawnKey':'corpseKingSpawns'});save(p,d)
edit('assets/scripts/Battle.ts','export interface MapConfig {','export interface MapConfig { corpseKingSpawns?: Point[];')
edit('assets/scripts/Battle.ts','export type UnitKind = ',"export type UnitKind = 'corpseKing' | ")
edit('assets/scripts/Battle.ts',"for(const kind of ['huangquanLeader'","for(const kind of ['corpseKing','huangquanLeader'")
edit('assets/scripts/MonsterConfig.ts','export const MONSTERS={',"/** Corpse king art integration uses the generic combat baseline, not new balance. */\nexport const CORPSE_KING={...BLOOD_ZOMBIE,unitId:619152,skill:{...BLOOD_ZOMBIE.skill,id:619152,bullets:[61915201]},bullet:{...BLOOD_ZOMBIE.bullet,id:61915201}} as const;\nexport const MONSTERS={corpseKing:CORPSE_KING,")
edit('assets/scripts/MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={corpseKing:'move',")
edit('assets/scripts/DemoGame.ts',"m.id==='mixed'||APPROVED_DISPLAY_MONSTERS", "m.id==='mixed'||(m.id==='corpseKing'&&new URLSearchParams(window.location.search).get('monster')==='corpseKing')||APPROVED_DISPLAY_MONSTERS")
edit('assets/scripts/DemoGame.ts',"'blackJawSpider','demonDragonBruiser'].includes(m.id)","'blackJawSpider','demonDragonBruiser','corpseKing'].includes(m.id)")
edit('assets/scripts/DemoGame.ts',"const generated=u.kind===", "const generated=u.kind==='corpseKing'||u.kind===")
edit('assets/scripts/DemoGame.ts',"const label=this.text('Name',root,u.kind===", "const label=this.text('Name',root,u.kind==='corpseKing'?'尸王':u.kind===")
edit('assets/scripts/DemoGame.ts',"const forward=(u.kind===", "const forward=(u.kind==='corpseKing'||u.kind===")
speed=cfg.get('attackTimeScale',1)
edit('assets/scripts/DemoGame.ts',"        if(u.kind==='bloodZombie'&&name==='attack')",f"        if(u.kind==='corpseKing'&&name==='attack'){{entry.timeScale={speed};v.skeleton.addAnimation(0,'idle',true,0);}}\n        if(u.kind==='bloodZombie'&&name==='attack')")
edit('assets/scripts/DemoGame.ts',"clamp(((u.kind==='orc'?2.4:","clamp(((u.kind==='corpseKing'?2.4:u.kind==='orc'?2.4:")
edit('assets/scripts/DemoGame.ts',"u.kind==='bloodZombie'?170:",f"u.kind==='corpseKing'?{m['height']}:u.kind==='bloodZombie'?170:")
edit('assets/scripts/DemoGame.ts',"u.kind==='bloodZombie'?85:",f"u.kind==='corpseKing'?{m['height']/2}:u.kind==='bloodZombie'?85:")
relfiles=[p.relative_to(P).as_posix() for p in R.iterdir()]+[Path(str(R)+'.meta').relative_to(P).as_posix()];files={};masters={}
for rel in relfiles:
 h=sha(P/rel);files[rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;copy(P/rel,master);masters[rel]=master.relative_to(P).as_posix()
p=P/shared[2];d=read(p);d['monsters'][MID]={'skeleton':'spine/corpse-king-frames/'+BASE,'files':files,'masters':masters,'metrics':m,'currentCalibration':cfg,'currentTiming':timing,'currentFrameCounts':counts,'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()}
for rel in shared[:2]:
 h=sha(P/rel);master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;copy(P/rel,master);d['dataReceipts']=[x for x in d.get('dataReceipts',[]) if x['runtime']!=rel]+[{'runtime':rel,'master':master.relative_to(P).as_posix(),'sha256':h}]
save(p,d)
p=P/shared[3];d=read(p)
for rel in relfiles+shared[:2]+shared[4:]:
 e=next((e for e in d['resources'] if e['path'].replace('\\','/')==rel),None)
 if e is None:e={'path':rel};d['resources'].append(e)
 e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
d['resourceCount']=len(d['resources']);save(p,d)
assert all(sha(P/rel)==h for rel,h in protected.items()),'protected changes'
report={'installed':True,'id':MID,'actions':counts,'timing':timing,'metrics':m,'calibration':cfg,'noHurt':True,'defaultRosterChanged':False,'changed':shared+relfiles,'hashes':files,'protectedHashes':protected}
save(B/'receipt.json',report);save(O/'install-receipt.json',report);copy(Path(__file__),B/'install-runtime.py');print(json.dumps(report))
