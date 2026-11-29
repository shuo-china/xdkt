"""Verify migrated art against Demo and attack-only equipment against the current atlas."""
from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parents[1];D=R.parent/'Demo'
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
records=[]
revision=R/'art-source/monsters/hurt-legend-20261101/authored.json'
overrides={x['path']:x for x in read(revision)['receipts']} if revision.exists() else {}
navigation=read(R/'art-source/ui/bottom-navigation-topheroes-20261101/source.json')
top_hud=read(R/'art-source/ui/top-hud-coin-yuanbao-20261101/source.json')
owned_ui={navigation['runtime']:(R/'art-source/ui/bottom-navigation-topheroes-20261101/approved-design.png',navigation['sha256']),
          top_hud['runtime']:(R/'art-source/ui/top-hud-coin-yuanbao-20261101/production-master.png',top_hud['sha256'])}
active_navigation=R/'art-source/ui/bottom-navigation-active.json'
if active_navigation.exists():
 navigation=read(R/read(active_navigation)['source'])
 owned_ui[navigation['runtime']]=(R/navigation['master'],navigation['sha256'])
popup=read(R/'art-source/ui/backpack-common-popups-20261101/source.json')
for item in popup['receipts']:
 owned_ui[Path(item['runtime']).as_posix()]=(R/item['master'],item['sha256'])
character_background=R/'art-source/ui/character-mengzhong-backdrop-20261101/source.json'
if character_background.exists():
 current_background=read(character_background)
 owned_ui[current_background['runtime']]=(R/current_background['master'],current_background['sha256'])
assert sha(R/'assets/resources/data/popup-skin.json')==popup['manifestSha256'],'Popup slicing manifest changed'
for p in sorted((R/'assets/resources').rglob('*')):
 if not p.is_file():continue
 relative=p.relative_to(R);source=D/relative
 if relative.as_posix() in owned_ui:
  source,expected=owned_ui[relative.as_posix()]
  assert sha(p)==sha(source)==expected,'Approved UI artwork changed'
 if p.suffix!='.meta' and relative.parts[2] in ['art','spine','audio']:
  assert source.exists(),relative
  override=overrides.get(relative.as_posix())
  if relative.as_posix() in owned_ui:
   assert sha(p)==sha(source)==owned_ui[relative.as_posix()][1]
  elif override:
   assert sha(p)==override['after'],f'Authored hurt asset changed: {relative}'
   assert sha(source)==override['before'],f'Demo source changed since hurt authoring: {relative}'
  else:
   assert sha(p)==sha(source),f'Approved asset modified: {relative}'
 records.append({'path':relative.as_posix(),'sha256':sha(p),'source':source.as_posix() if source.exists() else None,'sourceSha256':sha(source) if source.exists() else None})
bag=read(R/'assets/resources/data/backpack-catalog.json')['items']
for name,kind,limit in [('图鉴武器','weapon',18),('图鉴衣服','outfit',8),('图鉴手镯','bracelet',13),('图鉴戒指','ring',13)]:
 atlas=read(R.parent/'传奇图鉴/AI索引'/f'{name}.json')['items'][:limit]
 actual=[x for x in bag if x['kind']==kind]
 assert [x['id'] for x in actual]==[x['game_id'] for x in atlas]
 for current,original in zip(actual,atlas):
  assert current['attack']==[int(x) for x in original['attributes'].get('攻击','0-0').split('-')]
  assert current['name']==original['name'] and current['rank']==original['rank']
  assert (R/'assets/resources'/(current['texture']+'.png')).exists()
for name in ['WeaponVfxTips','GongshaRegistration','GongshaEffect','CishaExtensionEffect','LiehuoEffect','SwordSkillEffects','SwordLightPalette','HeroBasicAttack','SkillEffectGeometry']:
 p=R/'assets/scripts'/f'{name}.ts';assert sha(p)==sha(D/'assets/scripts'/p.name),name
assert len(bag)==52
manifest={'version':'project-combat-20261101','resourceCount':len(records),'equipmentCount':len(bag),'resources':records}
(R/'resource-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(f'PASS: {len(records)} resources; approved bottom/top HUD PNGs verified; {len(overrides)} recorded hurt skeleton revisions, other art and 9 VFX/pose modules byte-identical; 52 atlas attack values verified')
