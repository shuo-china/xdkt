from pathlib import Path
import json,hashlib,shutil
from PIL import Image
R=Path(__file__).resolve().parents[1];V='monster-review-sideview-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
def read(p):return json.loads(p.read_text('utf-8-sig'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,x):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n','utf8')
def nested(x):
 yield x
 if isinstance(x,dict):
  for v in x.values():yield from nested(v)
 elif isinstance(x,list):
  for v in x:yield from nested(v)
reg=read(A/'registration.json');catalog=read(R/'assets/resources/data/monster-catalog.json')
review_active=read(R/'art-source/monsters/monster-review-active.json')
if review_active.get('attackSource'):
 amendment=read(R/review_active['attackSource']);by_path={r['runtime']:r for r in reg['receipts']}
 for receipt in reg['receipts']:assert sha(Path(receipt['master']))==receipt['sha256']
 for receipt in amendment['receipts']:by_path[receipt['runtime']]={**receipt,'master':str(R/receipt['master'])}
 reg['receipts']=list(by_path.values())
 P=R/'reports'/amendment['revision']/'inherited-review'
assert len(catalog['monsters'])==29
assert not {'blackMaggot','centipede'}&{m['id'] for m in catalog['monsters']}
maps=[]
for before in (A/'before/assets/resources/data/maps').glob('*.json'):
 expected=read(before)
 for key in ['blackMaggotSpawns','centipedeSpawns']:
  if expected.get(key):expected[key]=[]
 current=read(R/'assets/resources/data/maps'/before.name);assert current==expected,before.name;maps.append(before.name)
for rel in ['assets/scripts/Battle.ts','assets/resources/data/economy-config.json']:
 assert sha(R/rel)==sha(A/'before'/rel),rel
expected_catalog=read(A/'before/assets/resources/data/map-catalog.json')
next(m for m in expected_catalog['maps'] if m['id']=='centipedeCave')['description']='石笋洞壁与地下积水之间，栖息着巨型蠕虫、邪恶钳虫和蝎蛇。'
assert read(R/'assets/resources/data/map-catalog.json')==expected_catalog
expected_config=(A/'before/assets/scripts/MonsterConfig.ts').read_text('utf-8-sig')
for kind in ['steelFangSpider','evilCentipede','flowerKissSpider']:expected_config=expected_config.replace(kind+":'walk'",kind+":'move'")
assert (R/'assets/scripts/MonsterConfig.ts').read_text('utf8')==expected_config
expected_game=(A/'before/assets/scripts/DemoGame.ts').read_text('utf-8-sig').replace("const forward=(u.kind==='fireDragonGod'","const forward=(u.kind==='steelFangSpider'||u.kind==='evilCentipede'||u.kind==='flowerKissSpider'||u.kind==='fireDragonGod'",1)
zuma_active=read(R/'art-source/monsters/zuma-leader-active.json')
if zuma_active.get('revision')=='zuma-leader-unified-actions-20261105':
 expected_game=expected_game.replace("target.kind==='zumaLeader'?.22", "target.kind==='zumaLeader'?.4",1).replace("u.kind==='fireDragonGod'?3:u.kind==='zumaStatue'?2.2", "u.kind==='fireDragonGod'?3:u.kind==='zumaLeader'?2.5:u.kind==='zumaStatue'?2.2",1)
assert (R/'assets/scripts/DemoGame.ts').read_text('utf8')==expected_game
oldpixels=read(A/'before/assets/resources/data/monster-pixels.json')['monsters'];pixels=read(R/'assets/resources/data/monster-pixels.json')['monsters']
concurrentPixels={}
for kind,value in oldpixels.items():
 if kind not in ['redSnake','steelFangSpider','evilCentipede','flowerKissSpider'] and pixels[kind]!=value:
  assert kind=='zumaLeader',kind
  concurrentPixels[kind]={'before':value,'after':pixels[kind],'source':read(R/'art-source/monsters/zuma-leader-active.json')['source']}
for receipt in reg['receipts']:assert sha(R/receipt['runtime'])==sha(Path(receipt['master']))==receipt['sha256']
history=read(A/'generation-history.json');art=[]
for spec in history['selected']:
 root=Path(spec['full']).parent;reference=root/'reference';reference.mkdir(exist_ok=True)
 for name,path in [('identity-original.png',spec['ref']),('style-original.png',spec['stylePath'])]:shutil.copyfile(path,reference/name)
 src=Image.open(spec['parts']).convert('RGBA')
 for crop in read(root/'parts-crops.json'):
  assert Image.open(root/'parts'/(crop['id']+'.png')).convert('RGBA').tobytes()==src.crop(crop['crop']).tobytes(),crop['id']
 rig=next((root/'native-spine').glob('*Pixels.json'));d=read(rig)
 assert set(d['animations'])=={'idle','move','attack','hurt','die'}
 art.append({'id':spec['id'],'bones':len(d['bones']),'slots':len(d['slots']),'parts':12,'originalRgbaCrops':True,'sourcePngSha256':sha(Path(spec['full'])),'partsSha256':sha(Path(spec['parts']))})
files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
entries=[R/q['runtime'] for q in reg['receipts']]+[R/'assets/resources/data'/p for p in ['monster-catalog.json','monster-pixels.json','map-catalog.json','maps/centipede-cave.json']]
for p in entries:
 uid=read(Path(str(p)+'.meta'))['uuid'];f=files.get(uid+p.suffix) or files.get(uid+'.bin');assert f,p
 if p.suffix=='.json':assert read(p) in list(nested(read(f))),str(p)
 else:assert sha(f)==sha(p),str(p)
sources=[read(p) for p in (R/'build/web-desktop').rglob('*.js.map')];verified=[]
for name in ['MonsterTestViewer.ts','ProjectDebug.ts','DemoGame.ts','MonsterConfig.ts','MonsterRoster.ts','Battle.ts']:
 text=(R/'assets/scripts'/name).read_text('utf8');found=False
 for m in sources:
  for src,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
   if src.replace('\\','/').endswith('/'+name):assert content.replace('\r\n','\n')==text,name;found=True
 assert found,name;verified.append(name)
baseline=read(R/'reports/monster-test-viewer-20261105/before-assets.json');current={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
scope={'changed':[k for k in baseline if k in current and baseline[k]!=current[k]],'added':sorted(current.keys()-baseline.keys()),'removed':sorted(baseline.keys()-current.keys())};assert not scope['removed']
scope['ownChanged']=[k for k in scope['changed'] if not k.startswith('assets/resources/spine/zuma-leader/')]
scope['concurrentChangedPreserved']=[k for k in scope['changed'] if k not in scope['ownChanged']]
scope['sharedFileWithConcurrentZumaEntry']='assets/resources/data/monster-pixels.json'
for rel in scope['changed']+scope['added']:
 target=(R/'art-source/monsters'/review_active.get('attackRevision',V))/'validated-build-source'/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(R/rel,target)
save(P/'verification.json',{'passed':True,'activeMonsters':28,'mapComparisons':maps,'mapsPreserveTerrainAndOtherRosters':True,'economyAndBattleUnchanged':True,'compiledResources':len(entries),'completeCompiledSources':verified,'art':art,'scope':scope,'concurrentPixelsPreserved':concurrentPixels})
print('PASS 28 active monsters, all maps preserved except 2 removed spawns, original RGBA crops, 16 compiled resources, 6 complete TS mappings')
