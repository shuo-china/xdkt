from pathlib import Path
from PIL import Image
import json,hashlib,shutil,copy
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\deer-four-actions-20261113');S=O/'staged';B=P/'art-source/monsters/deer-four-actions-20261113';R=P/'assets/resources/spine/deer-frames'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
choices=read(O/'choices.json');death=sorted(S.glob('die_*.png'));assert len(death)==8,'death frames required'
choices['die']={'indices':list(range(8)),'times':[round(i*.12,6) for i in range(8)],'duration':.96}
sk={'skeleton':{'spine':'3.8.99','fps':12,'width':400,'height':320},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':{}}}],'animations':{}}
tiles={};atts=sk['skins'][0]['attachments']['frame']
for a,c in choices.items():
 assert len(c['indices'])<=12
 keys=[]
 for i in range(len(c['indices'])):
  n=f'{a}_{i:02d}';im=Image.open(S/(n+'.png')).convert('RGBA');assert im.size==(200,160);tiles[n]=im
  atts[n]={'type':'region','path':n,'x':0,'y':128,'width':400,'height':320};keys.append({'time':c['times'][i],'name':n})
 keys.append({'time':c['duration'],'name':keys[0 if a in ['idle','move'] else -1]['name']});sk['animations'][a]={'slots':{'frame':{'attachment':keys}}}
W=1024;H=((len(tiles)+4)//5)*164;atlas=Image.new('RGBA',(W,H));lines=['','DeerFrames-h4-p000.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for j,(n,im) in enumerate(tiles.items()):
 x=(j%5)*204+2;y=(j//5)*164+2;atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}','  size: 200, 160','  orig: 200, 160','  offset: 0, 0','  index: -1']
atlas.save(S/'DeerFrames-h4-p000.png');(S/'DeerFramesPixels.atlas').write_text('\n'.join(lines)+'\n');save(S/'DeerFramesPixels.json',sk)
rels=[f'assets/resources/spine/deer-frames/{n}' for n in ['DeerFrames-h4-p000.png','DeerFramesPixels.atlas','DeerFramesPixels.json']]
shared=['assets/resources/data/monster-pixels.json','art-source/monsters/frame-animation-active.json','resource-manifest.json']
assert not (B/'receipt.json').exists(),'already installed'
for rel in rels+shared:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
for rel in rels:shutil.copy2(S/Path(rel).name,P/rel)
m={'height':224,'width':218,'shadowX':0,'shadowWidth':128,'previewBounds':[-200,-32,200,288]}
p=P/shared[0];metrics=read(p);old=copy.deepcopy(metrics['monsters']['deer']);metrics['monsters']['deer']=m;save(p,metrics)
p=P/shared[1];active=read(p);a=active['monsters']['deer'];a['metrics']=m
for rel in rels:
 h=sha(P/rel);a['files'][rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);a.setdefault('masters',{})[rel]=master.relative_to(P).as_posix()
a['videoAndGeneratedDeathRevision']='art-source/monsters/deer-four-actions-20261113'
a['currentCalibration']={'legendFrame':'mon17/000380','bodyHeightLegend':48,'bodyHeightTexture':96,'excludesAntlers':True,'sameScaleAcrossDeathFrames':True,'textureToWorld':2,'canvas':[200,160],'anchor':[100,144]}
a['currentTiming']={k:c['duration'] for k,c in choices.items()};a['currentFrameCounts']={k:len(c['indices']) for k,c in choices.items()};save(p,active)
p=P/shared[2];manifest=read(p)
for e in manifest['resources']:
 rel=e.get('path','').replace('\\','/')
 if rel in rels+[shared[0]]:e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
save(p,manifest)
receipt={'installed':True,'actions':a['currentFrameCounts'],'choices':choices,'oldMetrics':old,'metrics':m,'bodyHeightLegend':48,'bodyHeightTexture':96,'excludesAntlers':True,'textureToWorld':2,'sameScaleAcrossDeath':True,'noHurt':True,'changed':rels+shared,'hashes':{rel:sha(P/rel) for rel in rels},'defaultRosterChanged':False,'sourceVideos':{x:sha(O/f'deer-{x}.mp4') for x in ['idle','move','attack']}}
save(B/'receipt.json',receipt);save(O/'install-receipt.json',receipt);shutil.copy2(O/'install.py',B/'install.py')
for f in ['choices.json','process-videos.py','stage-videos.py','stage-death.py']:shutil.copy2(O/f,B/f)
print(json.dumps(receipt))

