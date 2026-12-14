from pathlib import Path
import json,hashlib,shutil,uuid
R=Path(__file__).resolve().parent;P=Path('E:/game/Project');version='red-snake-compact-20261104';S=P/'art-source/monsters'/version;D=P/'assets/resources/spine/red-snake-compact-20261104'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
def save(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf-8')
uid=lambda s:str(uuid.uuid5(uuid.NAMESPACE_URL,'project-red-snake-compact-20261104/'+s))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
S.mkdir(parents=True,exist_ok=True);D.mkdir(parents=True,exist_ok=True);receipts=[]
for n in ['RedSnakeCompactPixels.skel','RedSnakeCompactPixels.atlas','RedSnakeCompact.png']:
 shutil.copy2(R/'native-spine'/n,S/n);shutil.copy2(S/n,D/n);receipts.append({'runtime':(D/n).relative_to(P).as_posix(),'master':(S/n).relative_to(P).as_posix(),'sha256':sha(S/n)})
for n in ['full-generated.png','atlas-generated.png','prompt-full.txt','prompt-atlas.txt','atlas-registration.json','native-registration.json','prepare.cjs','finish-native.cjs','inspect-native.cjs','check-native.cjs','install-project.py']:
 shutil.copy2(R/n,S/n)
shutil.copytree(R/'reference',S/'reference',dirs_exist_ok=True)
shutil.copy2(R/'native-spine/validation.json',S/'native-validation.json')
meta=read(P/'assets/resources/spine/red-snake.meta');meta['uuid']=uid('directory');save(Path(str(D)+'.meta'),meta)
meta=read(P/'assets/resources/spine/red-snake/RedSnakePixels.atlas.meta');meta['uuid']=uid('atlas');save(D/'RedSnakeCompactPixels.atlas.meta',meta)
meta=read(P/'assets/resources/spine/red-snake/RedSnakePixels.skel.meta');meta['uuid']=uid('skeleton');meta['userData']['atlasUuid']=uid('atlas');save(D/'RedSnakeCompactPixels.skel.meta',meta)
meta=read(P/'assets/resources/spine/red-snake/RedSnake.png.meta');old=meta['uuid'];meta=json.loads(json.dumps(meta).replace(old,uid('png')).replace('RedSnake','RedSnakeCompact'));save(D/'RedSnakeCompact.png.meta',meta)
catalog=P/'assets/resources/data/monster-catalog.json';data=read(catalog);item=next(x for x in data['monsters']if x['id']=='redSnake');item['skeleton']='spine/red-snake-compact-20261104/RedSnakeCompact';save(catalog,data)
pixels=P/'assets/resources/data/monster-pixels.json';data=read(pixels);native=read(S/'native-validation.json');data['monsters']['redSnake']={'height':native['body'][1],'width':native['body'][0],'shadowX':0,'shadowWidth':145,'previewBounds':native['previewBounds']};save(pixels,data)
save(S/'registration.json',{'version':version,'id':'redSnake','body':native['body'],'item':item,'receipts':receipts,'design':'User chose left legacy compact structure and right newly generated red-snake appearance. Generated compact master and registered two-part atlas repaint.','structureSource':'Project retained legacy spine/red-snake/RedSnakePixels.skel; original 19-bone weighted body and head meshes.','appearanceSource':'This chat outputs/red-snake-20261103 coral red/orange, dark-red diamonds, cream belly, amber eye and fangs.','animationMethod':'Original native idle/walk/attack/die/run byte payloads retained; original hurt sampled and retimed to0.55s. Root uniformly normalized and mirrored to retain current facing convention and shared density.','combat':'Existing redSnake unit610036/projectile61003601, HP150/attack8/speed1.55/400ms hit/800ms attack baseline, 2.2s drops/5s respawn unchanged.','sourceOutput':str(R),'successfulImageGenerations':2,'sourcePrompts':['prompt-full.txt','prompt-atlas.txt']})
active_path=P/'art-source/monsters/red-snake-active.json'
previous=read(active_path) if active_path.exists() else {}
current_source=(S/'registration.json').relative_to(P).as_posix()
history=[x for x in previous.get('sources',[previous.get('source')]) if x and x!=current_source]
save(active_path,{'version':version,'source':current_source,'sources':list(dict.fromkeys(history+[current_source]))})
print('Installed compact legacy structure with new diamond/cream-belly skin into existing redSnake slot.')
