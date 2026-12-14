const assert = require('node:assert/strict');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {applyConfiguredMonsterSpawns, MAP_MONSTER_SPAWNS} = require('../assets/scripts/MapMonsterSpawns.ts');
const {MONSTER_TEMPLATES} = require('../assets/scripts/MonsterTemplates.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {EconomyStore, ECONOMY_KEY} = require('../assets/scripts/EconomyStore.ts');
const fields = require('../assets/resources/data/map-catalog.json').maps;
const data = require('../assets/resources/data/original.json');
const expectedAreaPerMonster = 145;
// Keep explicit live-map counts so the starter gentleness and field density cannot regress.
const normalCounts = {squareForest:19, centipedeCave:49, lostDesert:150, scorchingCanyon:85,
    demonDragonWasteland:232, womaTemple:445, womaForestTemple:149};

function fieldBattle(source) {
    const map = approvedDisplayMap(applyConfiguredMonsterSpawns(source));
    return new Battle(data, map);
}

function normals(battle) {
    return battle.units.filter(unit => MONSTER_TEMPLATES[unit.kind]?.category === 'normal');
}

function generated(battle) {
    const legacy = new Set(MAP_MONSTER_SPAWNS[battle.map.id].map(row => row.spawnId));
    return battle.units.slice(1).filter(unit => !legacy.has(unit.origin.spawnId));
}

for (const field of fields) {
    const source = require('../assets/resources/' + field.resource + '.json');
    if (field.mode !== 'field') {
        assert.deepEqual(fieldBattle(source).units.map(u => u.origin), new Battle(data, source).units.map(u => u.origin));
        continue;
    }
    const battle = fieldBattle(source), rows = MAP_MONSTER_SPAWNS[field.id];
    if(field.id==='bossHomeTomb'){
        assert.equal(normals(battle).length,0);
        assert.equal(battle.enemyCount,8);
        continue;
    }
    assert.equal(normals(battle).length, normalCounts[field.id], field.id + " ordinary population");
    let paired = 0;
    for (let seed = 1; seed <= 100; seed++) {
        battle.restart(battle.map.heroSpawn, seed * 7919);
        const live = normals(battle).filter(u => u.hp > 0);
        assert.equal(live.length, normalCounts[field.id], field.id + ' opening shortfall');
        for (const u of live) {
            const area = battle.map.normalSpawnRegions.get(u.origin.spawnId);
            assert(area.sites.some(p => p.x === u.x && p.y === u.y), u.origin.spawnId);
            if (live.some(v => {
                if (u === v || distance(u,v) > 5) return false;
                const steps = Math.ceil(distance(u,v) / .5);
                for (let i=1; i<steps; i++) {
                    const p = {x:u.x+(v.x-u.x)*i/steps,y:u.y+(v.y-u.y)*i/steps};
                    if (!battle.map.fieldSpawnGround.contains(p,Math.max(u.radius,v.radius))) return false;
                }
                return true;
            })) paired++;
        }
    }
    const share = paired / (100 * normalCounts[field.id]);
    assert(share >= .15 && share <= .30, field.id + ' nearby ordinary monsters: ' + share);
    const ids = new Set(battle.units.slice(1).map(unit => unit.origin.spawnId));
    assert.equal(ids.size, battle.enemyCount, field.id + ' duplicate spawn ID');
    for (const row of rows) assert(ids.has(row.spawnId), row.spawnId);
    assert.deepEqual(new Set(battle.units.slice(1).map(u => u.kind)), new Set(rows.map(row => row.monsterId)));
    const additions = generated(battle);
    for (const u of additions) {
        assert.equal(MONSTER_TEMPLATES[u.kind].category, 'normal');
        const [mapId, kind, category, slot, ...rest] = u.origin.spawnId.split('|');
        assert.deepEqual([mapId, kind, category, ...rest], [field.id, u.kind, 'area']);
        assert.match(slot, /^\d+$/);
        assert(battle.canOccupy(u.x, u.y, u.radius), u.origin.spawnId);
        assert(Math.abs(u.x) + u.radius <= source.width / 2 && Math.abs(u.y) + u.radius <= source.height / 2);
        assert(distance(u, source.heroSpawn) >= 7, u.origin.spawnId + ' crowds the entrance');
        assert(battle.units.every(other => other === u || distance(u, other) >= u.radius + other.radius));
    }
}

const mixedFields = {
    scorchingCanyon: {fireLizard:29, templeGuard:28, giantScytheSpider:28},
    demonDragonWasteland: {dragonMoth:77, demonDragonBladesman:78, demonDragonBruiser:77},
};
for (const [id, expected] of Object.entries(mixedFields)) {
    const field = fields.find(map => map.id===id), battle = fieldBattle(require('../assets/resources/' + field.resource + '.json'));
    const kinds = Object.keys(expected);
    const visits = Object.fromEntries(kinds.map(kind => [kind, [0,0,0,0]]));
    const fullCoverage = Object.fromEntries(kinds.map(kind => [kind, 0]));
    const trials = 256;
    for (let seed=1; seed<=trials; seed++) {
        battle.restart(battle.map.heroSpawn,seed);
        for (const kind of kinds) {
            const units = normals(battle).filter(unit => unit.kind===kind&&unit.hp>0);
            assert.equal(units.length,expected[kind],id+' '+kind);
            const quadrants = [0,0,0,0];
            for (const unit of units) quadrants[Number(unit.x>=0)+2*Number(unit.y>=0)]++;
            fullCoverage[kind] += Number(quadrants.every(count => count>0));
            quadrants.forEach((count,index) => visits[kind][index]+=count);
        }
    }
    for (let quadrant=0; quadrant<4; quadrant++) {
        const shares = kinds.map(kind => visits[kind][quadrant]/(trials*expected[kind]));
        assert(Math.max(...shares)-Math.min(...shares)<.09,id+' uneven regional distribution');
    }
    const newlyDistributed = id==='scorchingCanyon' ? 'fireLizard' : 'dragonMoth';
    assert.equal(fullCoverage[newlyDistributed],trials,id+' expected all regions for '+newlyDistributed);
    for (const kind of kinds) assert(fullCoverage[kind]>=.90*trials,id+' missing regional coverage for '+kind);
    const oldSlots = MAP_MONSTER_SPAWNS[id].filter(row=>row.populationMode==='supplemental');
    assert.equal(oldSlots.length,3);
    for (const row of oldSlots) assert(normals(battle).some(unit=>unit.origin.spawnId===row.spawnId));
}

// The same authored roster and seed are used at several sizes and terrain layouts.
function forest(width, height, terrain = 'open', obstacles = [], cellSize = 1, wallX = 32) {
    const columns = width / cellSize, rows = height / cellSize, wall = (width / 2 + wallX) / cellSize;
    const row = Array.from({length: columns}, (_, col) => {
        if ((terrain === 'wall' && col === wall) || (terrain === 'void' && col >= wall)) return '0';
        return '1';
    }).join('');
    return {id: 'squareForest', width, height, seed: 71, heroSpawn: {x: 0, y: 0}, wolfSpawns: [], obstacles,
        collisionGrid: {columns, rows, originX: -width/2, originY: height/2,
            cellWidth: cellSize, cellHeight: cellSize, passable: Array(rows).fill(row)}};
}
// Added fixed camps are additive and are not part of the terrain-density budget.
const densityNormals=battle=>normals(battle).filter(unit=>!unit.origin.spawnId?.endsWith('|starter-extra'));
const tiny = fieldBattle(forest(40, 40)), tinyCut = fieldBattle(forest(40, 40, 'wall', [], 1, 4));
// For 1-unit cells, the body clears 38 × 38 centres in the open map and 22 × 38 west of the wall.
assert.equal(densityNormals(tiny).length, Math.round(38*38/expectedAreaPerMonster), 'a smaller field drops below its ten ordinary anchors');
assert.equal(densityNormals(tinyCut).length, Math.round(22*38/expectedAreaPerMonster), 'the wall also removes unreachable authored slots');
assert.deepEqual(densityNormals(tinyCut).map(u => u.kind).sort(), ['deer','deer','orc','orc','sheep','sheep']);
for (const u of normals(tinyCut).filter(unit=>unit.hp>0)) {
    assert(u.x + u.radius <= 4 && tinyCut.canOccupy(u.x, u.y, u.radius), u.origin.spawnId);
}
assert.equal(normals(tinyCut).find(unit=>unit.origin.spawnId==='squareForest|sheep|starter-extra')?.hp,0);
const small = fieldBattle(forest(80, 100)), largeSource = forest(160, 100), large = fieldBattle(largeSource);
const deerAnchor = MAP_MONSTER_SPAWNS.squareForest.find(row => row.monsterId === 'deer');
const stone = {kind: 'rock', x: 9.75, y: 3.375, radius: .1}, deerRadius = MONSTER_TEMPLATES.deer.radius;
assert(distance({x: 10.5, y: 3.5}, stone) > deerRadius + stone.radius, 'cell centre clears the rock');
assert(distance(deerAnchor.location, stone) < deerRadius + stone.radius, 'authored position clips the rock');
const nearRock = fieldBattle(forest(80, 100, 'open', [stone]));
assert(normals(nearRock).every(u => distance(u, stone) >= u.radius + stone.radius));
assert(!normals(nearRock).some(u => u.origin.spawnId === deerAnchor.spawnId));
assert.equal(normals(nearRock).length, normals(small).length);
const resized = fieldBattle({...large.map, ...forest(40, 40)});
assert.deepEqual(resized.map.areaSpawnKinds, tiny.map.areaSpawnKinds, 'reapplying after shrinking clears retired slot IDs');
const smallCount = densityNormals(small).length, largeCount = densityNormals(large).length;
assert(Math.abs(largeCount - 2 * smallCount) <= 2 && largeCount > smallCount, 'double the available area');
assert.equal(largeCount, Math.round(158*98/expectedAreaPerMonster), 'ordinary monsters per reachable square world unit');
const finerGrid = fieldBattle(forest(160, 100, 'open', [], .5));
assert(Math.abs(densityNormals(finerGrid).length - largeCount) <= 2, 'grid resolution does not multiply world area');
for (const xSign of [-1, 1]) for (const ySign of [-1, 1]) {
    assert(generated(large).some(u => xSign*u.x > 40 && ySign*u.y > 20), 'large-map outer quarters');
}
const rock = {kind: 'rock', x: -49, y: -14, radius: 13};
const divided = fieldBattle(forest(160, 100, 'wall', [rock]));
const clipped = fieldBattle(forest(160, 100, 'void', [rock]));
assert.equal(normals(divided).length, normals(clipped).length, 'an isolated chamber contributes no population');
assert(normals(divided).length < largeCount, 'walls reduce available area');
for (const u of generated(divided)) {
    assert(u.x + u.radius <= 32, 'monster beyond a full-height wall');
    assert(distance(u, rock) >= u.radius + rock.radius, 'monster overlaps a circular obstacle');
}

let raw = null, now = 1700000000000;
const storage = {getItem: () => raw, setItem: (_key, value) => { raw = value; }};
function reload() {
    const battle = fieldBattle(largeSource);
    const store = new EconomyStore(require('../assets/resources/data/economy-config.json'),
        require('../assets/resources/data/backpack-catalog.json').items, require('../assets/resources/data/recovery-stones.json').items,
        storage, {}, ECONOMY_KEY, () => now);
    battle.attachEconomy(store, battle.map);
    return battle;
}
let battle = reload();
const units = generated(battle), a = units[0], b = units.find(unit => unit !== a && unit.kind === a.kind);
assert(b, 'two generated slots of the same kind');
const firstAnchor = MAP_MONSTER_SPAWNS.squareForest.find(row => row.monsterId === a.kind);
const originalOverride = firstAnchor.rewardOverride;
try {
    firstAnchor.rewardOverride = {goldMin: 777, goldMax: 777};
    assert.equal(battle.economy.rewardPlan('squareForest', a.kind, firstAnchor.spawnId).reward.goldMin, 777);
    assert.deepEqual(battle.economy.rewardPlan('squareForest', a.kind, a.origin.spawnId).reward,
        MONSTER_TEMPLATES[a.kind].reward, 'a single authored reward override is local to its anchor');
} finally {
    if (originalOverride) firstAnchor.rewardOverride = originalOverride;
    else delete firstAnchor.rewardOverride;
}
function kill(unit) {
    const key = unit.origin.spawnId;
    assert.equal(unit.economyKey, key);
    battle.applyHit({...battle.hero, attrs: {...battle.hero.attrs, 3: 1000000}}, unit, {dmg: 10000});
    const receipt = battle.events.find(event => event.type === 'death' && event.unit === unit.id)?.reward;
    assert.equal(receipt?.eventId, key + ':0');
    assert.equal(receipt.boss, false);
    assert.equal(receipt.respawnMs, MAP_MONSTER_SPAWNS.squareForest.find(row => row.monsterId === unit.kind).respawn.delayMs);
    assert.equal(battle.economy.claimKill(key, 0, battle.map.id, unit.kind), null);
    return now + receipt.respawnMs;
}
const firstDue = kill(a);
assert(b.hp > 0);
now += 1000;
const secondDue = kill(b);
const savedWallet = battle.economy.wallet;
battle = reload();
assert.deepEqual(battle.units.map(unit => unit.origin), large.units.map(unit => unit.origin), 'stable locations and IDs');
assert.deepEqual(battle.economy.wallet, savedWallet);
assert.equal(battle.units[a.id].hp, 0);
assert.equal(battle.units[b.id].hp, 0);
now = firstDue - 1;
battle.step();
assert.equal(battle.units[a.id].hp, 0);
now = firstDue;
battle.step();
assert(battle.units[a.id].hp > 0);
assert.equal(battle.units[b.id].hp, 0);
now = secondDue;
battle.step();
assert(battle.units[b.id].hp > 0);
assert.deepEqual(battle.economy.wallet, savedWallet);
assert.deepEqual(largeSource, forest(160, 100), 'source map is reusable across loads');
console.log('PASS field density scales with reachable area, respects terrain and preserves independent generated respawns');
