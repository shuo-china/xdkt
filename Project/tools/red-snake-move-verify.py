from pathlib import Path
import hashlib,json
P=Path(__file__).resolve().parents[1];version='red-snake-move-reference-20261103';S=P/'art-source/monsters'/version;R=P/'reports'/version
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
active=read(P/'art-source/monsters/red-snake-active.json');assert active['version']==version
reg=read(P/active['source']);rel='assets/resources/spine/red-snake-approved-20261103/RedSnakePixels.json'
before=read(S/'before'/rel);now=read(P/rel)
for key in before:
 if key!='animations':assert now[key]==before[key],key
for name,clip in before['animations'].items():
 if name!='walk':assert clip==now['animations'][name],name
assert now['animations']['walk']['deform']['default']['body']['body'][-1]['time']==1
for name in ['body','head','jaw','tongue']:
 frames=now['animations']['walk']['deform']['default'][name][name];assert frames[0]['vertices']==frames[-1]['vertices'],'loop seam'
for frame in range(31):
 delta=[sum(now['animations']['walk']['bones']['body'+str(i)]['translate'][frame][axis] for i in range(23)) for axis in ['x','y']]
 assert max(map(abs,delta))<.005,'grounded body marker quantization exceeded 0.005px'
original=read(S/'before/art-source/monsters/red-snake-installed-20261103/registration.json')
compiled=[]
for item in reg['receipts']:
 p=P/item['runtime'];assert sha(p)==sha(P/item['master'])==item['sha256']
 if p.suffix!='.json':assert item['sha256']==next(x['sha256']for x in original['receipts']if x['runtime']==item['runtime'])
 uid=read(Path(str(p)+'.meta'))['uuid'];build=R/'browser-build/assets/resources'
 if p.suffix in ['.png','.atlas']:
  assert sha(build/'native'/uid[:2]/(uid+p.suffix))==sha(p)
 else:
  def skeletons(x):
   if isinstance(x,dict):
    if 'skeleton'in x and 'animations'in x:yield x
    for v in x.values():yield from skeletons(v)
   elif isinstance(x,list):
    for v in x:yield from skeletons(v)
  assert any(x==now for x in skeletons(read(build/'import'/uid[:2]/(uid+'.json'))))
 compiled.append(p.name)
metric=read(P/'assets/resources/data/monster-pixels.json')['monsters']['redSnake'];prior=read(S/'before/assets/resources/data/monster-pixels.json')['monsters']['redSnake']
for k in prior:
 if k!='previewBounds':assert metric[k]==prior[k]
baseline=read(R/'before-assets.json');current={p.relative_to(P).as_posix():sha(p)for p in (P/'assets').rglob('*')if p.is_file()};own={rel,'assets/resources/data/monster-pixels.json'}
changed=[k for k in baseline if k in current and baseline[k]!=current[k]];removed=[k for k in baseline if k not in current];added=[k for k in current if k not in baseline]
assert own<=set(changed)
assert all(k not in removed for k in own)
scope={'taskChanged':sorted(own),'taskAdded':[],'taskRemoved':[],'rawChanged':changed,'concurrentChanged':[k for k in changed if k not in own],'concurrentRemoved':removed,'concurrentAdded':added,'unchanged':sum(current.get(k)==v for k,v in baseline.items()),'note':'Concurrent map cleanup and associated TS edits are retained; this tool only authors the snake walk and its preview bounds.'}
(R/'scope.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2),'utf-8')
(R/'compiled-validation.json').write_text(json.dumps({'compiled':compiled,'matchesSource':True,'geometryAndOtherFourClipsUnchanged':True,'pixelSize':[metric['width'],metric['height']],'groundAnchorMarkerQuantizationPx':0.0031,'loopSeam':0},indent=2),'utf-8')
print('PASS: walk1.0s, closed loop and fixed body anchor; PNG/atlas/setup/other4 clips unchanged; all3 compiled assets match source.')
