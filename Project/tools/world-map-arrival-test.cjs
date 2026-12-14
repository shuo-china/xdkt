const assert = require('node:assert/strict');
const path = require('node:path');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {parseMapCatalog, loadConfiguredMap, mapUrl} = require('../assets/scripts/MapCatalog.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {OriginalRandom} = require('../assets/scripts/OriginalRandom.ts');
const {EconomyStore, ECONOMY_KEY} = require('../assets/scripts/EconomyStore.ts');

const load = resource => require(path.join(__dirname, '../assets/resources', resource + '.json'));
const data = load('data/original');

function bossInOpeningView(point, boss) {
    const dy = boss.y - point.y;
    return Math.abs(boss.x - point.x) <= 4.5 && dy >= -4 && dy <= 8.5;
}

function verifyForestCooldown(map, preview, boss) {
    let now = 1700000000000, raw = null;
    const storage = {getItem:()=>raw, setItem:(_key,value)=>{raw=value;}};
    const store = new EconomyStore(load('data/economy-config'),load('data/backpack-catalog').items,
        load('data/recovery-stones').items,storage,{},ECONOMY_KEY,()=>now);
    const key = boss.origin.spawnId;
    const receipt = store.claimKill(key,0,map.id,boss.kind);
    assert.equal(receipt.respawnMs,210000);
    const saved = store.snapshot;
    const resumed = new Battle(data,map);
    resumed.attachEconomy(store,map);
    assert.equal(resumed.units.find(unit=>unit.economyKey===key).hp,0);
    const previewRandom = new OriginalRandom(20261127).sample;
    const resumedRandom = new OriginalRandom(20261127).sample;
    let outsideCount = 0;
    const points = new Set();
    for(let i=0;i<1000;i++){
        const p = preview.randomArrivalPoint(previewRandom,store);
        assert.deepEqual(resumed.randomArrivalPoint(resumedRandom),p,'Explicit and attached save must yield the same arrival');
        assert(Math.abs(p.x)<=.22*map.width && Math.abs(p.y)<=.22*map.height);
        assert(preview.canOccupy(p.x,p.y,preview.hero.radius+.35));
        if(!bossInOpeningView(p,boss))outsideCount++;
        points.add(p.x.toFixed(2)+','+p.y.toFixed(2));
    }
    assert(outsideCount>500,'A cooling boss should allow ordinary travel throughout the central area');
    assert(points.size>975,'Cooldown arrivals lost their position variation');
    assert.deepEqual(store.snapshot,saved,'Choosing travel locations must not alter the save');
    now+=receipt.respawnMs;
    for(let i=0;i<100;i++)assert(bossInOpeningView(preview.randomArrivalPoint(previewRandom,store),boss),'Due boss should be visible again');
}

async function verify() {
    const catalog = parseMapCatalog(load('data/map-catalog'));
    assert.throws(() => mapUrl(catalog, 'unregistered-test-field', 'http://localhost/'), /not registered/);
    const oldLink = await loadConfiguredMap(catalog, 'unregistered-test-field', resource => {
        assert.equal(resource, 'data/maps/mengzhong');
        return load(resource);
    });
    assert.equal(oldLink.map.id, catalog.defaultId);
    const fields = catalog.maps.filter(map => map.mode === 'field');
    for (const definition of fields) {
        const {map} = await loadConfiguredMap(catalog, definition.id, load);
        // Seed 49 puts a living boss within 10 units of the entrance on both forest layouts.
        map.monsterSpawnSeed = definition.id === 'squareForest' ? 49 : 20261129;
        const battle = new Battle(data, approvedDisplayMap(map));
        const initialSpawns = battle.units.map(unit => unit.origin);
        const openingPositions = battle.units.slice(1).map(({x,y}) => [x,y]);
        const random = new OriginalRandom(20261119).sample;
        const points = new Set();
        const forestBosses = definition.id === 'squareForest' ? battle.units.filter(unit=>unit.kind==='evilCentipede') : [];
        const centralBoss = forestBosses.find(boss=>distance(boss.origin,map.heroSpawn)<=10);
        if (definition.id === 'squareForest') {
            assert.equal(forestBosses.length,2);
            assert(centralBoss,'fixture exercises nearby boss and saved cooldown travel');
        }
        let innerCount = 0;
        for (let i = 0; i < 1000; i++) {
            const point = battle.randomArrivalPoint(random);
            const relative = Math.max(Math.abs(point.x / map.width), Math.abs(point.y / map.height));
            assert.ok(relative <= .22, definition.id);
            if (relative <= .13) innerCount++;
            assert.ok(battle.canOccupy(point.x, point.y, battle.hero.radius + .35));
            assert.ok(map.obstacles.every(obstacle => distance(point, obstacle) >= battle.hero.radius + .35 + obstacle.radius));
            assert.ok(battle.units.slice(1).every(unit => distance(point, unit) >= battle.hero.radius + .35 + unit.radius + 2));
            assert.ok(forestBosses.every(boss => distance(point,boss)>=7), 'Forest arrival in boss safety buffer');
            if(centralBoss)assert(bossInOpeningView(point,centralBoss),'Living central boss should be visible on arrival');
            points.add(`${point.x.toFixed(2)},${point.y.toFixed(2)}`);
        }
        assert.ok(innerCount > 500, definition.id);
        assert.ok(points.size > 975, definition.id);
        if(centralBoss)verifyForestCooldown(map,battle,centralBoss);
        else {
            const a = new OriginalRandom(20261127).sample, b = new OriginalRandom(20261127).sample;
            const storedCooldowns = {now:()=>1,spawnState:()=>({generation:1,availableAt:600001})};
            for(let i=0;i<100;i++)assert.deepEqual(battle.randomArrivalPoint(a),battle.randomArrivalPoint(b,storedCooldowns),definition.id);
        }
        const arrival = battle.randomArrivalPoint(random);
        battle.restart(arrival,map.monsterSpawnSeed);
        assert.deepEqual(battle.hero.origin, arrival);
        assert.deepEqual(battle.units.slice(1).map(unit => unit.origin), initialSpawns.slice(1));
        assert.deepEqual(battle.units.slice(1).map(({x,y})=>[x,y]), openingPositions, 'Travel preview and live monster positions');
        battle.restart();
        assert.deepEqual(battle.hero.origin, map.heroSpawn);
    }

    const fallback = new Battle(data, {
        width: 20, height: 20, heroSpawn: {x: 6, y: 4}, wolfSpawns: [],
        obstacles: [{x: 0, y: 0, radius: 1, kind: 'rock'}], seed: 7
    });
    assert.deepEqual(fallback.randomArrivalPoint(() => .5), fallback.map.heroSpawn);
    fallback.map.heroSpawn = {x: 0, y: 0};
    assert.throws(() => fallback.randomArrivalPoint(() => .5), /地图暂无可用落点/);
    console.log('PASS closed map routing and world map arrival:', fields.length * 1000, 'central standable samples, forest boss visibility and alert range, cooldown, restart and fallback');
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
