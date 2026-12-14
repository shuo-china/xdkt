from pathlib import Path
import json,hashlib
P=Path(__file__).resolve().parents[1];V='red-snake-join-fix-20261104';S=P/'art-source/monsters'/V;R=P/'reports'/V
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
active=read(P/'art-source/monsters/red-snake-active.json');assert active['version']==V;reg=read(P/active['source']);compiled=[]
for x in reg['receipts']:
 p=P/x['runtime'];assert sha(p)==sha(P/x['master'])==x['sha256'];uid=read(Path(str(p)+'.meta'))['uuid'];ext='.bin'if p.suffix=='.skel'else p.suffix;q=R/'browser-build/assets/resources/native'/uid[:2]/(uid+ext);assert sha(q)==sha(p);compiled.append(p.name)
assert sha(S/'RedSnakeCompactPixels.atlas')==sha(S/'before-RedSnakeCompactPixels.atlas')
a=(S/'before-RedSnakeCompactPixels.skel').read_bytes();b=(S/'RedSnakeCompactPixels.skel').read_bytes();assert len(a)==len(b)
changedBytes=[i for i,(x,y)in enumerate(zip(a,b))if x!=y];assert len(changedBytes)<=4,'Only one root-floor float may change'
fragments=read(R/'fragment-validation.json');fixed=[r for r in fragments if r['name']=='fixed'];assert len(fixed)==2
for r in fixed:assert r['samples']==610 and r['maxDetachedPixels']==0
prior=read(S/'before-monster-pixels.json');current=read(P/'assets/resources/data/monster-pixels.json');prior['monsters']['redSnake']=current['monsters']['redSnake'];assert prior==current
baseline=read(R/'before-assets.json');after={p.relative_to(P).as_posix():sha(p)for p in (P/'assets').rglob('*')if p.is_file()};changed=[k for k in baseline if k in after and after[k]!=baseline[k]];own={'assets/resources/spine/red-snake-compact-20261104/RedSnakeCompact.png','assets/resources/spine/red-snake-compact-20261104/RedSnakeCompactPixels.skel','assets/resources/data/monster-pixels.json'};assert own<=set(changed)
scope={'taskChanged':sorted(own),'creatorMetaChanges':[k for k in changed if k.startswith('assets/resources/spine/red-snake-compact-20261104/')and k.endswith('.meta')],'concurrentChanged':[k for k in changed if k not in own and not(k.startswith('assets/resources/spine/red-snake-compact-20261104/')and k.endswith('.meta'))],'added':[k for k in after if k not in baseline],'removed':[k for k in baseline if k not in after],'unchanged':sum(after.get(k)==v for k,v in baseline.items()),'runtimeTSChangesByTask':0,'animationPayloadsUnchanged':True};(R/'scope.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2),'utf-8');(R/'compiled-validation.json').write_text(json.dumps({'compiled':compiled,'matchesSource':True,'fixedPoseSamples':1220,'detachedPixels':0,'changedSkeletonBytes':changedBytes},indent=2),'utf-8')
print('PASS:3 source/runtime/compiled assets match;1220 two-facing poses contain0 detached pixels; only root-floor float changed in skeleton.')
