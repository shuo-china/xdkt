
from pathlib import Path
import json,hashlib,shutil
P=Path('E:/game/Project');D=Path(__file__).parent; S=D/'staged'
B=P/'art-source/monsters/fire-dragon-god-four-actions-20261130'; R=P/'assets/resources/spine/fire-dragon-god'
MID='fireDragonGod'; BASE='FireDragonGod'
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def cp(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,q)
assert not (B/'receipt.json').exists()
cfg=read(S/'integration.json');m=cfg['metrics']; counts=cfg['actions']
assert all(2<=n<=12 for n in counts.values()) and set(counts)=={'idle','move','attack','die'}
relPx='assets/resources/data/monster-pixels.json';relCat='assets/resources/data/monster-catalog.json'
relAct='art-source/monsters/frame-animation-active.json';relRes='resource-manifest.json';relGame='assets/scripts/DemoGame.ts'
px,cat,active,manifest=[read(P/r) for r in [relPx,relCat,relAct,relRes]]
opt=[x for x in cat['monsters'] if x['id']==MID]
assert len(opt)==1 and opt[0]['skeleton']=='spine/fire-dragon-god/FireDragonGod' and opt[0]['spawnKey']=='fireDragonGodSpawns'
assert MID not in active['monsters'] and px['monsters'][MID]['height']==m['height']
src=(P/relGame).read_bytes(); old=b"m.skeleton&&(m.previewOnly||APPROVED_DISPLAY_MONSTERS.includes(m.id))"
new=b"m.skeleton&&(m.id==='fireDragonGod'||m.previewOnly||APPROVED_DISPLAY_MONSTERS.includes(m.id))"
assert src.count(old)==1
mapFiles={p:sha(p) for pat in ('assets/resources/data/maps/*.json','assets/resources/data/map-catalog.json','assets/scripts/MapMonsterSpawns.ts','assets/scripts/MonsterTemplates.ts','assets/scripts/MonsterConfig.ts','assets/scripts/Battle.ts') for p in P.glob(pat)}
assets=[R/(BASE+e) for e in ('.png','Pixels.atlas','Pixels.json')]
for rel in [relPx,relCat,relAct,relRes,relGame]+[p.relative_to(P).as_posix() for p in assets]:cp(P/rel,B/'before'/rel)
for p in assets:cp(S/p.name,p)
px['monsters'][MID]=m;save(P/relPx,px);(P/relGame).write_bytes(src.replace(old,new,1))
tracked=assets+[p.with_name(p.name+'.meta') for p in assets]+[R.with_name(R.name+'.meta')]
files={p.relative_to(P).as_posix():sha(p) for p in tracked}; masters={}
for rel,h in files.items():
 q=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;cp(P/rel,q);masters[rel]=q.relative_to(P).as_posix()
active['monsters'][MID]={'skeleton':opt[0]['skeleton'],'files':files,'masters':masters,'metrics':m,'currentCalibration':cfg,'currentFrameCounts':counts,'videoAndGeneratedDeathRevision':B.relative_to(P).as_posix()}
for rel in [relPx,relCat]:
 h=sha(P/rel);q=P/'art-source/monsters/frame-runtime-masters'/h/Path(rel).name;cp(P/rel,q)
 active['dataReceipts']=[x for x in active.get('dataReceipts',[]) if x['runtime']!=rel]+[{'runtime':rel,'master':q.relative_to(P).as_posix(),'sha256':h}]
save(P/relAct,active)
for rel in list(files)+[relPx,relGame]:
 e=next((e for e in manifest['resources'] if e['path'].replace('\\','/')==rel),None)
 if e is None:e={'path':rel};manifest['resources'].append(e)
 h=sha(P/rel);e.update(sha256=h,source=(P/rel).as_posix(),sourceSha256=h)
manifest['resourceCount']=len(manifest['resources']);save(P/relRes,manifest)
assert all(sha(p)==h for p,h in mapFiles.items()) and read(P/relCat)['monsters']==cat['monsters']
for p in [D/'sources.json',D/'key.py',D/'build.py',D/'install.py',D/'staged-review.png',S/'integration.json']+list((D/'death').glob('*.png'))+list((D/'death').glob('*.json'))+list((D/'death/frames').glob('*.png')):
 cp(p,B/'source'/p.relative_to(D))
cp(Path.home()/'dragon-god-attack/master.png',B/'source/master.png')
for kind,p in read(D/'sources.json').items():cp(Path(p),B/'source'/f'{kind}.mp4')
report={'id':MID,'listedInMonsterTest':True,'preservedExistingBossIdentity':True,'mapAndBattleSettingsUnchanged':True,'protectedFiles':len(mapFiles),'frames':counts,'metrics':m,'assets':files}
save(B/'receipt.json',report);save(D/'install-receipt.json',report)
print(json.dumps(report,ensure_ascii=False))

