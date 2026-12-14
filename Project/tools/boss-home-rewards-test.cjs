const assert = require('node:assert/strict');
const { Battle } = require('../assets/scripts/core/Battle.ts');
const { rollSharedDropAffixes } = require('../assets/scripts/core/WeaponAffixes.ts');
const { EconomyStore, QA_ECONOMY_KEY, ECONOMY_KEY } = require('../assets/scripts/core/EconomyStore.ts');
const { approvedDisplayMap } = require('../assets/scripts/core/MonsterRoster.ts');
const catalog = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const config = require('../assets/resources/data/economy-config.json');
const {bossHomeSpawnId, bossHomeSpawnIds, BOSS_HOME_KINDS} = require('../assets/scripts/core/BossHome.ts');
const {applyConfiguredMonsterSpawns} = require('../assets/scripts/core/MapMonsterSpawns.ts');
const {FIELD_BALANCE} = require('../assets/scripts/core/FieldBalance.ts');
const map = approvedDisplayMap(applyConfiguredMonsterSpawns(require('../assets/resources/data/maps/boss-home-tomb.json')));
const saved = new Map();
const store = {getItem:k => saved.get(k) ?? null, setItem:(k,v) => saved.set(k,v)};
let now=1700000000000;
const open = (key = QA_ECONOMY_KEY) => new EconomyStore(config, catalog, stones, store, {}, key,()=>now);
const field = open(ECONOMY_KEY), qa = open(), before = saved.get(ECONOMY_KEY);
const h = 'huangquanLeader', m = 'magicDragonLord';
const dragon = field.rewardPlan('demonDragonWasteland', m);
const a = qa.rewardPlan(map.id, h), b = qa.rewardPlan(map.id, m);
for (const plan of [dragon,a,b]) {
    const counts=[0,0,0,0];
    for(let i=0;i<1000;i++){
        let countRoll=true;
        const lines=rollSharedDropAffixes('战神',()=>{if(!countRoll)return .4;countRoll=false;return i/1000;},plan.doubleAffixChance);
        counts[lines.length]++;
    }
    assert.deepEqual(counts,plan===dragon?[900,90,9,1]:[800,180,18,2]);
}
assert.deepEqual(field.rewardPlan(map.id,h),a);
assert.equal(field.rewardPlan(map.id,'deer'),null);
for (const kind of ['evilCentipede','corpseKing','niumoKing','womaLeader']) {
    assert.equal(field.rewardPlan(map.id,kind),null);
    assert(field.rewardPlan(FIELD_BALANCE[kind].mapId,kind).isBoss);
}
assert.equal(field.rewardPlan(map.id,h,bossHomeSpawnId(h)+'|2'),null);
assert.equal(field.claimMultiplayerKill(map.id,h,bossHomeSpawnId(m),'wrong-kind'),null);
assert.equal(qa.claimMultiplayerKill(map.id, h, 'other', 'other'), null);
assert.equal(qa.claimKill('field', 0, map.id, h), null);
assert.deepEqual(b.drop, dragon.drop);
assert.deepEqual(b.reward, dragon.reward);
assert.equal(b.respawnMs, dragon.respawnMs / 2);
assert.equal(a.respawnMs, 420000);
assert.deepEqual(Object.keys(a.drop.weights), Object.keys(b.drop.weights));
assert.equal(a.reward.experience, b.reward.experience * .8);
for (const key of ['goldMin','goldMax','yuanbaoMin','yuanbaoMax'])
    assert.equal(a.reward[key], b.reward[key]);
const dropFactor = .90;
assert.equal(a.reward.goldChanceBps, 10000 * dropFactor);
assert.equal(a.reward.yuanbaoChanceBps, 10000 * dropFactor);
assert.deepEqual(a.drop.independent, b.drop.independent.map(r => ({...r, chanceBps:r.chanceBps * dropFactor})));
const tiers = Object.keys(b.drop.weights);
for (const tier of tiers) assert(Math.abs(a.drop.weights[tier] - b.drop.weights[tier] * dropFactor) < 1e-9);

// Select each item using the live award routine. Non-loot RNG streams generate affixes.
function claim(draws) {
    qa.random = (_,stream) => {
        if (stream) return .87;
        assert(draws.length);
        return draws.shift();
    };
    now+=420000;
    const key=bossHomeSpawnId(h);
    const reward = qa.claimKill(key,qa.spawnState(key).generation,map.id,h);
    assert.equal(draws.length, 0);
    return reward;
}
const miss = .99999999;
for (const tier of tiers) {
    const pool = field.eligibleDropGroups[tier];
    assert.deepEqual(qa.eligibleDropGroups[tier], pool);
    for (const [i,id] of pool.entries()) {
        const draws = tiers.flatMap(t => t === tier ? [0,(i+.5)/pool.length] : [miss]);
        assert.deepEqual(claim([0,0,0,0,...draws,miss]).items, [id]);
        // A .87 roll is plain in the field but has one affix in the tomb.
        assert.equal(qa.snapshot.instances.at(-1).dropAffixesV5.length,1);
    }
}
for (const vip of [0, 10]) {
    qa.transaction(s => { s.vip = vip; });
    const factor = 1 + vip / 10;
    const thresholds = [...tiers.map(t => a.drop.weights[t]), 4.5].map(n => n/10000*factor);
    const hit = claim([dropFactor-1e-10,0,dropFactor-1e-10,miss,...thresholds.flatMap((p,i) => i < tiers.length ? [p-1e-10,0] : [p-1e-10])]);
    assert.deepEqual(hit.items, [...tiers.map(t => qa.eligibleDropGroups[t][0]), 'ring-paralysis']);
    assert.deepEqual([hit.gold,hit.yuanbao], [1800,22]);
    const skipped = claim([dropFactor,dropFactor,...thresholds]);
    assert.deepEqual([skipped.gold,skipped.yuanbao,skipped.items], [0,0,[]]);
}

// Award through actual battle deaths. Keep all ordinary field spawn receipts separate.
saved.delete(QA_ECONOMY_KEY);
const fresh = open();
fresh.transaction(s => { s.vip = 0; });
fresh.saveAutoRecycle({enabled:true,tiers});
fresh.setExternalRandom(() => 0);
const sim = new Battle(require('../assets/resources/data/original.json'), map);
sim.attachEconomy(fresh, map);
for (const [kind,hp,attack,defense,regen,wait,xp] of [
    [h,8000,[46,58],[11,19],11,420000,1104], [m,10000,[57,72],[13,23],14,450000,1380],
]) {
    const boss = sim.units.find(u => u.kind === kind);
    assert.deepEqual([boss.hp,boss.attackRange,boss.defenseRange,boss.regeneration.rateMilli], [hp,attack,defense,regen*1000]);
    sim.hero.attrs[3] = 100000;
    sim.applyHit(sim.hero,boss,{dmg:10000});
    const reward = sim.events.find(e => e.type === 'death' && e.unit === boss.id).reward;
    assert.equal(reward.experience, xp);
    assert.deepEqual(reward.items, ['ring-paralysis']);
    assert.equal(reward.autoRecycled.items.length, 5);
    assert.equal(sim.respawnRemainingMs(boss), wait);
    const snapshot = fresh.snapshot;
    sim.applyHit(sim.hero,boss,{dmg:10000});
    assert.deepEqual(fresh.snapshot, snapshot);
}
assert.deepEqual(Object.keys(fresh.snapshot.spawns).sort(),[bossHomeSpawnId(h),bossHomeSpawnId(m)].sort());
assert.deepEqual(fresh.snapshot.bestiary, {[h]:'ready',[m]:'ready'});
assert.deepEqual(open().snapshot, fresh.snapshot);
assert.equal(saved.get(ECONOMY_KEY), before);

// Exercise the real wallet, on both sides of a re-entry, with no preview-only award path.
for(const kind of BOSS_HOME_KINDS) {
    const plan=field.rewardPlan(map.id,kind);
    if(kind!==h){
        const wild=field.rewardPlan(FIELD_BALANCE[kind].mapId,kind);
        assert.deepEqual(plan.drop,wild.drop);
        assert.deepEqual(plan.reward,wild.reward);
        assert.equal(plan.respawnMs,wild.respawnMs/2);
    }
    field.setExternalRandom(()=>0);
    for (const [slot,key] of bossHomeSpawnIds(kind).entries()) {
        const solo=field.claimKill(key,0,map.id,kind,0,{x:1,y:2});
        assert(solo && solo.boss);
        assert.equal(field.claimKill(key,0,map.id,kind),null);
        assert.equal(field.claimKill(key,1,map.id,kind),null);
        const timer=field.spawnState(key);
        assert.equal(timer.availableAt,now+plan.respawnMs);
        assert.equal(field.bestiaryState(kind),slot===0?'ready':'collected');
        assert.equal(field.collectMonster(kind),slot===0);
        const multi=field.claimMultiplayerKill(map.id,kind,key,'test-'+key);
        assert.equal(field.claimMultiplayerKill(map.id,kind,key,'test-'+key),null);
        assert.equal(field.bestiaryState(kind),'collected');
        assert.equal(field.collectMonster(kind),false);
        assert.deepEqual(field.spawnState(key),timer);
        for(const k of ['experience','gold','yuanbao','respawnMs','items'])assert.deepEqual(multi[k],solo[k],kind+' '+k);
    }
}
assert.equal(Object.keys(field.snapshot.spawns).length,8);
assert.equal(field.bestiaryBonusBps,1200);
now+=1000;
const restored=open(ECONOMY_KEY);
assert.deepEqual(restored.snapshot,field.snapshot);
const reentry=new Battle(require('../assets/resources/data/original.json'),map);
reentry.attachEconomy(restored,map);
for(const boss of reentry.units.slice(1)){
    assert.equal(boss.hp,0);
    assert.equal(reentry.respawnRemainingMs(boss),restored.rewardPlan(map.id,boss.kind).respawnMs-1000);
}
reentry.setAutoBattle(true);
now+=329000;
for(let i=0;i<100;i++)reentry.step();
assert.deepEqual(reentry.units.slice(1).filter(u=>u.hp>0).map(u=>u.kind),['zumaLeader','zumaLeader']);
assert.equal(reentry.units[reentry.hero.target].kind,'zumaLeader');

// Use a drop threshold between the base and boosted chances. The gold and diamond 90% misses must survive in multi.
for(const vip of [0,10]){
    restored.transaction(s=>{s.vip=vip});
    const threshold=a.drop.weights[tiers[0]]/10000*(1.5+vip/10);
    for(const offset of [-1e-10,0]){
        const rng=[.90,.90,threshold+offset,...(offset<0?[0]:[]),...tiers.slice(1).map(()=>miss),miss];
        restored.random=(_,stream)=>stream ? .87 : rng.shift();
        const r=restored.claimMultiplayerKill(map.id,h,bossHomeSpawnId(h),'roll-'+vip+'-'+offset);
        assert.deepEqual([r.gold,r.yuanbao,r.items.length,rng.length],[0,0,Number(offset<0),0]);
        if(offset<0)assert.equal(restored.snapshot.instances.at(-1).dropAffixesV5.length,1);
    }
}
console.log('PASS: eight live solo/multi rewards, VIP boundaries, double affixes, ring, currencies, recycling, collection, re-entry and automatic hunt');
