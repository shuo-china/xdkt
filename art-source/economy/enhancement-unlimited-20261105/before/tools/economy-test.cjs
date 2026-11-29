const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {Battle}=require('../assets/scripts/Battle.ts');
const {cumulativeExperience}=require('../assets/scripts/WarriorProgression.ts');
const {EquipmentRecycleModel}=require('../assets/scripts/EquipmentRecycleModel.ts');
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const data=require('../assets/resources/data/original.json'),arena=require('./fixtures/combat-arena.json');
function fixture(edit,legacy={}){
 let now=Date.parse('2026-11-05T03:00:00Z'),raw=null,fail=false;
 const storage={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v;}};
 const create=()=>new EconomyStore(config,catalog,stones,storage,legacy,ECONOMY_KEY,()=>now);
 let store=create();if(edit){const s=store.snapshot;edit(s);raw=JSON.stringify(s);store=create();}
 return {store,storage,reload:create,setFail:v=>fail=v,advance:n=>now+=n,setTime:n=>now=n,raw:()=>raw};
}
const rich=s=>{s.gold=1000000000;s.yuanbao=1000000;};
function instance(s,item,level=0){const i={instanceId:'eq-'+s.nextId++,catalogId:item.id,enhancement:level,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}};s.instances.push(i);return i;}
function unchanged(store,fn,pattern){const before=store.snapshot;assert.throws(fn,pattern);assert.deepEqual(store.snapshot,before);}
// One grant, migration of worn instances only, and no catalog-to-inventory shortcut.
let f=fixture(),e=f.store;assert.deepEqual(e.wallet,{gold:100000,yuanbao:100});assert.equal(e.ownedItems.length,2);assert.equal(e.level('gongsha'),1);assert.equal(e.stone,1);
assert.deepEqual(f.reload().snapshot,e.snapshot);assert.ok(e.snapshot.instances.every(i=>i.protected));unchanged(e,()=>e.recycle([e.ownedItems[0].id]),/保护/);
const ring=catalog.find(i=>i.kind==='ring');f=fixture(null,{ringLeft:ring.id,ringRight:ring.id});assert.equal(f.store.ownedItems.length,4);assert.notEqual(f.store.equipped.ringLeft,f.store.equipped.ringRight);
// Character level is the only learning gate; previous skill levels do not unlock or block a skill.
const learning=config.skills.filter(r=>r.fromLevel===0);
for(const row of learning.filter(r=>r.skillId!=='gongsha')){
 f=fixture(s=>{rich(s);for(const id of Object.keys(s.skills))s.skills[id]=4;s.skills[row.skillId]=0;s.experienceMilli=(cumulativeExperience(row.requiredCharacterLevel)-1)*1000;});e=f.store;
 assert.equal(e.characterLevel,row.requiredCharacterLevel-1);unchanged(e,()=>e.upgradeSkill(row.skillId),new RegExp('角色'+row.requiredCharacterLevel+'级'));
 f=fixture(s=>{rich(s);s.experienceMilli=cumulativeExperience(row.requiredCharacterLevel)*1000;});e=f.store;assert.equal(e.characterLevel,row.requiredCharacterLevel);
 e.upgradeSkill(row.skillId);assert.equal(e.level(row.skillId),1);assert.equal(e.level('gongsha'),1);assert.equal(f.reload().level(row.skillId),1);
}
const cishaGate=learning.find(r=>r.skillId==='cisha').requiredCharacterLevel;
f=fixture(s=>{rich(s);s.experienceMilli=(cumulativeExperience(cishaGate)-5)*1000;});e=f.store;assert.match(e.skillRequirement('cisha'),/角色/);e.claimKill('level-boundary',0,'noviceCamp','deer');assert.equal(e.characterLevel,cishaGate);assert.equal(e.skillRequirement('cisha'),'');
// Existing learned skills stay usable/upgradable; no level migration or currency reset.
f=fixture(s=>{rich(s);s.skills.zhuri=1;});e=f.store;e.upgradeSkill('zhuri');assert.equal(e.level('zhuri'),2);
// Total approved costs, level caps, cast-free data, insufficient/stale level rollback.
f=fixture(s=>{rich(s);s.experienceMilli=cumulativeExperience(Math.max(...learning.map(r=>r.requiredCharacterLevel)))*1000;});e=f.store;const wallet=e.wallet;
for(const id of ['gongsha','cisha','liehuo','kaitian','zhuri'])while(e.level(id)<4)e.upgradeSkill(id);
assert.equal(wallet.gold-e.wallet.gold,10517750);assert.equal(wallet.yuanbao-e.wallet.yuanbao,3151);unchanged(e,()=>e.upgradeSkill('zhuri'),/满级/);
assert.ok(config.skills.every(r=>r.castGold===0&&r.castYuanbao===0));
f=fixture();e=f.store;e.upgradeSkill('gongsha',1);unchanged(e,()=>e.upgradeSkill('gongsha',1),/已变更/);
f=fixture(s=>{s.gold=0;s.yuanbao=0;});unchanged(f.store,()=>f.store.upgradeSkill('gongsha'),/金币不足/);unchanged(f.store,()=>f.store.upgradeMembership(),/元宝不足/);
// VIP and bloodstone values/caps and save failure commit boundary.
f=fixture(rich);e=f.store;const before=e.wallet;for(let n=0;n<10;n++)e.upgradeMembership();assert.equal(before.yuanbao-e.wallet.yuanbao,54600);assert.equal(e.membershipBonus.attackBonusBps,500);
unchanged(e,()=>e.upgradeMembership(),/满级/);for(let n=1;n<8;n++)e.upgradeStone();assert.equal(e.stoneItem.attributes.hpRegenMilli,26000);unchanged(e,()=>e.upgradeStone(),/满级/);
f=fixture(rich);f.setFail(true);unchanged(f.store,()=>f.store.upgradeSkill('gongsha'),/写入失败/);f.setFail(false);f.store.upgradeSkill('gongsha');
const stale=f.reload();f.store.upgradeSkill('gongsha');unchanged(stale,()=>stale.upgradeSkill('gongsha'),/另一窗口/);
// Instance ownership, two hands, exact recycling and no replay or batch-enhanced removal.
let ids=[];f=fixture(s=>{rich(s);for(const tier of config.tierOrder)ids.push(instance(s,catalog.find(i=>i.kind==='ring'&&i.tier===tier)).instanceId);});e=f.store;
e.equip('ringLeft',ids[0]);e.equip('ringRight',ids[0]);assert.equal(e.equipped.ringLeft,undefined);assert.equal(e.equipped.ringRight,ids[0]);unchanged(e,()=>e.recycle([ids[0]]),/佩戴/);e.equip('ringRight',null);
unchanged(e,()=>e.recycle([ids[0],ids[0]]),/重复/);const quote=e.recycleQuote(ids),money=e.wallet;e.recycle(ids);assert.deepEqual(e.wallet,{gold:money.gold+quote.gold,yuanbao:money.yuanbao+quote.yuanbao});unchanged(e,()=>e.recycle(ids),/保护/);
// Exact 10-level costs/stat gain; historical credits still pay upgrades after transfers are removed.
let source,target;f=fixture(s=>{rich(s);source=instance(s,catalog.find(i=>i.kind==='weapon'&&i.tier==='天龙')).instanceId;target=instance(s,catalog.find(i=>i.kind==='weapon'&&i.tier==='入门')).instanceId;});e=f.store;
const base=e.ownedItem(source).attack;for(let i=0;i<10;i++)e.enhance(source,i);
assert.deepEqual(e.ownedItem(source).attack,base.map(n=>Math.floor((n*13800+5000)/10000)));assert.equal(e.enhancementQuote(source),null);
unchanged(e,()=>e.enhance(source),/满级/);unchanged(e,()=>e.recycle([source]),/逐件确认/);
const model=new EquipmentRecycleModel();model.setItems(e.ownedItems);model.toggleTier('天龙');assert.ok(!model.selectedIds.includes(source));
const w=e.wallet;assert.equal(e.transfer,undefined);assert.equal(e.transferQuote,undefined);assert.equal(config.enhancementTransferEnabled,false);
const em=new EquipmentEnhancementModel();em.setItems(e.ownedItems);em.select(source);assert.equal(em.preview('legacy',e).configured,true);
const recycle=e.recycleQuote([source]);e.recycle([source],true);assert.equal(e.wallet.yuanbao,w.yuanbao+recycle.yuanbao);
// Old ten-level saves migrate exactly once, preserving paid currency, ownership and combat effect milestones.
for(let oldLevel=1;oldLevel<=10;oldLevel++){
 f=fixture(s=>{delete s.skillRulesVersion;for(const id of Object.keys(s.skills))s.skills[id]=oldLevel;s.gold=12345;s.yuanbao=67;});e=f.store;
 const expected=oldLevel===1?1:oldLevel<=4?2:oldLevel<=7?3:4;assert.equal(e.snapshot.skillRulesVersion,2);
 for(const id of Object.keys(e.snapshot.skills))assert.equal(e.level(id),expected);
 assert.deepEqual(e.wallet,{gold:12345,yuanbao:67});assert.equal(e.snapshot.revision,1);assert.deepEqual(f.reload().snapshot,e.snapshot);assert.equal(e.ownedItems.length,2);
}
// Already paid transfer credit remains valid, without reviving the removed transfer API.
f=fixture(s=>{s.instances[0].credit={gold:50000,yuanbao:0};});e=f.store;const credited=e.ownedItems[0].id,creditedWallet=e.wallet;
assert.equal(e.enhancementQuote(credited).gold,0);e.enhance(credited);assert.deepEqual(e.wallet,creditedWallet);assert.equal(e.snapshot.instances[0].credit.gold,45000);
// Invalid current saves cannot evade the cap by writing an above-cap skill.
assert.throws(()=>fixture(s=>{s.skills.gongsha=5;}),/存档无法读取/);
// Future bosses are inactive. Current ordinary white boar is not B1.
f=fixture();e=f.store;assert.equal(e.rewardPlan('lostDesert','whiteBoar').boss,undefined);assert.equal(e.rewardPlan('womaTemple','womaLeader').boss.id,'B2');assert.equal(e.rewardPlan('mengzhong','womaLeader'),null);
// Boss receipt, persist clock/generation, daily limit shared across types, +8 timezone reset and backwards time.
let receipts=[];for(let n=0;n<24;n++)receipts.push(e.claimKill('spawn-'+n,0,n%2?'demonDragonWasteland':'womaTemple',n%2?'magicDragonLord':'womaLeader'));
assert.equal(e.remainingBossRewards,0);assert.ok(receipts.every(r=>r.yuanbao>=80&&r.items.length>=1));assert.equal(e.claimKill('spawn-0',0,'womaTemple','womaLeader'),null);
assert.equal(f.reload().claimKill('spawn-0',1,'womaTemple','womaLeader'),null);f.advance(1800000);const limited=e.claimKill('spawn-0',1,'womaTemple','womaLeader');assert.equal(limited.gold,6000);assert.equal(limited.yuanbao,0);assert.equal(limited.items.length,0);
f.setTime(Date.parse('2026-11-05T16:00:00Z'));assert.equal(e.remainingBossRewards,24);const next=e.claimKill('next-day',0,'womaTemple','womaLeader');assert.equal(next.limited,false);assert.equal(e.remainingBossRewards,23);
f.setTime(Date.parse('2026-11-04T16:00:00Z'));assert.equal(e.remainingBossRewards,23);
// Fractional VIP XP survives reload; full rewards add actual owned items, never stones/pending gear.
f=fixture(s=>{s.vip=1;s.rng=123;});e=f.store;const normal=e.rewardPlan('noviceCamp','deer').normal;
let drops=0;for(let n=0;n<1000;n++){const r=e.claimKill('deer',n,'noviceCamp','deer');assert.ok(r.gold>=180&&r.gold<=260);assert.equal(r.yuanbao,0);drops+=r.items.length;f.advance(normal.proposedRespawnMs);}
assert.equal(e.totalExperience,5100);assert.equal(f.reload().totalExperience,5100);assert.ok(drops>50&&drops<115);assert.equal(e.ownedItems.length,2+drops);
assert.ok(e.ownedItems.every(i=>i.kind!=='bloodstone'&&!config.recycle.find(r=>r.itemId===i.catalogId).attributePending));
// Battle pipeline: one atomic receipt, persistent boss restoration, real wall-clock respawn, debug exclusion.
const map={...arena,id:'womaTemple',heroSpawn:{x:0,y:0},chickenSpawns:[],deerSpawns:[],redSnakeSpawns:[],womaLeaderSpawns:[{x:2,y:0}]};
f=fixture();e=f.store;let b=new Battle(data,map);b.attachEconomy(e,map);b.applyEquipment([...e.ownedItems,e.stoneItem]);const targetUnit=b.units[1];
b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:10000}},targetUnit,{dmg:10000});const death=b.events.find(r=>r.type==='death');assert.ok(death.reward);assert.equal(e.snapshot.bossCount,1);assert.equal(b.progression.experience,20);
b.restart();assert.equal(b.units[1].hp,0);let restored=new Battle(data,map);restored.attachEconomy(f.reload(),map);assert.equal(restored.units[1].hp,0);
f.advance(1799999);restored.step();assert.equal(restored.units[1].hp,0);f.advance(1);restored.step();assert.equal(restored.units[1].hp,150);
const debug=new Battle(data,map);debug.attachEconomy(e,map,false);const saved=e.snapshot;debug.applyHit({...debug.hero,attrs:{...debug.hero.attrs,3:10000}},debug.units[1],{dmg:10000});assert.deepEqual(e.snapshot,saved);
// Learned skill gates and level multipliers change actual attack events; casts don't spend money.
function skillHit(id,level){const fx=fixture(s=>{rich(s);s.skills[id]=level;});const m={...map,id:'noviceCamp',womaLeaderSpawns:[],deerSpawns:[{x:1,y:0}]},battle=new Battle(data,m);battle.attachEconomy(fx.store,m,false);
 battle.economyPreferences={gongsha:true,cisha:false,kaitian:false,zhuri:false,liehuo:false};if(id!=='gongsha')battle.economyPreferences[id]=true;battle.refreshEconomy();battle.attackRange=[40,40];battle.hero.target=1;battle.hero.hp=100000;battle.units[1].hp=100000;battle.units[1].speed=0;
 const wallet=fx.store.wallet;for(let n=0;n<7;n++)battle.step();assert.deepEqual(fx.store.wallet,wallet);return battle.events.find(e=>e.type==='hit').amount;}
assert.equal(skillHit('gongsha',1),20);assert.equal(skillHit('gongsha',4),22);assert.equal(skillHit('liehuo',1),106);assert.equal(skillHit('liehuo',4),138);assert.equal(skillHit('kaitian',4),169);assert.equal(skillHit('zhuri',4),114);
f=fixture();b=new Battle(data,{...map,womaLeaderSpawns:[]});b.attachEconomy(f.store,map,false);assert.deepEqual(b.enabled,{kaitian:false,zhuri:false,liehuo:false});b.applyEquipment([f.store.stoneItem]);b.hero.hp=100;for(let i=0;i<20;i++)b.step();assert.equal(b.hero.hp,101);
console.log('PASS economy: migration, 20 skill rows, VIP/stone caps, atomic rollback, stale tabs, instances/recycle, enhancement/legacy credits, 1000 deterministic rewards, daily limits/timezones, boss persistence, actual battle multipliers and recovery; ordinary drops='+drops);
// Every catalog item and enhancement level projects whole equipment attributes, including tiny starter bonuses.
const {equipmentDetailRows}=require('../assets/scripts/EquipmentDetailModel.ts');
for(const item of catalog)for(let level=0;level<=10;level++){
 const projected=e.projectInstance({catalogId:item.id,instanceId:'precision-test',enhancement:level,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}});
 for(const key of ['attack','defense','maxHp'])if(projected.attributes[key]!==undefined)for(const value of [projected.attributes[key]].flat())assert.ok(Number.isInteger(value),item.name+' +'+level+' '+key);
 assert.ok(equipmentDetailRows(projected,'legacy').every(row=>!/[0-9]\.[0-9]/.test(row.value)),item.name+' +'+level+' detail');
}
console.log('PASS integer equipment: 63 items × 11 levels, displayed attributes and battle inputs use identical rounded values');
