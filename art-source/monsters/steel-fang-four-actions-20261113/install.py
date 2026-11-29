from pathlib import Path
import json,hashlib,shutil,copy
from PIL import Image
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\steel-fang-four-actions-20261113');S=O/'staged';BASE='SteelFangSpiderFrames';R=P/'assets/resources/spine/steel-fang-spider-frames';B=P/'art-source/monsters/steel-fang-four-actions-20261113'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,o):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
choices=read(O/'choices.json');death=sorted(S.glob('die_*.png'));assert 2<=len(death)<=12,'death required'
choices['die']={'indices':list(range(len(death))),'times':[round(i*.12,6) for i in range(len(death))],'duration':len(death)*.12}
sk=read(R/(BASE+'Pixels.json'));sk['skins'][0]['attachments']['frame']={};sk['animations']={};sk['slots'][0]['attachment']='idle_00';atts=sk['skins'][0]['attachments']['frame'];tiles={}
for action,c in choices.items():
 timeline=[]
 for i in range(len(c['indices'])):
  n=f'{action}_{i:02d}';im=Image.open(S/(n+'.png')).convert('RGBA');assert im.size==(400,224),(n,im.size);tiles[n]=im;atts[n]={'type':'region','path':n,'x':60,'y':144,'width':800,'height':448};timeline.append({'time':c['times'][i],'name':n})
 timeline.append({'time':c['duration'],'name':timeline[0 if action in ['idle','move'] else -1]['name']});sk['animations'][action]={'slots':{'frame':{'attachment':timeline}}}
sk['skeleton'].update(width=800,height=448,fps=12)
# Regular padded grid avoids bleed and retains the identical attachment anchor.
W=2048;H=((len(tiles)+4)//5)*228;atlas=Image.new('RGBA',(W,H));lines=['',BASE+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for j,(n,im) in enumerate(tiles.items()):
 x=(j%5)*404+2;y=(j//5)*228+2;assert y+224<=H;atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}','  size: 400, 224','  orig: 400, 224','  offset: 0, 0','  index: -1']
atlas.save(S/(BASE+'.png'));(S/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');save(S/(BASE+'Pixels.json'),sk)
rels=[f'assets/resources/spine/steel-fang-spider-frames/{BASE}'+ext for ext in ['.png','Pixels.atlas','Pixels.json']];shared=['assets/resources/data/monster-pixels.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts'];assert not (B/'receipt.json').exists(),'already installed'
for rel in rels+shared:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
for rel in rels:shutil.copy2(S/Path(rel).name,P/rel)
p=P/shared[0];metrics=read(p);old=copy.deepcopy(metrics['monsters']['steelFangSpider']);m={'width':500,'height':272,'shadowX':0,'shadowWidth':260,'previewBounds':[-340,-80,460,368]};metrics['monsters']['steelFangSpider']=m;save(p,metrics)
p=P/shared[1];active=read(p);a=active['monsters']['steelFangSpider'];a['metrics']=m
for rel in rels:
 h=sha(P/rel);a['files'][rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);a.setdefault('masters',{})[rel]=master.relative_to(P).as_posix()
a['videoAndGeneratedDeathRevision']='art-source/monsters/steel-fang-four-actions-20261113';save(p,active)
p=P/'assets/scripts/DemoGame.ts';s=p.read_text('utf-8');oldtoken="'demonDragonBladesman','bloodZombie','sheep'].includes(m.id)";assert oldtoken in s;s=s.replace(oldtoken,"'demonDragonBladesman','bloodZombie','sheep','steelFangSpider'].includes(m.id)");p.write_text(s,encoding='utf-8')
p=P/'resource-manifest.json';manifest=read(p)
for e in manifest['resources']:
 rel=e.get('path','').replace('\\','/')
 if rel in rels+[shared[0]]:e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
save(p,manifest)
report={'installed':True,'actions':{a:len(c['indices']) for a,c in choices.items()},'choices':choices,'oldMetrics':old,'newMetrics':m,'textureReferenceHeight':136,'worldHeight':272,'noHurt':True,'changed':rels+shared,'hashes':{r:sha(P/r) for r in rels},'defaultRosterChanged':False}
save(B/'receipt.json',report);save(S/'report.json',report);shutil.copy2(O/'install.py',B/'install.py');print(json.dumps(report))

