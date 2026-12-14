from pathlib import Path
import json,hashlib
R=Path(__file__).resolve().parents[1]
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
active=read(R/'art-source/monsters/red-snake-active.json')
if active['version']=='red-snake-legacy-restored-20261104':
 import importlib.util
 spec=importlib.util.spec_from_file_location('snake_legacy',R/'tools/red-snake-legacy-restore.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.verify()
 raise SystemExit(0)
if active['version']=='red-snake-natural-20261104':
 import runpy
 runpy.run_path(str(R/'tools/red-snake-natural-verify.py'),run_name='__main__')
 raise SystemExit(0)
if active['version']=='red-snake-join-fix-20261104':
 import runpy
 runpy.run_path(str(R/'tools/red-snake-join-verify.py'),run_name='__main__')
 raise SystemExit(0)
if active['version']=='red-snake-compact-20261104':
 import runpy
 runpy.run_path(str(R/'tools/red-snake-compact-verify.py'),run_name='__main__')
 raise SystemExit(0)
if active['version']=='red-snake-move-reference-20261103':
 import runpy
 runpy.run_path(str(R/'tools/red-snake-move-verify.py'),run_name='__main__')
 raise SystemExit(0)
reg=read(R/active['source']);report=R/'reports'/active['version'];compiled=[]
build=report/'browser-build'
for item in reg['receipts']:
 p=R/item['runtime'];assert sha(p)==sha(R/item['master'])==item['sha256'];uid=read(Path(str(p)+'.meta'))['uuid']
 if p.suffix in ['.png','.atlas']:
  q=build/'assets/resources/native'/uid[:2]/(uid+p.suffix);assert sha(q)==sha(p);compiled.append(p.name)
 else:
  q=build/'assets/resources/import'/uid[:2]/(uid+'.json');target=read(p)
  def skeletons(x):
   if isinstance(x,dict):
    if 'skeleton'in x and 'animations'in x:yield x
    for v in x.values():yield from skeletons(v)
   elif isinstance(x,list):
    for v in x:yield from skeletons(v)
  assert any(s==target for s in skeletons(read(q))),'Compiled skeleton differs';compiled.append(p.name)
before=read(report/'before-assets.json');after={p.relative_to(R).as_posix():sha(p)for p in (R/'assets').rglob('*')if p.is_file()}
changed=[k for k in before if k in after and before[k]!=after[k]];added=[k for k in after if k not in before];removed=[k for k in before if k not in after];assert not removed
own={'assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json','assets/scripts/DemoGame.ts'}
assert own.issubset(changed);assert set(changed)-own<= {'assets/scripts/PickupFeed.ts'}
snake_assets=[k for k in added if 'spine/red-snake-approved-20261103'in k];assert len(snake_assets)==7
other=[k for k in added if k not in snake_assets];assert all('spine/sheep'in k for k in other)
old=read(report/'before/assets/resources/data/monster-catalog.json');now=read(R/'assets/resources/data/monster-catalog.json');expected=read(report/'before/assets/resources/data/monster-catalog.json')
next(x for x in expected['monsters']if x['id']=='redSnake')['skeleton']='spine/red-snake-approved-20261103/RedSnake'
sheep=next(x for x in now['monsters']if x['id']=='sheep');expected['monsters'].append(sheep);assert expected==now
sheep_reg=read(R/'art-source/monsters/sheep-installed-20261103/registration.json');assert sheep==sheep_reg['item']
assert [read(R/'assets/resources/data/monster-pixels.json')['monsters']['sheep'][k]for k in ['width','height']]==sheep_reg['body']
for receipt in sheep_reg['receipts']:assert sha(R/receipt['runtime'])==sha(R/receipt['master'])==receipt['sha256']
for p in (report/'before/assets/resources/spine/red-snake').iterdir():assert sha(p)==sha(R/'assets/resources/spine/red-snake'/p.name),'Legacy snake changed'
scope={'rawChanged':changed,'rawAdded':added,'removed':removed,'unchanged':sum(after.get(k)==v for k,v in before.items()),'taskChanged':sorted(own),'taskAdded':snake_assets,'concurrentChanged':sorted(set(changed)-own),'concurrentAdded':other,'sharedCatalogAndPixels':'Concurrent sheep registration retained; only redSnake entry replaced by this task.','legacySnakePreserved':True}
(report/'scope.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2),'utf-8')
(report/'compiled-validation.json').write_text(json.dumps({'compiled':compiled,'matchesMaster':True,'fixedBuildSnapshot':str(build)},indent=2),'utf-8')
print('PASS: 3 compiled assets match approved source; redSnake slot updated; 7 added assets; legacy snake and concurrent sheep/PickupFeed retained.')
