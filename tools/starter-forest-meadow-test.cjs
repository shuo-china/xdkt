const assert = require('node:assert/strict');
const path = require('node:path');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {EconomyStore} = require('../assets/scripts/EconomyStore.ts');
const {loadConfiguredMap, parseMapCatalog} = require('../assets/scripts/MapCatalog.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {OriginalRandom} = require('../assets/scripts/OriginalRandom.ts');
const {cumulativeExperience} = require('../assets/scripts/WarriorProgression.ts');
const load = resource => require(path.join(__dirname, '../assets/resources', resource + '.json'));
const catalog = parseMapCatalog(load('data/map-catalog'));
const combat = load('data/original');

function account(seed) {
    const clock = {now:1800000000000 + seed};
    const memory = new Map();
    const disk = {getItem:key=>memory.get(key) ?? null, setItem:(key,value)=>memory.set(key,value)};
    const economy = new EconomyStore(load('data/economy-config'), load('data/backpack-catalog').items,
        load('data/recovery-stones').items, disk, {}, 'forest', ()=>clock.now);
    return {clock, economy};
}

function enter(map, seed, economy) {
    const random = new OriginalRandom(seed);
    const field = {...map, monsterSpawnSeed:random.next()};
    const b = new Battle(combat, field);
    const arrival = b.randomArrivalPoint(random.sample, economy);
    const preview = b.units.slice(1).map(u=>[u.origin.spawnId,u.x,u.y]);
    b.attachEconomy(economy, field, true);
    b.applyEquipment([...Object.values(economy.equipped).map(id=>economy.ownedItem(id)),economy.stoneItem]);
    b.restart(arrival, field.monsterSpawnSeed);
    assert.deepEqual(b.units.slice(1).map(u=>[u.origin.spawnId,u.x,u.y]), preview);
    return b;
}

function step(b, clock) {
    clock.now += b.stepMs;
    b.events.length = 0;
    b.step();
    assert(!b.economyError, b.economyError);
}

async function verify() {
    const loadForest = async () => approvedDisplayMap((await loadConfiguredMap(catalog,'squareForest',load)).map);
    const forest = await loadForest(), boss = forest.evilCentipedeSpawns[1];
    const fresh = account(54), returning = account(54);
    returning.economy.transaction(s=>{s.experienceMilli=cumulativeExperience(10)*1000;});
    assert(returning.economy.claimKill(boss.spawnId,0,forest.id,'evilCentipede'));
    returning.clock.now=returning.economy.spawnState(boss.spawnId).availableAt;
    const reloadedForest=await loadForest();
    const layout=b=>b.units.map(u=>[u.origin.spawnId,u.x,u.y]);
    for(let i=0;i<64;i++){
        const seed=12317+i*379;
        const a=enter(forest,seed,fresh.economy), b=enter(reloadedForest,seed,returning.economy);
        assert.equal(a.progression.level,1);
        assert.equal(a.enemyCount,16);
        assert.equal(a.units.filter(u=>u.kind==='deer'&&u.hp>0).length,6);
        assert.equal(a.units.filter(u=>u.kind==='sheep'&&u.hp>0).length,4);
        assert.equal(a.units.filter(u=>u.kind==='orc'&&u.hp>0).length,4);
        assert(a.units.every(u=>u.hp>0));
        assert.deepEqual(layout(a),layout(b));
    }

    for(const kind of ['orc','evilCentipede']){
        const b=enter(forest,971,fresh.economy);
        b.hero.x=forest.heroSpawn.x;
        b.hero.y=forest.heroSpawn.y;
        const target=b.units.find(u=>u.kind===kind&&distance(u,b.hero)>10);
        assert(target,kind+' beyond the entrance');
        for(const unit of b.units.slice(1))if(unit!==target)unit.hp=0;
        b.setAutoBattle(true);
        step(b,fresh.clock);
        assert.equal(b.progression.level,1);
        assert.equal(b.hero.target,target.id);
        b.setInput(.5,0);
        assert(!b.autoBattleEnabled);
    }

    const b=enter(forest,12317,fresh.economy), target=b.units.find(u=>u.kind==='sheep');
    b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:1000000}},target,{dmg:10000});
    assert(b.events.some(event=>event.reward&&event.unit===target.id));
    const saved=fresh.economy.snapshot;
    const reentry=enter(reloadedForest,12318,fresh.economy);
    const same=reentry.units.find(u=>u.economyKey===target.economyKey);
    assert(same&&same.hp===0&&reentry.respawnRemainingMs(same)>0);
    assert.deepEqual(fresh.economy.snapshot,saved);
    console.log('PASS: uniform forest layout, first-level pursuit beyond the entrance, kill rewards and persisted respawn');
}

verify().catch(error=>{console.error(error);process.exitCode=1;});
