
from pathlib import Path
import json,hashlib,shutil,uuid
P=Path('E:/game/Project');D=Path(__file__).parent; S=D/'staged'; B=P/'art-source/monsters/dragon-moth-four-actions-20261130'; R=P/'assets/resources/spine/dragon-moth-frames'
MID='dragonMoth';BASE='DragonMothFrames'; REF='NiutoumoFrames'; T=R.parent/'niutoumo-frames'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def cp(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
uid=lambda role:str(uuid.uuid5(uuid.NAMESPACE_URL,'xdk/20261130/dragon-moth/'+role))
cfg=read(S/'integration.json');m=cfg['metrics']; counts=cfg['actions']
assert counts=={'idle':12,'move':12,'attack':12,'die':6}
sk=read(S/(BASE+'Pixels.json'));assert set(sk['animations'])==set(counts)
rels=['assets/resources/data/monster-pixels.json','assets/resources/data/monster-catalog.json','art-source/monsters/frame-animation-active.json','resource-manifest.json','assets/scripts/DemoGame.ts','assets/scripts/MonsterRoster.ts','assets/scripts/Battle.ts','assets/scripts/MonsterTemplates.ts','assets/scripts/MapMonsterSpawns.ts']
px,cat,active,manifest=(read(P/x) for x in rels[:4])
assert not R.exists() and MID not in px['monsters'] and MID not in active['monsters'] and all(x['id']!=MID for x in cat['monsters'])
ts={}
for i,old,new in [(4,"const forward=(u.kind==='giantScytheSpider'", "const forward=(u.kind==='dragonMoth'||u.kind==='giantScytheSpider'"),(5,"'niutoumo','niumoGuard'];", "'niutoumo','niumoGuard','dragonMoth'];")]:
 p=P/rels[i];src=p.read_bytes();a,b=old.encode(),new.encode();assert src.count(a)==1,(p,old)
 ts[p]=src.replace(a,b,1)
p=P/rels[6];src=p.read_text('utf8')
for old,new in [("export interface MapConfig { niutoumoSpawns?", "export interface MapConfig { dragonMothSpawns?: Point[]; niutoumoSpawns?"),("export type UnitKind = 'niumoGuard'", "export type UnitKind = 'dragonMoth' | 'niumoGuard'"),("'niutoumo','niumoGuard',", "'niutoumo','niumoGuard','dragonMoth',")]:
 assert src.count(old)==1,(p,old);src=src.replace(old,new,1)
ts[p]=src.encode('utf8')
p=P/rels[7];src=p.read_text('utf8');marker='for(const template of Object.values(MONSTER_TEMPLATES))template.reward='
assert src.count(marker)==1
extra="""// Approved giant moth, added only to the Demon Dragon field. Uses the existing ordinary tier.
MONSTER_TEMPLATES.dragonMoth = {
    ...MONSTER_TEMPLATES.demonDragonBladesman, id:'dragonMoth', name:'魔龙巨蛾', unitId:619210,
    hp:11500, attackRange:[56,78], rollAttack:true, attackIntervalMs:2320,
    skill:{...MONSTER_TEMPLATES.demonDragonBladesman.skill,id:619210,delayTime:1000,bullets:[61921001]},
    bullet:{...MONSTER_TEMPLATES.demonDragonBladesman.bullet,id:61921001},
};

"""
src=src.replace(marker,extra+marker,1)
marker='type FieldCombat =';src=src.replace(marker,"MONSTER_TEMPLATES.dragonMoth.reward={...MONSTER_REWARDS.demonDragonBladesman};\n\n"+marker,1)
ts[p]=src.encode('utf8')
p=P/rels[8];src=p.read_text('utf8');src=src.replace("count:1;populationSpacing?", "count:1;populationMode?:'fixed';populationSpacing?",1)
# Fixed additions deliberately stay outside area allocation: existing species, positions and boss rows are unchanged.
marker='export function applyConfiguredMonsterSpawns';assert src.count(marker)==1
points=read(D/'spawn-plan.json')['chosen'];rows=[{'spawnId':f'demonDragonWasteland|dragonMoth|fixed|{i}','mapId':'demonDragonWasteland','monsterId':'dragonMoth','location':p,'count':1,'populationMode':'fixed','respawn':{'mode':'afterDeath','delayMs':40000,'jitterMs':0,'persist':True}} for i,p in enumerate(points)]
extra='// Three fixed moth encounters, without redistributing the existing field population.\nMAP_MONSTER_SPAWNS.demonDragonWasteland.push(...'+json.dumps(rows,ensure_ascii=False,indent=2)+" as MapMonsterSpawn[]);\n\n"
src=src.replace(marker,extra+marker,1);assert src.count('populateField(result,rows);')==1;src=src.replace('populateField(result,rows);',"populateField(result,rows.filter(row=>row.populationMode!=='fixed'));",1)
ts[p]=src.encode('utf8')
mapFiles={p:sha(p) for p in P.glob('assets/resources/data/maps/*.json')}
for rel in rels:cp(P/rel,B/'before'/rel)
exts=('.png','Pixels.atlas','Pixels.json');mapping={read(T/(REF+ext+'.meta'))['uuid']:uid(ext) for ext in exts}
for ext in exts:
 cp(S/(BASE+ext),R/(BASE+ext))
 meta=(T/(REF+ext+'.meta')).read_text('utf-8-sig').replace(REF,BASE)
 for a,b in mapping.items():meta=meta.replace(a,b)
 (R/(BASE+ext+'.meta')).write_text(meta,'utf8')
folder=Path(str(R)+'.meta');f=read(Path(str(T)+'.meta'));f['uuid']=uid('dir');save(folder,f)
px['monsters'][MID]=m
cat['monsters'].append({'id':MID,'name':'魔龙巨蛾','skeleton':'spine/dragon-moth-frames/'+BASE,'spawnKey':'dragonMothSpawns','previewOnly':False})
save(P/rels[0],px);save(P/rels[1],cat)
for p,b in ts.items():p.write_bytes(b)
files={p.relative_to(P).as_posix():sha(p) for p in list(R.iterdir())+[folder]}; masters={}
for rel,h in files.items():
 q=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;cp(P/rel,q);masters[rel]=q.relative_to(P).as_posix()
active['monsters'][MID]={'skeleton':cat['monsters'][-1]['skeleton'],'files':files,'masters':masters,'metrics':m,'currentCalibration':cfg,'currentFrameCounts':counts,'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()}
for rel in rels[:2]:
 h=sha(P/rel);q=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;cp(P/rel,q)
 active['dataReceipts']=[x for x in active.get('dataReceipts',[]) if x['runtime']!=rel]+[{'runtime':rel,'master':q.relative_to(P).as_posix(),'sha256':h}]
save(P/rels[2],active)
for rel in list(files)+rels[:2]+rels[4:]:
 e=next((e for e in manifest['resources'] if e['path'].replace('\\','/')==rel),None)
 if e is None:e={'path':rel};manifest['resources'].append(e)
 h=sha(P/rel);e.update(sha256=h,source=(P/rel).as_posix(),sourceSha256=h)
manifest['resourceCount']=len(manifest['resources']);save(P/rels[3],manifest)
assert all(sha(p)==h for p,h in mapFiles.items())
for p in [D/'sources.json',D/'key.py',D/'build.py',D/'install.py',D/'staged-review.png',S/'integration.json',D/'spawn-plan.json']+list((D/'death').glob('*.png'))+list((D/'death').glob('*.json'))+list((D/'death').glob('*.txt'))+list((D/'death/frames').glob('*.png'))+list(D.glob('*定稿母图.png')):
 cp(p,B/'source'/p.relative_to(D))
for kind,p in read(D/'sources.json').items():cp(Path(p),B/'source'/f'{kind}.mp4')
report={'id':MID,'spawnKey':'dragonMothSpawns','previewOnly':False,'hasSpawnKey':True,'rawMapFilesUnchanged':True,'newFixedSpawns':3,'protectedMapsAndBattleFiles':len(mapFiles),'frames':counts,'metrics':m,'assets':files}
save(B/'receipt.json',report);save(D/'install-receipt.json',report)
print(json.dumps(report,ensure_ascii=False))

