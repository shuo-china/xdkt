// Runs after the TypeScript loader in test.cjs. All fixtures use isolated storage.
const assert = require('node:assert/strict');
const {EconomyStore} = require('../assets/scripts/EconomyStore.ts');
const {cumulativeExperience} = require('../assets/scripts/WarriorProgression.ts');
const {MAP_MONSTER_SPAWNS} = require('../assets/scripts/MapMonsterSpawns.ts');
const cfg = require('../assets/resources/data/economy-config.json');
const items = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const dragon = items.filter(item => item.tier === '天龙');
const spawn = MAP_MONSTER_SPAWNS.demonDragonWasteland.find(row => row.monsterId === 'magicDragonLord');
const data = new Map();
const storage = {getItem:key=>data.get(key)??null, setItem:(key,val)=>data.set(key,val)};
let time = 1800000000000;
const load = ()=>new EconomyStore(cfg,items,stones,storage,{},'test',()=>time);
let e = load();
for(const [map,rows] of Object.entries(MAP_MONSTER_SPAWNS)){
    for(const kind of new Set(rows.map(row=>row.monsterId))){
        const table=e.rewardPlan(map,kind).drop;
        assert(table.chanceBps<10000 && table.independent.every(extra=>extra.chanceBps<10000),map+' '+kind);
    }
}
function kill(hit=false) {
    const key=spawn.spawnId,old=e.spawnState(key);
    time=Math.max(time,old.availableAt);
    const drop=e.rewardPlan(spawn.mapId,spawn.monsterId,key).drop;
    const pool=Object.keys(drop.weights);
    const draws=hit?[.5,.5,.5,...pool.flatMap(tier=>tier==='天龙'?[0,0]:[.999999])]:[];
    e.random=(_s,stream)=>stream==='dropBonusRng'?0:!stream&&draws.length?draws.shift():.999999;
    const r=e.claimKill(key,old.generation,spawn.mapId,spawn.monsterId);
    assert(r);assert.equal(e.claimKill(key,old.generation,spawn.mapId,spawn.monsterId),null);
    return r;
}
assert.equal(e.characterLevel,1);
assert.equal(e.snapshot.activePlayMs,undefined);
const firstDrop=kill(true);
assert.equal(firstDrop.items.length,1);
assert(dragon.some(item=>item.id===firstDrop.items[0]));
e=load();
assert(e.ownedItems.some(item=>item.catalogId===firstDrop.items[0]));
assert.equal(e.snapshot.receivedDragon,undefined);

e.transaction(s=>{
    s.gold=1e8;s.yuanbao=1e6;s.experienceMilli=(cumulativeExperience(80)-1)*1000;
    s.activePlayMs=0;
    s.instances[0].enhancement=9;
});
const weapon=e.equipped.weapon;
assert.equal(e.characterLevel,79);
const before=e.snapshot;
const quote=e.enhancementQuote(weapon);
e.random=()=>0;
assert.equal(e.enhance(weapon,9).toLevel,10);
assert.deepEqual(e.wallet,{gold:before.gold-quote.gold,yuanbao:before.yuanbao-quote.yuanbao});
assert.equal(e.characterLevel,79);
assert.deepEqual(kill(true).items,firstDrop.items);
assert.equal(e.characterLevel,80);
assert.equal(e.snapshot.activePlayMs,0);
e=load();
assert.equal(e.characterLevel,80);
const stale=load();
e.transaction(s=>{s.gold++;});
assert.throws(()=>stale.enhance(weapon),/另一窗口/);
for(let i=0;i<150;i++)assert.deepEqual(kill().items,[]);
const reward=kill(true);
assert.equal(reward.items.length,1);assert(dragon.some(item=>item.id===reward.items[0]));
e=load();
const piece=e.ownedItems.find(item=>item.tier==='天龙');e.recycle([piece.id]);
for(let i=0;i<45;i++)assert.deepEqual(kill().items,[]);
e.transaction(s=>{s.stone=5;s.gold=124999;s.yuanbao=1660;});
const wallet=e.wallet;assert.throws(()=>e.upgradeStone(),/金币不足/);assert.deepEqual(e.wallet,wallet);
e.transaction(s=>{s.gold=125000;});e.upgradeStone();assert.deepEqual(e.wallet,{gold:0,yuanbao:0});
const banked={...e.snapshot,experienceMilli:cumulativeExperience(81)*1000};
data.set('test',JSON.stringify(banked));e=load();
assert.equal(e.characterLevel,81);
assert.deepEqual(e.snapshot,banked);
const legacy=e.snapshot;delete legacy.activePlayMs;legacy.receivedDragon=true;legacy.legacyWeapon10=true;
data.set('test',JSON.stringify(legacy));e=load();
assert.equal(e.snapshot.activePlayMs,undefined);assert.equal(e.characterLevel,81);assert.equal(e.enhancementQuote(weapon).toLevel,11);
assert.equal(e.snapshot.receivedDragon,true);assert(!cfg.enhancementTransferEnabled);
console.log('PASS level 80 from kill XP, stored XP released on reload, old saves, stale window, low-level weapon enhancement, Tianlong drops and dual stone price');
