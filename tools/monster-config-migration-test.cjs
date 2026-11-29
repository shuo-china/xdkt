const fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),before=path.resolve(__dirname,'fixtures/monster-config-migration-20261117');
const src=path.join(root,'assets/scripts/EconomyStore.ts'),old=new Module(src,module);old.filename=src;old.paths=module.paths;old._compile(ts.transpileModule(fs.readFileSync(path.join(before,'assets/scripts/EconomyStore.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,src);
const OldStore=old.exports.EconomyStore,{EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts'),{MONSTER_TEMPLATES}=require('../assets/scripts/MonsterTemplates.ts'),{MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts'),{createMonsterLoot,dropChance}=require('../assets/scripts/MonsterLootTables.ts');
const oldCfg=JSON.parse(fs.readFileSync(path.join(before,'assets/resources/data/economy-config.json'),'utf8')),cfg={...require('../assets/resources/data/economy-config.json'),initialGrant:oldCfg.initialGrant},cat=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const {groups,normal,bosses}=oldCfg.equipmentDropTables;
const replayTables=[...Object.entries(normal).map(([map,row])=>[`normal:${map}`,row]),
 ...Object.entries(bosses).flatMap(([map,rows])=>Object.entries(rows).map(([kind,row])=>[`boss:${map}:${kind}`,row]))];
const replayLoot={groups,tables:Object.fromEntries(replayTables.map(([id,row])=>[id,{...row,mode:'singleWeighted',bonusScope:'equipment',independent:[]}]))};
// Replay the recorded item pools and eligibility even though several encounters now have their own tables.
const MONSTER_LOOT=createMonsterLoot(cat);
const historicalBoss={
 'boss:squareForest:evilCentipede':'boss:lostDesert:corpseKing',
 'boss:centipedeCave:corpseKing':'boss:centipedeCave:evilCentipede',
 'boss:lostDesert:niumoKing':'boss:lostDesert:corpseKing',
};
for(const id of Object.keys(MONSTER_LOOT.tables)){
 const [type,map]=id.split(':');
 const historical=type==='normal'?'normal:'+map:(historicalBoss[id]??id);
 assert(replayLoot.tables[historical],historical);
 replayLoot.tables[id]=replayLoot.tables[historical];
}
const replayConfig={...cfg,dropAttributeChanceBps:oldCfg.dropAttributeChanceBps,
 recycle:cfg.recycle.map(row=>({...row,randomDropEligible:oldCfg.recycle.find(r=>r.itemId===row.itemId).randomDropEligible}))};
const make=(Class=EconomyStore,config=cfg,loot=MONSTER_LOOT,startingSave=null)=>{let raw=startingSave,now=1700000000000,fail=false;const storage={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('test storage failure');raw=v}};const create=()=>new Class(config,cat,stones,storage,{},ECONOMY_KEY,()=>now,loot);return {store:create(),reload:create,advance:n=>now+=n,setFail:v=>fail=v,raw:()=>raw}};
let pairs=0,kills=0;
// The balance tests check the live numeric values. Replay both settlement engines with the
// same currency and XP amounts so their RNG streams and complete saved inventories can be compared.
function replayRewards(map, kind, reward) {
 const rows=oldCfg.monsterRewards20261116[map];
 return {...oldCfg,monsterRewards20261116:{...oldCfg.monsterRewards20261116,
  [map]:{...rows,[kind]:{...reward,respawnMs:rows[kind].respawnMs}}}};
}
const bossMinutes={lostDesert:15,centipedeCave:10,womaForestTemple:20,womaTemple:25,demonDragonWasteland:22};
// Compare all historical fields after the one-time weapon migration. The extra
// revision, the separate stream and each stored (possibly empty) roll are new.
function compareMigrated(actual,prior){
 assert.equal(actual.revision,prior.revision+1);
 if(prior.activePlayMs===undefined){assert.equal(actual.activePlayMs,0);delete actual.activePlayMs;}
 assert(Number.isInteger(actual.weaponAffixRng)&&actual.weaponAffixRng>0);
 delete actual.weaponAffixRng;actual.revision--;
 for(const i of actual.instances){
  if(cat.find(c=>c.id===i.catalogId).kind==='weapon'){
   assert(Array.isArray(i.weaponAffixes)&&i.weaponAffixes.length<=3);delete i.weaponAffixes;
  }
 }
 assert.deepEqual(actual,prior);
}
// Replay old settlement using the current occupant of the same saved spawn.
// The two forest boss slots were added later and are covered by the live roster test.
for(const [map,rewards] of Object.entries(oldCfg.monsterRewards20261116))for(const kind of Object.keys(rewards)){
 const rows=MAP_MONSTER_SPAWNS[map];
 if(map==='scorchingCanyon'){
  assert.equal(kind,'niumoKing');assert.deepEqual(rows,[]);
  const closed=make().store;
  assert.equal(closed.rewardPlan(map,kind),null);
  assert.equal(closed.claimKill('inactive-canyon',0,map,kind),null);
  continue;
 }
 const currentKind=map==='centipedeCave'&&kind==='evilCentipede'?'corpseKing'
  :map==='lostDesert'&&kind==='corpseKing'?'niumoKing':kind;
 const reference=replayRewards(map,kind,MONSTER_TEMPLATES[currentKind].reward);
 const a=make(OldStore,reference),b=make(EconomyStore,replayConfig,replayLoot,a.raw());
 const spawn=rows.find(row=>row.monsterId===currentKind);
 compareMigrated(b.store.snapshot,a.store.snapshot);
 const pa=a.store.rewardPlan(map,kind),pb=b.store.rewardPlan(map,currentKind,spawn.spawnId);
 const delay=pa.isBoss?bossMinutes[map]*60000:pa.respawnMs;
 assert.equal(pa.isBoss,pb.isBoss);assert.equal(delay,pb.respawnMs);
 for(let n=0;n<100;n++){
  const x=a.store.claimKill(spawn.spawnId,n,map,kind),y=b.store.claimKill(spawn.spawnId,n,map,currentKind);
  assert.deepEqual(y,{...x,respawnMs:delay},kind);
  const prior=a.store.snapshot;
  prior.spawns[spawn.spawnId].availableAt+=delay-x.respawnMs;
  if(pa.isBoss)prior.spawns[spawn.spawnId].respawnMs=delay;
  compareMigrated(b.store.snapshot,prior);
  assert.equal(b.store.claimKill(spawn.spawnId,n,map,currentKind),null);assert.equal(b.reload().claimKill(spawn.spawnId,n+1,map,currentKind),null);
  const elapsed=Math.max(x.respawnMs,y.respawnMs);a.advance(elapsed);b.advance(elapsed);kills++;
 }
 pairs++;
}
assert.equal(pairs,21);assert.equal(kills,2100);console.log('PASS fixed-seed receipts and complete saves across 21 retained map/species pairs, including updated boss cooldowns');
// Load a real pre-balance kill, preserve earned rewards and apply today's amounts only after respawn.
const deerReward = MONSTER_TEMPLATES.deer.reward;
{
 const key=MAP_MONSTER_SPAWNS.squareForest.find(row=>row.monsterId==='deer').spawnId;
 const old=make(OldStore,oldCfg);
 const previous=old.store.claimKill(key,0,'squareForest','deer');
 const current=make(EconomyStore,cfg,MONSTER_LOOT,old.raw());
 assert.equal(previous.experience,10);
 compareMigrated(current.store.snapshot,old.store.snapshot);
 assert.equal(current.store.claimKill(key,1,'squareForest','deer'),null);
 current.advance(previous.respawnMs);
 current.store.random=()=>0;
 const next=current.store.claimKill(key,1,'squareForest','deer');
 assert.deepEqual([next.experience,next.gold,next.yuanbao],[deerReward.experience,deerReward.goldMin,deerReward.yuanbaoMin]);
 assert.equal(current.reload().totalExperience,previous.experience+next.experience);
 assert.equal(current.reload().wallet.gold,old.store.wallet.gold+next.gold);
}
// Exact legacy keys and ignored daily-limit save fields survive.
let f=make();f.store.transaction(s=>{s.bossDay='old';s.bossCount=999;s.spawns['centipedeCave|evilCentipede|1|2']={generation:17,availableAt:1700000600000}});assert.deepEqual(f.reload().snapshot,f.store.snapshot);
assert.equal(dropChance(4000,'equipment',2500),.5);assert.equal(dropChance(4000,'none',90000),.4);assert.equal(dropChance(9000,'equipment',5000),1);
const id=cat.find(x=>cfg.recycle.find(r=>r.itemId===x.id&&r.randomDropEligible)).id,tableId=MONSTER_TEMPLATES.deer.reward.lootTableId;
const loot=structuredClone(MONSTER_LOOT),table=loot.tables[tableId];table.chanceBps=0;table.independent=[{id:'a',catalogId:id,quantity:2,chanceBps:10000,bonusScope:'none'},{id:'b',catalogId:id,quantity:3,chanceBps:10000,bonusScope:'equipment'},{id:'zero',catalogId:id,quantity:5,chanceBps:0,bonusScope:'none'}];
f=make(EconomyStore,cfg,loot);f.store.random=()=>.5;const start=f.store.ownedItems.length,r=f.store.claimKill('independent',0,'squareForest','deer',10000);assert.equal(r.items.length,5);assert.equal(f.store.ownedItems.length,start+5);assert.deepEqual(f.reload().snapshot,f.store.snapshot);assert.equal(f.store.claimKill('independent',0,'squareForest','deer'),null);
// Every independent item and currency is persisted atomically, with no partial award.
f=make(EconomyStore,cfg,loot);f.store.random=()=>.5;const snap=f.store.snapshot;f.setFail(true);assert.throws(()=>f.store.claimKill('rollback',0,'squareForest','deer'));assert.deepEqual(f.store.snapshot,snap);f.setFail(false);assert.equal(f.store.claimKill('rollback',0,'squareForest','deer').items.length,5);
// Scope applies to probability, not quantity, weights or non-opted-in entries.
table.independent=[{id:'boundary',catalogId:id,quantity:1,chanceBps:4000,bonusScope:'none'}];f=make(EconomyStore,cfg,loot);f.store.random=()=>.45;assert.equal(f.store.claimKill('noBonus',0,'squareForest','deer',2500).items.length,0);table.independent[0].bonusScope='equipment';f=make(EconomyStore,cfg,loot);f.store.random=()=>.45;assert.equal(f.store.claimKill('bonus',0,'squareForest','deer',2500).items.length,1);
const spawn=MAP_MONSTER_SPAWNS.squareForest[0];spawn.rewardOverride={goldMin:123,goldMax:123,lootTableId:MONSTER_TEMPLATES.evilCentipede.reward.lootTableId};try{f=make();const p=f.store.rewardPlan('squareForest','deer',spawn.spawnId);assert.equal(p.isBoss,false);assert.equal(p.reward.goldMin,123);assert.equal(p.reward.experience,MONSTER_TEMPLATES.deer.reward.experience);assert.equal(f.store.rewardPlan('squareForest','deer',MAP_MONSTER_SPAWNS.squareForest[1].spawnId).reward.goldMin,MONSTER_TEMPLATES.deer.reward.goldMin);}finally{delete spawn.rewardOverride;}
const bossSpawn=MAP_MONSTER_SPAWNS.centipedeCave.find(x=>x.monsterId==='corpseKing'),priorOverride=bossSpawn.rewardOverride;
bossSpawn.rewardOverride={...priorOverride,lootTableId:tableId};
try{
 const plan=make().store.rewardPlan('centipedeCave','corpseKing',bossSpawn.spawnId);
 assert.equal(plan.isBoss,true);assert.equal(plan.reward.lootTableId,tableId);
}finally{
 if(priorOverride===undefined)delete bossSpawn.rewardOverride;
 else bossSpawn.rewardOverride=priorOverride;
}
console.log('PASS independent simultaneous quantity, scope/cap/boundaries, atomic rollback, duplicate exclusion, explicit categories and per-spawn precedence');
// A newly authored map needs no retired legacy economy row.
const {Battle}=require('../assets/scripts/Battle.ts'),{applyConfiguredMonsterSpawns}=require('../assets/scripts/MapMonsterSpawns.ts'),data=require('../assets/resources/data/original.json');
MAP_MONSTER_SPAWNS.newMigrationMap=[{...structuredClone(MAP_MONSTER_SPAWNS.squareForest[0]),mapId:'newMigrationMap',spawnId:'newMigrationMap:stable-deer',location:{x:10,y:10}}];
try {
    f = make();
    const key = 'newMigrationMap:stable-deer';
    const plan = f.store.rewardPlan('newMigrationMap', 'deer', key);
    assert.equal(plan.reward.experience, deerReward.experience);
    f.store.random = () => 0;
    const receipt = f.store.claimKill(key, 0, 'newMigrationMap', 'deer');
    assert.equal(receipt.gold, deerReward.goldMin);
    assert.equal(receipt.items.length, 1);
} finally {
    delete MAP_MONSTER_SPAWNS.newMigrationMap;
}
// Moving a spawn preserves its old persisted identity, cooldown and specific override.
const moved=MAP_MONSTER_SPAWNS.squareForest[0],location={...moved.location};f=make();const killed=f.store.claimKill(moved.spawnId,0,'squareForest','deer');moved.location={x:10,y:10};moved.rewardOverride={goldMin:777,goldMax:777};
try{
 const map=applyConfiguredMonsterSpawns({id:'squareForest',width:100,height:100,heroSpawn:{x:0,y:0},wolfSpawns:[],obstacles:[],seed:1});
 const b=new Battle(data,map);b.attachEconomy(f.reload(),map);
 const unit=b.units.find(x=>x.origin.spawnId===moved.spawnId);
 assert.equal(unit.hp,0);assert.equal(unit.economyKey,moved.spawnId);
 f.advance(killed.respawnMs);b.step();
 const alive=b.units[unit.id];assert(alive.hp>0);
 assert.equal(alive.origin.spawnId,moved.spawnId);
 assert(map.fieldSpawnGround.contains(alive.origin,alive.radius));
 assert.equal(Math.hypot(alive.x-alive.origin.x,alive.y-alive.origin.y),0);
 assert.equal(alive.economyKey,moved.spawnId);
 assert.equal(f.store.rewardPlan('squareForest','deer',moved.spawnId).reward.goldMin,777);
}finally{moved.location=location;delete moved.rewardOverride;}
console.log('PASS new map without legacy row, moved spawn stable key/cooldown and exact override');
