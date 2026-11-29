const assert = require('node:assert/strict');
const path = require('node:path');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {EconomyStore} = require('../assets/scripts/EconomyStore.ts');
const {loadConfiguredMap, parseMapCatalog} = require('../assets/scripts/MapCatalog.ts');
const {approvedDisplayMap, mapForMonster} = require('../assets/scripts/MonsterRoster.ts');
const {OriginalRandom} = require('../assets/scripts/OriginalRandom.ts');
const {cumulativeExperience} = require('../assets/scripts/WarriorProgression.ts');
const load = resource => require(path.join(__dirname, '../assets/resources', resource + '.json'));
const catalog = parseMapCatalog(load('data/map-catalog'));
const combat = load('data/original');
const grazer = u => u.kind === 'sheep' || u.kind === 'deer';

function account(seed) {
    const clock = {now:1800000000000 + seed};
    const memory = new Map();
    const disk = {getItem:key=>memory.get(key) ?? null, setItem:(key,value)=>memory.set(key,value)};
    const economy = new EconomyStore(load('data/economy-config'), load('data/backpack-catalog').items,
        load('data/recovery-stones').items, disk, {}, 'meadow', ()=>clock.now);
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
    const forest = async player=>approvedDisplayMap((await loadConfiguredMap(catalog,'squareForest',load,player)).map);
    const returning = account(54).economy;
    const meadow = await forest(returning);
    assert(meadow.starterMeadow);
    returning.transaction(s=>{s.experienceMilli=cumulativeExperience(10)*1000;});
    assert((await forest(returning)).starterMeadow);
    returning.claimKill(meadow.evilCentipedeSpawns[1].spawnId,0,meadow.id,'evilCentipede');
    assert(!(await forest(returning)).starterMeadow);
    assert(!(await loadConfiguredMap(catalog,'centipedeCave',load,returning)).map.starterMeadow);
    const solo = mapForMonster(meadow, load('data/monster-catalog').monsters.find(option=>option.id==='orc'));
    assert(!solo.starterMeadow);

    let deaths = 0;
    for (let i=0; i<64; i++) {
        const seed = 12317 + i*379;
        const {clock,economy} = account(seed);
        const b = enter(meadow,seed,economy);
        const fromEntrance = u=>distance(u,meadow.heroSpawn);
        const nearby = b.units.slice(1).filter(u=>fromEntrance(u)<=9.5 && u.x<=meadow.heroSpawn.x && u.y>=meadow.heroSpawn.y);
        assert.deepEqual(nearby.map(u=>u.kind).sort(), ['deer','orc','sheep']);
        assert(b.enemyCount===14 && b.units.every(u=>u.hp>0));
        assert(fromEntrance(b.hero)<=3.6);
        assert(b.units.slice(1).filter(u=>!nearby.includes(u)).every(u=>nearby.every(n=>distance(u,n)>u.alert+2)));
        b.setAutoBattle(true);
        let first;
        while (b.time<120000 && b.hero.hp>0) {
            step(b,clock);
            if (b.hero.target>=0) assert(grazer(b.units[b.hero.target]));
            for (const ev of b.events) {
                if (ev.type==='hit' && ev.target===0) assert(grazer(b.units[ev.unit]));
                if (!first && ev.reward) first={unit:b.units[ev.unit],time:b.time};
            }
            if (first && i===0 && first.time===b.time) {
                assert(economy.totalExperience>0 && economy.wallet.gold>0);
                const slot=first.unit.economyKey, saved=economy.snapshot;
                const reentry=enter(meadow,seed+1,economy);
                const same=reentry.units.find(u=>u.economyKey===slot);
                assert(same && same.hp===0 && reentry.respawnRemainingMs(same)>0);
                assert.deepEqual(economy.snapshot,saved);
            }
        }
        assert(first && first.time<30000);
        if (b.hero.hp===0) deaths++;
    }
    assert(deaths<=3, 'too many new characters died at the forest entrance');

    const {clock,economy} = account(971);
    economy.transaction(s=>{s.experienceMilli=(cumulativeExperience(4)-1)*1000;});
    const b = enter(meadow,971,economy);
    assert.equal(b.progression.level,3);
    b.setAutoBattle(true);
    while (b.time<30000 && b.progression.level===3) step(b,clock);
    assert.equal(b.progression.level,4);
    // Both grazing slots are unavailable. The current hunt can now seek the isolated orc.
    for (const u of b.units.filter(grazer)) u.hp=0;
    b.hero.hp=b.hero.maxHp-1;
    step(b,clock);
    assert(b.hero.target<0 || b.units[b.hero.target].hp===0);
    b.hero.hp=b.hero.maxHp;
    const deadline=b.time+2000;
    while (b.time<deadline && b.units[b.hero.target]?.kind!=='orc') step(b,clock);
    const orc=b.units[b.hero.target];
    assert(orc && orc.origin.spawnId===meadow.orcSpawns[0].spawnId);

    for (const kind of ['orc','evilCentipede']) {
        const manual = enter(meadow,382,economy);
        const foe=manual.units.find(u=>u.kind===kind && distance(u,meadow.heroSpawn)>10);
        manual.hero.x=foe.x+manual.hero.radius+foe.radius;
        manual.hero.y=foe.y;
        manual.setAutoBattle(true);
        manual.setInput(.5,0);
        step(manual,clock);
        manual.setInput(0,0);
        assert(!manual.autoBattleEnabled);
        let attacked=false;
        while (manual.hero.hp>0 && manual.time<8000 && !attacked) {
            step(manual,clock);
            attacked=manual.events.some(ev=>ev.type==='attack' && ev.unit===foe.id && ev.target===0);
        }
        assert(attacked,'manual approach should engage '+kind);
    }
    console.log('PASS: starter forest arrivals, first kills, saved cooldowns, recovery, level 4 and manual forest encounters');
}

verify().catch(error=>{console.error(error);process.exitCode=1;});
