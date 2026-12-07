const assert = require('node:assert/strict');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {EconomyStore, ECONOMY_KEY} = require('../assets/scripts/EconomyStore.ts');
const {applyConfiguredMonsterSpawns, MAP_MONSTER_SPAWNS} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {MONSTER_TEMPLATES} = require('../assets/scripts/MonsterTemplates.ts');
const load = name => require('../assets/resources/data/' + name + '.json');
const data = load('original');
const fields = load('map-catalog').maps.filter(m => m.mode === 'field' && m.enabled !== false);
const day = 86400000, killedAt = 1700000000000;
let raw = null, wall = killedAt, steady = 0;
const storage = {getItem: () => raw, setItem: (_, value) => {raw = value;}};
const open = () => new EconomyStore(load('economy-config'), load('backpack-catalog').items,
    load('recovery-stones').items, storage, {}, ECONOMY_KEY, () => wall, undefined, () => steady);
const advance = ms => {wall += ms; steady += ms;};
let store = open();
let total = 0, bosses = 0;
const maps = fields.map(field => approvedDisplayMap(applyConfiguredMonsterSpawns(load(field.resource.slice(5)))));

function checkFightingSpace(map,unit) {
    const boss=MONSTER_TEMPLATES[unit.kind].category==='boss';
    const home=unit.origin;
    const fixed=MAP_MONSTER_SPAWNS[map.id].find(r=>r.spawnId===home.spawnId&&(r.populationMode==='fixed'||r.monsterId==='fireDragonGod'));
    if(fixed){
        assert.equal(home.x,fixed.location.x);assert.equal(home.y,fixed.location.y);
        assert(map.fieldSpawnGround.contains(home,unit.radius));return;
    }
    assert(map.fieldSpawnGround.contains(home,unit.radius+(boss?3.5:1.75)),map.id+' '+unit.kind+' fighting space');
    assert(Math.min(map.width/2-Math.abs(home.x),map.height/2-Math.abs(home.y)) >= (boss?9:5));
}

// Two large rooms joined by a three-unit doorway. The entrance room also has a bay cut into
// its north edge. A body can walk behind the doorway and right up to the bay on the old mask.
const width=80,height=64;
const passable=Array.from({length:height},(_,r)=>Array.from({length:width},(_,c)=>
    (c===40 && (r<30 || r>32)) || (r<19 && c>=20 && c<=23) ? '0':'1').join(''));
const chamber=applyConfiguredMonsterSpawns({id:'squareForest',width,height,heroSpawn:{x:-18,y:-7},
    seed:17,wolfSpawns:[],obstacles:[{x:-30,y:-12,radius:2,kind:'rock'}],
    collisionGrid:{rows:height,columns:width,cellWidth:1,cellHeight:1,originX:-40,originY:32,passable}});
const sites=chamber.fieldSpawnGround;
assert(sites.contains({x:20,y:0},.54),'enclosed far room must be reachable by a single body');
for(const [pool,setback] of [[sites.normalSites,5],[sites.bossSites,9]]){
    assert(pool.length>100,'room on the entrance side has many random options');
    for(const p of pool){
        assert(p.x<0,'wide approach must exclude the room beyond the slit');
        const bayDistance=Math.hypot(Math.max(-20-p.x,0,p.x+16),Math.max(13-p.y,0));
        assert(bayDistance>=setback,'setback follows the indented coastline');
    }
}
const wideDoor=passable.map((line,r)=>r>=27 && r<=36 ? line.slice(0,40)+'1'+line.slice(41) : line);
const connected=applyConfiguredMonsterSpawns({...chamber,collisionGrid:{...chamber.collisionGrid,passable:wideDoor}});
assert(connected.fieldSpawnGround.bossSites.some(p=>p.x>10),'a wide route makes the far room eligible again');
// Block the entire former four-unit camp. The same saved boss slot can still spawn and respawn.
const oldCamp=MAP_MONSTER_SPAWNS.squareForest.find(row=>row.monsterId==='evilCentipede');
const blockedMap=applyConfiguredMonsterSpawns({id:'squareForest',width:80,height:80,seed:17,
    heroSpawn:{x:30,y:30},wolfSpawns:[],obstacles:[{...oldCamp.location,kind:'rock',radius:6}]});
const blockedBattle=new Battle(data,blockedMap);
const displaced=blockedBattle.units.find(u=>u.origin.spawnId===oldCamp.spawnId);
assert(displaced.hp>0 && distance(displaced,oldCamp.location)>=6+displaced.radius);
blockedBattle.applyHit({...blockedBattle.hero,attrs:{...blockedBattle.hero.attrs,3:1000000}},displaced,{dmg:10000});
blockedBattle.time+=5000;
blockedBattle.step();
const respawned=blockedBattle.units[displaced.id];
assert(respawned.hp>0 && distance(respawned,oldCamp.location)>=6+respawned.radius);
function battleOn(map) {
    const b = new Battle(data, map);
    b.attachEconomy(store, map);
    return b;
}
for (const map of maps) {
    const first = battleOn(map);
    const farFromFirst = new Set();
    for (let seed = 1; seed <= 8; seed++) {
        const b = new Battle(data, {...map, monsterSpawnSeed:seed*7919});
        for (const unit of b.units.slice(1)) {
            assert.equal(unit.hp, unit.maxHp);
            checkFightingSpace(map,unit);
            assert(map.fieldSpawnGround.contains(unit, unit.radius));
            assert.equal(distance(unit, unit.origin), 0);
            assert.equal(unit.origin.spawnId, first.units[unit.id].economyKey);
            assert(b.units.every(other => other === unit || distance(unit, other) >= unit.radius + other.radius));
            if (distance(unit, first.units[unit.id]) > 4) farFromFirst.add(unit.origin.spawnId);
        }
    }
    assert.equal(farFromFirst.size, first.enemyCount-MAP_MONSTER_SPAWNS[map.id].filter(r=>(r.populationMode==='fixed'||r.monsterId==='fireDragonGod')).length, map.id+' every slot varies beyond its former camp');
    for (const unit of first.units.slice(1)) {
        first.applyHit({...first.hero, attrs:{...first.hero.attrs, 3:1000000}}, unit, {dmg:10000});
        assert.equal(unit.hp, 0);
        assert.equal(store.spawnState(unit.economyKey).generation, 1);
        total++;
        if (MONSTER_TEMPLATES[unit.kind].category === 'boss') bosses++;
    }
}
const killed = store.snapshot;
wall -= day;
store = open();
for (const map of maps) assert(battleOn(map).units.slice(1).every(u => u.hp === 0));
const deadlines = Object.values(killed.spawns).map(s => s.availableAt);
const firstDue = Math.min(...deadlines);
advance(firstDue-killedAt-1);
store = open();
const waiting = maps.map(battleOn);
for (const b of waiting) {
    b.step();
    assert(b.units.slice(1).every(u => u.hp === 0), b.map.id+' early spawn');
}
advance(1);
for (const map of maps) {
    const b = battleOn(map);
    for (const unit of b.units.slice(1))
        assert.equal(unit.hp > 0, killed.spawns[unit.economyKey].availableAt === firstDue);
}
advance(Math.max(...deadlines)-firstDue);
for (const b of waiting) {
    b.step();
    const spawns=b.events.filter(e=>e.type==='spawn');
    assert.equal(new Set(spawns.map(e=>e.unit)).size,b.enemyCount,b.map.id+' did not refill');
    assert.equal(spawns.length,b.enemyCount);
    for (const unit of b.units.slice(1)) {
        assert.equal(unit.hp,unit.maxHp);
        checkFightingSpace(b.map,unit);
        assert.equal(unit.economyGeneration,1);
        assert(b.map.fieldSpawnGround.contains(unit,unit.radius));
    }
}
store = open();
for (const map of maps) {
    const b = battleOn(map);
    for (const unit of b.units.slice(1)) {
        assert.equal(unit.hp, unit.maxHp);
        assert.equal(unit.economyGeneration, 1);
        assert.equal(store.claimKill(unit.economyKey, 0, map.id, unit.kind), null);
    }
}
assert.deepEqual(store.wallet, {gold:killed.gold, yuanbao:killed.yuanbao});
assert.deepEqual(store.snapshot.instances, killed.instances);
assert.deepEqual(store.snapshot.spawns, killed.spawns);

// Roll back while playing, then correct the clock without granting a second reward or an early spawn.
wall = killedAt + 2*day;
raw = null;
store = open();
const b = battleOn(maps[0]), target = b.units.find(u => u.kind === 'sheep');
b.applyHit({...b.hero, attrs:{...b.hero.attrs, 3:1000000}}, target, {dmg:10000});
const wait = b.respawnRemainingMs(target), deathWall = wall;
wall -= day;
assert.equal(b.respawnRemainingMs(target), wait);
advance(2000);
assert.equal(b.respawnRemainingMs(target), wait-2000);
store.flushSpawnClock();
store = open();
const resume = battleOn(maps[0]);
wall = deathWall + 2000;
assert.equal(resume.respawnRemainingMs(resume.units[target.id]), wait-2000);
advance(wait-2001);
resume.step();
assert.equal(resume.units[target.id].hp, 0);
advance(1);
resume.step();
assert.equal(resume.units[target.id].hp, target.maxHp);
assert.equal(resume.events.filter(e => e.type === 'spawn' && e.unit === target.id).length, 1);
console.log('PASS random reachable homes, full clears and clock rollback across reloads on', fields.length,
    'fields with', total-bosses, 'ordinary monsters and', bosses, 'bosses');
