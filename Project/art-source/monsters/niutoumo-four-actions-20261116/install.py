from pathlib import Path
import json,hashlib,shutil,uuid
P=Path('E:/game/Project');O=Path(__file__).parent;S=O/'staged';B=P/'art-source/monsters/niutoumo-four-actions-20261116';R=P/'assets/resources/spine/niutoumo-frames';BASE='NiutoumoFrames';MID='niutoumo'
read=lambda p:json.loads(p.read_text('utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def cp(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
def edit(rel,a,b):
 p=P/rel;s=p.read_text('utf8');assert a in s,(rel,a);p.write_text(s.replace(a,b,1),'utf8')
assert not R.exists(),'already installed'
cfg=read(S/'integration.json');m=cfg['metrics'];sk=read(S/(BASE+'Pixels.json'));assert set(sk['animations'])=={'idle','move','attack','die'};counts=cfg['actions'];assert all(2<=v<=12 for v in counts.values())
shared=['assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts','assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts']
protected={p.relative_to(P).as_posix():sha(p) for p in (P/'assets').rglob('*') if p.is_file() and p.relative_to(P).as_posix() not in shared}
for rel in shared:cp(P/rel,B/'before'/rel)
for ext in ['.png','Pixels.atlas','Pixels.json']:cp(S/(BASE+ext),R/(BASE+ext))
uid=lambda role:str(uuid.uuid5(uuid.NAMESPACE_URL,'niutoumo/20261116/'+role));tpl=P/'assets/resources/spine/corpse-king-frames';old='CorpseKingFrames';mapping={read(tpl/(old+ext+'.meta'))['uuid']:uid(ext) for ext in ['.png','Pixels.atlas','Pixels.json']}
for ext in ['.png','Pixels.atlas','Pixels.json']:
 s=(tpl/(old+ext+'.meta')).read_text('utf8').replace(old,BASE)
 for a,b in mapping.items():s=s.replace(a,b)
 (R/(BASE+ext+'.meta')).write_text(s,'utf8')
d=read(Path(str(tpl)+'.meta'));d['uuid']=uid('dir');save(Path(str(R)+'.meta'),d)
p=P/shared[0];d=read(p);assert MID not in d['monsters'];d['monsters'][MID]=m;save(p,d)
p=P/shared[1];d=read(p);assert not any(x['id']==MID for x in d['monsters']);d['monsters'].append({'id':MID,'name':'角牛头魔','skeleton':'spine/niutoumo-frames/'+BASE,'spawnKey':'niutoumoSpawns'});save(p,d)
edit('assets/scripts/Battle.ts','export type UnitKind = ',"export type UnitKind = 'niutoumo' | ")
edit('assets/scripts/MonsterConfig.ts','export const MONSTERS={',"/** Render-test integration baseline only. Not allocated to any live map. */\nexport const NIUTOUMO={...DEER,unitId:619200,skill:{...DEER.skill,id:619200,bullets:[61920001]},bullet:{...DEER.bullet,id:61920001}} as const;\nexport const MONSTERS={niutoumo:NIUTOUMO,")
edit('assets/scripts/MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={niutoumo:'move',")
edit('assets/scripts/DemoGame.ts',"(this as any).monsterPreviewOptions=this.monsters.filter(m=>m.id!=='mixed');","(this as any).monsterPreviewOptions=this.monsterCatalogOptions.filter(m=>m.id==='niutoumo'||(m.id!=='mixed'&&APPROVED_DISPLAY_MONSTERS.includes(m.id)));")
edit('assets/scripts/DemoGame.ts',"const generated=u.kind===","const generated=u.kind==='niutoumo'||u.kind===")
edit('assets/scripts/DemoGame.ts',"const label=this.text('Name',root,u.kind===","const label=this.text('Name',root,u.kind==='niutoumo'?'角牛头魔':u.kind===")
edit('assets/scripts/DemoGame.ts',"const forward=(u.kind===","const forward=(u.kind==='niutoumo'||u.kind===")
relfiles=[p.relative_to(P).as_posix() for p in R.iterdir()]+[Path(str(R)+'.meta').relative_to(P).as_posix()];files={};masters={}
for rel in relfiles:
 h=sha(P/rel);files[rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;cp(P/rel,master);masters[rel]=master.relative_to(P).as_posix()
p=P/shared[2];d=read(p);d['monsters'][MID]={'skeleton':'spine/niutoumo-frames/'+BASE,'files':files,'masters':masters,'metrics':m,'currentCalibration':cfg,'currentFrameCounts':counts,'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()}
for rel in shared[:2]:
 h=sha(P/rel);master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;cp(P/rel,master);d['dataReceipts']=[x for x in d.get('dataReceipts',[]) if x['runtime']!=rel]+[{'runtime':rel,'master':master.relative_to(P).as_posix(),'sha256':h}]
save(p,d);p=P/shared[3];d=read(p)
for rel in relfiles+shared[:2]+shared[4:]:
 e=next((e for e in d['resources'] if e['path'].replace('\\','/')==rel),None)
 if e is None:e={'path':rel};d['resources'].append(e)
 e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
d['resourceCount']=len(d['resources']);save(p,d)
assert all(sha(P/rel)==h for rel,h in protected.items()),'Unrelated assets changed'
report={'installed':True,'id':MID,'actions':counts,'metrics':m,'calibration':cfg,'noHurt':True,'defaultRosterChanged':False,'mapsChanged':False,'changed':shared+relfiles,'hashes':files,'protectedFileCount':len(protected),'protectedHashes':protected};save(B/'receipt.json',report);save(O/'install-receipt.json',report);cp(Path(__file__),B/'install.py');cp(O/'build.py',B/'build.py');print(json.dumps({k:v for k,v in report.items() if k not in ['protectedHashes','calibration']}))
