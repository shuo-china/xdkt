from pathlib import Path
import json,shutil,hashlib
P=Path(__file__).resolve().parents[1];version='red-snake-join-fix-20261104';S=P/'art-source/monsters'/version;D=P/'assets/resources/spine/red-snake-compact-20261104'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n','utf-8')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
if read(P/'art-source/monsters/red-snake-active.json').get('version') in ['red-snake-natural-20261104','red-snake-legacy-restored-20261104']:
 print('Natural snake retained; legacy join installer skipped.');raise SystemExit(0)
receipts=[]
for n in ['RedSnakeCompact.png','RedSnakeCompactPixels.atlas','RedSnakeCompactPixels.skel']:
 shutil.copy2(S/'native-spine'/n,S/n);shutil.copy2(S/n,D/n);receipts.append({'runtime':(D/n).relative_to(P).as_posix(),'master':(S/n).relative_to(P).as_posix(),'sha256':sha(S/n)})
pixels=P/'assets/resources/data/monster-pixels.json'
if not(S/'before-monster-pixels.json').exists():shutil.copy2(pixels,S/'before-monster-pixels.json')
data=read(pixels);native=read(S/'native-spine/validation.json');data['monsters']['redSnake'].update(width=native['body'][0],height=native['body'][1],previewBounds=native['previewBounds']);save(pixels,data)
previous=read(P/'art-source/monsters/red-snake-compact-20261104/registration.json');save(S/'registration.json',{**previous,'version':version,'receipts':receipts,'body':native['body'],'successfulImageGenerations':0,'repair':'New RGB registered onto the exact legacy atlas alpha; opaque hidden overlap roots filled from nearest valid painted RGB. Root floor translated +2 native pixels, scale and every animation payload unchanged.','previousVersion':'red-snake-compact-20261104'})
active=P/'art-source/monsters/red-snake-active.json';old=read(active);source=(S/'registration.json').relative_to(P).as_posix();sources=[s for s in old.get('sources',[old['source']])if s!=source]+[source];save(active,{'version':version,'source':source,'sources':sources})
print('Installed snake mesh/alpha join repair; 0 new image generations.')
