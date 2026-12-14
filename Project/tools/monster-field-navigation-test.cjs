const assert = require('node:assert/strict');
const { Battle, distance } = require('../assets/scripts/Battle.ts');
const { applyConfiguredMonsterSpawns } = require('../assets/scripts/MapMonsterSpawns.ts');
const { approvedDisplayMap } = require('../assets/scripts/MonsterRoster.ts');
const catalog = require('../assets/resources/data/map-catalog.json');
const original = require('../assets/resources/data/original.json');

function field(id) {
    const { resource } = catalog.maps.find(map => map.id === id);
    const configured = applyConfiguredMonsterSpawns({ ...require('../assets/resources/' + resource + '.json'), id });
    // Place the actors at the recorded approaches for this wall-navigation fixture.
    return new Battle(original, {...approvedDisplayMap(configured),monsterSpawnSeed:undefined});
}

// Walkable routes around the walls, in map cells.
function checkDisengagement(id, kind, corners) {
    const b = field(id), enemy = b.units.find(u => u.kind === kind), grid = b.map.collisionGrid;
    // Keep nearby monsters active while the player leads this one around the wall.
    b.hero.hp = b.hero.maxHp = 5000;
    let [col, row] = corners[0];
    const point = () => ({ x: grid.originX + (col + .5) * grid.cellWidth, y: grid.originY - (row + .5) * grid.cellHeight });
    const approach = point();
    Object.assign(b.hero, approach);
    const waypoints = [];
    for (const [endCol, endRow] of corners.slice(1)) {
        while (col !== endCol || row !== endRow) {
            col += Math.sign(endCol - col);
            row += Math.sign(endRow - row);
            const next = point();
            assert.ok(b.canOccupy(next.x, next.y, b.hero.radius), id + ' blocked pursuit waypoint ' + col + ',' + row);
            waypoints.push(next);
        }
    }
    let index = 0, breakingAway = false, lastSeen = approach;
    const leadDistance = Math.max(1, enemy.alert - 1.25);
    for (let tick = 0; tick < 900; tick++) {
        const goal = waypoints[index], hero = b.hero;
        let dx = 0, dy = 0;
        if (goal && (breakingAway || distance(hero, enemy) < leadDistance)) {
            dx = goal.x - hero.x;
            dy = goal.y - hero.y;
            const remaining = Math.hypot(dx, dy);
            if (remaining < .14) index++;
            else { dx /= remaining; dy /= remaining; }
        }
        b.setInput(dx, dy);
        const before = {x: enemy.x, y: enemy.y};
        if (distance(hero, enemy) < leadDistance) lastSeen = {x: hero.x, y: hero.y};
        b.step();
        assert.equal(b.result, 'playing');
        assert.ok(b.canOccupy(enemy.x, enemy.y, enemy.radius), kind + ' crossed a wall');
        if (!breakingAway && distance(enemy, enemy.origin) >= enemy.chase + .25) {
            assert.equal(enemy.target, hero.id, kind + ' lost the player at the edge of its territory');
            breakingAway = true;
        }
        if (breakingAway && enemy.target < 0) {
            assert.ok(distance(hero, enemy) > enemy.alert);
            assert.ok(distance(enemy, enemy.origin) >= enemy.chase);
            b.setInput(0, 0);
            const savedAlert = hero.alert;
            hero.alert = 0;
            hero.target = -1;
            for (let wait = 0; wait < 200; wait++) {
                assert.equal(enemy.state, 'idle', kind);
                assert.deepEqual({x: enemy.x, y: enemy.y}, before, kind + ' drifted after losing the player');
                b.step();
            }
            hero.alert = savedAlert;
            const approachTime = b.time;
            Object.assign(hero, lastSeen);
            b.attackRange = [1, 1];
            for (let tick = 0; tick < 150; tick++) {
                b.step();
                if (b.events.some(e => e.type === 'attack' && e.unit === enemy.id && e.target === hero.id && e.time > approachTime)) return;
            }
            assert.fail(kind + ' did not re-engage from its stopping point');
        }
    }
    assert.fail(kind + ' did not lose the player');
}

// The broken wall slopes north at its east end. Round the west foot before crossing above it.
checkDisengagement('centipedeCave', 'scorpion', [[180,186],[188,186],[188,126],[191,123],[206,123],[225,106]]);
checkDisengagement('womaForestTemple', 'womaLeader', [[503,406],[517,406],[517,391],[518,391],[518,390],[519,390],[519,389],
    [524,389],[524,376],[525,376],[525,375],[526,375],[526,374],[527,374],[527,373],[535,373],[535,362],[535,314]]);

function checkReacquisition() {
    const b = new Battle(original, {width: 96, height: 32, heroSpawn: {x: 40, y: 0},
        wolfSpawns: [], deerSpawns: [{x: 0, y: 0}], obstacles: [], seed: 31});
    const [hero, deer] = b.units;
    hero.alert = 0;
    hero.hp = hero.maxHp = 10000;
    deer.x = 4;
    const injuredHp = deer.maxHp - 1;
    deer.hp = injuredHp;
    const advanceUntil = (predicate, message) => {
        for (let tick = 0; tick < 450; tick++) {
            b.step();
            if (predicate()) return;
        }
        assert.fail(message);
    };
    const attacks = () => b.events.filter(e => e.type === 'attack' && e.unit === deer.id);

    // Re-enter at the detection boundary and then break contact during attack recovery.
    hero.x = deer.x;
    hero.y = deer.y + deer.alert;
    advanceUntil(() => deer.target === hero.id, 'deer did not detect the player');
    assert.equal(deer.state, 'run');
    assert.ok(deer.y > 0 && attacks().length === 0);
    advanceUntil(() => b.events.some(e => e.type === 'hit' && e.unit === deer.id && e.target === hero.id),
        'deer did not pursue into striking distance and land its attack');

    // Break contact and step back into melee during the same attack cooldown.
    const firstSwing = attacks()[0].time;
    hero.x = 40;
    advanceUntil(() => deer.state === 'idle' && deer.target < 0, 'deer did not break off');
    const stop = {x: deer.x, y: deer.y};
    for (let i = 0; i < 4; i++) b.step();
    assert.deepEqual({x: deer.x, y: deer.y}, stop);
    hero.x = deer.x + 1;
    hero.y = deer.y;
    advanceUntil(() => deer.target === hero.id, 'deer did not reacquire during cooldown');
    assert.equal(attacks().length, 1, 'reacquiring granted an early swing');
    advanceUntil(() => attacks().length === 2, 'deer did not resume attacking');
    assert.ok(attacks()[1].time - firstSwing >= deer.skill.delayTime + deer.skill.reloadTime);

    assert.equal(deer.hp, injuredHp);
}
checkReacquisition();

const b = field('womaForestTemple'), leader = b.units.find(u => u.kind === 'womaLeader');
Object.assign(b.hero, { x: 38.275718, y: -24.608852 });
assert.ok(b.canOccupy(b.hero.x, b.hero.y, b.hero.radius));
const canOccupy = b.canOccupy.bind(b);
let calls = 0, maximum = 0;
b.canOccupy = (...args) => { calls++; return canOccupy(...args); };
for (let tick = 0; tick < 150; tick++) {
    calls = 0;
    b.step();
    maximum = Math.max(calls, maximum);
    if (b.events.some(e => e.type === 'hit' && e.unit === leader.id && e.target === b.hero.id)) break;
}
assert.ok(b.events.some(e => e.type === 'hit' && e.unit === leader.id && e.target === b.hero.id), 'leader never reached attack range');
assert.ok(maximum < 2000, 'passability checks in one step: ' + maximum);
console.log('PASS: two field pursuits, stopping in place, reacquisition, attack cooldown and Woma wall counterattack; peak passability checks', maximum);
