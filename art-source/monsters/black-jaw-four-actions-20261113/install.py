from pathlib import Path
from PIL import Image
import json,hashlib,shutil,uuid,importlib.util
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\black-jaw-four-actions-20261113');S=O/'staged';B=P/'art-source/monsters/black-jaw-four-actions-20261113';R=P/'assets/resources/spine/black-jaw-spider-frames';base='BlackJawSpiderFrames';mid='blackJawSpider'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
assert not (B/'receipt.json').exists(),'already installed'
choices=read(O/'choices.json');death=sorted(S.glob('die_*.png'));assert 2<=len(death)<=12,'need death frames';choices['die']={'indices':list(range(len(death))),'times':[round(i*.12,6) for i in range(len(death))],'duration':len(death)*.12}
sk={'skeleton':{'spine':'3.8.99','fps':12,'width':512,'height':384},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':{}}}],'animations':{}}
tiles={};atts=sk['skins'][0]['attachments']['frame']
for a,c in choices.items():
 assert len(c['indices'])<=12;keys=[]
 for i in range(len(c['indices'])):
  n=f'{a}_{i:02d}';im=Image.open(S/(n+'.png')).convert('RGBA');assert im.size==(256,192);tiles[n]=im;atts[n]={'type':'region','path':n,'x':36,'y':148,'width':512,'height':384};keys.append({'time':c['times'][i],'name':n})
 keys.append({'time':c['duration'],'name':keys[0 if a in ['idle','move'] else -1]['name']});sk['animations'][a]={'slots':{'frame':{'attachment':keys}}}
W=1040;H=((len(tiles)+3)//4)*196;atlas=Image.new('RGBA',(W,H));lines=['',base+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for j,(n,im) in enumerate(tiles.items()):
 x=j%4*260+2;y=j//4*196+2;atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}','  size: 256, 192','  orig: 256, 192','  offset: 0, 0','  index: -1']
atlas.save(S/(base+'.png'));(S/(base+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');save(S/(base+'Pixels.json'),sk)
uid=lambda k:str(uuid.uuid5(uuid.UUID('48917329-5813-54ce-ab20-053544681d8b'),'blackJawSpider/20261113/'+k))
pm=read(P/'assets/resources/spine/steel-fang-spider-new-frames/SteelFangSpiderNewFrames.png.meta');pm=json.loads(json.dumps(pm).replace(pm['uuid'],uid('png')).replace('SteelFangSpiderNewFrames',base));save(S/(base+'.png.meta'),pm)
save(S/(base+'Pixels.atlas.meta'),{'ver':'1.0.0','importer':'*','imported':True,'uuid':uid('atlas'),'files':['.atlas','.json'],'subMetas':{},'userData':{}})
save(S/(base+'Pixels.json.meta'),{'ver':'1.2.7','importer':'spine-data','imported':True,'uuid':uid('json'),'files':['.json'],'subMetas':{},'userData':{'atlasUuid':uid('atlas')}})
shared=['assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts','assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts']
for rel in shared:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
assert not R.exists(),'unexpected existing black jaw resources';R.mkdir();save(Path(str(R)+'.meta'),{'ver':'1.2.0','importer':'directory','imported':True,'uuid':uid('folder'),'files':[],'subMetas':{},'userData':{}})
for n in [base+'.png',base+'.png.meta',base+'Pixels.atlas',base+'Pixels.atlas.meta',base+'Pixels.json',base+'Pixels.json.meta']:shutil.copy2(S/n,R/n)
m={'height':220,'width':364,'shadowX':0,'shadowWidth':170,'previewBounds':[-220,-44,292,340]}
p=P/shared[0];d=read(p);assert mid not in d['monsters'];d['monsters'][mid]=m;save(p,d)
p=P/shared[1];d=read(p);assert not any(x['id']==mid for x in d['monsters']);d['monsters'].append({'id':mid,'name':'黑锷蜘蛛','skeleton':'spine/black-jaw-spider-frames/'+base,'spawnKey':'blackJawSpiderSpawns'});save(p,d)
p=P/'assets/scripts/Battle.ts';s=p.read_text(encoding='utf8');s=s.replace('export interface MapConfig {','export interface MapConfig { blackJawSpiderSpawns?: Point[];').replace("export type UnitKind = ","export type UnitKind = 'blackJawSpider' | ").replace("'redSnake','steelFangSpiderNew'","'redSnake','blackJawSpider','steelFangSpiderNew'");p.write_text(s,encoding='utf8')
p=P/'assets/scripts/MonsterConfig.ts';s=p.read_text(encoding='utf8');s=s.replace('export const MONSTERS={','/** Independent black-jaw art integration, generic combat baseline; not original Mir statistics. */\nexport const BLACK_JAW_SPIDER={...STEEL_FANG_SPIDER_NEW,unitId:619118,skill:{...STEEL_FANG_SPIDER_NEW.skill,id:619118,bullets:[61911801]},bullet:{...STEEL_FANG_SPIDER_NEW.bullet,id:61911801}} as const;\nexport const MONSTERS={blackJawSpider:BLACK_JAW_SPIDER,').replace('export const MONSTER_MOVE={',"export const MONSTER_MOVE={blackJawSpider:'move',");p.write_text(s,encoding='utf8')
p=P/'assets/scripts/DemoGame.ts';s=p.read_text(encoding='utf8');s=s.replace("'bloodZombie','sheep','steelFangSpiderNew'].includes", "'bloodZombie','sheep','steelFangSpiderNew','blackJawSpider'].includes")
s=s.replace("u.kind==='steelFangSpiderNew'||", "u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||")
s=s.replace("u.kind==='steelFangSpiderNew'?'钢牙蜘蛛'", "u.kind==='blackJawSpider'?'黑锷蜘蛛':u.kind==='steelFangSpiderNew'?'钢牙蜘蛛'")
s=s.replace("u.kind==='steelFangSpiderNew'?190:","u.kind==='blackJawSpider'?180:u.kind==='steelFangSpiderNew'?190:").replace("u.kind==='steelFangSpiderNew'?90:","u.kind==='blackJawSpider'?85:u.kind==='steelFangSpiderNew'?90:")
p.write_text(s,encoding='utf8')
relfiles=[f.relative_to(P).as_posix() for f in R.iterdir()]+[Path(str(R)+'.meta').relative_to(P).as_posix()]
files={};masters={}
for rel in relfiles:
 h=sha(P/rel);files[rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);masters[rel]=master.relative_to(P).as_posix()
a={'skeleton':'spine/black-jaw-spider-frames/'+base,'files':files,'masters':masters,'metrics':m,'currentCalibration':read(S/'calibration.json'),'currentTiming':{k:c['duration'] for k,c in choices.items()},'currentFrameCounts':{k:len(c['indices']) for k,c in choices.items()},'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()};p=P/shared[2];d=read(p);d['monsters'][mid]=a
for rel in shared[:2]:
 h=sha(P/rel);master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master)
 d['dataReceipts']=[x for x in d.get('dataReceipts',[]) if x['runtime']!=rel]+[{'runtime':rel,'master':master.relative_to(P).as_posix(),'sha256':h}]
save(p,d)
p=P/shared[3];d=read(p)
for rel in relfiles+[shared[0],shared[1]]:
 e=next((e for e in d['resources'] if e['path'].replace('\\','/')==rel),None)
 if e is None:e={'path':rel};d['resources'].append(e)
 e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
d['resourceCount']=len(d['resources']);save(p,d)
receipt={'installed':True,'id':mid,'actions':a['currentFrameCounts'],'changed':shared+relfiles,'noHurt':True,'defaultRosterChanged':False,'calibration':a['currentCalibration'],'hashes':files};save(B/'receipt.json',receipt);save(O/'install-receipt.json',receipt);shutil.copy2(O/'install.py',B/'install.py');print(json.dumps(receipt))
