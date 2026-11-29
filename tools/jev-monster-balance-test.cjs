const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTER_BULLETS}=require('../assets/scripts/MonsterConfig.ts'),{JEV_MONSTER_STATS}=require('../assets/scripts/JevMonsterStats.ts'),{EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const data=require('../assets/resources/data/original.json'),cfg=require('../assets/resources/data/economy-config.json'),cat=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
for(const b of MONSTER_BULLETS)assert.equal(b.dmg,10000);
const results=[];
for(let seed=1;seed<=100;seed++){
 const mem=new Map(),store=new EconomyStore(cfg,cat,stones,{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)});
 const map={id:'balance-test',width:20,height:20,heroSpawn:{x:0,y:0},wolfSpawns:[],deerSpawns:[{x:1.2,y:0}],obstacles:[],seed};
 const b=new Battle(data,map);b.attachEconomy(store,map,false);b.applyEquipment([...Object.values(store.equipped).map(id=>store.ownedItems.find(i=>i.id===id)),store.stoneItem]);
 b.enabled={kaitian:false,zhuri:false,liehuo:false};b.gongshaEnabled=false;b.cishaEnabled=false;
 assert.equal(b.hero.maxHp,18);assert.equal(b.units[1].maxHp,25);assert.deepEqual(b.units[1].attackRange,[2,4]);
 for(let i=0;i<2000&&b.units[1].hp>0&&b.hero.hp>0;i++)b.step();
 const hits=b.events.filter(e=>e.type==='hit'&&e.unit===0);results.push({seed,heroHp:b.hero.hp,deerHp:b.units[1].hp,ms:b.time,hits:hits.map(e=>e.amount),attack:b.attackRange});
 assert.equal(b.units[1].hp,0,JSON.stringify(results.at(-1)));assert(b.hero.hp>0);assert(hits.every(e=>e.amount>=b.attackRange[0]));
}
for(const [kind,ref] of Object.entries(JEV_MONSTER_STATS)){
 const b=new Battle(data,{id:'test',width:20,height:20,heroSpawn:{x:0,y:0},wolfSpawns:[],[kind+'Spawns']:[{x:1,y:0}],obstacles:[],seed:1});
 const u=b.units.find(u=>u.kind===kind);assert(u,kind);assert.equal(u.maxHp,ref.hp);assert.deepEqual(u.attackRange,ref.attack);assert.equal(u.skill.delayTime+u.skill.reloadTime,ref.intervalMs);
}
fs.writeFileSync('reports/jev-monster-audit-20261116/simulation.json',JSON.stringify(results,null,2));
console.log('PASS 17 Jev mappings, 35 full-strength monster bullets, 100 starter deer fights',JSON.stringify({first:results[0],minHits:Math.min(...results.map(r=>r.hits.length)),maxHits:Math.max(...results.map(r=>r.hits.length)),minMs:Math.min(...results.map(r=>r.ms)),maxMs:Math.max(...results.map(r=>r.ms)),minHp:Math.min(...results.map(r=>r.heroHp))}));

