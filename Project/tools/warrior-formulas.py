"""Register, verify and audit the isolated warrior formula integration; never regenerate artwork."""
from pathlib import Path
import hashlib,json,os,shutil,sys
ROOT=Path(__file__).resolve().parents[1]
REV='warrior-formulas-trial-20261104';PARENT='character-eight-attributes-20261104'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
ACTIVE=ROOT/'art-source/ui/character-panel-active.json'
NAMES=['CharacterAttributes','AttributeTrial','Equipment','Battle','ProjectUIState','CharacterStats','DemoGame','WarriorProgression']
OWN={f'assets/scripts/{n}.ts' for n in NAMES}|{'assets/scripts/WarriorProgression.ts.meta'}
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,value):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def register():
 active=read(ACTIVE);assert active['revision'] in [PARENT,REV],'Protect a later rules revision'
 parent=read(REPORT/'before/art-source/ui/character-panel-active.json')
 assert active['appearanceRevision']==parent['appearanceRevision'],'Review concurrent appearance changes before registering'
 for rel in OWN:
  dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dst)
 source={'revision':REV,'parentRules':parent['source'],'appearanceRevision':active['appearanceRevision'],
  'appearanceSource':active['appearanceSource'],'receipts':read(ROOT/parent['source'])['receipts'],
  'runtimeSourceSha256':{p:sha(ROOT/p) for p in sorted(OWN)},
  'referenceInputs':{p.name:sha(p) for p in ART.iterdir() if p.is_file() and p.name!='source.json'},
  'profile':'classic','map':'attributeTrial','defaultProfile':'legacy','class':'warrior',
  'progression':{'storageKey':'project.attributeTrial.progression.v1','initialLevel':1,'initialExperience':0,'formula':'100L + 100max(0,L-5)^2','restart':'preserve level and experience','levelUpHealth':'add positive maximum HP difference while alive'},
  'combat':{'luck':0,'physicalDefense':'two independent draws','minimumDamage':0,'speedGate':'1400-min(800,min(370,14L)+60S)','comparison':'elapsed > gate for hero','stepMs':50,'limits':{'maxHp':65535,'rangeEndpoint':255}},
  'sheep':{'hp':20,'attack':[1,3],'defense':[0,0],'attackIntervalMs':3000,'damageBps':10000,'experience':20,'respawnMs':5000,'sourceMovementImported':False},
  'loot':{'woodSwordProbabilityBps':1000,'testFixture':True,'rngSeparate':True},
  'generation':{'builtInCalls':0,'separatelyBilledApiCalls':0},
  'deferred':['production monster/reward/drop balance','mage/taoist','equipment luck','complete equipment attributes','recovery stone tiers 2-8']}
 write(ART/'source.json',source)
 write(ACTIVE,{**active,'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/warrior-formulas.py'})
 verify()
def verify():
 active=read(ACTIVE);assert active['revision']==REV
 source=read(ART/'source.json');parent=read(ROOT/source['parentRules'])
 for name,h in source['referenceInputs'].items():assert sha(ART/name)==h,name
 for r in source['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r['runtime']
 appearance=read(ROOT/active['appearanceSource'])
 runtime={**parent['runtimeSourceSha256'],**appearance['runtimeSourceSha256'],**source['runtimeSourceSha256']}
 for rel,h in runtime.items():assert sha(ROOT/rel)==h,rel
 for rel,h in source['runtimeSourceSha256'].items():assert sha(ART/'runtime'/rel)==h,rel
 before=read(REPORT/'project-before.json')
 for rel,h in before.items():
  if rel not in OWN:assert sha(ROOT/rel)==h,'Unexpected Project runtime change: '+rel
 assert not (ROOT/'assets/resources/data/maps/attribute-trial.json').exists(),'Trial remains a code fixture, not a production-map replacement'
 print('PASS: warrior rules and references, compact appearance, all preexisting resources/meta and production runtime outside declared edits')
def compiled():
 build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(ROOT/'build/web-desktop')))
 files={p.name:p for p in (build/'assets').rglob('*.png')};count=0
 for p in (ROOT/'assets/resources').rglob('*.png'):
  meta=Path(str(p)+'.meta')
  if not meta.exists():continue
  name=read(meta)['uuid']+'.png';assert name in files and sha(files[name])==sha(p),p;count+=1
 contents={}
 for p in build.rglob('*.js.map'):
  data=read(p)
  for path,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
   if content is not None:contents[path.replace('\\','/')]=content.replace('\r\n','\n')
 checked=[]
 for rel in sorted(OWN):
  if not rel.endswith('.ts'):continue
  matches=[value for path,value in contents.items() if path.endswith('/'+rel) or path==rel]
  assert matches,'Missing compiled source map: '+rel
  expected=(ROOT/rel).read_text(encoding='utf-8').replace('\r\n','\n')
  assert all(value==expected for value in matches),'Stale compiled source: '+rel
  checked.append(rel)
 js='\n'.join(p.read_text(encoding='utf-8') for p in (build/'assets').rglob('*.js'))
 assert REV in js and read(ACTIVE)['appearanceRevision'] in js,'Missing rules or appearance revision'
 write(REPORT/('compiled-snapshot.json' if build!=ROOT/'build/web-desktop' else 'compiled-validation.json'),{'build':str(build),'pngCount':count,'allBytesMatch':True,'sourceMapsMatch':checked})
 print('PASS:',count,'compiled PNGs; exact current source maps:',len(checked))
def scope():
 result={}
 for name in ['Project','Demo']:
  root=ROOT if name=='Project' else ROOT.parent/name;b=read(REPORT/(name.lower()+'-before.json'))
  a={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
  changed=[k for k in b if k in a and b[k]!=a[k]];added=[k for k in a if k not in b];deleted=[k for k in b if k not in a]
  d={'baseline':len(b),'current':len(a),'unchanged':sum(a.get(k)==v for k,v in b.items()),'changed':changed,'added':added,'deleted':deleted,
     'owned':[k for k in changed+added if name=='Project' and k in OWN],
     'otherChanges':[k for k in changed+added+deleted if name!='Project' or k not in OWN]}
  if name=='Project':assert not deleted and not d['otherChanges'],d
  write(REPORT/(name.lower()+'-scope.json'),d);result[name]=d
  print(name,json.dumps({k:len(v) if isinstance(v,list) else v for k,v in d.items()}))
 return result
if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 if read(ACTIVE).get('appearanceRevision')=='character-detail-public-modal-20261113':
  assert command in ['verify','compiled','scope'],'Do not overwrite the public character design'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-detail-public.py'))['verify' if command=='scope' else command]();sys.exit(0)
 if read(ACTIVE).get('appearanceRevision')=='character-detail-first-installed-20261113':
  assert command in ['verify','compiled','scope'],'Do not overwrite the selected first character design'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-detail-first.py'))['verify' if command=='scope' else command]();sys.exit(0)
 assert command in ['register','verify','compiled','scope'];globals()[command]()
