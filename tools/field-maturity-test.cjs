// Runs after the TypeScript loader in test.cjs. All fixtures use isolated storage.
const assert = require('node:assert/strict');
const {EconomyStore, MATURITY_MS} = require('../assets/scripts/EconomyStore.ts');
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
e.transaction(s=>{
    s.gold=1e8;s.yuanbao=1e6;s.experienceMilli=cumulativeExperience(81)*1000;
    s.instances[0].enhancement=9;
});
for(const [map,rows] of Object.entries(MAP_MONSTER_SPAWNS)){
    for(const kind of new Set(rows.map(row=>row.monsterId))){
        const table=e.rewardPlan(map,kind).drop;
        assert(table.chanceBps<10000 && table.independent.every(extra=>extra.chanceBps<10000),map+' '+kind);
    }
}
const weapon=e.equipped.weapon;
function kill(hit=false) {
    const key=spawn.spawnId,old=e.spawnState(key);
    time=Math.max(time,old.availableAt);
    const draws=hit?[.5,.5,0,.999999,.5]:[];
    e.random=(_s,stream)=>!stream && draws.length?draws.shift():.999999;
    const r=e.claimKill(key,old.generation,spawn.mapId,spawn.monsterId);
    assert(r);assert.equal(e.claimKill(key,old.generation,spawn.mapId,spawn.monsterId),null);
    return r;
}
e.addActivePlay(MATURITY_MS-1);
assert.equal(e.characterLevel,79);
const before=e.snapshot;
assert.match(e.enhancementQuote(weapon).requirement,/78级/);
assert.throws(()=>e.enhance(weapon),/78级/);assert.deepEqual(e.snapshot,before);
assert.deepEqual(kill(true).items,[]);
const stale=load();
e=load();e.addActivePlay(1);
assert.equal(e.characterLevel,81);assert.equal(e.enhancementQuote(weapon).requirement,'');
assert.throws(()=>stale.addActivePlay(1),/另一窗口/);
for(let i=0;i<150;i++)assert.deepEqual(kill().items,[]);
const reward=kill(true);
assert.equal(reward.items.length,1);assert(dragon.some(item=>item.id===reward.items[0]));
e=load();assert(e.snapshot.receivedDragon);
const piece=e.ownedItems.find(item=>item.tier==='天龙');e.recycle([piece.id]);
for(let i=0;i<45;i++)assert.deepEqual(kill().items,[]);
e.transaction(s=>{s.stone=5;s.gold=799999;s.yuanbao=1200;});
const wallet=e.wallet;assert.throws(()=>e.upgradeStone(),/金币不足/);assert.deepEqual(e.wallet,wallet);
e.transaction(s=>{s.gold=800000;});e.upgradeStone();assert.deepEqual(e.wallet,{gold:0,yuanbao:0});
const attained=e.characterLevel;
const legacy=e.snapshot;delete legacy.activePlayMs;delete legacy.receivedDragon;legacy.instances[0].enhancement=10;
data.set('test',JSON.stringify(legacy));e=load();
assert.equal(e.activePlayMs,0);assert.equal(e.characterLevel,attained);assert.equal(e.enhancementQuote(weapon).requirement,'');
assert(!e.snapshot.receivedDragon);assert(!cfg.enhancementTransferEnabled);
console.log('PASS active-time boundary, banked XP, weapon quote and charge, stale window, old save, natural-only Tianlong and dual stone price');
