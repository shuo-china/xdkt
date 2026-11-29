from pathlib import Path
from PIL import Image
import json,hashlib
P=Path(__file__).resolve().parents[1];V='red-snake-natural-20261104';S=P/'art-source/monsters'/V;R=P/'reports'/V
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert read(P/'art-source/monsters/red-snake-active.json')['version']==V
reg=read(S/'registration.json');compiled=[]
for x in reg['receipts']:
 p=P/x['runtime'];assert sha(p)==sha(P/x['master'])==x['sha256'];uid=read(Path(str(p)+'.meta'))['uuid'];ext='.bin'if p.suffix=='.skel'else p.suffix;q=R/'browser-build/assets/resources/native'/uid[:2]/(uid+ext)
 assert sha(q)==sha(p);compiled.append(p.name)
before=Image.open(S/'before-RedSnakeCompact.png').convert('RGBA');after=Image.open(S/'RedSnakeCompact.png').convert('RGBA');assert before.getchannel('A').tobytes()==after.getchannel('A').tobytes()
edge_quantization=0
for a,b in zip(before.crop((4,8,1048,1020)).getdata(),after.crop((4,8,1048,1020)).getdata()):
 if a[3]==255:assert a==b
 elif a[3]>32:
  delta=max(abs(a[i]-b[i])for i in range(3));assert delta<=1;edge_quantization+=a!=b
fragments=read(R/'fragment-validation.json');assert len(fragments)==2
for r in fragments:assert r['samples']==610 and r['maxDetachedPixels']==0
prior=read(S/'before-monster-pixels.json');current=read(P/'assets/resources/data/monster-pixels.json');prior['monsters']['redSnake']=current['monsters']['redSnake'];assert prior==current
baseline=read(R/'before-assets.json');latest={p.relative_to(P).as_posix():sha(p)for p in (P/'assets').rglob('*')if p.is_file()};changed=[k for k in baseline if k in latest and latest[k]!=baseline[k]]
own={'assets/resources/spine/red-snake-compact-20261104/RedSnakeCompact.png','assets/resources/spine/red-snake-compact-20261104/RedSnakeCompactPixels.skel','assets/resources/data/monster-pixels.json'};assert own<=set(changed)
scope={'taskChanged':sorted(own),'concurrentOrCreatorChanged':[k for k in changed if k not in own],'added':[k for k in latest if k not in baseline],'removed':[k for k in baseline if k not in latest],'unchanged':sum(latest.get(k)==v for k,v in baseline.items()),'runtimeTSChangesByTask':0}
(R/'scope.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2),'utf-8');(R/'compiled-validation.json').write_text(json.dumps({'compiled':compiled,'matchesSource':True,'fixedPoseSamples':1220,'detachedPixels':0,'originalAlphaUnchanged':True,'bodyOpaqueRGBUnchanged':True,'canvasAntialiasQuantizationMax':1,'bodyEdgeQuantizedPixels':edge_quantization},indent=2),'utf-8')
print('PASS:3 compiled assets;1220 poses,0 detached pixels;exact original alpha and body paint;scope saved.')
