const assert = require('node:assert/strict');
const { Battle } = require('../assets/scripts/Battle.ts');
const data = require('../assets/resources/data/original.json');

function encounter(heroSpawn, deerSpawns, blocked) {
    const map = {width:36, height:32, heroSpawn, deerSpawns, wolfSpawns:[], obstacles:[], seed:48};
    if (blocked) {
        const cell = .5, columns = map.width / cell, rows = map.height / cell;
        map.collisionGrid = {columns, rows, cellWidth:cell, cellHeight:cell, originX:-18, originY:16,
            passable:Array.from({length:rows}, (_, r) => Array.from({length:columns}, (_, c) =>
                blocked(-18 + (c+.5)*cell, 16 - (r+.5)*cell) ? '0' : '1').join(''))};
    }
    const battle = new Battle(data, map);
    battle.enabled = {kaitian:false, zhuri:false, liehuo:false};
    battle.cishaEnabled = battle.gongshaEnabled = false;
    battle.attackRange = [1000,1000];
    // Stationary targets make any long-distance approach attributable to the hero.
    for (const unit of battle.units.slice(1)) unit.alert = 0;
    return battle;
}

function advance(battle, condition, message) {
    for (let i=0; i<1800; i++) {
        battle.step();
        const h = battle.hero;
        assert(battle.canOccupy(h.x,h.y,h.radius), 'hero crossed blocked terrain');
        if (condition()) return;
    }
    assert.fail(message);
}

const spawn = {x:-8,y:0};
const b = encounter(spawn, [{x:3,y:0},{x:10,y:0}]);
for (let i=0; i<30; i++) b.step();
assert(!b.autoBattleEnabled && b.hero.x===spawn.x && b.hero.target===-1);
b.setAutoBattle(true);
advance(b, () => b.hero.x>spawn.x+1, 'failed to pursue a distant enemy');
assert.equal(b.hero.target,1);
b.setAutoBattle(false);
const stopped = b.hero.x;
for (let i=0; i<30; i++) b.step();
assert(!b.autoBattleEnabled && b.hero.x===stopped && b.hero.target===-1);
b.setAutoBattle(true);
b.setInput(0,0);
assert(b.autoBattleEnabled);
b.setInput(0,1);
b.step();
assert(!b.autoBattleEnabled && b.hero.y>0 && b.hero.target===-1);
b.setInput(0,0);
b.setAutoBattle(true);
advance(b, () => b.units[2].hp===0, 'failed to retarget and kill the second enemy');
assert(b.events.some(e=>e.type==='death' && e.unit===1));
advance(b, () => b.kills>=3, 'failed to engage a respawned enemy');
b.restart();
assert(!b.autoBattleEnabled && b.hero.target===-1);
b.setAutoBattle(true);
b.hero.hp=0;
b.step();
b.setAutoBattle(true);
assert(b.result==='defeat' && !b.autoBattleEnabled);

// The only passage around this wall lies beyond the ordinary monster leash.
const detour = encounter({x:-6,y:0}, [{x:5,y:0}], (x,y) => Math.abs(x)<1 && y<9);
detour.setAutoBattle(true);
let maxY=0;
advance(detour, () => {maxY=Math.max(maxY,detour.hero.y); return detour.kills>0;}, 'failed to go around the long wall');
assert(maxY>9);

// Do not spend the session retrying the closest monster on the other side of a sealed wall.
const sealed = encounter({x:-3,y:0}, [{x:3.5,y:0},{x:-12,y:0}], x => Math.abs(x)<1);
sealed.setAutoBattle(true);
advance(sealed, () => sealed.units[2].hp===0, 'did not switch to the accessible monster');
assert.equal(sealed.units[1].hp,sealed.units[1].maxHp);
console.log('PASS: auto-battle toggle, manual takeover, retarget, respawn, long detour, blocked target, defeat and restart');
