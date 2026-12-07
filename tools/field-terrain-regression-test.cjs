const assert = require('node:assert/strict');
const {Battle} = require('../assets/scripts/Battle.ts');
const {reachableGround, segmentFitsGrid} = require('../assets/scripts/MapTerrain.ts');
const {monsterAttackPlaybackRate} = require('../assets/scripts/MonsterConfig.ts');
const original = require('../assets/resources/data/original.json');
const canyon = require('../assets/resources/data/maps/scorching-canyon.json');
const fireDragon = require('../assets/resources/spine/fire-dragon-god/FireDragonGodPixels.json');

const emptyCanyon = {
    id: 'scorchingCanyon', width: canyon.width, height: canyon.height,
    seed: canyon.seed, heroSpawn: canyon.heroSpawn, wolfSpawns: [],
    obstacles: canyon.obstacles, collisionGrid: canyon.collisionGrid,
};
const noSkills = {kaitian: false, zhuri: false, liehuo: false};
const advance = (battle, steps) => {
    for (let tick = 0; tick < steps; tick++) battle.step();
};

// First supply the exact paid arrival from the bug report, then a known reachable point.
{
    const battle = new Battle(original, emptyCanyon);
    const radius = battle.hero.radius;
    const ground = reachableGround(emptyCanyon, radius);
    const stranded = {x: 40.02322362642735, y: 40.617800333686176};
    assert(battle.canOccupy(stranded.x, stranded.y, radius + .35));
    assert(!ground.contains(stranded, radius));
    const safe = {x: -71.75, y: 31.75};
    assert(ground.contains(safe, radius + .35));
    const rolls = point => [point.x / (canyon.width * .22), point.y / (canyon.height * .22)]
        .flatMap(ratio => [.5 + ratio / 2, .5 - ratio / 2]);
    const values = [...rolls(stranded), ...rolls(safe)];
    const arrival = battle.randomArrivalPoint(() => values.shift() ?? .5);
    assert(Math.hypot(arrival.x - safe.x, arrival.y - safe.y) < 1e-9);
    assert.equal(values.length, 0);
    assert(ground.contains(arrival, radius + .35));
}

// The audit's blocked melee line. Nearby clear terrain provides the positive control.
{
    const heroSpawn = {x: -10.963525712209579, y: 63.45311119331152};
    const enemySpawn = {x: -10.536474287790421, y: 65.04688880668849};
    const battle = new Battle(original, {...emptyCanyon, heroSpawn, fireLizardSpawns: [enemySpawn]});
    const [hero, enemy] = battle.units;
    battle.enabled = noSkills;
    battle.attackRange = [150, 150];
    for (const unit of [hero, enemy]) {
        assert(battle.canOccupy(unit.x, unit.y, unit.radius));
        assert(Math.hypot(hero.x - enemy.x, hero.y - enemy.y) <= battle.attackDistance(unit, unit === hero ? enemy : hero));
        unit.hp = unit.maxHp = 5000;
        unit.speed = 0;
    }
    assert(!segmentFitsGrid(canyon.collisionGrid, hero, enemy));
    advance(battle, 60);
    assert.equal(battle.events.filter(event => event.type === 'hit').length, 0);
    Object.assign(hero, canyon.heroSpawn);
    const nearby = {x: hero.x + 1.25, y: hero.y};
    assert(battle.canOccupy(nearby.x, nearby.y, enemy.radius));
    Object.assign(enemy, nearby);
    advance(battle, 60);
    const hits = battle.events.filter(event => event.type === 'hit');
    assert(hits.some(event => event.unit === hero.id && event.target === enemy.id && event.amount > 0));
    assert(hits.some(event => event.unit === enemy.id && event.target === hero.id && event.amount > 0));
}

// Facing a barrier cannot make pursuit stop at a point that is in range through the wall.
{
    const battle = new Battle(original, {width: 12, height: 12, seed: 1,
        heroSpawn: {x: -.8, y: 0}, fireLizardSpawns: [{x: .8, y: 0}], wolfSpawns: [],
        obstacles: [{x: 0, y: 0, radius: .2, kind: 'rock'}]});
    const [hero, enemy] = battle.units;
    battle.enabled = noSkills;
    hero.hp = hero.maxHp = 5000;
    enemy.hp = enemy.maxHp = 5000;
    enemy.alert = 0;
    advance(battle, 150);
    assert(battle.events.some(event => event.type === 'hit' && event.unit === hero.id && event.target === enemy.id));
    assert(Math.hypot(hero.x + .8, hero.y) > .1, 'hero approached around the obstacle before hitting');
}

// The selected target is visible. A second target beyond the obstacle takes no line damage.
for (const ability of ['cisha', 'kaitian', 'zhuri']) {
    const battle = new Battle(original, {width: 12, height: 12, seed: 1,
        heroSpawn: {x: 0, y: 0}, deerSpawns: [{x: 1, y: 0}, {x: 2.3, y: 0}], wolfSpawns: [],
        obstacles: [{x: 1.65, y: 0, radius: .12, kind: 'rock'}]});
    battle.enabled = {...noSkills, kaitian: ability === 'kaitian', zhuri: ability === 'zhuri'};
    battle.hero.target = 1;
    for (const enemy of battle.units.slice(1)) enemy.alert = 0;
    advance(battle, 7);
    assert.deepEqual(battle.events.filter(event => event.type === 'hit').map(event => event.target), [1], ability);
}

// Measure the authored animation timeline and the normal battle lock independently.
{
    const battle = new Battle(original, {width: 12, height: 12, seed: 1, id: 'scorchingCanyon',
        heroSpawn: {x: 1.2, y: 0}, fireDragonGodSpawns: [{x: 0, y: 0}], wolfSpawns: [], obstacles: []});
    const [hero, dragon] = battle.units;
    hero.hp = hero.maxHp = 5000;
    hero.alert = 0;
    advance(battle, 20);
    const lastKeyTime = value => value && typeof value === 'object'
        ? Math.max(value.time ?? 0, ...Object.values(value).map(lastKeyTime)) : 0;
    const animationMs = lastKeyTime(fireDragon.animations.attack) * 1000 / monsterAttackPlaybackRate(dragon.kind);
    const attack = battle.events.find(event => event.type === 'attack' && event.unit === dragon.id);
    assert(attack);
    assert.equal(dragon.moveReadyAt - attack.time, animationMs);
    assert(battle.events.some(event => event.type === 'hit' && event.unit === dragon.id && event.target === hero.id));
}

console.log('PASS connected paid arrival, terrain-aware melee, obstacle pursuit, sword lines and Fire Dragon attack timing');
