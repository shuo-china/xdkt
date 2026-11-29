from pathlib import Path
import json,hashlib,shutil,copy,uuid,re
from PIL import Image
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\steel-fang-new-angle-four-actions-20261113');S=O/'staged';MID='steelFangSpiderNew';BASE='SteelFangSpiderNewFrames';DIR='steel-fang-spider-new-frames';R=P/'assets/resources/spine'/DIR;B=P/'art-source/monsters/steel-fang-new-angle-four-actions-20261113'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,o):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert not R.exists(),'already installed'
baseline=read(O/'old-steel-baseline.json')
for rel,h in baseline['files'].items():assert sha(P/rel)==h,'old steel changed before install'
choices=read(O/'choices.json');death=sorted(S.glob('die_*.png'));assert len(death)==6
choices['die']={'indices':list(range(6)),'times':[round(i*.12,6) for i in range(6)],'duration':.72}
sk={'skeleton':{'spine':'3.8.99','fps':12,'width':800,'height':448},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':{}}}],'animations':{}}
atts=sk['skins'][0]['attachments']['frame'];tiles={}
for act,c in choices.items():
 timeline=[]
 for i in range(len(c['indices'])):
  n=f'{act}_{i:02d}';im=Image.open(S/(n+'.png')).convert('RGBA');assert im.size==(400,224);tiles[n]=im;atts[n]={'type':'region','path':n,'x':60,'y':144,'width':800,'height':448};timeline.append({'time':c['times'][i],'name':n})
 timeline.append({'time':c['duration'],'name':timeline[0 if act in ['idle','move'] else -1]['name']});sk['animations'][act]={'slots':{'frame':{'attachment':timeline}}}
W=2048;H=((len(tiles)+4)//5)*228;atlas=Image.new('RGBA',(W,H));lines=['',BASE+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for j,(n,im) in enumerate(tiles.items()):
 x=j%5*404+2;y=j//5*228+2;atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}','  size: 400, 224','  orig: 400, 224','  offset: 0, 0','  index: -1']
atlas.save(S/(BASE+'.png'));(S/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');save(S/(BASE+'Pixels.json'),sk)
oldR=P/'assets/resources/spine/steel-fang-spider-frames';oldBase='SteelFangSpiderFrames';ns=uuid.UUID('48917329-5813-54ce-ab20-053544681d8b');uid=lambda role:str(uuid.uuid5(ns,MID+'/20261113/'+role));mapping={read(oldR/(oldBase+ext+'.meta'))['uuid']:uid(ext) for ext in ['.png','Pixels.atlas','Pixels.json']}
for ext in ['.png','Pixels.atlas','Pixels.json']:
 txt=(oldR/(oldBase+ext+'.meta')).read_text('utf-8-sig').replace(oldBase,BASE)
 for a,b in mapping.items():txt=txt.replace(a,b)
 (S/(BASE+ext+'.meta')).write_text(txt,encoding='utf-8')
dirmeta=read(P/'assets/resources/spine/steel-fang-spider-frames.meta');dirmeta['uuid']=uid('dir');save(S/(DIR+'.meta'),dirmeta)
shared=['assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts','assets/scripts/Battle.ts','assets/scripts/MonsterConfig.ts']
for rel in shared:
 dst=B/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,dst)
R.mkdir()
for ext in ['.png','Pixels.atlas','Pixels.json']:
 for suffix in ['', '.meta']:shutil.copy2(S/(BASE+ext+suffix),R/(BASE+ext+suffix))
shutil.copy2(S/(DIR+'.meta'),R.with_suffix('.meta'))
rels=[p.relative_to(P).as_posix() for p in R.iterdir()]+[R.with_suffix('.meta').relative_to(P).as_posix()]
metrics=read(P/shared[0]);assert MID not in metrics['monsters'];m={'width':452,'height':272,'shadowX':0,'shadowWidth':240,'previewBounds':[-340,-80,460,368]};metrics['monsters'][MID]=m;save(P/shared[0],metrics)
catalog=read(P/shared[1]);assert not any(x['id']==MID for x in catalog['monsters']);catalog['monsters'].append({'id':MID,'name':'新钢牙蜘蛛','skeleton':f'spine/{DIR}/{BASE}','spawnKey':MID+'Spawns'});save(P/shared[1],catalog)
active=read(P/shared[2]);entry={'skeleton':f'spine/{DIR}/{BASE}','files':{},'masters':{},'metrics':m,'stage':str(S),'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()}
for rel in rels:
 h=sha(P/rel);entry['files'][rel]=h;master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);entry['masters'][rel]=master.relative_to(P).as_posix()
active['monsters'][MID]=entry
# Refresh only shared data receipts, keeping every existing monster entry unchanged.
active['dataReceipts']=[]
for rel in shared[:2]:
 h=sha(P/rel);master=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/rel,master);active['dataReceipts'].append({'runtime':rel,'master':master.relative_to(P).as_posix(),'sha256':h})
save(P/shared[2],active)
p=P/'assets/scripts/MonsterConfig.ts';s=p.read_text('utf-8-sig');match=re.search(r'export const STEEL_FANG_SPIDER = .*?as const;',s,re.S);assert match;clone=match.group().replace('STEEL_FANG_SPIDER','STEEL_FANG_SPIDER_NEW').replace('610114','611114');s=s.replace(match.group(),match.group()+'\n/** Independent new artwork; retain old spider and default spawn lists. */\n'+clone);s=s.replace('steelFangSpider:STEEL_FANG_SPIDER,','steelFangSpider:STEEL_FANG_SPIDER,steelFangSpiderNew:STEEL_FANG_SPIDER_NEW,').replace("steelFangSpider:'move',","steelFangSpider:'move',steelFangSpiderNew:'move',");p.write_text(s,encoding='utf-8')
p=P/'assets/scripts/Battle.ts';s=p.read_text('utf-8-sig');s=s.replace('steelFangSpiderSpawns?: Point[];','steelFangSpiderSpawns?: Point[]; steelFangSpiderNewSpawns?: Point[];').replace("'steelFangSpider' |", "'steelFangSpider' | 'steelFangSpiderNew' |").replace("'steelFangSpider','evilCentipede'", "'steelFangSpider','steelFangSpiderNew','evilCentipede'");p.write_text(s,encoding='utf-8')
p=P/'assets/scripts/DemoGame.ts';s=p.read_text('utf-8-sig');s=s.replace("'steelFangSpider'].includes(m.id)","'steelFangSpider','steelFangSpiderNew'].includes(m.id)")
# Handle whitelist if other independent additions already follow steelFangSpider.
s=s.replace("'steelFangSpider','blackJawSpider'", "'steelFangSpider','steelFangSpiderNew','blackJawSpider'")
s=s.replace("u.kind==='steelFangSpider'", "(u.kind==='steelFangSpider'||u.kind==='steelFangSpiderNew')")
s=s.replace("(u.kind==='steelFangSpider'||u.kind==='steelFangSpiderNew')?'钢牙蜘蛛'", "u.kind==='steelFangSpiderNew'?'新钢牙蜘蛛':u.kind==='steelFangSpider'?'钢牙蜘蛛'");assert MID in s;s=s.replace("'steelFangSpiderNew','steelFangSpiderNew'","'steelFangSpiderNew'");p.write_text(s,encoding='utf-8')
manifest=read(P/'resource-manifest.json');update=set(rels+shared[:2]+shared[4:]);by={e['path'].replace('\\','/'):e for e in manifest['resources']}
for rel in update:
 e=by.get(rel)
 if e is None:e={'path':rel};manifest['resources'].append(e)
 e.update(sha256=sha(P/rel),source=(P/rel).as_posix(),sourceSha256=sha(P/rel))
save(P/'resource-manifest.json',manifest)
for rel,h in baseline['files'].items():assert sha(P/rel)==h,'old steel modified!'
assert next(x for x in catalog['monsters'] if x['id']=='steelFangSpider')==baseline['catalog'];assert metrics['monsters']['steelFangSpider']==baseline['metrics'];assert active['monsters']['steelFangSpider']==baseline['active']
report={'installed':True,'id':MID,'unitId':611114,'actions':{a:len(c['indices']) for a,c in choices.items()},'choices':choices,'metrics':m,'referenceHeight':68,'textureHeight':136,'worldHeight':272,'oldSteelUnchanged':True,'defaultRosterChanged':False,'changed':rels+shared,'hashes':{rel:sha(P/rel) for rel in rels}}
save(B/'receipt.json',report);save(S/'report.json',report);shutil.copy2(O/'install.py',B/'install.py');print(json.dumps(report))
