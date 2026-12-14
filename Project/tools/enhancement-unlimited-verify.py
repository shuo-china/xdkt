"""Verify formula-based enhancement, build mappings and scoped runtime changes."""
from pathlib import Path
import hashlib,json,sys,os
R=Path(__file__).resolve().parents[1]
V='enhancement-unlimited-20261105';A=R/'art-source/economy'/V;P=R/'reports'/V
OWN={f'assets/scripts/{n}.ts' for n in ['EconomyStore','EquipmentEnhancementModel','EquipmentEnhancementPanel','EquipmentEnhancementRules']}|{'assets/scripts/EquipmentEnhancementRules.ts.meta','assets/resources/data/economy-config.json'}
NAMES=['EconomyStore','EquipmentEnhancementModel','EquipmentEnhancementPanel','EquipmentEnhancementRules','CharacterAttributes','ProjectUIState','Battle','DemoGame']
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def nested(v):
 yield v
 if isinstance(v,list):
  for q in v:yield from nested(q)
 elif isinstance(v,dict):
  for q in v.values():yield from nested(q)
def verify():
 old=read(A/'before/assets/resources/data/economy-config.json');c=read(R/'assets/resources/data/economy-config.json');rules=c['enhancement']
 concurrent=[]
 for before,after in zip(old['bosses'],c['bosses']):
  if before!=after:
   assert after=={**before,'name':'祖玛教主','enabled':True,'currentDeployedMapId':'plagueLand'} and before['id']=='B3'
   assert read(R/'art-source/economy/active.json').get('zumaPlacementRevision')=='zuma-spiders-map-rosters-20261105'
   concurrent.append({'section':'bosses/B3','revision':'zuma-spiders-map-rosters-20261105','before':before,'after':after})
 assert len(old['bosses'])==len(c['bosses'])
 assert {k:v for k,v in c.items() if k not in ['enhancement','enhancementRevision','equipmentAttributeRounding','bosses']}=={k:v for k,v in old.items() if k not in ['enhancement','enhancementRevision','equipmentAttributeRounding','bosses']}
 assert rules=={'version':2,'maxLevel':None,'attributeBonusBpsPerLevel':1800,'successBaseWeight':10,'successLevelWeight':1,'goldGrowthOffset':10,'goldRoundingUnit':100,'yuanbaoFreeTargetLevels':3,'yuanbaoGoldScale':5000,'failureLevelLoss':1,'minimumLevel':0,'failureConsumesCost':True,'baseCosts':[{'tier':v['tier'],'kind':v['kind'],'gold':v['gold']} for v in old['enhancement'] if v['toLevel']==1]}
 assert c['equipmentAttributeRounding']=='floor' and c['enhancementRevision']==V
 assert c['skillLevelCap']==4 and not c['enhancementTransferEnabled']
 panel=(R/'assets/scripts/EquipmentEnhancementPanel.ts').read_text(encoding='utf-8')
 assert all(n not in panel for n in ['EnhancementReturn','EnhancementTransfer','已满级'])
 assert all(n in panel for n in ['EnhancementDetailClose','EnhancementChance','EnhancementRisk','EnhancementGrowth'])
 write(P/'config-validation.json',{'passed':True,'rules':rules,'otherConfigurationUnchangedExceptRegisteredConcurrentChanges':True,'concurrentConfigChanges':concurrent,'configHash':sha(R/'assets/resources/data/economy-config.json')})
 print('PASS unlimited formula, 18% floor, probability/cost rules, 30 baseline prices; concurrent Boss placement preserved and recorded')
def compiled():
 build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(R/'build/web-desktop')));maps=[read(p) for p in build.rglob('*.js.map')]
 related={}
 for name in NAMES:
  expected=(R/f'assets/scripts/{name}.ts').read_text(encoding='utf-8')
  match=any(s.replace('\\','/').endswith('/'+name+'.ts') and c.replace('\r\n','\n')==expected for m in maps for s,c in zip(m.get('sources',[]),m.get('sourcesContent',[])) if c)
  if name in NAMES[:4]:assert match,name
  else:related[name]=match
 config=R/'assets/resources/data/economy-config.json';uid=read(Path(str(config)+'.meta'))['uuid'];matches=list((build/'assets/resources').rglob(uid+'.json'))
 assert len(matches)==1
 candidates=[v for v in nested(read(matches[0])) if isinstance(v,dict) and 'enhancementRevision' in v]
 assert len(candidates)==1
 actual=candidates[0];expected=read(config)
 for key in ['enhancement','enhancementRevision','equipmentAttributeRounding','enhancementTransferEnabled','skillLevelCap']:assert actual[key]==expected[key],key
 write(P/('compiled-frozen-validation.json' if os.environ.get('PROJECT_BUILD_ROOT') else 'compiled-validation.json'),{'passed':True,'buildRoot':str(build),'fullSourceMaps':[n+'.ts' for n in NAMES[:4]],'relatedSourceMatches':related,'config':uid,'enhancementConfigurationMatches':True,'entireEconomyConfigMatches':actual==expected,'otherConfigDifferenceKeys':[k for k in expected if actual.get(k)!=expected[k]]})
 print('PASS 4 owned full TypeScript mappings and enhancement JsonAsset; related mappings:',related,'full economy config:',actual==expected)
def scope():
 old=read(A/'baseline.json');current={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
 changed=sorted(k for k in old if k in current and current[k]!=old[k]);added=sorted(current.keys()-old.keys());removed=sorted(old.keys()-current.keys())
 result={'ownChanged':[p for p in changed if p in OWN],'ownAdded':[p for p in added if p in OWN],'concurrentChanged':[p for p in changed if p not in OWN],'concurrentAdded':[p for p in added if p not in OWN],'removed':removed,'preserved':sum(current.get(k)==v for k,v in old.items()),'baselineCount':len(old),'currentCount':len(current)}
 assert not removed,removed
 write(P/'scope.json',result);write(A/'runtime-manifest.json',{k:current[k] for k in sorted(OWN)})
 print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':
 for cmd in sys.argv[1:] or ['verify','compiled','scope']:globals()[cmd]()
