from pathlib import Path
import json,hashlib,shutil,uuid,sys
R=Path(__file__).resolve().parents[1];VERSION='sheep-installed-20261103';S=R/'art-source/monsters'/VERSION;REPORT=R/'reports'/VERSION
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def uid(n):return str(uuid.uuid5(uuid.NAMESPACE_URL,'project-sheep-installed-20261103/'+n))
def install():
 folder=R/'assets/resources/spine/sheep';folder.mkdir(exist_ok=True)
 src=S/'native-spine';receipts=[]
 for n in ['SheepPixels.json','SheepPixels.atlas','Sheep.png']:
  master=S/n;shutil.copy2(src/n,master);target=folder/n;shutil.copy2(master,target)
  receipts.append({'runtime':target.relative_to(R).as_posix(),'master':master.relative_to(R).as_posix(),'sha256':sha(master)})
  template={'SheepPixels.json':'GiantWormPixels.json','SheepPixels.atlas':'GiantWormPixels.atlas','Sheep.png':'GiantWorm.png'}[n]
  meta=read(R/'assets/resources/spine/giant-worm'/(template+'.meta'));old=meta['uuid'];new=uid(n)
  meta=json.loads(json.dumps(meta).replace(old,new).replace('GiantWorm','Sheep'));meta['uuid']=new
  if n.endswith('.json'):meta['userData']['atlasUuid']=uid('SheepPixels.atlas')
  write(Path(str(target)+'.meta'),meta)
 meta=read(R/'assets/resources/spine/giant-worm.meta');meta['uuid']=uid('directory');write(Path(str(folder)+'.meta'),meta)
 p=R/'assets/resources/data/monster-catalog.json';d=read(p);item={'id':'sheep','name':'羊','skeleton':'spine/sheep/Sheep','spawnKey':'sheepSpawns'}
 existing=next((m for m in d['monsters'] if m['id']=='sheep'),None)
 if existing is None:d['monsters'].append(item)
 else:assert existing==item
 write(p,d)
 native=read(src/'validation.json');p=R/'assets/resources/data/monster-pixels.json';d=read(p)
 d['monsters']['sheep']={'height':native['body'][1],'width':native['body'][0],'shadowX':0,'shadowWidth':140,'previewBounds':native['previewBounds']};write(p,d)
 registration={'version':VERSION,'id':'sheep','catalogId':'appr-43','M':'Lets-Go-Legends 1038 frame sprites','body':native['body'],'target':[212,203],'item':item,'receipts':receipts,'animations':['idle','walk','attack','hurt','die'],'animationMethod':'Approved continuous wool torso/neck and four continuously skinned limbs sampled at 30fps into Spine 3.8 deform tracks; 17 joint-marker bones, open/closed head attachments. M has no native bones; death adapted.','combat':'Existing creature baseline with independent unit/skill 610043 and projectile 61004301; HP150/attack8/speed1.55; 400ms contact/800ms cycle. Default mixed roster unchanged.','sourceOutput':'E:/game/outputs/sheep-lgl-20261103','newImageGenerationsDuringIntegration':0}
 write(S/'registration.json',registration);write(R/'art-source/monsters/sheep-active.json',{'version':VERSION,'source':(S/'registration.json').relative_to(R).as_posix()})
 print('Installed approved sheep; catalog append is idempotent; exactly five native animations.')
def scope():
 before=read(REPORT/'before-assets.json');after={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
 changed=[p for p in before if p in after and before[p]!=after[p]];added=[p for p in after if p not in before];removed=[p for p in before if p not in after]
 allowed={'assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts','assets/scripts/DemoGame.ts','assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json'}
 concurrentChanged=set(changed)-allowed
 assert concurrentChanged<={'assets/scripts/PickupFeed.ts'},concurrentChanged
 if concurrentChanged:
  source=read(R/'art-source/ui/pickup-feed-active.json');assert source['version']=='pickup-feed-name-font-20261103'
  prior=R/'art-source/ui/pickup-feed-name-font-20261103/PickupFeed.before.ts.txt';assert sha(prior)==before['assets/scripts/PickupFeed.ts']
  original=prior.read_text('utf-8');current=(R/'assets/scripts/PickupFeed.ts').read_text('utf-8')
  assert current.replace("            row.label.fontSize=reward.kind==='equipment'?25:29;\n",'')==original,'Unexpected concurrent pickup change'
 assert allowed<=set(changed) and not removed
 taskAdded=[p for p in added if p.startswith('assets/resources/spine/sheep')];concurrentAdded=[p for p in added if p not in taskAdded]
 assert len(taskAdded)==7
 # The simultaneous red-snake integration owns its new sibling assets and the
 # redSnake portions of the two shared catalogs. Never restore the old records.
 snake=read(R/read(R/'art-source/monsters/red-snake-active.json')['source'])
 snakePaths={r['runtime'] for r in snake['receipts']};permitted=snakePaths|{p+'.meta' for p in snakePaths}|{'assets/resources/spine/red-snake-approved-20261103.meta'}
 assert set(concurrentAdded)<=permitted,concurrentAdded
 for item in snake['receipts']:assert sha(R/item['runtime'])==sha(R/item['master'])==item['sha256']
 oldCatalog=read(REPORT/'before/assets/resources/data/monster-catalog.json');catalog=read(R/'assets/resources/data/monster-catalog.json')
 for item in oldCatalog['monsters']:
  if item['id']=='redSnake':item['skeleton']='spine/red-snake-approved-20261103/RedSnake'
 assert catalog['defaultId']==oldCatalog['defaultId']
 assert [m for m in catalog['monsters'] if m['id']!='sheep']==oldCatalog['monsters']
 oldPixels=read(REPORT/'before/assets/resources/data/monster-pixels.json')['monsters'];pixels=read(R/'assets/resources/data/monster-pixels.json')['monsters']
 sn=read(R/'art-source/monsters/red-snake-installed-20261103/native-validation.json')
 oldPixels['redSnake']={'height':sn['body'][1],'width':sn['body'][0],'shadowX':0,'shadowWidth':320,'previewBounds':sn['previewBounds']}
 assert {k:v for k,v in pixels.items() if k!='sheep'}==oldPixels
 result={'taskChanged':sorted(allowed),'taskAdded':taskAdded,'concurrentChanged':sorted(concurrentChanged),'concurrentAdded':concurrentAdded,'sharedConcurrentRecords':['redSnake catalog path, metrics and facing/hurt branch'],'removed':removed,'unchanged':sum(after.get(p)==h for p,h in before.items()),'totalBefore':len(before),'totalAfter':len(after)};write(REPORT/'scope.json',result)
 demo=R.parent/'Demo';baseline=read(REPORT/'before-demo.json');current={p.relative_to(demo).as_posix():sha(p) for folder in ['assets','tools','docs','art-source'] for p in (demo/folder).rglob('*') if p.is_file()}
 demoChanged=[p for p in baseline if p in current and baseline[p]!=current[p]];demoAdded=[p for p in current if p not in baseline];demoRemoved=[p for p in baseline if p not in current]
 demoActive=read(demo/'art-source/maps/novice-camp-active.json');assert demoActive['revision']=='forest-approved-v4-20261103'
 demoOther={'assets/resources/data/maps/novice-camp.json','tools/forest-approved-support.py','tools/forest_approved.py','docs/forest-approved-v4-20261103.txt'}
 prefixes=('assets/resources/maps/forest-approved-v4/','art-source/maps/forest-approved-v4-20261103/','tools/__pycache__/forest_approved.','tools/__pycache__/novice_camp.','tools/__pycache__/novice_camp_world.')
 # Demo is outside this installer's write set. Other authors can continue work
 # there; retain a complete inventory rather than restoring their files or
 # claiming that its full tree remained byte-identical.
 write(REPORT/'demo-preservation.json',{'taskWrites':0,'baselineFiles':len(baseline),'currentFiles':len(current),'unchanged':sum(current.get(p)==h for p,h in baseline.items()),'concurrentRevision':demoActive['revision'],'concurrentChanged':demoChanged,'concurrentAdded':demoAdded,'removed':demoRemoved,'note':'This task made no Demo writes. Concurrent Demo changes are recorded and preserved, not globally hash-certified by the sheep integration.'})
 print('PASS scope:',result['unchanged'],'existing runtime files preserved, 5 sheep files changed, 7 sheep assets added; registered concurrent changes preserved; no task writes to Demo')
def verify(compiled=False):
 reg=read(S/'registration.json');result=[]
 for item in reg['receipts']:
  p=R/item['runtime'];assert sha(p)==sha(R/item['master'])==item['sha256']
  if compiled:
   key=read(Path(str(p)+'.meta'))['uuid'];root=R/'build/web-desktop/assets/resources'
   if p.suffix in ['.png','.atlas']:q=root/'native'/key[:2]/(key+p.suffix);assert sha(q)==sha(p)
   else:
    q=root/'import'/key[:2]/(key+'.json');target=read(p)
    def walk(x):
     if isinstance(x,dict):
      if 'skeleton' in x and 'animations' in x:yield x
      for v in x.values():yield from walk(v)
     elif isinstance(x,list):
      for v in x:yield from walk(v)
    assert any(x==target for x in walk(read(q))),'Compiled skeleton differs'
  result.append(p.name)
 doc=read(R/'assets/resources/spine/sheep/SheepPixels.json');assert set(doc['animations'])=={'idle','walk','attack','hurt','die'}
 assert len(doc['bones'])==17
 if compiled:write(REPORT/'compiled-validation.json',{'files':result,'matchesMaster':True,'exactlyFiveActions':True})
 print('PASS sheep assets',result,'compiled' if compiled else '')
if __name__=='__main__':
 command=sys.argv[1]
 if command=='install':install()
 elif command=='verify':verify()
 elif command=='compiled':verify(True)
 elif command=='scope':scope()
 else:raise ValueError(command)
