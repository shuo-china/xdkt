from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parents[1]
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
active=read(R/'art-source/monsters/evil-centipede-active.json');reg=read(R/active['source']);report=R/'reports'/active['version']
compiled=[]
for item in reg['receipts']:
 p=R/item['runtime'];assert sha(p)==sha(R/item['master'])==item['sha256'];uid=read(Path(str(p)+'.meta'))['uuid']
 if p.suffix in ['.png','.atlas']:
  q=R/'build/web-desktop/assets/resources/native'/uid[:2]/(uid+p.suffix);assert sha(q)==sha(p);compiled.append(p.name)
 else:
  q=R/'build/web-desktop/assets/resources/import'/uid[:2]/(uid+'.json');target=read(p)
  def skeletons(x):
   if isinstance(x,dict):
    if 'skeleton' in x and 'animations' in x:yield x
    for v in x.values():yield from skeletons(v)
   elif isinstance(x,list):
    for v in x:yield from skeletons(v)
  assert any(s==target for s in skeletons(read(q))),'Compiled skeleton differs';compiled.append(p.name)
before=read(report/'before-assets.json');after={f.relative_to(R).as_posix():sha(f) for f in (R/'assets').rglob('*') if f.is_file()}
scope={'changed':[k for k in before if k in after and before[k]!=after[k]],'removed':[k for k in before if k not in after],'added':[k for k in after if k not in before],'unchanged':sum(after.get(k)==v for k,v in before.items())}
assert not scope['removed'];assert set(scope['changed'])=={'assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json','assets/scripts/Battle.ts','assets/scripts/DemoGame.ts','assets/scripts/MonsterConfig.ts'}
assert len(scope['added'])==7 and all('spine/evil-centipede' in p for p in scope['added'])
(report/'scope.json').write_text(json.dumps(scope,indent=2),encoding='utf-8')
(report/'compiled-validation.json').write_text(json.dumps({'compiled':compiled,'matchesMaster':True},indent=2),encoding='utf-8')
print('PASS: 3 compiled assets match masters; 5 existing runtime files changed; 7 new assets; other existing files unchanged.')
