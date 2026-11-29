"""Register and verify the eight-attribute implementation, without exporting/replacing artwork."""
from pathlib import Path
import hashlib,json,sys,shutil
ROOT=Path(__file__).resolve().parents[1];REV='character-eight-attributes-20261104'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
NAMES=['CharacterAttributes','EquipmentLoot','AttributeTrial','Equipment','Battle','ProjectUIState','CharacterStats','CharacterPanelFaithful','EquipmentDropEffects','DemoGame','ProjectDebug','PopupManager']
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def register():
 active=ROOT/'art-source/ui/character-panel-active.json'
 assert read(active)['revision'] in [REV,'character-panel-layout-fixed-20261104'],'Protect a later revision'
 assert not read(active).get('appearanceRevision'),'Protect the current appearance update; do not overwrite it with the base registration'
 previous=read(ROOT/'art-source/ui/character-panel-layout-fixed-20261104/source.json')
 paths=[f'assets/scripts/{n}.ts' for n in NAMES]
 for rel in paths:
  dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dst)
 write(ART/'source.json',{'revision':REV,'receipts':previous['receipts'],'runtimeSourceSha256':{p:sha(ROOT/p) for p in paths},
  'layoutRevision':'character-panel-layout-fixed-20261104','attributes':8,'defaultProfile':'legacy','trial':'?map=attributeTrial',
  'baseline':{'maxHp':19,'attack':[1,1],'defense':[0,0],'attackSpeed':1,'criticalRate':0,'criticalDamage':150,'hpRegen':0,'dropRateBonus':0},
  'starter':{'maxHp':19,'attack':[3,6],'defense':[2,2],'hpRegen':0.2},
  'trialFixture':{'monster':'sheep','hp':12,'attack':4,'bulletMultiplier':0.5,'baseEquipmentDropProbability':0.1,'item':'wood sword','productionBalance':False},
  'generation':{'builtInCalls':0,'separatelyBilledApiCalls':0},
  'deferred':['production monster rebalance','production equipment drop tables','stone tiers 2-8 recovery values','complete equipment attributes','level progression']})
 write(active,{'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/character-attributes.py'})
 verify()
def verify():
 if read(ROOT/'art-source/ui/character-panel-active.json')['revision']=='warrior-formulas-trial-20261104':
  import runpy
  return runpy.run_path(str(ROOT/'tools/warrior-formulas.py'))['verify']()
 source=read(ART/'source.json')
 for r in source['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r['runtime']
 active=read(ROOT/'art-source/ui/character-panel-active.json');overrides={};appearance=None
 if active.get('appearanceSource'):
  appearance=ROOT/active['appearanceSource'];appearance_data=read(appearance)
  assert appearance_data['revision']==active['appearanceRevision']
  overrides=appearance_data['runtimeSourceSha256']
 for rel,h in {**source['runtimeSourceSha256'],**overrides}.items():
  origin=appearance.parent if rel in overrides else ART;expected=overrides.get(rel,h)
  assert sha(ROOT/rel)==sha(origin/'runtime'/rel)==expected,rel
 before=read(REPORT/'project-before.json')
 for rel,h in before.items():
  if rel.startswith('assets/resources/') or rel.endswith('.meta'):assert sha(ROOT/rel)==h,rel
 print('PASS: 8 attributes, registered runtime, original resource data/PNG/meta preserved')
def compiled():
 if read(ROOT/'art-source/ui/character-panel-active.json')['revision']=='warrior-formulas-trial-20261104':
  import runpy
  return runpy.run_path(str(ROOT/'tools/warrior-formulas.py'))['compiled']()
 assets=ROOT/'build/web-desktop/assets';compiled_files={p.name:p for p in assets.rglob('*.png')};count=0
 for p in (ROOT/'assets/resources').rglob('*.png'):
  meta=Path(str(p)+'.meta')
  if not meta.exists():continue
  name=read(meta)['uuid']+'.png'
  assert name in compiled_files and sha(p)==sha(compiled_files[name]),p
  count+=1
 scripts='\n'.join(p.read_text(encoding='utf-8') for p in assets.rglob('*.js'))
 assert REV in scripts and 'attributeTrial' in scripts,'Stale compiled scripts'
 appearance=read(ROOT/'art-source/ui/character-panel-active.json').get('appearanceRevision')
 if appearance:assert appearance in scripts,'Stale compiled appearance'
 write((ROOT/'reports'/appearance if appearance else REPORT)/'compiled-validation.json',{'pngCount':count,'allBytesMatch':True,'scriptRevision':REV,'appearanceRevision':appearance})
 print('PASS:',count,'compiled PNGs unchanged; new runtime revision present')
def scope():
 if read(ROOT/'art-source/ui/character-panel-active.json')['revision']=='warrior-formulas-trial-20261104':
  import runpy
  return runpy.run_path(str(ROOT/'tools/warrior-formulas.py'))['scope']()
 own={f'assets/scripts/{n}.ts' for n in NAMES}|{f'assets/scripts/{n}.ts.meta' for n in NAMES[:3]}
 active=read(ROOT/'art-source/ui/character-panel-active.json')
 if active.get('appearanceSource'):own.update(read(ROOT/active['appearanceSource'])['runtimeSourceSha256'])
 for name in ['Project','Demo']:
  root=ROOT.parent/name;b=read(REPORT/(name.lower()+'-before.json'));a={p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
  changed=[k for k,v in b.items() if k in a and a[k]!=v];added=[k for k in a if k not in b];deleted=[k for k in b if k not in a]
  d={'baseline':len(b),'unchanged':sum(a.get(k)==v for k,v in b.items()),'changed':changed,'added':added,'deleted':deleted,
   'owned':[k for k in changed+added if name=='Project' and k in own],'otherChanges':[k for k in changed+added if name!='Project' or k not in own]}
  if name=='Project':assert not deleted and not d['otherChanges'],d
  write(REPORT/(name.lower()+'-scope.json'),d);print(name,json.dumps({k:len(v) if isinstance(v,list) else v for k,v in d.items()}))
if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 if read(ROOT/'art-source/ui/character-panel-active.json').get('appearanceRevision')=='character-detail-public-modal-20261113':
  assert command in ['verify','compiled','scope'],'Do not overwrite the public character design'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-detail-public.py'))['verify' if command=='scope' else command]();sys.exit(0)
 if read(ROOT/'art-source/ui/character-panel-active.json').get('appearanceRevision')=='character-detail-first-installed-20261113':
  assert command in ['verify','compiled','scope'],'Do not overwrite the selected first character design'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-detail-first.py'))['verify' if command=='scope' else command]()
 else:globals()[command]()
