const assert = require('node:assert/strict');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const data = require('../assets/resources/data/original.json');

const camp = {x:0, y:0};
function field(open, count) {
    const width=16, cell=.5, size=width/cell;
    const passable=Array.from({length:size}, (_,r) => Array.from({length:size}, (_,c) =>
        open((c+.5)*cell-width/2, width/2-(r+.5)*cell) ? '1' : '0').join(''));
    return {width, height:width, seed:71, monsterSpawnSeed:2147483646, heroSpawn:{x:5,y:0},
        wolfSpawns:[], deerSpawns:Array.from({length:count}, () => ({...camp})),
        obstacles:[], collisionGrid:{rows:size, columns:size, cellWidth:cell, cellHeight:cell,
            originX:-width/2, originY:width/2, passable}};
}
const map=field(x => x<1 || x>=2, 2);
const rock={x:-2, y:1, radius:.8, kind:'rock'};
map.obstacles.push(rock);
const battle=new Battle(data,map);
battle.restart(camp);
battle.hero.alert=0;
function checkCamp(b) {
    for (const u of b.units.slice(1)) {
        assert.equal(u.hp,u.maxHp);
        assert.deepEqual(u.origin,camp);
        assert(distance(u,camp)<=4 && b.canOccupy(u.x,u.y,u.radius));
        assert(u.x+u.radius<=1, 'spawn crossed the wall');
        assert(distance(u,rock)>=u.radius+rock.radius);
        assert(b.units.every(other => other===u || distance(other,u)>=other.radius+u.radius));
    }
}
checkCamp(battle);
const locations=new Set();
for (let life=0; life<16; life++) {
    battle.events=[];
    for (const u of battle.units.slice(1)) {
        battle.applyHit({...battle.hero,attrs:{...battle.hero.attrs,3:1000000}},u,{dmg:10000});
        assert.equal(u.hp,0);
    }
    battle.time+=5000-2*battle.stepMs;
    battle.step();
    assert(battle.units.slice(1).every(u=>u.hp===0));
    battle.step();
    checkCamp(battle);
    assert.deepEqual(battle.events.filter(e=>e.type==='spawn').map(e=>e.unit),[1,2]);
    const deer=battle.units[1];
    locations.add([deer.x.toFixed(3),deer.y.toFixed(3)].join(','));
}
assert(locations.size>12,'successive lives did not vary their positions');

// The player fills this entire pocket. Open ground beyond the wall is inside
// the four-unit radius, but cannot be reached from the camp.
const pocket=new Battle(data,field((x,y)=>(Math.abs(x)<1 && Math.abs(y)<1) || x>=2, 1));
pocket.restart(camp);
pocket.hero.alert=0;
for (let i=0;i<30;i++) pocket.step();
assert.equal(pocket.units[1].hp,0);
assert.equal(pocket.kills,0);
assert(!pocket.events.some(e=>e.type==='spawn'));
pocket.hero.x=pocket.map.heroSpawn.x;
for(let i=0;i<=Math.ceil(pocket.searchMs/pocket.stepMs);i++) pocket.step();
const deer=pocket.units[1];
assert(deer.hp>0 && Math.abs(deer.x)+deer.radius<=1 && Math.abs(deer.y)+deer.radius<=1);
assert.equal(pocket.events.filter(e=>e.type==='spawn').length,1);

// Camping a field monster's previous home must not prevent a new life elsewhere.
const forest=approvedDisplayMap(applyConfiguredMonsterSpawns(require('../assets/resources/data/maps/square-forest.json')));
for(const seed of [0,71,2000000000]){
    const b=new Battle(data,{...forest,monsterSpawnSeed:seed});
    const orc=b.units.find(u=>u.origin.spawnId==='squareForest|orc|area|0');
    b.hero.x=orc.origin.x;b.hero.y=orc.origin.y;
    b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:1000000}},orc,{dmg:10000});
    assert.equal(orc.hp,0);
    b.time=5000-b.stepMs;b.step();
    const live=b.units[orc.id];
    assert(live.hp>0 && distance(live,orc.origin)>4 && forest.fieldSpawnGround.contains(live,live.radius));
    assert.equal(live.origin.spawnId,orc.origin.spawnId);
    assert.equal(distance(live,live.origin),0);
    assert(distance(live,b.hero)>=live.radius+b.hero.radius);
    assert.equal(b.events.filter(e=>e.type==='spawn'&&e.unit===orc.id).length,1);
}
console.log('PASS camped openings, simultaneous local respawns, walls, round obstacles, blocked pocket and a camp in a forest bend');
