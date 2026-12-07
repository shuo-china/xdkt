const assert = require('node:assert/strict');
const { Battle, distance } = require('../assets/scripts/Battle.ts');
const data = require('../assets/resources/data/original.json');

// A long wall with an opening to the north, plus a sealed strip on the east.
const grid = {columns:48, rows:32, originX:-24, originY:16, cellWidth:1, cellHeight:1,
    passable:Array.from({length:32}, (_, row) => Array.from({length:48}, (_, col) =>
        (col === 24 && row > 4) || col === 42 ? '0' : '1').join(''))};
const map = {width:48,height:32,heroSpawn:{x:-7.5,y:-3.5},wolfSpawns:[],obstacles:[],collisionGrid:grid,seed:1};
const b = new Battle(data, map);
const end = {x:9.25,y:-2.8};
b.navigateTo(end);
assert(b.navigationPath.length>1);
assert.deepEqual(b.navigationPath.at(-1),end);
let north = b.hero.y;
for (let i=0; i<900 && b.navigationPath.length; i++) {
    b.setInput(0,0); b.step();
    assert(b.canOccupy(b.hero.x,b.hero.y,b.hero.radius));
    north=Math.max(north,b.hero.y);
}
assert(north>11 && distance(b.hero,end)<.05 && !b.navigationPath.length);

for (const point of [{x:.5,y:-1.5},{x:22.5,y:-3.5}]) {
    b.navigateTo(point);
    const last=b.navigationPath.at(-1);
    assert(last && last.x<18 && b.canOccupy(last.x,last.y,b.hero.radius));
}
b.setAutoBattle(true);
assert(!b.navigationPath.length && b.autoBattleEnabled);
b.navigateTo(map.heroSpawn);
assert(!b.autoBattleEnabled && b.navigationPath.length);
const replacement = {x:5,y:4};
b.navigateTo(replacement);
assert.deepEqual(b.navigationPath.at(-1),replacement);
b.setInput(1,0);
assert(!b.navigationPath.length);
b.setInput(0,0); b.navigateTo(replacement); b.restart();
assert(!b.navigationPath.length);
b.navigateTo(replacement); b.hero.hp=0; b.step(); b.navigateTo(end);
assert(!b.navigationPath.length && b.result==='defeat');
console.log('PASS minimap route follows legal turns, snaps blocked destinations and yields to replacement, manual input, auto-battle, restart and defeat');

function monsterRoute(collisionGrid, spawns) {
    const battle = new Battle(data, {width:24, height:12, heroSpawn:{x:-8,y:0}, wolfSpawns:spawns,
        obstacles:[], collisionGrid, seed:1});
    for (const wolf of battle.units.slice(1)) wolf.alert = -1;
    return battle;
}

function followTo(battle, goal) {
    for (let tick=0; tick<300 && battle.navigationPath.length; tick++) {
        battle.step();
        const {hero} = battle;
        assert(battle.canOccupy(hero.x,hero.y,hero.radius), 'detour crosses blocked terrain');
        for (const wolf of battle.units.slice(1).filter(unit => unit.hp>0)) {
            assert(distance(hero,wolf) >= (hero.radius+wolf.radius)*.82-1e-6, 'detour crosses a living monster');
        }
    }
    assert(distance(battle.hero,goal)<.05 && !battle.navigationPath.length,
        `route stopped at (${battle.hero.x.toFixed(2)}, ${battle.hero.y.toFixed(2)}) before the destination`);
}

const open = {columns:24, rows:12, originX:-12, originY:6, cellWidth:1, cellHeight:1,
    passable:Array(12).fill('1'.repeat(24))};
const goal = {x:8,y:0};
for (const terrain of [undefined,open]) {
    const battle = monsterRoute(terrain, [{x:-3,y:0}, {x:.5,y:-.5}, {x:.5,y:.85}]);
    battle.navigateTo(goal);
    followTo(battle,goal);
}

const corridor = {...open, passable:open.passable.map((row,i) => i===5||i===6 ? row : '0'.repeat(24))};
const waiting = monsterRoute(corridor, [{x:0,y:0}]);
waiting.navigateTo(goal);
for (let tick=0; tick<160; tick++) waiting.step();
assert.deepEqual(waiting.navigationPath.at(-1),goal, 'a blocked passage discarded the destination');
assert(waiting.hero.x > -1 && waiting.hero.x < 0, 'the hero did not wait at the blocked passage');
waiting.units[1].hp = 0;
followTo(waiting,goal);

const occupied = monsterRoute(open, [{x:0,y:0}]);
occupied.navigateTo(occupied.units[1]);
for (let tick=0; tick<200 && occupied.navigationPath.length; tick++) occupied.step();
const touching = (occupied.hero.radius+occupied.units[1].radius)*.82;
const gap = distance(occupied.hero,occupied.units[1]);
assert(!occupied.navigationPath.length && gap >= touching-1e-6 && gap <= touching+.12,
    'a destination occupied by a monster should finish at touching distance');

const entering = monsterRoute(open, [{x:-3,y:2}]);
entering.navigateTo(goal);
for (let tick=0; tick<15; tick++) entering.step();
entering.units[1].y = 0;
followTo(entering,goal);

const terrainRoute = new Battle(data,map);
terrainRoute.navigateTo(end);
const occupiedTurn = new Battle(data,{...map,wolfSpawns:[terrainRoute.navigationPath[0]]});
occupiedTurn.units[1].alert = -1;
occupiedTurn.navigateTo(end);
followTo(occupiedTurn,end);
console.log('PASS minimap route detours around standing and entering monsters, keeps the route through occupied turns, resumes after a passage clears, and approaches an occupied destination');
