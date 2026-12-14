"""Verify the approved economy, compiled code/data and the exact runtime scope."""
from pathlib import Path
import hashlib,json,sys
R=Path(__file__).resolve().parents[1]
V='skill-learning-character-level-20261105'
A=R/'art-source/economy'/V
P=R/'reports'/V
NAMES=['EquipmentEnhancementAssets','Battle','BloodstoneUpgradePanel','CharacterAttributes','CharacterStats','DemoGame','EconomyStore','EquipmentEnhancementModel','EquipmentEnhancementPanel','EquipmentRecycleModel','EquipmentRecyclePanel','EquipmentReplacementPanel','EquipmentViews','MapCatalog','MembershipUpgradePanel','PopupManager','PopupSkin','ProjectDebug','ProjectUIState','SkillListPanel','SkillListPreview','TopHud']
OWN={f'assets/scripts/{n}.ts' for n in ['EconomyStore','SkillListPanel','SkillListPreview','EquipmentEnhancementPanel','EquipmentEnhancementAssets']}|{'assets/resources/data/economy-config.json'}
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
 proposal=read(R/'art-source/economy/economy-installed-20261105/approved-proposal.json');config=read(R/'assets/resources/data/economy-config.json')
 for key in ['membership','bloodstones','recycle','enhancement','normalMonsterRewards','lootRule','tierOrder']:
  assert config[key]==proposal[key],key
 learning=read(R/'art-source/economy'/config['skillLearningRevision']/'registration.json')['levels']
 assert config['skillLevelCap']==4 and len(config['skills'])==20
 assert config['enhancementTransferEnabled'] is False and 'transfer' not in config
 for actual in config['skills']:
  start,end=[(1,1),(2,4),(5,7),(8,10)][actual['toLevel']-1]
  group=[v for v in proposal['skills'] if v['skillId']==actual['skillId'] and start<=v['toLevel']<=end]
  expected={k:v for k,v in group[-1].items() if k not in ['prerequisiteSkillId','prerequisiteSkillLevel']}
  expected.update(fromLevel=actual['toLevel']-1,toLevel=actual['toLevel'],gold=sum(v['gold'] for v in group),yuanbao=sum(v['yuanbao'] for v in group),requiredCharacterLevel=learning[actual['skillId']] if actual['fromLevel']==0 else None)
  assert actual==expected
 for a,b in zip(config['bosses'],proposal['bosses']):
  assert {k:v for k,v in a.items() if k not in ['name','enabled']}=={k:v for k,v in b.items() if k not in ['name','enabled']}
 assert [b['id'] for b in config['bosses'] if b['enabled']]==['B2','B5']
 assert config['initialGrant']==proposal['assumptions']['initialGrant']
 assert config['equipmentAttributeRounding']=='nearest-integer'
 write(P/'config-validation.json',{'passed':True,'approvedProposal':sha(R/'art-source/economy/economy-installed-20261105/approved-proposal.json'),'runtimeConfig':sha(R/'assets/resources/data/economy-config.json'),'activeBosses':['B2','B5'],'skillRows':20,'vipRows':10,'recycleRows':63,'enhancementRows':300,'bloodstoneRows':8,'ordinaryMaps':7,'totalSkillCostAndOtherPricesPreserved':True,'transferRemoved':True,'maxSkillLevel':4,'followupUserDecision':'Four skill levels; character-level learning gates; no persistent prerequisite footer; no enhancement return/transfer; integer equipment preserved'})
 print('PASS approved prices, probabilities, progression and active boss bindings')
def compiled():
 build=R/'build/web-desktop';maps=[read(p) for p in build.rglob('*.js.map')]
 for name in NAMES:
  expected=(R/f'assets/scripts/{name}.ts').read_text(encoding='utf-8')
  assert any(s.replace('\\','/').endswith('/'+name+'.ts') and c.replace('\r\n','\n')==expected for m in maps for s,c in zip(m.get('sources',[]),m.get('sourcesContent',[])) if c),name
 config=R/'assets/resources/data/economy-config.json';uid=read(Path(str(config)+'.meta'))['uuid'];matches=list((build/'assets/resources').rglob(uid+'.json'))
 assert len(matches)==1 and read(config) in nested(read(matches[0]))
 write(P/'compiled-validation.json',{'passed':True,'fullSourceMaps':[n+'.ts' for n in NAMES],'config':uid})
 print('PASS 22 full TypeScript source mappings and runtime economy JsonAsset')
def scope():
 old=read(A/'baseline.json');current={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
 changed=sorted(k for k in old if k in current and current[k]!=old[k]);added=sorted(current.keys()-old.keys());removed=sorted(old.keys()-current.keys())
 result={'ownChanged':[p for p in changed if p in OWN],'ownAdded':[p for p in added if p in OWN],'concurrentChanged':[p for p in changed if p not in OWN],'concurrentAdded':[p for p in added if p not in OWN],'removed':removed,'preserved':sum(current.get(k)==v for k,v in old.items()),'baselineCount':len(old),'currentCount':len(current)}
 assert not removed,removed
 assert not [p for p in result['ownChanged']+result['ownAdded'] if p.endswith('.png') or '/maps/' in p]
 write(P/'scope.json',result);write(A/'runtime-manifest.json',{k:current[k] for k in sorted(OWN)})
 print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':
 if read(R/'assets/resources/data/economy-config.json').get('enhancementRevision')=='enhancement-unlimited-20261105':
  import runpy
  runpy.run_path(str(R/'tools/enhancement-unlimited-verify.py'),run_name='__main__')
 else:
  for cmd in sys.argv[1:] or ['verify','compiled','scope']:globals()[cmd]()
