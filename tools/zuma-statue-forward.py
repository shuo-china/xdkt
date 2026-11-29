"""Install the approved low-grip, forward-stride statue without changing map rosters."""
from pathlib import Path
import json,hashlib,shutil,uuid,sys
R=Path(__file__).resolve().parents[1];V='zuma-statue-forward-plague-20261105'
A=R/'art-source/monsters'/V;P=R/'reports'/V
S=R.parent/'outputs/zuma-statue-letsgo-20261105';D=R/'assets/resources/spine/zuma-statue-forward'
OWN=['assets/scripts/DemoGame.ts','assets/scripts/MonsterConfig.ts','assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json']
TOOL=['tools/verify-resources.py','tools/monster-actions-preview.cjs','tools/dragon-plague-rosters.py']
ACTIVE=['art-source/maps/plague-land-active.json','art-source/monsters/plague-zuma-active.json']
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def copy(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def edit(rel,old,new):
 p=R/rel;s=p.read_text('utf8');assert s.count(old)==1,(rel,old,s.count(old));p.write_text(s.replace(old,new),'utf8',newline='')
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'First snapshot only'
 for name,r in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(name+'-before-assets.json'),inventory(r))
 for rel in OWN+TOOL+ACTIVE+['assets/scripts/Battle.ts','assets/resources/data/maps/plague-land.json','assets/resources/data/map-catalog.json','assets/resources/data/economy-config.json']:copy(R/rel,P/'before'/rel)
 for p in (R/'assets').rglob('*.meta'):copy(p,P/'before'/p.relative_to(R))
 for n in ['ZumaStatue.json','ZumaStatue.atlas','ZumaStatue.png','part-map.json','rig.mjs','export.mjs','revision.json','measurement.json','generation-record.json','assembled-idle.png','说明.txt']:copy(S/n,A/'source'/n)
 for p in (S/'parts').glob('*.png'):copy(p,A/'source/parts'/p.name)
 for p in (S/'qa').glob('*validation.json'):copy(p,A/'source/qa'/p.name)
 write(A/'brief.json',{'request':'计入到project 瘟疫之地','interpretation':'Replace existing zumaStatue at its current spawn with the chat-approved forward-stride-v3; retain guardian, map, economy and combat stats.','newImageCalls':0,'paidApiCalls':0})
 print('Baseline and approved source frozen')
def meta(dst,template,atlas=None):
 v=read(template);v=json.loads(json.dumps(v).replace(v['uuid'],str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))).replace('WomaLeader','ZumaStatue'))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
def install():
 assert not (A/'registration.json').exists(),'One-time installation'
 for rel in OWN+TOOL+ACTIVE:assert sha(R/rel)==sha(P/'before'/rel),'Concurrent change: '+rel
 assert not D.exists();D.mkdir(parents=True);template=R/'assets/resources/spine/woma-leader';meta(D,Path(str(template)+'.meta'));receipts=[]
 for src,dstname in [('ZumaStatue.png','ZumaStatue.png'),('ZumaStatue.atlas','ZumaStatuePixels.atlas'),('ZumaStatue.json','ZumaStatuePixels.json')]:
  dst=D/dstname;copy(A/'source'/src,dst);copy(dst,A/'masters'/dstname);meta(dst,template/(dstname.replace('ZumaStatue','WomaLeader')+'.meta'),D/'ZumaStatuePixels.atlas' if dst.suffix=='.json' else None)
  receipts.append({'runtime':dst.relative_to(R).as_posix(),'master':(A/'masters'/dstname).relative_to(R).as_posix(),'source':(S/src).as_posix(),'sha256':sha(dst)})
 p=R/'assets/resources/data/monster-catalog.json';cat=read(p);next(m for m in cat['monsters'] if m['id']=='zumaStatue')['skeleton']='spine/zuma-statue-forward/ZumaStatue';write(p,cat)
 p=R/'assets/resources/data/monster-pixels.json';pixels=read(p);pixels['monsters']['zumaStatue'].update(width=270,height=325,previewBounds=[-175,-22,416,505]);write(p,pixels)
 edit('assets/scripts/MonsterConfig.ts',"zumaStatue:'run'","zumaStatue:'move'")
 rel='assets/scripts/DemoGame.ts'
 edit(rel,"if(u.kind==='womaLeader'||u.kind==='magicDragonLord'||u.kind==='zumaLeader'","if(u.kind==='zumaStatue'||u.kind==='womaLeader'||u.kind==='magicDragonLord'||u.kind==='zumaLeader'")
 edit(rel,"if(u.kind==='womaLeader')skeleton.setMix('move','hurt',.04);","if(u.kind==='womaLeader'||u.kind==='zumaStatue')skeleton.setMix('move','hurt',.04);\n            if(u.kind==='zumaStatue'){skeleton.setMix('idle','move',.08);skeleton.setMix('move','idle',.08);}")
 edit(rel,"const forward=(u.kind==='demonDragonBladesman'","const forward=(u.kind==='zumaStatue'||u.kind==='demonDragonBladesman'")
 edit(rel,"if((u.kind==='niumoKing'||u.kind==='zumaStatue'||u.kind==='orc'","if((u.kind==='niumoKing'||u.kind==='orc'")
 edit(rel,"if(u.kind==='bloodZombie'&&name==='attack')", "// Approved statue impact .54s maps to the unchanged 400ms combat event.\n        if(u.kind==='zumaStatue'&&name==='attack'){entry.timeScale=1.35;v.skeleton.addAnimation(0,'idle',true,0);}\n        if(u.kind==='bloodZombie'&&name==='attack')")
 edit(rel,"if((target.kind==='womaLeader'","if((target.kind==='zumaStatue'||target.kind==='womaLeader'")
 edit(rel,"tv.hitAge=target.kind==='womaLeader'?.4:","tv.hitAge=target.kind==='zumaStatue'?.45:target.kind==='womaLeader'?.4:")
 edit(rel,"u.kind==='zumaStatue'?165:","u.kind==='zumaStatue'?325:")
 edit(rel,"u.kind==='zumaStatue'?85:","u.kind==='zumaStatue'?155:")
 edit(rel,"(u.kind==='demonDragonBladesman'?2.5333334:","(u.kind==='zumaStatue'?2.2:u.kind==='demonDragonBladesman'?2.5333334:")
 edit('tools/verify-resources.py','owned_assets={**owned_ui,**owned_weapons,**owned_drop}',"owned_assets={**owned_ui,**owned_weapons,**owned_drop}\nstatue_active=R/'art-source/monsters/zuma-statue-active.json'\nif statue_active.exists():\n for item in read(R/read(statue_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])")
 with (R/'tools/monster-actions-preview.cjs').open('a',encoding='utf8') as f:f.write("\n// Current chat-approved statue, sampled from installed resources.\nconst statue=monsters.find(m=>m.id==='zumaStatue');\nif(statue){const b=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-pixels.json'),'utf8')).monsters.zumaStatue.previewBounds;const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[statue]})).replaceAll('Project · 怪物全部动作','Project · 祖玛雕像动作').replace(\":'deer';\",\":'zumaStatue';\").replace(/<nav aria-label=\"选择怪物\">[\\s\\S]*?<\\/nav>/,'<nav aria-label=\"选择怪物\"><a href=\"#zumaStatue\">祖玛雕像</a></nav>');fs.writeFileSync(path.join(root,'build/web-desktop/zuma-statue-preview.html'),single);}\n")
 p=R/'tools/dragon-plague-rosters.py';s=p.read_text('utf8');guard="\n# Follow the later approved statue appearance while retaining the recorded rosters.\nif __name__=='__main__':\n from pathlib import Path as _Path\n import json as _json,subprocess as _sub,sys as _sys\n _root=_Path(__file__).resolve().parents[1]\n _a=_root/'art-source/monsters/zuma-statue-active.json'\n if _a.exists() and _json.loads(_a.read_text('utf8')).get('revision')=='"+V+"':\n  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'\n  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/zuma-statue-forward.py'),_cmd]))\n  raise SystemExit('Current forward-stride statue installed; obsolete installer refused.')\n\n";p.write_text(guard+s,'utf8')
 m=read(R/'assets/resources/data/maps/plague-land.json')
 write(A/'registration.json',{'revision':V,'sourceRevision':'forward-stride-v3-20261105','receipts':receipts,'map':'plagueLand','spawns':m['zumaStatueSpawns'],'guardianSpawns':m['zumaGuardianSpawns'],'bodyTarget':[270,325],'bodyActual':[272,324],'bones':16,'meshes':9,'parts':8,'actions':['idle','move','attack','hurt','die'],'nativeValidation':read(S/'qa/native-validation.json'),'gaitValidation':read(S/'qa/gait-validation.json'),'attackPlayback':1.35,'contactSeconds':.4,'death':'1.35s full animation; hold until1.5s; fade by2.2s','combatAndEconomy':'Existing monster configuration, map rewards, respawn and drops unchanged.','newImageCalls':0,'paidApiCalls':0})
 write(R/'art-source/monsters/zuma-statue-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
 for rel in ACTIVE:
  a=read(R/rel);a.update(statueAppearanceRevision=V,statueAppearanceSource=f'art-source/monsters/{V}/registration.json');write(R/rel,a)
 print('Installed forward-stride statue at existing spawn',m['zumaStatueSpawns'])
def verify():
 reg=read(A/'registration.json');baseline=read(P/'Project-before-assets.json')
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==sha(q['source'])==q['sha256']
 protected=[p for p in baseline if p.startswith('assets/resources/maps/plague-') or p.startswith('assets/resources/spine/zuma-statue/') or p.startswith('assets/resources/spine/zuma-guardian/')]
 for p in protected:assert sha(R/p)==baseline[p],p
 old_plague=read(P/'before/assets/resources/data/maps/plague-land.json');new_plague=read(R/'assets/resources/data/maps/plague-land.json')
 assert {k:v for k,v in old_plague.items() if not k.endswith('Spawns')}=={k:v for k,v in new_plague.items() if not k.endswith('Spawns')},'Plague geometry changed'
 for k in ['zumaStatueSpawns','zumaGuardianSpawns']:assert old_plague[k]==new_plague[k],k
 concurrent_spawns={k:v for k,v in new_plague.items() if k.endswith('Spawns') and old_plague.get(k)!=v}
 cat=read(R/OWN[2]);old=read(P/'before'/OWN[2]);entry=next(m for m in cat['monsters'] if m['id']=='zumaStatue');assert entry['skeleton']=='spine/zuma-statue-forward/ZumaStatue';entry['skeleton']=next(m for m in old['monsters'] if m['id']=='zumaStatue')['skeleton']
 for m in old['monsters']:assert next(n for n in cat['monsters'] if n['id']==m['id'])==m,m['id']
 concurrent_monsters=[m['id'] for m in cat['monsters'] if m['id'] not in {n['id'] for n in old['monsters']}]
 pixels=read(R/OWN[3]);old=read(P/'before'/OWN[3]);pixels['monsters']['zumaStatue']=old['monsters']['zumaStatue']
 for k,v in old['monsters'].items():assert pixels['monsters'][k]==v,k
 oldmap=read(P/'before/assets/resources/data/map-catalog.json');newmap=read(R/'assets/resources/data/map-catalog.json');plague_old=next(m for m in oldmap['maps'] if m['id']=='plagueLand');plague_new=next(m for m in newmap['maps'] if m['id']=='plagueLand');assert {k:v for k,v in plague_old.items() if k!='description'}=={k:v for k,v in plague_new.items() if k!='description'}
 ids=set()
 for p in (R/'assets').rglob('*.meta'):
  uid=read(p)['uuid'];assert uid not in ids,p;ids.add(uid)
 economy=read(R/'assets/resources/data/economy-config.json');prior=read(P/'before/assets/resources/data/economy-config.json')
 # A concurrent enhancement task owns these fields; this task never writes the file.
 concurrent_fields={'enhancement','enhancementRevision','equipmentAttributeRounding'}
 assert {k:v for k,v in economy.items() if k not in concurrent_fields}=={k:v for k,v in prior.items() if k not in concurrent_fields},'Monster economy changed'
 write(P/'import-validation.json',{'passed':True,'sourceAssetsExact':3,'preservedPlagueMapAndOldResources':len(protected),'plagueGeometryAndExistingZumaSpawnsPreserved':True,'monsterEconomyPreserved':True,'concurrentMonsterAdditions':concurrent_monsters,'concurrentPlagueSpawnsPreserved':concurrent_spawns,'concurrentEconomyFields':[k for k in concurrent_fields if economy.get(k)!=prior.get(k)],'uniqueUUIDs':len(ids)});print('PASS source bytes, plague geometry/existing Zuma spawns/economy/guardian preservation and UUIDs')
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 entries=[R/q['runtime'] for q in read(A/'registration.json')['receipts']]+[R/'assets/resources/data'/(n+'.json') for n in ['monster-catalog','monster-pixels','map-catalog','maps/plague-land','economy-config']]
 for p in entries:
  uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in nested(read(f)),p
  else:assert sha(f)==sha(p),p
 maps=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')];names=['DemoGame.ts','MonsterConfig.ts','Battle.ts','EconomyStore.ts']
 for name in names:
  expected=(R/'assets/scripts'/name).read_text('utf8');assert any(n.replace('\\','/').endswith('/'+name) and c.replace('\r\n','\n')==expected for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
 write(P/'compiled-validation.json',{'passed':True,'resources':len(entries),'fullCurrentSourceMaps':names});print('PASS eight compiled resources and four complete current TS sources')
def scope():
 result={}
 for name,r in [('Project',R),('Demo',R.parent/'Demo')]:
  old=read(P/(name+'-before-assets.json'));now=inventory(r);changed=[p for p in old if p in now and old[p]!=now[p]];added=sorted(now.keys()-old.keys())
  own=lambda p:name=='Project' and (p in OWN or p.startswith('assets/resources/spine/zuma-statue-forward'))
  result[name]={'ownChanged':[p for p in changed if own(p)],'ownAdded':[p for p in added if own(p)],'concurrentChanged':[p for p in changed if not own(p)],'concurrentAdded':[p for p in added if not own(p)],'removed':sorted(old.keys()-now.keys()),'preserved':sum(now.get(p)==h for p,h in old.items())}
 write(P/'scope-validation.json',result);print({n:{k:len(v) if isinstance(v,list) else v for k,v in r.items()} for n,r in result.items()})
def restore_metadata():
 def strip(v):return {k:strip(x) for k,x in v.items() if k!='vertices'} if isinstance(v,dict) else [strip(x) for x in v] if isinstance(v,list) else v
 restored=[]
 for old in (P/'before/assets').rglob('*.meta'):
  cur=R/old.relative_to(P/'before')
  if cur.exists() and sha(cur)!=sha(old) and strip(read(cur))==strip(read(old)):copy(old,cur);restored.append(cur.relative_to(R).as_posix())
 write(P/'creator-meta-restoration.json',{'redundantVerticesOnly':restored})
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
