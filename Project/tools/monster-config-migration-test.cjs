const fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),before=path.resolve(__dirname,'fixtures/monster-config-migration-20261117');
const src=path.join(root,'assets/scripts/EconomyStore.ts'),old=new Module(src,module);old.filename=src;old.paths=module.paths;old._compile(ts.transpileModule(fs.readFileSync(path.join(before,'assets/scripts/EconomyStore.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,src);
const OldStore=old.exports.EconomyStore,{EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts'),{MONSTER_TEMPLATES}=require('../assets/scripts/MonsterTemplates.ts'),{MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts'),{createMonsterLoot,dropChance}=require('../assets/scripts/MonsterLootTables.ts');
const oldCfg=JSON.parse(fs.readFileSync(path.join(before,'assets/resources/data/economy-config.json'),'utf8')),cfg={...require('../assets/resources/data/economy-config.json'),initialGrant:oldCfg.initialGrant},cat=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const MONSTER_LOOT=createMonsterLoot(cat);
// The shipping catalog grew after this archived engine. Recreate its 63-item catalog to mint actual old saves.
const retired=require('./fixtures/monster-config-migration-20261117/assets/resources/data/retired-catalog-items.json');
const oldItems=new Map([...cat,...retired].map(item=>[item.id,item]));
const oldCatalog=oldCfg.recycle.map(row=>({...oldItems.get(row.itemId),tier:row.tier}));
const {restoredWalletExperience}=require('../assets/scripts/WarriorProgression.ts');
const make=(Class=EconomyStore,config=cfg,loot=MONSTER_LOOT,startingSave=null)=>{
 let raw=startingSave,now=1700000000000,fail=false;
 const storage={getItem:()=>raw,setItem:(_key,value)=>{if(fail)throw Error('test storage failure');raw=value;}};
 // The archived store imports the current enhancement validator. Neither branch enhances these items.
 const supported=Class===OldStore?{...config,enhancement:{...config.enhancement,...cfg.enhancement}}:config;
 const create=()=>new Class(supported,Class===OldStore?oldCatalog:cat,stones,storage,{},ECONOMY_KEY,()=>now,loot);
 return {store:create(),reload:create,advance:n=>now+=n,setFail:v=>fail=v,raw:()=>raw};
};
const reference=require('../assets/scripts/FieldBalance.ts').FIELD_BALANCE;
let pairs=0,kills=0;
for(const [map,rows] of Object.entries(oldCfg.monsterRewards20261116))for(const kind of Object.keys(rows)){
 if(map==='scorchingCanyon'){assert.equal(make().store.rewardPlan(map,kind),null);continue;}
 const currentKind=map==='centipedeCave'&&kind==='evilCentipede'?'corpseKing':
     map==='lostDesert'&&kind==='corpseKing'?'niumoKing':map==='womaTemple'&&kind==='huangquanLeader'?'zumaLeader':kind;
 const spawn=MAP_MONSTER_SPAWNS[map].find(s=>s.monsterId===currentKind);
 assert(spawn,kind);
 const old=make(OldStore,oldCfg),previous=old.store.claimKill(spawn.spawnId,0,map,kind);
 assert(previous);const prior=old.store.snapshot;
 const left=make(EconomyStore,cfg,MONSTER_LOOT,old.raw()),right=make(EconomyStore,cfg,MONSTER_LOOT,old.raw());
 const actual=left.store.snapshot;
 for(const k of ['gold','yuanbao','vip','stone','skills','equipped','rng','enhancementRng'])
     assert.deepEqual(actual[k],prior[k],kind+' '+k);
 assert.deepEqual(actual.instances.map(i=>[i.instanceId,i.catalogId,i.enhancement,i.locked,i.credit,i.invested]),
     prior.instances.map(i=>[i.instanceId,i.catalogId,i.enhancement,i.locked,i.credit,i.invested]));
 assert.equal(actual.experienceMilli,restoredWalletExperience(prior).experienceMilli);
 assert.equal(left.store.claimKill(spawn.spawnId,0,map,currentKind),null);
 const m=reference[currentKind],delay=m.respawnMs;
 for(const device of [left,right])device.advance(Math.max(delay,previous.respawnMs));
 for(let generation=1;generation<=100;generation++){
  const x=left.store.claimKill(spawn.spawnId,generation,map,currentKind);
  const y=right.reload().claimKill(spawn.spawnId,generation,map,currentKind);
  assert(x);assert.deepEqual(x,y);assert.equal(x.respawnMs,delay);assert.equal(x.experience,m.reward.experience);
  assert(x.gold>=m.reward.goldMin&&x.gold<=m.reward.goldMax);assert(x.yuanbao===0||x.yuanbao>=m.reward.yuanbaoMin&&x.yuanbao<=m.reward.yuanbaoMax);
  assert.equal(left.store.claimKill(spawn.spawnId,generation,map,currentKind),null);
  assert.equal(right.reload().claimKill(spawn.spawnId,generation+1,map,currentKind),null);
  assert.deepEqual(left.store.snapshot,right.reload().snapshot);
  left.advance(delay);right.advance(delay);kills++;
 }
 pairs++;
}
assert.equal(kills,100*pairs);assert(pairs>=20);
console.log('PASS',pairs,'historical map/species migrations and',kills,'deterministic R7 settlements across continuous and reload paths');
const deerReward=MONSTER_TEMPLATES.deer.reward;
// Exact legacy keys and ignored daily-limit save fields survive.
let f=make();f.store.transaction(s=>{s.bossDay='old';s.bossCount=999;s.spawns['centipedeCave|evilCentipede|1|2']={generation:17,availableAt:1700000600000}});assert.deepEqual(f.reload().snapshot,f.store.snapshot);
assert.equal(dropChance(4000,'equipment',2500),.5);assert.equal(dropChance(4000,'none',90000),.4);assert.equal(dropChance(9000,'equipment',5000),1);
const id=cat.find(x=>cfg.recycle.find(r=>r.itemId===x.id&&r.randomDropEligible)).id,tableId=MONSTER_TEMPLATES.deer.reward.lootTableId;
const loot=structuredClone(MONSTER_LOOT),table=loot.tables[tableId];delete table.itemBaseBps;table.mode="singleWeighted";table.chanceBps=0;table.independent=[{id:'a',catalogId:id,quantity:2,chanceBps:10000,bonusScope:'none'},{id:'b',catalogId:id,quantity:3,chanceBps:10000,bonusScope:'equipment'},{id:'zero',catalogId:id,quantity:5,chanceBps:0,bonusScope:'none'}];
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
    assert.deepEqual(receipt.items,Object.keys(plan.drop.weights).map(tier=>MONSTER_LOOT.groups[tier][0]));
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
