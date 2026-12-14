const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {Battle}=require('../assets/scripts/Battle.ts');
const {cumulativeExperience}=require('../assets/scripts/WarriorProgression.ts');
const {EquipmentRecycleModel}=require('../assets/scripts/EquipmentRecycleModel.ts');
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const {SKILL_LIST_PREVIEW}=require('../assets/scripts/SkillListPreview.ts');
const rawConfig=require('../assets/resources/data/economy-config.json'),serverGiftCodes=require('../../server/src/data/gift-codes.json');
assert.equal(rawConfig.giftCodes,undefined,'Client economy-config.json must not bundle plaintext giftCodes');
const config={...rawConfig,giftCodes:serverGiftCodes},catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const data=require('../assets/resources/data/original.json'),arena=require('./fixtures/combat-arena.json');
// Price, reward and all-ten-membership scenarios below use a funded VIP 0 test character.
const funded={...config,initialGrant:{...config.initialGrant,gold:100000,yuanbao:100}};
function fixture(edit,legacy={},starting=funded){
 let now=Date.parse('2026-11-05T03:00:00Z'),raw=null,fail=false;
 const storage={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v;}};
 const create=()=>new EconomyStore(starting,catalog,stones,storage,legacy,ECONOMY_KEY,()=>now);
 let store=create();if(edit){const s=store.snapshot;edit(s);raw=JSON.stringify(s);store=create();}
 return {store,storage,reload:create,setFail:v=>fail=v,advance:n=>now+=n,setTime:n=>now=n,raw:()=>raw};
}
const rich=s=>{s.gold=1000000000;s.yuanbao=1000000;};
function instance(s,item,level=0){const i={instanceId:'eq-'+s.nextId++,catalogId:item.id,enhancement:level,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0},equipmentAffixes:[]};s.instances.push(i);return i;}
function unchanged(store,fn,pattern){const before=store.snapshot;assert.throws(fn,pattern);assert.deepEqual(store.snapshot,before);}
// A gift receipt and both reward amounts share one commit, including for pre-gift-code saves.
{
 const f=fixture(),store=f.store,stale=f.reload(),before=store.snapshot,original=f.raw();
 let updates=0;
 store.subscribe(()=>updates++);
 assert.equal(before.redeemedGiftCodes,undefined);
 unchanged(store,()=>store.redeemGiftCode('  '),/请输入礼包码/);
 unchanged(store,()=>store.redeemGiftCode('xdkt667'),/礼包码无效/);
 unchanged(store,()=>store.redeemGiftCode('constructor'),/礼包码无效/);
 f.setFail(true);
 unchanged(store,()=>store.redeemGiftCode('xdkt666'),/写入失败/);
 assert.equal(f.raw(),original);
 assert.equal(updates,0);
 f.setFail(false);
 assert.deepEqual(store.redeemGiftCode('  XdKt666  '),{gold:1000,yuanbao:10});
 const after={...before,gold:before.gold+1000,yuanbao:before.yuanbao+10,
  redeemedGiftCodes:['xdkt666'],revision:before.revision+1};
 assert.deepEqual(store.snapshot,after);
 const saved=f.raw(),restored=f.reload();
 assert.deepEqual(restored.snapshot,after);
 unchanged(store,()=>store.redeemGiftCode('xdkt666'),/已兑换/);
 unchanged(restored,()=>restored.redeemGiftCode('XDKT666'),/已兑换/);
 unchanged(stale,()=>stale.redeemGiftCode('xdkt666'),/另一窗口/);
 assert.equal(f.raw(),saved);
 assert.equal(updates,1);
 const reward=config.giftCodes.xdkt666;
 const otherCodes=['xdkt888','xdkt999','xdkt111','xdkt222','xdkt333','xdkt444','xdkt555','xdkt777'];
 for(const code of otherCodes){
  const wallet=restored.wallet;
  assert.deepEqual(restored.redeemGiftCode(code),reward);
  assert.deepEqual(restored.wallet,{gold:wallet.gold+reward.gold,yuanbao:wallet.yuanbao+reward.yuanbao});
 }
 const wallet=restored.wallet;
 assert.deepEqual(restored.redeemGiftCode('  19950424  '),{gold:2500,yuanbao:30});
 assert.deepEqual(restored.wallet,{gold:wallet.gold+2500,yuanbao:wallet.yuanbao+30});
 const reloaded=f.reload();
 assert.deepEqual(reloaded.snapshot,restored.snapshot);
 for(const code of ['xdkt666',...otherCodes,'19950424']){
  unchanged(reloaded,()=>reloaded.redeemGiftCode(code.toUpperCase()),/已兑换/);
 }
 for(const currency of ['gold','yuanbao']){
  const full=fixture(s=>{s[currency]=Number.MAX_SAFE_INTEGER;});
  unchanged(full.store,()=>full.store.redeemGiftCode('xdkt666'),/上限/);
  assert.deepEqual(full.reload().snapshot,full.store.snapshot);
 }
}
// The detail control protects one owned copy and commits through the normal save.
{
 const base=catalog.find(i=>i.tier==='入门'&&i.kind==='weapon');
 const f=fixture(s=>{instance(s,base);instance(s,base);}),store=f.store;
 const [first,second]=store.ownedItems.filter(item=>item.catalogId===base.id).slice(-2);
 f.setFail(true);
 unchanged(store,()=>store.setEquipmentLocked(first.id,true),/写入失败/);
 f.setFail(false);
 store.setEquipmentLocked(first.id,true);
 const locked=store.snapshot;
 store.setEquipmentLocked(first.id,true);
 assert.deepEqual(store.snapshot,locked);
 assert.equal(f.reload().ownedItem(first.id).locked,true);
 assert.equal(store.ownedItem(second.id).locked,false);
 unchanged(store,()=>store.recycle([first.id]),/锁定/);
 store.saveAutoRecycle({enabled:true,tiers:['入门']});
 assert.equal(store.ownedItem(first.id).locked,true);
 assert.equal(store.ownedItem(second.id),null);
 store.setEquipmentLocked(first.id,false);
 assert.equal(f.reload().ownedItem(first.id).locked,false);
 assert(store.isRecyclable(first.id));
 unchanged(store,()=>store.setEquipmentLocked(second.id,true),/未持有/);
}
// An explicitly unchecked option still permits both plain and affixed gear.
{
 const starter=catalog.find(i=>i.tier==='入门'&&i.kind==='weapon');
 let legacyId,exceptionalId;
 const f=fixture(s=>{
   instance(s,starter);
   instance(s,starter).shopPurchased=true;
   const protectedLock=instance(s,starter);protectedLock.locked=true;protectedLock.dropAffixesV5=[{stat:'attack',value:[0,1]}];
   const protectedEnhancement=instance(s,starter,2);protectedEnhancement.dropAffixesV5=[{stat:'attack',value:[0,1]}];
   instance(s,catalog.find(i=>i.tier==='沃玛'));
   const legacy=instance(s,starter);delete legacy.equipmentAffixes;legacy.weaponAffixes=[];legacy.naturalBonus={attack:[0,1]};legacyId=legacy.instanceId;
   const exceptional=instance(s,starter);
   exceptional.dropAffixesV5=[{stat:'attack',value:[0,1]}];exceptionalId=exceptional.instanceId;
 });
 const store=f.store,enabled={enabled:true,tiers:['入门'],keepExceptional:false},before=store.snapshot;
 assert.deepEqual(store.autoRecycle,{enabled:false,tiers:['入门','成长'],keepExceptional:true});
 assert.equal(store.autoRecycleCount({...enabled,keepExceptional:true}),2);
 assert.equal(store.autoRecycleCount(enabled),4);
 for(const invalid of [null,0,1,'false'])unchanged(store,()=>store.saveAutoRecycle({...enabled,keepExceptional:invalid}),/回收设置无效/);
 const ids=[...before.instances.slice(2,4).map(i=>i.instanceId),legacyId,exceptionalId],quote=store.recycleQuote(ids);
 for(const id of [legacyId,exceptionalId]){
  assert.equal(store.ownedItem(id).detail.hasNaturalBonus,true);
  assert.equal(store.isRecyclable(id),true);
  assert.ok(store.recycleQuote([id]).gold>0);
 }
 f.setFail(true);unchanged(store,()=>store.saveAutoRecycle(enabled),/写入失败/);
 f.setFail(false);
 const stale=f.reload();
 assert.deepEqual(store.saveAutoRecycle(enabled),{...quote,count:4});
 assert.equal(store.snapshot.revision,before.revision+1);
 assert.deepEqual(store.snapshot.instances,before.instances.filter(i=>!ids.includes(i.instanceId)));
 assert.deepEqual(store.wallet,{gold:before.gold+quote.gold,yuanbao:before.yuanbao+quote.yuanbao});
 assert.deepEqual(f.reload().autoRecycle,enabled);
 assert.ok([legacyId,exceptionalId].every(id=>!f.reload().ownedItem(id)));
 unchanged(stale,()=>stale.saveAutoRecycle(enabled),/另一窗口/);
 assert.equal(store.saveAutoRecycle(enabled).count,0);
 assert.equal(store.saveAutoRecycle({enabled:false,tiers:['沃玛']}).count,0);
 const manual=new EquipmentRecycleModel();
 const newAffixId=store.transaction(s=>{
  const item=store.addInstance(s,starter.id);
  item.dropAffixesV5=[{stat:'attack',value:[0,1]}];
  return item.instanceId;
 });
 manual.setItems(store.ownedItems,Object.values(store.equipped));
 assert.ok(manual.items.some(item=>item.id===newAffixId));
 assert.equal(manual.count,0);
 manual.toggleTier('入门');
 assert.ok(manual.has(newAffixId),'manual tier selection includes affixed gear');
 manual.clear();
 manual.toggle(newAffixId);
 assert.deepEqual(manual.selectedIds,[newAffixId]);
 const beforeManual=store.wallet,expectedManual=store.recycleQuote([newAffixId]);
 assert.deepEqual(store.recycle(manual.selectedIds),expectedManual);
 assert.deepEqual(store.wallet,{gold:beforeManual.gold+expectedManual.gold,yuanbao:beforeManual.yuanbao+expectedManual.yuanbao});
 assert.equal(f.reload().ownedItem(newAffixId),null);
}
// A pre-option save protects affixes even before the player visits settings.
{
 const starter=catalog.find(i=>i.tier==='入门'&&i.kind==='weapon');
 const oldSettings={enabled:true,tiers:['入门']};
 let plainId,legacyId,affixId;
 const f=fixture(s=>{
  s.autoRecycle=oldSettings;
  plainId=instance(s,starter).instanceId;
  const legacy=instance(s,starter);delete legacy.equipmentAffixes;
  legacy.weaponAffixes=[];legacy.naturalBonus={attack:[0,1]};legacyId=legacy.instanceId;
  const affixed=instance(s,starter);
  affixed.dropAffixesV5=[{stat:'attack',value:[0,1]}];affixId=affixed.instanceId;
 });
 const store=f.store;
 assert.deepEqual(store.autoRecycle,{...oldSettings,keepExceptional:true});
 const draft=store.autoRecycle;
 draft.tiers.length=0;draft.keepExceptional=false;
 assert.deepEqual(store.autoRecycle,{...oldSettings,keepExceptional:true});
 store.random=(_,stream)=>stream==='dropBonusRng' ? .90 : 0;
 const reward=store.claimKill('legacy-auto',0,'squareForest','deer');
 assert.ok(reward.items.some(id=>catalog.find(i=>i.id===id).tier==='入门'));
 assert.equal(reward.autoRecycled,undefined);
 assert.equal(store.autoRecycleCount(oldSettings),1);
 const quote=store.recycleQuote([plainId]);
 assert.deepEqual(store.saveAutoRecycle(oldSettings),{...quote,count:1});
 const restored=f.reload();
 assert.equal(restored.snapshot.autoRecycle.keepExceptional,true);
 assert.equal(restored.ownedItem(plainId),null);
 const manual=new EquipmentRecycleModel();
 manual.setItems(restored.ownedItems,Object.values(restored.equipped));
 manual.toggleTier('入门');
 for(const id of [legacyId,affixId])assert(manual.has(id));
 manual.clear();manual.toggle(legacyId);
 const manualQuote=restored.recycleQuote([legacyId]);
 assert.deepEqual(restored.recycle(manual.selectedIds),manualQuote);
 assert.equal(f.reload().ownedItem(legacyId),null);
 assert.ok(f.reload().ownedItem(affixId));
}
// Paired kills roll identical equipment/affixes; only checked tiers without protection are converted.
for(const multiplayer of [false,true])for(const [affixDraw,lineCount] of [[0,0],[.90,1],[.99,2],[.999,3]]){
 for(const allTiers of [false,true])for(const keepExceptional of [false,true]){
  const kept=fixture().store,auto=fixture().store;
  // Roll all eligible items in this fixture, including any independent loot.
  kept.random=auto.random=(_,stream)=>stream==='dropBonusRng'?affixDraw:0;
  const id='recycle-drop';
  const kill=store=>multiplayer?store.claimMultiplayerKill('squareForest','deer',id,id):store.claimKill(id,0,'squareForest','deer');
  const baseline=kill(kept);
  assert(baseline.items.length>0);
  const original=kept.snapshot.instances.slice(-baseline.items.length);
  assert(original.every(i=>i.dropAffixesV5.length===lineCount));
  const tierOf=i=>catalog.find(c=>c.id===i.catalogId).tier;
  const tiers=allTiers?config.tierOrder:[tierOf(original[0])];
  auto.saveAutoRecycle({enabled:true,tiers,keepExceptional});
  const before=auto.wallet, retained=auto.snapshot.instances;
  const shouldRecycle=i=>tiers.includes(tierOf(i))&&(!keepExceptional||!lineCount);
  const selected=original.filter(shouldRecycle), other=original.filter(i=>!shouldRecycle(i));
  const quote=kept.recycleQuote(selected.map(i=>i.instanceId));
  const result=kill(auto);
  assert.deepEqual(result.items,other.map(i=>i.catalogId));
  assert.deepEqual(result.autoRecycled,selected.length?{...quote,items:selected.map(i=>i.catalogId)}:undefined);
  assert.deepEqual([result.gold,result.yuanbao],[baseline.gold+quote.gold,baseline.yuanbao+quote.yuanbao]);
  assert.deepEqual(auto.wallet,{gold:before.gold+result.gold,yuanbao:before.yuanbao+result.yuanbao});
  assert.deepEqual(auto.snapshot.instances,[...retained,...other]);
  assert.equal(kill(auto),null);
 }
}
// Even with every tier enabled, a paralysis ring stays in the bag until manually recycled.
{
 const f=fixture(),store=f.store,settings={enabled:true,tiers:config.tierOrder};
 store.saveAutoRecycle(settings);
 store.random=()=>0;
 const drop=store.claimKill('paralysis-ring-recycle',0,'scorchingCanyon','fireDragonGod');
 assert.ok(drop.items.includes('ring-paralysis'));
 const ring=store.ownedItems.find(item=>item.catalogId==='ring-paralysis');
 assert.deepEqual(store.saveAutoRecycle(settings),{count:0,gold:0,yuanbao:0});
 const before=store.wallet,price={gold:200000,yuanbao:2000};
 assert.deepEqual(store.recycleQuote([ring.id]),price);
 assert.deepEqual(store.recycle([ring.id]),price);
 const restored=f.reload();
 assert.equal(restored.ownedItem(ring.id),null);
 assert.deepEqual(restored.wallet,{gold:before.gold+price.gold,yuanbao:before.yuanbao+price.yuanbao});
}
// Travel payments use the same persistent transaction and rollback rules.
{const t=fixture(s=>{s.gold=250;});t.store.spendTravelGold(200);assert.equal(t.reload().wallet.gold,50);unchanged(t.store,()=>t.store.spendTravelGold(51),/金币不足/);unchanged(t.store,()=>t.store.spendTravelGold(-1),/费用无效/);t.setFail(true);unchanged(t.store,()=>t.store.spendTravelGold(10),/写入失败/);}
// One grant, migration of worn instances only, and no catalog-to-inventory shortcut.
{
 const f=fixture(), before=f.store.snapshot;
 f.setFail(true);unchanged(f.store,()=>f.store.recordDefeat(),/写入失败/);
 f.setFail(false);f.store.recordDefeat();f.store.recordDefeat();
 assert.deepEqual(f.reload().snapshot,{...before,revision:before.revision+1,pendingDefeat:true});
 f.setFail(true);unchanged(f.store,()=>f.store.spendRevival(),/写入失败/);
 f.setFail(false);f.store.spendRevival();
 assert.deepEqual(f.reload().snapshot,{...before,revision:before.revision+2,yuanbao:before.yuanbao-65});
 f.store.recordDefeat();const returning=f.reload();returning.finishTownRecovery();returning.finishTownRecovery();
 assert.deepEqual(f.reload().snapshot,{...before,revision:before.revision+4,yuanbao:before.yuanbao-65});
 const poor=fixture(s=>{s.yuanbao=64;});poor.store.recordDefeat();
 unchanged(poor.store,()=>poor.store.spendRevival(),/钻石不足/);assert.ok(poor.reload().pendingDefeat);
}
let f=fixture(null,{},config),e=f.store;assert.deepEqual(e.wallet,{gold:0,yuanbao:0});assert.equal(e.vip,0);assert.equal(e.ownedItems.length,2);assert.deepEqual(e.snapshot.skills,{gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0});assert.equal(e.stone,1);
assert.deepEqual(f.reload().snapshot,e.snapshot);
{
 const starters=Object.entries(e.equipped),model=new EquipmentRecycleModel();
 model.setItems(e.ownedItems,Object.values(e.equipped));
 assert.equal(model.items.length,0);
 for(const [slot,id] of starters){
  assert.equal(e.isRecyclable(id),false);
  unchanged(e,()=>e.recycle([id]),/佩戴/);
  e.equip(slot,null);
  assert.equal(e.isRecyclable(id),true);
 }
 model.setItems(e.ownedItems,Object.values(e.equipped));
 model.toggleTier('入门');
 assert.deepEqual(new Set(model.selectedIds),new Set(starters.map(([,id])=>id)));
 const beforeStarterIds=new Set(e.ownedItems.map(i=>i.catalogId));
 const reward={gold:config.recycle.filter(r=>beforeStarterIds.has(r.itemId)).reduce((sum,r)=>sum+r.gold,0),yuanbao:0};
 assert.deepEqual(e.recycleQuote(model.selectedIds),reward);
 assert.deepEqual(e.recycle(model.selectedIds),reward);
 const restored=f.reload();
 assert.deepEqual(restored.wallet,{gold:reward.gold,yuanbao:reward.yuanbao});
 assert.equal(restored.ownedItems.length,0);
 unchanged(restored,()=>restored.recycle(model.selectedIds),/未持有/);
}
const ring=catalog.find(i=>i.kind==='ring');f=fixture(null,{ringLeft:ring.id,ringRight:ring.id});assert.equal(f.store.ownedItems.length,4);
const importedRings=f.store.ownedItems.filter(i=>i.catalogId===ring.id);
assert.equal(new Set(importedRings.map(i=>i.id)).size,2);
assert.equal(f.store.equipped.ringLeft,undefined);assert.equal(f.store.equipped.ringRight,undefined);
assert.ok(importedRings.every(i=>f.store.isRecyclable(i.id)));
// Resume an old bag whose starters were already taken off. Exercise every catalog price and keep a locked duplicate.
{
 let lockedId;
 const old=fixture(s=>{
  s.equipped={};
  for(const starter of s.instances)starter.protected=true;
  for(const item of catalog)if(!s.instances.some(i=>i.catalogId===item.id))instance(s,item);
  const locked=instance(s,ring);locked.locked=true;lockedId=locked.instanceId;
 },{},config);
 const store=old.store,model=new EquipmentRecycleModel();
 model.setItems(store.ownedItems,Object.values(store.equipped));
 for(const tier of config.tierOrder)model.toggleTier(tier);
 assert.deepEqual(new Set(model.items.map(i=>i.catalogId)),new Set(catalog.map(i=>i.id)));
 const special=model.items.find(i=>i.catalogId==='ring-paralysis');
 assert(!model.has(special.id));
 model.toggle(special.id);
 assert.equal(model.count,catalog.length);
 assert.ok(model.selectedIds.every(id=>store.isRecyclable(id)));
 assert.equal(store.isRecyclable(lockedId),false);
 unchanged(store,()=>store.recycle([...model.selectedIds,lockedId]),/锁定/);
 const expected=config.recycle.reduce((total,row)=>({gold:total.gold+row.gold,yuanbao:total.yuanbao+row.yuanbao}),{gold:0,yuanbao:0});
 assert.deepEqual(store.recycleQuote(model.selectedIds),expected);
 assert.deepEqual(store.recycle(model.selectedIds),expected);
 const restored=old.reload();
 assert.deepEqual(restored.wallet,{gold:expected.gold,yuanbao:expected.yuanbao});
 assert.deepEqual(restored.ownedItems.map(item=>item.id),[lockedId]);
}
// Every ordinary item becomes wearable at its exact character level, even with no qualifying attack stat.
for(const item of catalog){
 const slot=item.kind==='ring'?'ringRight':item.kind==='bracelet'?'braceletLeft':item.kind;
 let id;
 const fx=fixture(s=>{
  s.experienceMilli=Math.max(0,cumulativeExperience(item.requiredLevel)-1)*1000;
  id=instance(s,item,3).instanceId;
 });
 const store=fx.store;
 assert.equal(store.ownedItem(id).requiredLevel,item.requiredLevel,item.name);
 if(item.requiredLevel>1){
  assert.equal(store.characterLevel,item.requiredLevel-1);
  const raw=fx.raw();
  unchanged(store,()=>store.equip(slot,id),new RegExp('人物达到'+item.requiredLevel+'级'));
  assert.equal(fx.raw(),raw);
  store.claimKill('wear-level',0,'squareForest','deer');
 }
 assert.equal(store.characterLevel,item.requiredLevel);
 store.equip(slot,id);
 assert.equal(fx.reload().equipped[slot],id,item.name);
}
let oldId;
f=fixture(s=>{
 const sword=catalog.find(i=>i.name==='天龙圣剑');
 oldId=instance(s,sword,7).instanceId;s.equipped.weapon=oldId;
 s.experienceMilli=cumulativeExperience(sword.requiredLevel-1)*1000;
});
assert.equal(f.store.equipped.weapon,undefined);
assert.equal(f.store.ownedItem(oldId).detail.enhancementLevel,7);
assert.deepEqual(f.reload().snapshot,f.store.snapshot);
// A funded character can learn each skill at its unlock level in isolation.
const learning=config.skills.filter(r=>r.fromLevel===0);
for(const row of learning){
 f=fixture(s=>{rich(s);for(const id of Object.keys(s.skills))s.skills[id]=4;s.skills[row.skillId]=0;s.experienceMilli=(cumulativeExperience(row.requiredCharacterLevel)-1)*1000;});e=f.store;
 assert.equal(e.characterLevel,row.requiredCharacterLevel-1);unchanged(e,()=>e.upgradeSkill(row.skillId),new RegExp('角色'+row.requiredCharacterLevel+'级'));
 f=fixture(s=>{rich(s);s.experienceMilli=cumulativeExperience(row.requiredCharacterLevel)*1000;});e=f.store;assert.equal(e.characterLevel,row.requiredCharacterLevel);
 e.upgradeSkill(row.skillId);assert.equal(e.level(row.skillId),1);assert.equal(f.reload().level(row.skillId),1);
 assert.ok(learning.filter(other=>other!==row).every(other=>e.level(other.skillId)===0));
}
const gate=learning.find(r=>r.skillId==='liehuo').requiredCharacterLevel;
f=fixture(s=>{rich(s);s.experienceMilli=(cumulativeExperience(gate)-1)*1000;});e=f.store;assert.match(e.skillRequirement('liehuo'),/角色/);e.claimKill('level-boundary',0,'squareForest','deer');assert.equal(e.characterLevel,gate);assert.equal(e.skillRequirement('liehuo'),'');
// Existing learned skills stay usable/upgradable; no level migration or currency reset.
f=fixture(s=>{rich(s);s.skills.zhuri=1;});e=f.store;e.upgradeSkill('zhuri');assert.equal(e.level('zhuri'),2);
// Total costs, level caps, cast-free data, insufficient/stale level rollback.
f=fixture(s=>{rich(s);s.experienceMilli=cumulativeExperience(Math.max(...learning.map(r=>r.requiredCharacterLevel)))*1000;});e=f.store;const wallet=e.wallet;
for(const row of learning)while(e.level(row.skillId)<4)e.upgradeSkill(row.skillId);
assert.equal(wallet.gold-e.wallet.gold,987_750);assert.equal(wallet.yuanbao-e.wallet.yuanbao,9_876);unchanged(e,()=>e.upgradeSkill('zhuri'),/满级/);
assert.ok(config.skills.every(r=>r.castGold===0&&r.castYuanbao===0));
for(const row of config.skills){
 const effectBps=row.triggerChanceBps??row.damageMultiplierBps;
 assert.equal(effectBps%100,0,row.name+' '+row.toLevel+' 级应使用整数百分比');
}
for(const {id} of SKILL_LIST_PREVIEW){
 for(let rank=1;rank<=config.skillLevelCap;rank++){
  const row=e.skillRow(id,rank);
  assert(row&&row.gold>0&&row.yuanbao>=0);
 }
}
const gongshaXp=cumulativeExperience(learning.find(row=>row.skillId==='gongsha').requiredCharacterLevel)*1000;
f=fixture(s=>{s.experienceMilli=gongshaXp;});e=f.store;e.upgradeSkill('gongsha',0);unchanged(e,()=>e.upgradeSkill('gongsha',0),/已变更/);
f=fixture(s=>{s.experienceMilli=gongshaXp;s.gold=0;s.yuanbao=0;});unchanged(f.store,()=>f.store.upgradeSkill('gongsha'),/金币不足/);unchanged(f.store,()=>f.store.upgradeMembership(),/金币不足/);
// VIP and bloodstone values/caps and save failure commit boundary.
f=fixture(rich);e=f.store;const before=e.wallet;
const vipMap={id:'vip-combat',width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],deerSpawns:[{x:1,y:0}],obstacles:[],seed:1};
const vipBattle=new Battle(data,vipMap);
vipBattle.attachEconomy(e,vipMap,false);
vipBattle.applyEquipment([{economyItem:true,attributes:{attack:[25,25],criticalRateBps:250}}]);
vipBattle.random=()=>.04;
const stopVipRefresh=e.subscribe(()=>vipBattle.refreshEconomy());
const baseSpeed=vipBattle.hero.speed,monsterSpeed=vipBattle.units[1].speed;
const vipExperience = [10,15,20,30,40,50,60,70,85,100];
let baseDamage;
for(let level=0;level<=vipExperience.length;level++){
 const monsterBonus=0,moveBonus=level*500,criticalBonus=level*300;
 if(level){
  const quote=e.nextMembership;
  assert.deepEqual([quote.monsterDamageBonusBps,quote.moveSpeedBonusBps,quote.criticalRateBonusBps],[monsterBonus,moveBonus,criticalBonus]);
  assert.equal(e.upgradeMembership(),level);
  const {attackSpeedBonusBps,experienceBonusBps,equipmentDropBonusBps}=e.membershipBonus;
  assert.deepEqual([attackSpeedBonusBps,experienceBonusBps,equipmentDropBonusBps],[level*500,vipExperience[level-1]*100,level*1000]);
 }
 assert.deepEqual(f.reload().membershipBonus,e.membershipBonus);
 assert.equal(e.membershipBonus.criticalRateBonusBps,criticalBonus);
 assert.equal(vipBattle.characterAttributes.criticalRateBps,250+criticalBonus);
 assert.equal(vipBattle.characterAttributes.monsterDamageBonusBps,monsterBonus);
 assert.equal(vipBattle.characterAttributes.moveSpeedBonusBps,moveBonus);
 const speed=baseSpeed*(10000+moveBonus)/10000;
 assert.equal(vipBattle.hero.speed,speed);
 vipBattle.restart();
 assert.equal(vipBattle.hero.speed,speed);
 assert.equal(vipBattle.units[1].speed,monsterSpeed);
 vipBattle.setInput(-1,0);vipBattle.step();vipBattle.setInput(0,0);
 assert.ok(Math.abs(vipBattle.hero.x+speed*vipBattle.stepMs/1000)<1e-8);
 const deer=vipBattle.units[1];
 deer.hp=deer.maxHp=1000;
 vipBattle.hero.target=deer.id;
 let hit;
 for(let tick=0;tick<100&&!hit;tick++){
  vipBattle.step();
  hit=vipBattle.events.find(event=>event.type==='hit'&&event.unit===vipBattle.hero.id);
 }
 assert.ok(hit?.amount>0);
 assert.equal(hit.critical,level>0,'A 4% roll becomes critical when VIP 1 raises the equipped chance from 2.5% to 5.5%');
 if(level===0)baseDamage=hit.amount;
 assert.equal(hit.amount,Math.floor(baseDamage*(level>0?2:1)*(10000+monsterBonus)/10000));
}
// Compare a monster and a second player with identical defenses at VIP 10.
const attacker={...vipBattle.hero,attrs:{...vipBattle.hero.attrs,3:40}};
const player={...vipBattle.hero,id:2,hp:1000,defenseRange:[10,10]};
const monster={...vipBattle.units[1],hp:1000,defenseRange:[10,10]};
vipBattle.applyHit(attacker,player,{dmg:10000});
vipBattle.applyHit(attacker,monster,{dmg:10000});
assert.equal(player.hp,940);
assert.equal(monster.hp,940);
monster.defenseRange=[100,100];
vipBattle.applyHit(attacker,monster,{dmg:10000});
assert.equal(monster.hp,940,'Fully blocked damage stays zero');
vipBattle.applyEquipment([{economyItem:true,attributes:{criticalRateBps:9500}}]);
assert.equal(vipBattle.characterAttributes.criticalRateBps,10000);
vipBattle.applyEquipment([]);
assert.equal(vipBattle.characterAttributes.criticalRateBps,3000);
stopVipRefresh();
assert.deepEqual(e.wallet,{gold:before.gold-9_269_700,yuanbao:before.yuanbao-100_722});
unchanged(e,()=>e.upgradeMembership(),/满级/);for(let n=1;n<8;n++)e.upgradeStone();assert.equal(e.stoneItem.attributes.hpRegenMilli,28000);unchanged(e,()=>e.upgradeStone(),/满级/);
f=fixture(s=>{rich(s);s.experienceMilli=gongshaXp;});f.setFail(true);unchanged(f.store,()=>f.store.upgradeSkill('gongsha'),/写入失败/);f.setFail(false);f.store.upgradeSkill('gongsha');
const stale=f.reload();f.store.upgradeSkill('gongsha');unchanged(stale,()=>stale.upgradeSkill('gongsha'),/另一窗口/);
// Instance ownership, two hands, exact recycling and no replay.
let ids=[];f=fixture(s=>{rich(s);s.experienceMilli=cumulativeExperience(ring.requiredLevel)*1000;for(const tier of config.tierOrder)ids.push(instance(s,catalog.find(i=>i.kind==='ring'&&i.tier===tier)).instanceId);});e=f.store;
e.equip('ringLeft',ids[0]);e.equip('ringRight',ids[0]);assert.equal(e.equipped.ringLeft,undefined);assert.equal(e.equipped.ringRight,ids[0]);unchanged(e,()=>e.recycle([ids[0]]),/佩戴/);e.equip('ringRight',null);
unchanged(e,()=>e.recycle([ids[0],ids[0]]),/重复/);const quote=e.recycleQuote(ids),money=e.wallet;e.recycle(ids);assert.deepEqual(e.wallet,{gold:money.gold+quote.gold,yuanbao:money.yuanbao+quote.yuanbao});unchanged(e,()=>e.recycle(ids),/未持有/);
// Above +10 remains upgradeable; historical credits still pay upgrades after transfers are removed.
let source,target;f=fixture(s=>{rich(s);s.activePlayMs=540000000;s.experienceMilli=12566680000;s.enhancementRng=1;source=instance(s,catalog.find(i=>i.kind==='weapon'&&i.tier==='天龙'),10).instanceId;target=instance(s,catalog.find(i=>i.kind==='weapon'&&i.tier==='入门')).instanceId;});e=f.store;
assert.deepEqual(e.projectInstance(e.snapshot.instances.find(i=>i.instanceId===source),0).attack,[8,52]);
assert.equal(e.enhancementQuote(source).toLevel,11);const enhanced=e.enhance(source,10);assert.equal(enhanced.success,true);assert.equal(enhanced.toLevel,11);
assert.deepEqual(e.ownedItem(source).attack,[8,63]);assert.equal(e.enhancementQuote(source).toLevel,12);
const model=new EquipmentRecycleModel();model.setItems(e.ownedItems,Object.values(e.equipped));
model.toggleTier('天龙');assert.equal(model.count,0);assert.equal(model.tierState('天龙'),'checked');
model.toggle(source);model.toggleTier('天龙');assert.equal(model.tierState('天龙'),'empty');assert.deepEqual(model.selectedIds,[source]);
model.toggleTier('入门');assert.deepEqual(new Set(model.selectedIds),new Set([source,target]));
const w=e.wallet;assert.equal(e.transfer,undefined);assert.equal(e.transferQuote,undefined);assert.equal(config.enhancementTransferEnabled,false);
const em=new EquipmentEnhancementModel();em.setItems(e.ownedItems);em.select(source);assert.equal(em.preview('legacy',e).configured,true);
const recycle=e.recycleQuote(model.selectedIds);assert.deepEqual(e.recycle(model.selectedIds),recycle);
assert.deepEqual(f.reload().wallet,{gold:w.gold+recycle.gold,yuanbao:w.yuanbao+recycle.yuanbao});
// Old ten-level saves migrate exactly once, preserving paid currency, ownership and combat effect milestones.
for(let oldLevel=1;oldLevel<=10;oldLevel++){
 f=fixture(s=>{delete s.skillRulesVersion;for(const id of Object.keys(s.skills))s.skills[id]=oldLevel;s.gold=12345;s.yuanbao=67;});e=f.store;
 const expected=oldLevel===1?1:oldLevel<=4?2:oldLevel<=7?3:4;assert.equal(e.snapshot.skillRulesVersion,2);
 for(const id of Object.keys(e.snapshot.skills))assert.equal(e.level(id),expected);
 assert.deepEqual(e.wallet,{gold:12345,yuanbao:67});assert.equal(e.snapshot.revision,1);assert.deepEqual(f.reload().snapshot,e.snapshot);assert.equal(e.ownedItems.length,2);
}
// Already paid transfer credit remains valid, without reviving the removed transfer API.
f=fixture(s=>{s.instances[0].credit={gold:50000,yuanbao:0};});e=f.store;const credited=e.ownedItems[0].id,creditedWallet=e.wallet;
assert.equal(e.enhancementQuote(credited).fullGold,62);assert.equal(e.enhancementQuote(credited).gold,0);e.enhance(credited);assert.deepEqual(e.wallet,creditedWallet);assert.equal(e.snapshot.instances[0].credit.gold,49938);
// Invalid current saves cannot evade the cap by writing an above-cap skill.
assert.throws(()=>fixture(s=>{s.skills.gongsha=5;}),/存档无法读取/);
// Future bosses are inactive. Current ordinary white boar is not B1.
f=fixture();e=f.store;assert.equal(e.rewardPlan('lostDesert','whiteBoar').boss,undefined);assert.equal(e.rewardPlan('womaForestTemple','womaLeader').boss.id,'B2');assert.equal(e.rewardPlan('mengzhong','womaLeader'),null);
// Boss receipts retain full rewards beyond 24 kills; old daily counters have no effect.
const womaReward=e.rewardPlan('womaForestTemple','womaLeader').reward;
const dragonReward=e.rewardPlan('demonDragonWasteland','magicDragonLord').reward;
let receipts=[];for(let n=0;n<30;n++)receipts.push(e.claimKill('spawn-'+n,0,n%2?'demonDragonWasteland':'womaForestTemple',n%2?'magicDragonLord':'womaLeader'));
for (const [index, r] of receipts.entries()) {
 const reward=index%2?dragonReward:womaReward;
 assert.ok(r.gold>=reward.goldMin&&r.gold<=reward.goldMax&&r.yuanbao>=reward.yuanbaoMin&&r.yuanbao<=reward.yuanbaoMax&&new Set(r.items).size===r.items.length);
}
assert.ok(receipts.some(r=>r.items.length===0),'Boss drops are not guaranteed');assert.equal(e.claimKill('spawn-0',0,'womaForestTemple','womaLeader'),null);
assert.equal(f.reload().claimKill('spawn-0',1,'womaForestTemple','womaLeader'),null);f.advance(1200000);const repeat=e.claimKill('spawn-0',1,'womaForestTemple','womaLeader');assert.ok(repeat.gold>=womaReward.goldMin&&repeat.gold<=womaReward.goldMax);assert.ok(repeat.yuanbao>=womaReward.yuanbaoMin&&repeat.yuanbao<=womaReward.yuanbaoMax);
f.setTime(Date.parse('2026-11-05T16:00:00Z'));const next=e.claimKill('next-day',0,'womaForestTemple','womaLeader');assert.ok(next.gold>=womaReward.goldMin&&next.yuanbao>=womaReward.yuanbaoMin);
f.setTime(Date.parse('2026-11-04T16:00:00Z'));assert.equal(e.claimKill('next-day',1,'womaForestTemple','womaLeader'),null);
// Fractional VIP XP survives reload; full rewards add actual owned items, never stones/pending gear.
f=fixture(s=>{s.vip=1;s.rng=123;});e=f.store;const normal=e.rewardPlan('noviceCamp','deer').normal;
let drops=0;for(let n=0;n<1000;n++){const r=e.claimKill('deer',n,'noviceCamp','deer');assert.ok(r.gold>=180&&r.gold<=260);assert.equal(r.yuanbao,0);drops+=r.items.length;f.advance(normal.proposedRespawnMs);}
assert.equal(e.totalExperience,5500);assert.equal(f.reload().totalExperience,5500);assert.ok(drops>50&&drops<115);assert.equal(e.ownedItems.length,2+drops);
const unboosted = fixture().store.claimKill('xp-baseline',0,'squareForest','deer');
const maxVip = fixture(s=>{s.vip=10;}).store.claimKill('xp-max-vip',0,'squareForest','deer');
assert.equal(maxVip.experience,unboosted.experience*2);
assert.ok(e.ownedItems.every(i=>i.kind!=='bloodstone'&&!config.recycle.find(r=>r.itemId===i.catalogId).attributePending));
// Battle pipeline: one atomic receipt, persistent boss restoration, real wall-clock respawn, debug exclusion.
const map={...arena,id:'womaForestTemple',heroSpawn:{x:0,y:0},chickenSpawns:[],deerSpawns:[],redSnakeSpawns:[],womaLeaderSpawns:[{x:2,y:0}]};
f=fixture();e=f.store;let b=new Battle(data,map);b.attachEconomy(e,map);b.applyEquipment([...e.ownedItems,e.stoneItem]);const targetUnit=b.units[1];
const lethalAttack=targetUnit.maxHp+(targetUnit.defenseRange?.[1]??0);
b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:lethalAttack}},targetUnit,{dmg:10000});const death=b.events.find(r=>r.type==='death');assert.ok(death.reward);assert.equal(e.totalExperience,womaReward.experience);
b.restart();assert.equal(b.units[1].hp,0);let restored=new Battle(data,map);restored.attachEconomy(f.reload(),map);assert.equal(restored.units[1].hp,0);
f.advance(540000-1);restored.step();assert.equal(restored.units[1].hp,0);f.advance(1);restored.step();assert.equal(restored.units[1].hp,restored.units[1].maxHp);
const debug=new Battle(data,map);debug.attachEconomy(e,map,false);const saved=e.snapshot;debug.applyHit({...debug.hero,attrs:{...debug.hero.attrs,3:10000}},debug.units[1],{dmg:10000});assert.deepEqual(e.snapshot,saved);
// Learned skill gates and level multipliers change actual attack events; casts don't spend money.
function skillHits(id,level,random,{weapon,affixes,vip=0,defense=0}={}){
 const {store}=fixture(save=>{
  save.skills[id]=level;
  save.vip=vip;
  if(weapon){
   save.experienceMilli=cumulativeExperience(60)*1000;
   const owned=instance(save,weapon);
   delete owned.equipmentAffixes;owned.weaponAffixes=affixes;
   save.equipped.weapon=owned.instanceId;
  }
 });
 const field={...map,id:'noviceCamp',womaLeaderSpawns:[],deerSpawns:[{x:1,y:0},{x:2.5,y:0}]};
 const battle=new Battle(data,field);
 battle.attachEconomy(store,field,false);
 if(weapon)battle.applyEquipment(Object.values(store.equipped).map(itemId=>store.ownedItem(itemId)));
 else battle.attackRange=[40,40];
 battle.random=random;
 battle.hero.target=1;
 for(const deer of battle.units.slice(1)){
  deer.hp=deer.maxHp=1000;
  deer.alert=deer.speed=0;
  deer.defenseRange=[defense,defense];
 }
 const wallet=store.wallet;
 let hits=[];
 for(let tick=0;tick<80&&!hits.length;tick++){
  battle.step();
  hits=battle.events.filter(event=>event.type==='hit'&&event.unit===battle.hero.id);
 }
 assert.ok(hits.length,id+' did not hit');
 for(const hit of hits){
  const target=battle.units[hit.target];
  assert.equal(target.maxHp-target.hp,hit.amount,id+' HP lost');
 }
 assert.deepEqual(store.wallet,wallet);
 return hits;
}
for(const [id,level,roll,amount] of [
 ['gongsha',1,.2499,43],['gongsha',1,.25,40],['gongsha',2,.4999,46],['gongsha',3,.7499,49],['gongsha',4,.9999,52],['liehuo',1,.5,56],
 ['liehuo',4,.5,104],['kaitian',4,.5,128],['zhuri',4,.5,88],
]){
 const [hit]=skillHits(id,level,()=>roll);
 assert.equal(hit.amount,amount,id);
 assert.equal(hit.critical,false,id);
}
// At VIP 4, equipment and membership give 13% critical chance and 208% critical damage. The bestiary is empty.
const skillGear={weapon:catalog.find(item=>item.name==='赤血魔剑'),vip:4,affixes:[
 {stat:'criticalRateBps',value:100},{stat:'criticalDamageBps',value:400},{stat:'criticalDamageBps',value:400}]};
for(const [id,targets,normal,critical] of [
 ['gongsha',[1],29,60],['cisha',[1,2],17,35],['liehuo',[1],52,108],
 ['kaitian',[1,2],65,135],['zhuri',[1,2],43,89],
]){
 for(const [roll,defense,didCrit,amount] of [[.1299,5,true,critical],[.13,5,false,normal],[0,1000,false,0]]){
  const rolls=[0,.5,roll,.5,roll];
  const hits=skillHits(id,4,()=>rolls.shift(),{...skillGear,defense});
  assert.deepEqual(hits.map(h=>[h.target,h.critical,h.amount]),targets.map(t=>[t,didCrit,amount]),id);
 }
 if(targets.length>1){
  // Attack roll, then a defense roll and a separate critical roll for each enemy.
  const rolls=[0,.5,.13,.5,.1299];
  const hits=skillHits(id,4,()=>rolls.shift(),{...skillGear,defense:5});
  assert.deepEqual(hits.map(h=>[h.target,h.critical,h.amount]),[[1,false,normal],[2,true,critical]],id);
 }
}
console.log('PASS all five learned sword skills: combined equipment/VIP critical chance, per-target HP and blocked hits');
f=fixture();b=new Battle(data,{...map,womaLeaderSpawns:[]});b.attachEconomy(f.store,map,false);assert.deepEqual(b.enabled,{kaitian:false,zhuri:false,liehuo:false});b.applyEquipment([f.store.stoneItem]);b.hero.hp=10;for(let i=0;i<20;i++)b.step();assert.equal(b.hero.hp,11);
// Crystal's default warrior stats are used in the live economy, including across level-up and reload.
const {crystalWarriorBaseStats}=require('../assets/scripts/WarriorProgression.ts');
for(const [level,hp,attack,defense] of [[1,18,0,0],[2,24,0,0],[5,44,1,0],[7,60,1,1],[40,674,8,5]])
 assert.deepEqual(crystalWarriorBaseStats(level),{maxHp:hp,attack:[attack,attack],defense:[0,defense]});
f=fixture(s=>{s.experienceMilli=(cumulativeExperience(5)-5)*1000;});b=new Battle(data,map);b.attachEconomy(f.store,map,false);
b.applyEquipment([{economyItem:true,attack:[2,3],attributes:{defense:[1,2],maxHp:10}}]);
assert.equal(b.progression.level,4);assert.equal(b.hero.maxHp,46);b.hero.hp=20;
f.store.claimKill('growth',0,'noviceCamp','deer');b.refreshEconomy();
assert.equal(b.progression.level,5);assert.equal(b.hero.maxHp,54);assert.equal(b.hero.hp,28);
assert.deepEqual(b.characterAttributes.attackRange,[3,4]);assert.deepEqual(b.characterAttributes.defenseRange,[1,2]);
restored=new Battle(data,map);restored.attachEconomy(f.reload(),map,false);assert.equal(restored.progression.level,5);assert.equal(restored.hero.maxHp,44);
f=fixture(s=>{s.experienceMilli=cumulativeExperience(40)*1000;});restored=new Battle(data,map);restored.attachEconomy(f.store,map,false);
assert.equal(restored.hero.maxHp,674);assert.equal(restored.hero.hp,674);
console.log('PASS economy: migration, 20 skill rows, VIP/stone caps, atomic rollback, stale tabs, instances/recycle, enhancement/legacy credits, 1000 deterministic rewards, daily limits/timezones, boss persistence, actual battle multipliers and recovery; ordinary drops='+drops);
// Weapons add one point to their attack maximum. Existing non-weapon levels retain their original growth.
const {equipmentDetailRows}=require('../assets/scripts/EquipmentDetailModel.ts');
for(const item of catalog)for(const level of [0,1,2,3,4,5,6,10,11,20,50,100,1000]){
 const projected=e.projectInstance({catalogId:item.id,instanceId:'precision-test',enhancement:level,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}});
 for(const row of equipmentDetailRows(projected,'legacy')){
  if(!['attack','defense','maxHp'].includes(row.key))continue;
  const base=[row.base].flat(),total=[row.total].flat();
  total.forEach((value,i)=>{
   const original=base[i];
   const gainPerLevel=Number(item.kind==='weapon'&&row.key==='attack'&&i===1);
   assert.equal(value,original+gainPerLevel*level,item.name+' '+row.key+' +'+level);
  });
  assert.equal(row.value,total.join('-'));
 }

}
console.log('PASS whole equipment stats: '+catalog.length+' items × 13 levels through +1000, weapon-only growth and matching detail values');
{
 const necklace=catalog.find(item=>item.name==='王者项链');let id;
 const f=fixture(s=>{rich(s);s.experienceMilli=cumulativeExperience(51)*1000;id=instance(s,necklace,1).instanceId;});
 const store=f.store;
 assert.equal(store.characterLevel,51);
 unchanged(store,()=>store.equip('necklace',id),/52级/);
 unchanged(store,()=>store.shopQuote(necklace.id),/不在商店出售/);
 store.transaction(s=>{s.experienceMilli=cumulativeExperience(52)*1000;});
 store.equip('necklace',id);assert.equal(store.equipped.necklace,id);
 unchanged(store,()=>store.recycle([id]),/佩戴/);
 assert.throws(()=>store.enhancementQuote(id),/仅武器/);
 unchanged(store,()=>store.enhance(id),/仅武器/);
 const restored=f.reload();
 assert.equal(restored.equipped.necklace,id);
 assert.deepEqual(restored.ownedItem(id).attack,necklace.attack);assert.equal(restored.ownedItem(id).detail.enhancementLevel,0);
 assert.deepEqual(equipmentDetailRows(restored.ownedItem(id),'legacy').map(row=>row.key),['attack','luck']);
 restored.equip('necklace',null);
 assert.deepEqual(restored.recycleQuote([id]),{gold:30000,yuanbao:300});
 assert.deepEqual(restored.recycle([id]),{gold:30000,yuanbao:300});
 assert.equal(f.reload().ownedItem(id),null);
}

{
 const king='\u738b\u8005',dragon='\u5929\u9f99';
 const ids=catalog.filter(item=>item.tier===king||item.tier===dragon);
 assert.equal(ids.length,10);
 const prices=new Map(config.recycle.map(row=>[row.itemId,row]));
 for(const item of ids)assert.equal(prices.get(item.id).yuanbao,item.tier===king?300:1000);
 const blades=ids.filter(item=>item.kind==='weapon');
 assert.equal(blades.length,2);
 const expected={gold:130000,yuanbao:1300};
 for(const automatic of [false,true]){
  const e=fixture().store;
  const instances=e.transaction(s=>blades.map(base=>e.addInstance(s,base.id).instanceId));
  const before=e.wallet;
  assert.deepEqual(e.recycleQuote(instances),expected);
  if(automatic) assert.deepEqual(e.saveAutoRecycle({enabled:true,tiers:[king,dragon]}),{...expected,count:2});
  else assert.deepEqual(e.recycle(instances),expected);
  assert.deepEqual(e.wallet,{gold:before.gold+expected.gold,yuanbao:before.yuanbao+expected.yuanbao});
  assert(instances.every(id=>e.ownedItem(id)===null));
 }
 console.log('PASS updated equipment recycling prices and payouts for manual and automatic modes');
}
