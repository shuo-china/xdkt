const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts'),{Battle}=require('../assets/scripts/Battle.ts');
const cfg={...require('../assets/resources/data/economy-config.json'),...require('./monster-config-fixture.cjs')},catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json');
assert(!('bossRewardLimit' in cfg));
let totalKills=0;
for(const [mapId,rows] of Object.entries(cfg.equipmentDropTables.bosses))for(const kind of Object.keys(rows)){
 let now=Date.parse('2026-11-17T03:00:00Z'),raw=null;
 const storage={getItem:()=>raw,setItem:(k,v)=>raw=v};
 const make=()=>new EconomyStore(cfg,catalog,stones,storage,{},ECONOMY_KEY,()=>now);
 let e=make();assert(!('bossCount' in e.snapshot));
 // Real old save fields are accepted and preserved, but never gate rewards or reset daily.
 e.transaction(s=>{s.bossCount=999;s.bossDay='2026-11-17'});e=make();
 const map={id:mapId,width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],obstacles:[],seed:1,[kind+'Spawns']:[{x:2,y:0}]};
 let b=new Battle(data,map);b.attachEconomy(e,map);const reward=cfg.monsterRewards20261116[mapId][kind];
 const initialItems=e.ownedItems.length,initialWallet=e.wallet;
 const pool=Object.keys(e.rewardPlan(mapId,kind).drop.weights).flatMap(band=>e.monsterLoot.groups[band]);
 let expectedGold=0,expectedYuanbao=0,expectedItems=0;
 for(let n=0;n<30;n++){
  const roll=n%2?0.999999:0;e.random=()=>roll;
  const target=b.units[1];assert(target.hp>0,kind+' respawn '+n);
  b.events=[];b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:1000000}},target,{dmg:10000});
  const r=b.events.find(x=>x.type==='death')?.reward;assert(r?.boss,kind+' death reward '+n);
  assert.equal(r.gold,roll?reward.goldMax:reward.goldMin);assert.equal(r.yuanbao,roll?reward.yuanbaoMax:reward.yuanbaoMin);
  assert.equal(r.experience,reward.experience);assert.deepEqual(r.items,roll?[]:pool);assert(!('limited' in r));
  expectedGold+=r.gold;expectedYuanbao+=r.yuanbao;expectedItems+=r.items.length;totalKills++;
  assert.equal(e.claimKill(target.economyKey,target.economyGeneration,mapId,kind),null,'duplicate blocked');
  e=make();assert.equal(e.snapshot.bossCount,999);assert.equal(e.snapshot.bossDay,'2026-11-17');
  b=new Battle(data,map);b.attachEconomy(e,map);assert.equal(b.units[1].hp,0,'saved cooldown survives reload');
  now+=r.respawnMs-1;b.step();assert.equal(b.units[1].hp,0,'not early');
  now++;b.step();assert.equal(b.units[1].hp,b.units[1].maxHp,'on-time respawn');
 }
 assert.equal(e.wallet.gold,initialWallet.gold+expectedGold);assert.equal(e.wallet.yuanbao,initialWallet.yuanbao+expectedYuanbao);
 assert.equal(e.ownedItems.length,initialItems+expectedItems);assert.equal(e.totalExperience,30*reward.experience);
 console.log('PASS',kind,'30 combat kills incl 25-30, full rewards, 15 drops/15 misses, legacy save ignored, duplicate and respawn unchanged');
}
console.log('PASS',totalKills,'real Battle death/reward transactions');
