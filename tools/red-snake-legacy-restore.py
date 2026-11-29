from pathlib import Path
import json,hashlib
P=Path(__file__).resolve().parents[1];V='red-snake-legacy-restored-20261104';S=P/'art-source/monsters'/V;R=P/'reports'/V
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n','utf-8')
def install():
 native=read(S/'native-spine/validation.json');catalog=P/'assets/resources/data/monster-catalog.json';data=read(catalog);item=next(m for m in data['monsters']if m['id']=='redSnake');item['skeleton']='spine/red-snake/RedSnake';save(catalog,data)
 pixels=P/'assets/resources/data/monster-pixels.json';data=read(pixels);data['monsters']['redSnake'].update(width=native['body'][0],height=native['body'][1],shadowX=round((native['idleBounds'][0]+native['idleBounds'][2])/2),shadowWidth=round(native['body'][0]*.8),previewBounds=native['previewBounds']);save(pixels,data)
 game=P/'assets/scripts/DemoGame.ts';text=game.read_text('utf-8-sig');text=text.replace("const forward=(u.kind==='hero'||u.kind==='scarecrow'||u.kind==='sheep')?1:-1;","const forward=(u.kind==='hero'||u.kind==='scarecrow'||u.kind==='sheep'||u.kind==='redSnake')?1:-1;")
 text=text.replace("(target.kind==='redSnake'||target.kind==='steelFangSpider'","(target.kind==='steelFangSpider'");game.write_text(text,'utf-8')
 receipts=[]
 for n in ['RedSnake.png','RedSnakePixels.atlas','RedSnakePixels.skel']:
  p=P/'assets/resources/spine/red-snake'/n;master=S/'native-spine'/n;assert sha(p)==sha(master);receipts.append({'runtime':p.relative_to(P).as_posix(),'master':master.relative_to(P).as_posix(),'sha256':sha(p)})
 save(S/'registration.json',{'version':V,'id':'redSnake','item':item,'body':native['body'],'receipts':receipts,'successfulImageGenerations':0,'design':'User selected the exact legacy red snake on the left of the comparison. Reuse retained legacy PNG, atlas and skeleton byte-for-byte.','animationMethod':'All six original clips and 19-bone rig unchanged. Forward sign matches positive legacy root; hurt uses original0.3s.','combat':'Existing unit610036/projectile61003601, stats, spawns, loot and respawn unchanged.','previousVersion':'red-snake-natural-20261104'})
 active=P/'art-source/monsters/red-snake-active.json';old=read(active);source=(S/'registration.json').relative_to(P).as_posix();save(active,{'version':V,'source':source,'sources':[s for s in old.get('sources',[old['source']])if s!=source]+[source]});print('Installed exact legacy red snake; no art generation or skeleton edits.')
def verify():
 assert read(P/'art-source/monsters/red-snake-active.json')['version']==V
 reg=read(S/'registration.json');compiled=[]
 for x in reg['receipts']:
  p=P/x['runtime'];assert sha(p)==sha(P/x['master'])==x['sha256'];uid=read(Path(str(p)+'.meta'))['uuid'];ext='.bin'if p.suffix=='.skel'else p.suffix;q=R/'browser-build/assets/resources/native'/uid[:2]/(uid+ext);assert sha(q)==sha(p);compiled.append(p.name)
 for name,key in [('monster-catalog.json','catalog'),('monster-pixels.json','pixels')]:
  old=read(S/('before-'+name));cur=read(P/'assets/resources/data'/name)
  if key=='catalog':next(m for m in old['monsters']if m['id']=='redSnake')['skeleton']='spine/red-snake/RedSnake'
  else:old['monsters']['redSnake']=cur['monsters']['redSnake']
  assert old==cur
 baseline=read(R/'before-assets.json');after={p.relative_to(P).as_posix():sha(p)for p in (P/'assets').rglob('*')if p.is_file()};changed=[k for k in baseline if k in after and after[k]!=baseline[k]];own={'assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json','assets/scripts/DemoGame.ts'};assert own<=set(changed)
 save(R/'scope.json',{'taskChanged':sorted(own),'concurrentOrCreatorChanged':[k for k in changed if k not in own],'added':[k for k in after if k not in baseline],'removed':[k for k in baseline if k not in after],'unchanged':sum(after.get(k)==v for k,v in baseline.items()),'legacyAssetsUnchanged':True})
 save(R/'compiled-validation.json',{'compiled':compiled,'sourceRuntimeCompiledMatch':True,'legacySkeletonAndTextureExact':True});print('PASS exact legacy PNG/atlas/skeleton, compiled bytes, catalog and scope.')
if __name__=='__main__':
 import sys
 (verify if len(sys.argv)>1 and sys.argv[1]=='verify'else install)()
