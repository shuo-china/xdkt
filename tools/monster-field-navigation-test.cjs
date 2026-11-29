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

// These are the player's original walkable routes around the two walls, in map cells.
function checkReturn(id, kind, corners) {
    const b = field(id), enemy = b.units.find(u => u.kind === kind), grid = b.map.collisionGrid;
    // Other monsters now occupy the route too. Keep their movement and hits active for the full leash check.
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
            waypoints.push(point());
        }
    }
    let index = 0, breakingAway = false, returning = false;
    for (let tick = 0; tick < 900; tick++) {
        const goal = waypoints[index], hero = b.hero;
        let dx = 0, dy = 0;
        if (goal && (breakingAway || distance(hero, enemy) < 5.25)) {
            dx = goal.x - hero.x;
            dy = goal.y - hero.y;
            const remaining = Math.hypot(dx, dy);
            if (remaining < .14) index++;
            else { dx /= remaining; dy /= remaining; }
        }
        b.setInput(dx, dy);
        b.step();
        assert.equal(b.result, 'playing');
        assert.ok(b.canOccupy(enemy.x, enemy.y, enemy.radius), kind + ' crossed a wall');
        if (!breakingAway && distance(enemy, enemy.origin) >= enemy.chase + .25) {
            assert.equal(enemy.target, hero.id, kind + ' lost the player at the edge of its territory');
            breakingAway = true;
        }
        if (!returning && enemy.state === 'return') {
            assert.ok(breakingAway && distance(enemy, hero) > enemy.alert, kind + ' returned with the player nearby');
            returning = true;
        }
        if (returning && enemy.state === 'idle' && distance(enemy, enemy.origin) < .15) {
            const homeTime = b.time;
            Object.assign(hero, approach);
            b.setInput(0, 0);
            b.attackRange = [1, 1];
            for (let tick = 0; tick < 150; tick++) {
                b.step();
                if (b.events.some(e => e.type === 'attack' && e.unit === enemy.id && e.target === hero.id && e.time > homeTime)) return;
            }
            assert.fail(kind + ' returned but did not re-engage');
        }
    }
    assert.fail(kind + ' failed to return home');
}

checkReturn('centipedeCave', 'scorpion', [[180,186],[190,186],[190,127],[191,127],[191,126],[193,126],[193,125],[206,125],[225,106]]);
checkReturn('womaForestTemple', 'womaLeader', [[503,406],[517,406],[517,391],[518,391],[518,390],[519,390],[519,389],
    [524,389],[524,376],[525,376],[525,375],[526,375],[526,374],[527,374],[527,373],[535,373],[535,362],[535,314]]);

function checkInterruptedReturn() {
    const data = {...original, monster: [{...original.monster[0], OutRangeRecaver: 1}]};
    const b = new Battle(data, {width: 96, height: 32, heroSpawn: {x: 40, y: 0},
        wolfSpawns: [], deerSpawns: [{x: 0, y: 0}], obstacles: [], seed: 31});
    const [hero, deer] = b.units;
    hero.alert = 0;
    hero.hp = hero.maxHp = 10000;
    deer.x = deer.chase + 3;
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

    b.step();
    assert.equal(deer.state, 'return');
    assert.equal(deer.target, -1);
    // Approach from the side, exactly on the detection boundary, while the deer is still outside its territory.
    hero.x = deer.x;
    hero.y = deer.y + deer.alert;
    b.step();
    assert.equal(deer.target, hero.id);
    assert.equal(deer.state, 'run');
    assert.ok(deer.y > 0 && attacks().length === 0);
    advanceUntil(() => b.events.some(e => e.type === 'hit' && e.unit === deer.id && e.target === hero.id),
        'deer did not pursue into striking distance and land its attack');

    // Break contact and step back into melee during the same attack cooldown.
    const firstSwing = attacks()[0].time;
    hero.x = 40;
    advanceUntil(() => deer.state === 'return', 'deer did not break off');
    hero.x = deer.x + 1;
    hero.y = deer.y;
    b.step();
    assert.equal(deer.target, hero.id);
    assert.notEqual(deer.state, 'return');
    assert.equal(attacks().length, 1, 'reacquiring granted an early swing');
    advanceUntil(() => attacks().length === 2, 'deer did not resume attacking');
    assert.ok(attacks()[1].time - firstSwing >= deer.skill.delayTime + deer.skill.reloadTime);

    // A return is still interruptible after the deer has crossed back into its territory.
    hero.x = 40;
    advanceUntil(() => deer.state === 'return' && distance(deer, deer.origin) < deer.chase - 1,
        'deer did not follow its return route');
    assert.equal(deer.hp, injuredHp);
    hero.x = deer.x + 1;
    hero.y = deer.y;
    b.step();
    assert.equal(deer.target, hero.id);
    assert.equal(deer.state, 'attack');
    assert.equal(deer.hp, injuredHp, 'interrupted return healed before reaching home');
}
checkInterruptedReturn();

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
console.log('PASS: pursuit beyond spawn, interrupted returns, attack cooldown, two field routes and Woma wall counterattack; peak passability checks', maximum);
