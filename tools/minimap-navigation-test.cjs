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
