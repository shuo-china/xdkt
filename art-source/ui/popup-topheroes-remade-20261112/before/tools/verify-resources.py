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
active_pickup=R/'art-source/ui/pickup-feed-active.json'
if active_pickup.exists():
 pickup=read(R/read(active_pickup)['source'])
 for item in pickup.get('receipts',[pickup]):
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
original_pickup=R/'art-source/ui/pickup-original-reference-20261102/source.json'
if original_pickup.exists():
 for item in read(original_pickup)['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
active_nameplate=R/'art-source/ui/ground-nameplate-active.json'
if active_nameplate.exists():
 for item in read(R/read(active_nameplate)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
popup=read(R/'art-source/ui/backpack-common-popups-20261101/source.json')
for item in popup['receipts']:
 owned_ui[Path(item['runtime']).as_posix()]=(R/item['master'],item['sha256'])
active_category_icons=R/'art-source/ui/equipment-category-icons-active.json'
if active_category_icons.exists():
 for item in read(R/read(active_category_icons)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
active_recycle=R/'art-source/ui/equipment-recycle-active.json'
active_enhancement=R/'art-source/ui/equipment-enhancement-active.json'
if active_enhancement.exists():
 for item in read(R/read(active_enhancement)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
if active_recycle.exists():
 for item in read(R/read(active_recycle)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
active_character=R/'art-source/ui/character-panel-active.json'
skill_list_source=R/'art-source/ui/skill-list-expanded-20261105/source.json'
if skill_list_source.exists():
 for item in read(skill_list_source)['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
active_equipment_detail=R/'art-source/ui/equipment-detail-active.json'
active_backpack=R/'art-source/ui/backpack-active.json'
if active_backpack.exists():
 backpack_source=R/read(active_backpack)['source']
 backpack_generation=read(backpack_source)['generation']
 owned_ui[backpack_generation['runtime']]=(backpack_source.parent/backpack_generation['original'],backpack_generation['sha256'])
if active_equipment_detail.exists():
 for item in read(R/read(active_equipment_detail)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
active_membership_upgrade=R/'art-source/ui/membership-upgrade-active.json'
if active_membership_upgrade.exists():
 for item in read(R/read(active_membership_upgrade)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
active_bloodstone_upgrade=R/'art-source/ui/bloodstone-upgrade-active.json'
if active_bloodstone_upgrade.exists():
 for item in read(R/read(active_bloodstone_upgrade)['source'])['receipts']:
  owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
character_sources=[R/'art-source/ui/character-panel-installed-20261104/source.json']
if active_character.exists():
 character_sources.append(R/read(active_character)['source'])
 appearance_source=read(active_character).get('appearanceSource')
 if appearance_source:
  for item in read(R/appearance_source).get('iconReceipts',[]):
   owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
for character_source in set(character_sources):
 if character_source.exists():
  for item in read(character_source)['receipts']:
   owned_ui[item['runtime']]=(R/item['master'],item['sha256'])
character_background=R/'art-source/ui/character-mengzhong-backdrop-20261101/source.json'
if character_background.exists():
 current_background=read(character_background)
 owned_ui[current_background['runtime']]=(R/current_background['master'],current_background['sha256'])
weapon_redraw=R/'art-source/weapons/crimson-short-redraw-20261102/source.json'
owned_weapons={x['runtime']:(R/x['master'],x['sha256']) for x in read(weapon_redraw)['receipts']} if weapon_redraw.exists() else {}
drop_art=R/'art-source/effects/equipment-drop-pillar-20261102/source.json'
owned_drop={x['runtime']:(R/x['master'],x['sha256']) for x in read(drop_art)['receipts']} if drop_art.exists() else {}
owned_assets={**owned_ui,**owned_weapons,**owned_drop}
nine_active=R/'art-source/monsters/nine-map-rosters-active.json'
if nine_active.exists():
 for item in read(R/read(nine_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
fire_active=R/'art-source/monsters/fire-dragon-god-active.json'
if fire_active.exists():
 for item in read(R/read(fire_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
statue_active=R/'art-source/monsters/zuma-statue-active.json'
if statue_active.exists():
 for item in read(R/read(statue_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
bladesman_active=R/'art-source/monsters/demon-dragon-bladesman-active.json'
if bladesman_active.exists():
 for item in read(R/read(bladesman_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
woma_active=R/'art-source/monsters/woma-leader-active.json'
if woma_active.exists():
 for item in read(R/read(woma_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
magic_active=R/'art-source/monsters/magic-dragon-lord-active.json'
if magic_active.exists():
 for item in read(R/read(magic_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
zuma_active=R/'art-source/monsters/zuma-leader-active.json'
if zuma_active.exists():
 for item in read(R/read(zuma_active)['source'])['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
return_to_town_active=R/'art-source/ui/return-to-town-active.json'
if return_to_town_active.exists():
 registration=read(R/read(return_to_town_active)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
recovery_stones_active=R/'art-source/accessories/recovery-stones-active.json'
if recovery_stones_active.exists():
 registration=read(R/read(recovery_stones_active)['source'])
 assert read(R/'assets/resources/data/recovery-stones.json')==registration['catalog']
 for item in registration['receipts']:
  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
necklaces_active=R/'art-source/accessories/necklaces-active.json'
if necklaces_active.exists():
 active=read(necklaces_active)
 necklace_registrations=[read(R/p) for p in active.get('sources',[active['source']])]
 for registration in necklace_registrations:
  for item in registration['receipts']:
   owned_assets[item['runtime']]=(R/item['master'],item['sha256'])
spider_registration=R/'art-source/monsters/steel-fang-spider-active.json'
if spider_registration.exists():
 active=read(spider_registration)
 for source in active.get('sources',[active['source']]):
  registration=read(R/source)
  owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

centipede_registration=R/'art-source/monsters/evil-centipede-active.json'
if centipede_registration.exists():
 active=read(centipede_registration)
 for source in active.get('sources',[active['source']]):
  registration=read(R/source)
  owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

flower_registration=R/'art-source/monsters/flower-kiss-spider-active.json'
if flower_registration.exists():
 active=read(flower_registration)
 for source in active.get('sources',[active['source']]):
  registration=read(R/source)
  owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

worm_registration=R/'art-source/monsters/giant-worm-active.json'
if worm_registration.exists():
 registration=read(R/read(worm_registration)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

cave_roster_registration=R/'art-source/monsters/cave-five-active.json'
if cave_roster_registration.exists():
 registration=read(R/read(cave_roster_registration)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

desert_registration=R/'art-source/monsters/desert-four-active.json'
if desert_registration.exists():
 registration=read(R/read(desert_registration)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

sheep_registration=R/'art-source/monsters/sheep-active.json'
if sheep_registration.exists():
 registration=read(R/read(sheep_registration)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

snake_registration=R/'art-source/monsters/red-snake-active.json'
if snake_registration.exists():
 active_snake=read(snake_registration)
 for source in active_snake.get('sources',[active_snake['source']]):
  registration=read(R/source)
  owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

monster_review=R/'art-source/monsters/monster-review-active.json'
if monster_review.exists() and read(monster_review).get('attackSource'):
 registration=read(R/read(monster_review)['attackSource'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})

derived_icons=R/'art-source/weapons/inventory-icons-active.json'
if derived_icons.exists():
 registration=read(R/read(derived_icons)['source'])
 owned_assets.update({x['runtime']:(R/x['output'],x['sha256']) for x in registration['weapons']})
handheld_weapons=R/'art-source/weapons/handheld-active.json'
if handheld_weapons.exists():
 registration=read(R/read(handheld_weapons)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
# Apply the explicit native-coordinate size amendment after appearance receipts.
monster_size=R/'art-source/monsters/size-standard-active.json'
if monster_size.exists():
 registration=read(R/read(monster_size)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
 if read(monster_size).get('textureSource'):
  registration=read(R/read(monster_size)['textureSource'])
  owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
# The current five-action standard supersedes only the selected runtime skeletons.
monster_actions=R/'art-source/monsters/actions-active.json'
if monster_actions.exists():
 registration=read(R/read(monster_actions)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
 movement_source=read(monster_actions).get('movementSource')
 if movement_source:
  registration=read(R/movement_source)
  owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
# Deer raster-frame trial has its own immutable source receipts.
deer_frames=R/'art-source/monsters/deer-frame-active.json'
if deer_frames.exists():
 registration=read(R/read(deer_frames)['registration'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
# Default male character is an independently authored Project-only appearance.
# Current raster monsters supersede only their explicitly registered files.
# Masters are immutable content-addressed copies, not self-references to runtime.
frame_active=R/'art-source/monsters/frame-animation-active.json'
if frame_active.exists():
 for receipt in read(frame_active).get('dataReceipts',[]):
  owned_assets[receipt['runtime']]=(R/receipt['master'],receipt['sha256'])
 for monster in read(frame_active)['monsters'].values():
  for runtime,expected in monster['files'].items():
   master=monster.get('masters',{}).get(runtime)
   assert master, f'Missing immutable frame master: {runtime}'
   owned_assets[runtime]=(R/master,expected)
hero_appearance=R/'art-source/characters/default-appearance-active.json'
if hero_appearance.exists() and read(hero_appearance).get('enabled',True):
 registration=read(R/read(hero_appearance)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
inventory_icons=R/'art-source/ui/inventory-icons-active.json'
if inventory_icons.exists():
 registration=read(R/read(inventory_icons)['source'])
 owned_assets.update({x['runtime']:(R/x['master'],x['sha256']) for x in registration['receipts']})
assert sha(R/'assets/resources/data/popup-skin.json')==popup['manifestSha256'],'Popup slicing manifest changed'
for p in sorted((R/'assets/resources').rglob('*')):
 if not p.is_file():continue
 relative=p.relative_to(R);source=D/relative
 if relative.as_posix() in owned_assets:
  source,expected=owned_assets[relative.as_posix()]
  assert sha(p)==sha(source)==expected,f'Approved Project artwork changed: {relative}; master={source}'
 if p.suffix!='.meta' and relative.parts[2] in ['art','spine','audio']:
  assert source.exists(),relative
  override=overrides.get(relative.as_posix())
  if relative.as_posix() in owned_assets:
   assert sha(p)==sha(source)==owned_assets[relative.as_posix()][1]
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
 p=R/'assets/scripts'/f'{name}.ts';relative=p.relative_to(R).as_posix()
 if relative in owned_weapons:
  master,expected=owned_weapons[relative];assert sha(p)==sha(master)==expected,name
 else:assert sha(p)==sha(D/'assets/scripts'/p.name),name
necklaces=[x for x in bag if x['kind']=='necklace']
assert len(bag)==52+len(necklace_registrations)
presentation_fields={'texture','width','height','displayRotation','displayOffset','displayOffsetAdjustment','displayScale','iconCanvasSize','dropIconScale'} if inventory_icons.exists() else set()
assert [{k:v for k,v in x.items() if k not in presentation_fields} for x in necklaces]==[{k:v for k,v in r['item'].items() if k not in presentation_fields} for r in necklace_registrations]
for item,registration in zip(necklaces,necklace_registrations):
 assert item['attack']==registration['attackSource']['attack']
 source=registration['attackSource']
 if item['attack'] is None:
  assert source['status']=='unverified'
 else:
  stat=(R/registration['receipts'][0]['master']).parent/source.get('snapshot','classic-accessories.txt')
  assert source.get('marker',item['name']+' |\n') in stat.read_text(encoding='utf-8').replace('\r','')
manifest={'version':'project-combat-20261101','resourceCount':len(records),'equipmentCount':len(bag),'resources':records}
(R/'resource-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(f'PASS: {len(records)} resources; approved Project art including all {len(necklaces)} necklaces verified; {len(overrides)} recorded hurt skeleton revisions; other migrated art/pose modules byte-identical; 52 original atlas values plus sourced necklace attacks verified')
