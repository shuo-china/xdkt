from pathlib import Path
from PIL import Image
import json,hashlib,shutil,math
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\molong-lishi-four-actions-20261113');S=O/'staged';B=P/'art-source/monsters/molong-lishi-four-actions-20261113';R=P/'assets/resources/spine/demon-dragon-bruiser-frames';base='DemonDragonBruiserFrames';mid='demonDragonBruiser'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
assert (O/'INSTALL_APPROVED').exists(),'Parent must explicitly approve staged assets first'
assert not (B/'receipt.json').exists(),'already installed'
choices=read(O/'choices.json');cfg=read(O/'install-config.json')
assert cfg['bodyPixelHeight']==222
W,H=Image.open(S/'idle_00.png').size;anchorX,groundY=cfg['anchorX'],cfg['groundY']
death=sorted(S.glob('die_*.png'));assert 2<=len(death)<=12
choices['die']={'indices':list(range(len(death))),'times':cfg.get('deathTimes',[round(i*.14,6) for i in range(len(death))]),'duration':cfg.get('deathDuration',round(len(death)*.14,6))}
sk={'skeleton':{'spine':'3.8.99','fps':12,'width':W*2,'height':H*2},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':{}}}],'animations':{}}
tiles={};atts=sk['skins'][0]['attachments']['frame']
for a in ['idle','move','attack','die']:
 c=choices[a];assert 2<=len(c['indices'])<=12;assert len(c['times'])==len(c['indices']);keys=[]
 for i in range(len(c['indices'])):
  n=f'{a}_{i:02d}';im=Image.open(S/(n+'.png')).convert('RGBA');assert im.size==(W,H);assert im.getbbox();tiles[n]=im;atts[n]={'type':'region','path':n,'x':W-2*anchorX,'y':2*groundY-H,'width':W*2,'height':H*2};keys.append({'time':c['times'][i],'name':n})
 keys.append({'time':c['duration'],'name':keys[0 if a in ['idle','move'] else -1]['name']});sk['animations'][a]={'slots':{'frame':{'attachment':keys}}}
COLS=5;AW=COLS*(W+4);AH=math.ceil(len(tiles)/COLS)*(H+4);assert AW<=4096 and AH<=4096;atlas=Image.new('RGBA',(AW,AH));lines=['',base+'.png',f'size: {AW},{AH}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for j,(n,im) in enumerate(tiles.items()):
 x=j%COLS*(W+4)+2;y=j//COLS*(H+4)+2;atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {W}, {H}',f'  orig: {W}, {H}','  offset: 0, 0','  index: -1']
atlas.save(S/(base+'.png'));(S/(base+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');save(S/(base+'Pixels.json'),sk)
shared=['assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts']
relfiles=[f.relative_to(P).as_posix() for f in R.iterdir()]
protected=[P/'assets/scripts/MonsterRoster.ts',*list((P/'assets/resources/data/maps').glob('*.json')),*list((P/'assets/resources/spine/steel-fang-spider-new-frames').glob('*'))]
protected=[f for f in protected if f.is_file()];protectHashes={f.relative_to(P).as_posix():sha(f) for f in protected}
for rel in shared+relfiles:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
metaHashes={f.name:sha(f) for f in R.glob('*.meta')}
for n in [base+'.png',base+'Pixels.atlas',base+'Pixels.json']:shutil.copy2(S/n,R/n)
assert metaHashes=={f.name:sha(f) for f in R.glob('*.meta')}
m={'height':444,'width':cfg.get('bodyWidth',300),'shadowX':0,'shadowWidth':cfg.get('shadowWidth',170),'previewBounds':[-anchorX*2,(groundY-H)*2,(W-anchorX)*2,groundY*2]}
p=P/shared[0];d=read(p);assert mid in d['monsters'];d['monsters'][mid]=m;save(p,d)
# Existing catalog entry identity and spawn key deliberately unchanged.
assert any(x['id']==mid for x in read(P/shared[1])['monsters'])
p=P/'assets/scripts/DemoGame.ts';s=p.read_text(encoding='utf8');marker="'steelFangSpiderNew','blackJawSpider'].includes(m.id)";assert marker in s;s=s.replace(marker,"'steelFangSpiderNew','blackJawSpider','demonDragonBruiser'].includes(m.id)",1)
old="if((u.kind==='blackBoar'||u.kind==='demonDragonBruiser')&&name==='attack'){";assert old in s;s=s.replace(old,"if(u.kind==='blackBoar'&&name==='attack'){",1)
needle="        if(u.kind==='orc'&&name==='attack')";assert needle in s
s=s.replace("const forward=(u.kind==='deer'||","const forward=(u.kind==='demonDragonBruiser'||u.kind==='deer'||",1)
speed=cfg.get('attackTimeScale',1)
s=s.replace(needle,f"        // Authored 2D bruiser clip uses its calibrated contact time; combat data unchanged.\n        if(u.kind==='demonDragonBruiser'&&name==='attack'){{entry.timeScale={speed};v.skeleton.addAnimation(0,'idle',true,0);}}\n"+needle,1);p.write_text(s,encoding='utf8')
files={};masters={}
for rel in relfiles:
 h=sha(P/rel);files[rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);masters[rel]=master.relative_to(P).as_posix()
p=P/shared[2];d=read(p);a=d['monsters'][mid];a.update(files=files,masters=masters,metrics=m,currentCalibration=cfg,currentTiming={k:c['duration'] for k,c in choices.items()},currentFrameCounts={k:len(c['indices']) for k,c in choices.items()},videoAndGeneratedDeathRevision=B.relative_to(P).as_posix())
for rel in shared[:2]:
 h=sha(P/rel);master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);d['dataReceipts']=[x for x in d.get('dataReceipts',[]) if x['runtime']!=rel]+[{'runtime':rel,'master':master.relative_to(P).as_posix(),'sha256':h}]
save(p,d)
p=P/shared[3];d=read(p)
for rel in relfiles+shared[:2]:
 e=next((e for e in d['resources'] if e['path'].replace('\\','/')==rel),None)
 if e is None:e={'path':rel};d['resources'].append(e)
 e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
d['resourceCount']=len(d['resources']);save(p,d)
assert protectHashes=={rel:sha(P/rel) for rel in protectHashes},'protected files changed'
receipt={'installed':True,'id':mid,'actions':a['currentFrameCounts'],'changed':shared+relfiles,'noHurt':True,'defaultRosterChanged':False,'calibration':cfg,'metrics':m,'hashes':files,'protectedHashes':protectHashes,'metaHashes':metaHashes};save(B/'receipt.json',receipt);save(O/'install-receipt.json',receipt);shutil.copy2(O/'install.py',B/'install.py');save(B/'choices.json',choices);print(json.dumps(receipt))
