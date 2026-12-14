const assert = require('node:assert/strict');
const { Battle } = require('../assets/scripts/core/Battle.ts');
const { SPAWN_RETRY_MS } = require('../assets/scripts/core/BossSpawn.ts');
const { MAP_MONSTER_SPAWNS, applyConfiguredMonsterSpawns } = require('../assets/scripts/core/MapMonsterSpawns.ts');
const { monsterFootprint } = require('../assets/scripts/core/MonsterConfig.ts');
const { approvedDisplayMap } = require('../assets/scripts/core/MonsterRoster.ts');
const data = require('../assets/resources/data/original.json');
const { parseMapCatalog } = require('../assets/scripts/MapCatalog.ts');
const catalog = require('../assets/resources/data/map-catalog.json');
const preview = require('../assets/resources/data/preview-map-catalog.json');
const row = parseMapCatalog(catalog).maps.find(m=>m.id==='bossHomeTomb');
assert.equal(row.mode,'field');
assert.equal(row.minimapTexture,'art/combat-minimap/boss-home-tomb');
assert(!preview.maps.some(m=>m.id===row.id));
assert(!catalog.maps.some(m=>m.id==='bossHome'));
const source = require('../assets/resources/'+row.resource+'.json');
const tomb = approvedDisplayMap(applyConfiguredMonsterSpawns(source));
assert.throws(()=>applyConfiguredMonsterSpawns({...source,zumaLeaderSpawns:source.zumaLeaderSpawns.slice(0,1)}),/station/);
assert.throws(()=>applyConfiguredMonsterSpawns({...source,corpseKingSpawns:[source.heroSpawn]}),/station/);
assert.throws(()=>applyConfiguredMonsterSpawns({...source,zumaLeaderSpawns:source.fireDragonGodSpawns}),/station/);
assert.throws(()=>applyConfiguredMonsterSpawns({...source,deerSpawns:[source.heroSpawn]}),/station/);
const battle = new Battle(data, tomb);
const bosses = battle.units.slice(1);
const fieldSpawns = Object.values(MAP_MONSTER_SPAWNS).flat();
assert.equal(bosses.length, 8);
assert.equal(new Set(bosses.map(u => u.origin.spawnId)).size, 8);
for (const kind of ['zumaLeader','huangquanLeader','magicDragonLord','fireDragonGod']) {
    const pair = bosses.filter(u => u.kind === kind);
    const key = 'bossHomeTomb|'+kind+'|fixed';
    assert.deepEqual(pair.map(u => u.origin.spawnId), [key, key+'|1']);
    assert(pair[0].x * pair[1].x + pair[0].y * pair[1].y < 0);
}

// Let the normal attack and death paths schedule the timer, including kills away from home.
function defeat(sim, boss) {
    const hero = sim.hero;
    Object.assign(hero, {x:boss.x + boss.radius + hero.radius + .08, y:boss.y, hp:100000, maxHp:100000});
    boss.hp = 1;
    boss.regeneration = undefined;
    for (let n = 0; n < 110 && boss.hp > 0; n++) sim.step();
    assert.equal(boss.hp, 0, boss.kind);
    Object.assign(hero, sim.map.heroSpawn);
}

function advanceTo(deadline) {
    assert.equal((deadline - battle.time) % battle.stepMs, 0);
    while (battle.time < deadline) {
        assert.equal(battle.result, 'playing');
        battle.step();
    }
    assert.equal(battle.time, deadline);
}

const deadlines = bosses.map(boss => {
    const rows = fieldSpawns.filter(r => r.monsterId === boss.kind);
    const fieldMs = rows[0]?.respawn.delayMs ?? (boss.kind === 'huangquanLeader' ? 840000 : undefined);
    assert(fieldMs > 0 && rows.every(row => row.respawn.delayMs === fieldMs));
    const home = tomb[boss.kind + 'Spawns'].find(p => p.spawnId === boss.origin.spawnId);
    assert.deepEqual([boss.x, boss.y], [home.x, home.y]);
    if (boss.kind !== 'fireDragonGod') boss.x += 2;
    defeat(battle, boss);
    if (boss.kind !== 'fireDragonGod') assert.notEqual(boss.deathPosition.x, home.x);
    assert.equal(battle.respawnRemainingMs(boss), fieldMs / 2, boss.kind);
    return {boss, home, deadline:battle.time + fieldMs / 2};
}).sort((a, b) => a.deadline - b.deadline);

assert.equal(battle.kills, 8);
for (const {boss, home, deadline} of deadlines) {
    assert.equal(battle.nextBossRespawnMs, deadline - battle.time);
    advanceTo(deadline - battle.stepMs);
    assert.equal(battle.units[boss.id], boss);
    assert.equal(boss.hp, 0);
    assert.equal(battle.respawnRemainingMs(boss), battle.stepMs);
    battle.step();
    const live = battle.units[boss.id];
    assert.equal(live.kind, boss.kind);
    assert.equal(live.hp, live.maxHp);
    assert.deepEqual([live.x, live.y], [home.x, home.y]);
    assert.equal(battle.respawnRemainingMs(live), 0);
}
assert.equal(battle.nextBossRespawnMs, 0);

// Even a blocked outer coil must postpone the return instead of relocating the dragon.
const dragon = battle.units.find(u => u.kind === 'fireDragonGod');
defeat(battle, dragon);
advanceTo(battle.time + battle.respawnRemainingMs(dragon) - battle.stepMs);
const coil = monsterFootprint(dragon.kind, dragon)[1];
Object.assign(battle.hero, {x:coil.x - .4, y:coil.y});
assert(Math.hypot(battle.hero.x - dragon.x, battle.hero.y - dragon.y) > dragon.radius + battle.hero.radius);
battle.step();
assert.equal(battle.units[dragon.id].hp, 0);
assert.equal(dragon.spawnRetryAt, battle.time + SPAWN_RETRY_MS);
Object.assign(battle.hero, tomb.heroSpawn);
advanceTo(dragon.spawnRetryAt);
const live = battle.units[dragon.id];
assert.equal(live.hp, live.maxHp);
assert.deepEqual([live.x, live.y], [dragon.origin.x, dragon.origin.y]);

const forest = new Battle(data, approvedDisplayMap(require('../assets/resources/data/maps/boss-home.json')));
defeat(forest, forest.units[1]);
assert.equal(forest.respawnRemainingMs(forest.units[1]), 5000);
console.log('PASS: eight independent half-time tomb boss respawns at fixed homes, occupied coil retry and unchanged forest');
