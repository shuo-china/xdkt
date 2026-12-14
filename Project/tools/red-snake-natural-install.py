from pathlib import Path
import json,shutil,hashlib
P=Path(__file__).resolve().parents[1];V='red-snake-natural-20261104';S=P/'art-source/monsters'/V;D=P/'assets/resources/spine/red-snake-compact-20261104'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n','utf-8')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
if read(P/'art-source/monsters/red-snake-active.json').get('version')=='red-snake-legacy-restored-20261104':
 print('User-selected legacy snake retained; natural installer skipped.');raise SystemExit(0)
receipts=[]
for n in ['RedSnakeCompact.png','RedSnakeCompactPixels.atlas','RedSnakeCompactPixels.skel']:
 shutil.copy2(S/'native-spine'/n,S/n);shutil.copy2(S/n,D/n);receipts.append({'runtime':(D/n).relative_to(P).as_posix(),'master':(S/n).relative_to(P).as_posix(),'sha256':sha(S/n)})
pixels=P/'assets/resources/data/monster-pixels.json';data=read(pixels);native=read(S/'native-spine/validation.json');data['monsters']['redSnake'].update(width=native['body'][0],height=native['body'][1],previewBounds=native['previewBounds']);save(pixels,data)
previous=read(P/'art-source/monsters/red-snake-join-fix-20261104/registration.json')
save(S/'registration.json',{**previous,'version':V,'receipts':receipts,'body':native['body'],'previousVersion':'red-snake-join-fix-20261104','successfulImageGenerations':1,'generationMode':'built-in ChatGPT image_gen, no separately billed AI API','sourcePrompts':['prompt-head.txt'],'design':'Slightly flatter reptilian head, neutral closed mouth, red cheek and cream underside. Legacy compact structure with current red diamond appearance retained.','repair':'Original alpha remains exact; body RGB unchanged. Head mesh rigid on she11, .96 x .90 relative proportions, neck-cap blend, head-specific idle/run deform cleared.','animationMethod':'Original walk/attack/hurt/die payloads unchanged; idle/run sampled at60fps to clear only head deform; head follows original she11 rotation and translation.','appearanceSource':'head-generated.png edited from head-edit-target.png; previous body texture retained','sourceOutput':str(S)})
active=P/'art-source/monsters/red-snake-active.json';old=read(active);source=(S/'registration.json').relative_to(P).as_posix();sources=[s for s in old.get('sources',[old['source']])if s!=source]+[source];save(active,{'version':V,'source':source,'sources':sources})
print('Installed natural snake head and stable cranial mesh.')
