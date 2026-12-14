"""Validate this map relocation together with explicitly registered later appearance updates."""
import importlib.util,json,sys
from pathlib import Path
R=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('rosters',R/'tools/dragon-plague-rosters.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def verify():
 reg=m.read(m.A/'registration.json');baseline=m.read(m.P/'Project-before-assets.json')
 for x in reg['receipts']:assert m.sha(R/x['runtime'])==m.sha(R/x['master'])==x['sha256']
 later_rosters=[]
 for name in m.MAPS:
  rel='assets/resources/data/maps/'+name+'.json';old=m.read(m.P/'before'/rel);now=m.read(R/rel)
  geometry=lambda d:{k:v for k,v in d.items() if k!='safeZone' and not k.endswith('Spawns')}
  assert geometry(now)==geometry(old),name
  actual={k:v for k,v in now.items() if k.endswith('Spawns') and v}
  active_map=m.read(R/'art-source/maps'/(name+'-active.json'))
  if active_map.get('rosterRevision')!=m.V:
   for key,points in reg['placements'][name].items():assert actual.get(key)==points,(name,key)
   if name=='scorching-canyon':assert not now.get('magicDragonLordSpawns'),'Relocated boss restored in the old map'
   assert (R/active_map['rosterSource']).exists()
   later_rosters.append({'map':name,'active':active_map,'preservedSpawns':actual})
  else:assert actual==reg['placements'][name],name
  for x in [*now['scene']['floorChunks'],*now['scene']['assets'].values()]:
   p='assets/resources/'+x['texture']+'.png';assert m.sha(R/p)==baseline[p],p
 old=m.read(m.P/'before/assets/resources/data/economy-config.json');now=m.read(R/'assets/resources/data/economy-config.json')
 expected=json.loads(json.dumps(old['bosses']));next(b for b in expected if b['existingResourceId']=='magicDragonLord')['currentDeployedMapId']='demonDragonWasteland'
 assert next(b for b in now['bosses'] if b['existingResourceId']=='magicDragonLord')==next(b for b in expected if b['existingResourceId']=='magicDragonLord')
 assert now['normalMonsterRewards']==old['normalMonsterRewards'];assert now['bossBindings']==old['bossBindings'];assert 'bossRewardLimit' not in now
 cat=m.read(R/'assets/resources/data/monster-catalog.json')['monsters'];assert len({x['id'] for x in cat})==len(cat)
 assert {'zumaGuardian','zumaStatue','magicDragonLord','demonDragonBladesman'}<={x['id'] for x in cat}
 later=[]
 active=R/'art-source/monsters/zuma-statue-active.json'
 if active.exists():
  a=m.read(active);source=m.read(R/a['source'])
  assert source['spawns']==reg['placements']['plague-land']['zumaStatueSpawns']
  for x in source['receipts']:assert m.sha(R/x['runtime'])==m.sha(R/x['master'])==x['sha256']
  later.append(a)
 definitions=m.read(R/'assets/resources/data/map-catalog.json')['maps'];modes={d['id']:d['mode'] for d in definitions}
 assert modes['plagueLand']==modes['demonDragonWasteland']=='field'
 if not any(x['map']=='scorching-canyon' for x in later_rosters):assert modes['scorchingCanyon']=='safe'
 concurrent=[k for k in old.keys()|now.keys() if old.get(k)!=now.get(k) and k!='bosses']
 m.write(m.P/'final-import-validation.json',{'passed':True,'geometryAndOriginalAssetsPreserved':True,'requestedPlacementsPreserved':True,'bossRewardsRespawnUnchanged':True,'laterAppearances':later,'laterRostersPreservedNotCertifiedHere':later_rosters,'concurrentEconomyFieldsPreservedNotCertifiedHere':concurrent})
 print('PASS final maps, original assets, registered appearance, boss relocation and existing monster economy')
def compiled():
 m.compiled()
 active=R/'art-source/monsters/zuma-statue-active.json'
 if active.exists():
  files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
  for x in m.read(R/m.read(active)['source'])['receipts']:
   p=R/x['runtime'];uid=m.read(Path(str(p)+'.meta'))['uuid'];out=files[uid+p.suffix]
   if p.suffix=='.json':assert m.read(p) in m.nested(m.read(out))
   else:assert m.sha(p)==m.sha(out)
 print('PASS current compiled roster resources plus registered later appearance')
if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 {'verify':verify,'compiled':compiled,'scope':m.scope}[command]()
