from pathlib import Path
import json,shutil,hashlib,uuid
R=Path(__file__).resolve().parent;P=Path('E:/game/Project');version='red-snake-installed-20261103'
S=P/'art-source/monsters'/version;runtime=P/'assets/resources/spine/red-snake-approved-20261103'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
def save(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf-8')
uid=lambda s:str(uuid.uuid5(uuid.NAMESPACE_URL,'project-red-snake-approved-20261103/'+s))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
S.mkdir(parents=True,exist_ok=True);runtime.mkdir(parents=True,exist_ok=True)
receipts=[]
for name in ['RedSnakePixels.json','RedSnakePixels.atlas','RedSnake.png']:
 shutil.copyfile(R/'native-spine'/name,S/name);shutil.copyfile(S/name,runtime/name)
 receipts.append({'runtime':(runtime/name).relative_to(P).as_posix(),'master':(S/name).relative_to(P).as_posix(),'sha256':sha(S/name)})
for name in ['full-generated-v1.png','full-generated.png','full-ratio-generated.png','parts-generated-v1.png','red-snake.png','assembled-idle.png','prompt-full.txt','prompt-ratio.txt','prompt-ratio-final.txt','prompt-parts.txt','rig.json','measurement.json','parts-crops.json','source.json','export-spine.cjs','check-native.cjs','prepare.cjs','preview.js','joint-validation.json']:
 shutil.copyfile(R/name,S/name)
for name in ['parts','reference']:shutil.copytree(R/name,S/name,dirs_exist_ok=True)
shutil.copyfile(R/'native-spine/sampled-meshes.json',S/'sampled-meshes.json')
val=read(R/'native-spine/validation.json');save(S/'native-validation.json',val)
meta=read(P/'assets/resources/spine/deer.meta');meta['uuid']=uid('directory');save(Path(str(runtime)+'.meta'),meta)
meta=read(P/'assets/resources/spine/deer/Deer.atlas.meta');meta['uuid']=uid('atlas');save(runtime/'RedSnakePixels.atlas.meta',meta)
meta=read(P/'assets/resources/spine/chicken/ChickenPixels.json.meta');meta['uuid']=uid('spine');meta['userData']['atlasUuid']=uid('atlas');save(runtime/'RedSnakePixels.json.meta',meta)
meta=read(P/'assets/resources/spine/deer/Deer.png.meta');old=meta['uuid'];meta=json.loads(json.dumps(meta).replace(old,uid('png')).replace('Deer','RedSnake'));save(runtime/'RedSnake.png.meta',meta)
catalog=P/'assets/resources/data/monster-catalog.json';d=read(catalog);item=next(x for x in d['monsters']if x['id']=='redSnake');item['skeleton']='spine/red-snake-approved-20261103/RedSnake';save(catalog,d)
pixels=P/'assets/resources/data/monster-pixels.json';d=read(pixels);d['monsters']['redSnake']={'height':val['body'][1],'width':val['body'][0],'shadowX':0,'shadowWidth':320,'previewBounds':val['previewBounds']};save(pixels,d)
save(S/'registration.json',{'version':version,'id':'redSnake','catalogId':'appr-36','M':'Lets-Go-Legends 1007','body':val['body'],'target':[386,193],'receipts':receipts,'animationMethod':'Four approved generated RGBA parts, 33-point continuous body mesh plus head/jaw/tongue/root = 37 control and joint-marker bones. Spine3.8 mesh deform timelines at approx30fps. M has sprites, no native bones; death authored.','combat':'Existing redSnake unit610036/projectile61003601 HP150 attack8 speed1.55 400ms contact 800ms attack unchanged. Existing mixed roster and counts retained.','sourceOutput':R.as_posix(),'newImageGenerationsDuringIntegration':0,'legacyAssets':'Original spine/red-snake assets retained byte-for-byte; active catalog selects new sibling directory.'})
save(P/'art-source/monsters/red-snake-active.json',{'version':version,'source':(S/'registration.json').relative_to(P).as_posix()})
print('Installed current-chat red snake in existing Project redSnake slot; no image generation.')
