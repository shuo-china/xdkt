
from pathlib import Path
import json,hashlib,shutil,uuid
P=Path('E:/game/Project');D=Path(__file__).parent;S=D/'staged'
B=P/'art-source/monsters/fire-lizard-four-actions-20261130';R=P/'assets/resources/spine/fire-lizard-frames'
MID='fireLizard'; M='scorchingCanyon'; BASE='FireLizardFrames'; REF='NiutoumoFrames'; T=R.parent/'niutoumo-frames'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def as_json(x):return (json.dumps(x,ensure_ascii=False,indent=2)+'\n').encode('utf8')
def cp(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
uid=lambda role:str(uuid.uuid5(uuid.NAMESPACE_URL,'xdk/20261130/fire-lizard/'+role))
cfg=read(S/'integration.json');m=cfg['metrics'];counts=cfg['actions'];sk=read(S/(BASE+'Pixels.json'))
assert set(sk['animations'])==set(counts) and counts=={'idle':12,'move':12,'attack':12,'die':6}
RES=P/'assets/resources/data'; px=RES/'monster-pixels.json';cat=RES/'monster-catalog.json'; maps=RES/'map-catalog.json'; world=RES/'mengzhong-world-map.json'
act=P/'art-source/monsters/frame-animation-active.json';manifest=P/'resource-manifest.json'
pdata,catalog,mdata,wdata,active,mf=[read(p) for p in (px,cat,maps,world,act,manifest)]
assert not R.exists() and MID not in pdata['monsters'] and MID not in active['monsters'] and all(x['id']!=MID for x in catalog['monsters'])
pdata['monsters'][MID]=m
path='spine/fire-lizard-frames/'+BASE
catalog['monsters'].append({'id':MID,'name':'火蜥蜴','skeleton':path,'spawnKey':'fireLizardSpawns'})
definition=next(x for x in mdata['maps'] if x['id']==M);assert definition['enabled'] is False and definition['mode']=='field'
definition.update(enabled=True,description='熔岩环绕的峡谷，栖息着火蜥蜴，深处有火龙神。')
region=next(x for x in wdata['regions'] if x.get('targetScene')==M)
assert region.get('enabled') is True
region.update(description='熔岩环绕着火山半岛，火蜥蜴在峡谷游荡，火龙神守在深处。',shortDescription='火蜥蜴出没，深处由火龙神镇守。')
update={px:as_json(pdata),cat:as_json(catalog),maps:as_json(mdata),world:as_json(wdata)}
def edit(f,a,b,optional=False):
 p=P/'assets/scripts'/f;s=update.get(p,p.read_bytes())
 nl='\r\n' if b'\r\n' in s else '\n';a=a.replace('\n',nl).encode();b=b.replace('\n',nl).encode()
 if optional and s.count(a)!=1:return False
 assert s.count(a)==1,(f,a,s.count(a))
 update[p]=s.replace(a,b,1);return True
edit('Battle.ts','export interface MapConfig { niutoumoSpawns?', 'export interface MapConfig { fireLizardSpawns?: Point[]; niutoumoSpawns?',True) or edit('Battle.ts','export interface MapConfig { niumoGuardSpawns?', 'export interface MapConfig { fireLizardSpawns?: Point[]; niumoGuardSpawns?',True)
# Battle enumerates gameplay species explicitly.
edit('Battle.ts','export type UnitKind = ',"export type UnitKind = 'fireLizard' | ")
edit('Battle.ts',"const MONSTER_KINDS:ReadonlySet<UnitKind>=new Set<UnitKind>([\n","const MONSTER_KINDS:ReadonlySet<UnitKind>=new Set<UnitKind>([\n    'fireLizard',\n")
edit('MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={fireLizard:'move',")
edit('DemoGame.ts','const generated=',"const generated=u.kind==='fireLizard'||")
edit('DemoGame.ts','const forward=(', "const forward=(u.kind==='fireLizard'||")
edit('MonsterRoster.ts','export const APPROVED_DISPLAY_MONSTERS:readonly string[]=[',"export const APPROVED_DISPLAY_MONSTERS:readonly string[]=['fireLizard',")
edit('MonsterTemplates.ts','MONSTER_TEMPLATES.niutoumo =', "MONSTER_TEMPLATES.fireLizard = womaBull('fireLizard', '火蜥蜴', 619220, 18000, [79, 103], 2250, 490);\nMONSTER_TEMPLATES.niutoumo =")
edit('MonsterTemplates.ts','    scorchingCanyon: fieldTemplates({\n','    scorchingCanyon: fieldTemplates({\n        fireLizard: [18000, 79, 103, 2250],\n')
edit('MonsterRewards.ts','export const FIRE_DRAGON_REWARDS: Record<string, MonsterReward> = {\n',"""export const FIRE_DRAGON_REWARDS: Record<string, MonsterReward> = {
    fireLizard: {
        experience: 1800, goldMin: 1300, goldMax: 1950,
        yuanbaoMin: 2, yuanbaoMax: 3, yuanbaoChanceBps: 1250,
        lootTableId: 'normal:scorchingCanyon:demonDragonBladesman',
    },
""")
spots=[(-115.25,3.25),(-106.25,-5.25),(-84.25,-40.25)]
# Prefer the additive population API, if the magicroad moth integration supplied one.
sp= (P/'assets/scripts/MapMonsterSpawns.ts').read_text('utf-8-sig')
fp= (P/'assets/scripts/FieldPopulation.ts').read_text('utf-8-sig')
marker=None
for f,v in [('fixedOrdinary',True),('populationMode','fixed'),('fixedSpawn',True),('fixedPopulation',True),('preservePopulation',True)]:
 if f in sp:marker=(f,v);break
if marker is None:
 # Preserve ordinary allocation weights; authored lizards remain in result.fireLizardSpawns.
 edit('MapMonsterSpawns.ts',' populateField(result,rows);'," populateField(result,map.id==='scorchingCanyon'?rows.filter(row=>row.monsterId!=='fireLizard'):rows);")
rows=[]
for x,y in spots:
 row={'spawnId':f'{M}|{MID}|{x}|{y}','mapId':M,'monsterId':MID,'location':{'x':x,'y':y},'count':1,'respawn':{'mode':'afterDeath','delayMs':40000,'jitterMs':0,'persist':True}}
 if marker:row[marker[0]]=marker[1]
 rows.append(row)
edit('MapMonsterSpawns.ts','  "scorchingCanyon": [\n','  "scorchingCanyon": [\n'+''.join('    '+json.dumps(r,ensure_ascii=False,separators=(',',': '))+',\n' for r in rows))
exts=('.png','Pixels.atlas','Pixels.json');mapping={read(T/(REF+ext+'.meta'))['uuid']:uid(ext) for ext in exts}
staged={R/(BASE+ext):(S/(BASE+ext)).read_bytes() for ext in exts}
for ex in exts:
 s=(T/(REF+ex+'.meta')).read_text('utf-8-sig').replace(REF,BASE)
 for a,b in mapping.items():s=s.replace(a,b)
 staged[R/(BASE+ex+'.meta')]=s.encode('utf8')
folder=Path(str(R)+'.meta');f=read(Path(str(T)+'.meta'));f['uuid']=uid('dir');staged[folder]=as_json(f)
for q in list(update)+[act,manifest]:cp(q,B/'before'/q.relative_to(P))
files={};masters={}
for q,b in staged.items():
 q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(b)
 rel=q.relative_to(P).as_posix();h=files[rel]=sha(q);master=P/'art-source/monsters/frame-runtime-masters'/h/q.name
 cp(q,master);masters[rel]=master.relative_to(P).as_posix()
for q,b in update.items():q.write_bytes(b)
active['monsters'][MID]={'skeleton':path,'files':files,'masters':masters,'metrics':m,'currentCalibration':cfg,'currentFrameCounts':counts,'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()}
for q in [px,cat]:
 rel=q.relative_to(P).as_posix();h=sha(q);v=P/'art-source/monsters/frame-runtime-masters'/h/q.name;cp(q,v)
 active['dataReceipts']=[r for r in active.get('dataReceipts',[]) if r.get('runtime')!=rel]+[{'runtime':rel,'master':v.relative_to(P).as_posix(),'sha256':h}]
act.write_bytes(as_json(active))
for q in list(update)+list(staged):
 rel=q.relative_to(P).as_posix()
 existing=next((e for e in mf['resources'] if e['path'].replace('\\','/')==rel),None)
 if existing is None:existing={'path':rel};mf['resources'].append(existing)
 h=sha(q);existing.update(sha256=h,source=q.as_posix(),sourceSha256=h)
mf['resourceCount']=len(mf['resources']);manifest.write_bytes(as_json(mf))
for p in [D/'sources.json',D/'key.py',D/'build.py',D/'install.py',D/'staged-review.png',S/'integration.json',D/'d2.png']+list((D/'death').glob('*.png'))+list((D/'death').glob('*.json'))+list((D/'death/frames').glob('*.png')):
 cp(p,B/'source'/p.relative_to(D))
cp(Path.home()/'fire-lizard-attack/master.png',B/'source/master.png')
for k,p in read(D/'sources.json').items():cp(Path(p),B/'source'/f'{k}.mp4')
r={'id':MID,'map':M,'opened':True,'frames':counts,'camps':spots,'respawnMs':40000,'otherTerrainsChanged':False,'addedAssets':files}
(B/'receipt.json').write_bytes(as_json(r));(D/'install-receipt.json').write_bytes(as_json(r))
print(json.dumps(r,ensure_ascii=False))


