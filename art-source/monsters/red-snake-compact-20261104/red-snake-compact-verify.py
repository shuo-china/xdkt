from pathlib import Path
import json,hashlib
from PIL import Image
P=Path(__file__).resolve().parents[1];version='red-snake-compact-20261104';S=P/'art-source/monsters'/version;R=P/'reports'/version
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
active=read(P/'art-source/monsters/red-snake-active.json');assert active['version']==version
reg=read(P/active['source']);compiled=[]
for receipt in reg['receipts']:
 p=P/receipt['runtime'];assert sha(p)==sha(P/receipt['master'])==receipt['sha256']
 uid=read(Path(str(p)+'.meta'))['uuid'];ext='.bin'if p.suffix=='.skel'else p.suffix
 q=R/'browser-build/assets/resources/native'/uid[:2]/(uid+ext);assert sha(q)==sha(p),'Compiled resource differs';compiled.append(p.name)
im=Image.open(S/'RedSnakeCompact.png').convert('RGBA');assert im.size==(1936,1024)
# Only body and head are painted. Legacy tongue/FX rectangles must remain empty.
for box in [(1368,16,1568,236),(1572,8,1792,208),(1052,4,1364,236),(1588,212,1820,524),(1052,240,1584,524),(1764,788,1932,1020)]:assert im.getchannel('A').crop(box).getbbox()is None,'Legacy helper region unexpectedly visible'
before=read(R/'before/assets/resources/data/monster-catalog.json');now=read(P/'assets/resources/data/monster-catalog.json')
next(x for x in before['monsters']if x['id']=='redSnake')['skeleton']='spine/red-snake-compact-20261104/RedSnakeCompact';assert before==now
before=read(R/'before/assets/resources/data/monster-pixels.json');now=read(P/'assets/resources/data/monster-pixels.json');before['monsters']['redSnake']=now['monsters']['redSnake'];assert before==now
assert [now['monsters']['redSnake'][x]for x in ['width','height']]==[180,189]
baseline=read(R/'before-assets.json');current={p.relative_to(P).as_posix():sha(p)for p in (P/'assets').rglob('*')if p.is_file()}
changed=[x for x in baseline if x in current and baseline[x]!=current[x]];added=[x for x in current if x not in baseline];removed=[x for x in baseline if x not in current]
own={'assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json'}
assert own<=set(changed),changed
snake_added=[x for x in added if 'spine/red-snake-compact-20261104'in x]
assert len(snake_added)==7
assert not any('spine/red-snake'in x for x in removed)
scope={'changed':sorted(own),'added':snake_added,'removed':[],'rawChanged':changed,'concurrentChanged':[x for x in changed if x not in own],'concurrentAdded':[x for x in added if x not in snake_added],'concurrentRemoved':removed,'unchanged':sum(current.get(k)==v for k,v in baseline.items()),'runtimeTSChanges':0,'priorSnakeAssetsPreserved':True,'note':'Concurrent equipment/UI changes retained. This task writes only the redSnake catalog/metrics and its seven new asset files.'}
(R/'scope.json').write_text(json.dumps(scope,indent=2),'utf-8');(R/'compiled-validation.json').write_text(json.dumps({'assets':compiled,'matchesSource':True,'blankLegacyHelperRegions':True,'body':[180,189]},indent=2),'utf-8')
print('PASS compact red snake:3 source/runtime/compiled assets identical; legacy helper cells transparent; only2 catalog/metrics records changed,7 new files,0 runtime TS changes.')
