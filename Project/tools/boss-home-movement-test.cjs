const assert = require('node:assert/strict');
const { Battle } = require('../assets/scripts/core/Battle.ts');
const { BOSS_HOME_ID } = require('../assets/scripts/core/BossHome.ts');
const { canPlayerStandAt } = require('../assets/scripts/core/MapTerrain.ts');
const { stepTombMovement } = require('../assets/scripts/runtime/TombMovement.ts');
const source = require('../assets/resources/data/maps/boss-home-tomb.json');
const original = require('../assets/resources/data/original.json');

// Isolate the authored walls from the body of a boss approaching the test hero.
const { id, width, height, collisionGrid, obstacles, heroSpawn, seed } = source;
assert.equal(id, BOSS_HOME_ID);
const battle = new Battle(original, { id, width, height, collisionGrid, obstacles, heroSpawn, seed, wolfSpawns:[] });
const hero = battle.hero;
const limit = hero.speed * battle.stepMs / 1000;
function walk(x, y, dx, dy, ticks) {
    assert(canPlayerStandAt(source, x, y, hero.radius));
    Object.assign(hero, { x, y });
    for (let i=0; i<ticks; i++) {
        const px=hero.x, py=hero.y;
        stepTombMovement(battle, dx, dy);
        assert(canPlayerStandAt(source, hero.x, hero.y, hero.radius));
        const step = Math.hypot(hero.x-px, hero.y-py);
        assert(step <= limit + 1e-7);
        if (step < 1e-7) assert.equal(hero.state, 'idle');
    }
    return [hero.x-x, hero.y-y];
}

// Mirrored gates, the four inner vaults, and the approach to a narrow bend.
for (const [x,y,dx,side] of [
    [-58.04,40.77,-1,-1], [58.04,40.77,1,-1],
    [-11,15.22,1,-1], [-21.7,6.43,-1,1], [21.7,5.23,1,1], [11,-15.22,-1,1],
    [41.5,38.13,-1,-1],
]) {
    for (const pitch of [0, .06, -.04]) {
        const [along, transverse] = walk(x,y,dx,pitch*side,18);
        assert(along*dx>2 && transverse*side>.9, 'glancing approach stalled at '+[x,y]);
    }
}

// Pushing straight into a wall must stop, and reversing must release immediately.
for (const [x,y,dx,dy] of [[0,9,0,1],[0,-9,0,-1],[15,0,1,0],[-15,0,-1,0],[0,51,0,1]]) {
    const [mx,my] = walk(x,y,dx,dy,32);
    assert.equal(hero.state,'idle');
    assert(Math.abs(mx*dy-my*dx)<1e-7);
    const [rx,ry] = walk(hero.x,hero.y,-dx,-dy,1);
    assert(Math.abs(rx*dx+ry*dy+limit)<1e-7);
}
console.log('PASS: BOSS home sloping gates, vault walls, tight bend, stop and retreat');
