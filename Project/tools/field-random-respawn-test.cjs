const assert = require('node:assert/strict');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {EconomyStore, ECONOMY_KEY} = require('../assets/scripts/EconomyStore.ts');
const {applyConfiguredMonsterSpawns, MAP_MONSTER_SPAWNS} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {MONSTER_TEMPLATES} = require('../assets/scripts/MonsterTemplates.ts');
const {monsterFootprint} = require('../assets/scripts/MonsterConfig.ts');
const {bossMeleeApproach, pickBossSpawn} = require('../assets/scripts/core/BossSpawn.ts');
const {bossViewObstructed} = require('../assets/scripts/core/BossSightlines.ts');
const {bossMarkersConflict, expandedMapGeometry} = require('../assets/scripts/core/MinimapGeometry.ts');
const {canPlayerStandAt} = require('../assets/scripts/MapTerrain.ts');
const load = name => require('../assets/resources/data/' + name + '.json');
const data = load('original');
const fields = load('map-catalog').maps.filter(m => m.mode === 'field' && m.id !== 'bossHomeTomb' && m.enabled !== false);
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
    const row=MAP_MONSTER_SPAWNS[map.id].find(r=>r.spawnId===home.spawnId);
    if(row?.populationMode==='starterMeadow')assert(distance(home,row.location)<=4.5);
    if(boss){
        const parts=monsterFootprint(unit.kind,unit);
        assert(parts.every(part=>canPlayerStandAt(map,part.x,part.y,part.radius)));
        const approach=bossMeleeApproach(map,parts);
        assert(approach && distance(approach.stance,approach.retreat)>=2-1e-6);
        assert(distance(approach.stance,home)<=unit.radius+.54+.6);
        assert(distance(home,map.heroSpawn)>=7);
    }else{
        assert(map.fieldSpawnGround.contains(home,unit.radius+1.75),map.id+' '+unit.kind+' fighting space');
        assert(Math.min(map.width/2-Math.abs(home.x),map.height/2-Math.abs(home.y))>=5);
    }
}

// Two large rooms joined by a three-unit doorway. The entrance room also has a bay cut into
// its north edge. A body can walk behind the doorway and right up to the bay on the old mask.
const width=80,height=64;
const passable=Array.from({length:height},(_,r)=>Array.from({length:width},(_,c)=>
    (c>=36 && c<=44 && (r<30 || r>32)) || (r<19 && c>=20 && c<=23) ? '0':'1').join(''));
const chamber=applyConfiguredMonsterSpawns({id:'squareForest',width,height,heroSpawn:{x:-18,y:-7},
    seed:17,wolfSpawns:[],obstacles:[{x:-30,y:-12,radius:2,kind:'rock'}],
    collisionGrid:{rows:height,columns:width,cellWidth:1,cellHeight:1,originX:-40,originY:32,passable}});
const sites=chamber.fieldSpawnGround;
assert(sites.contains({x:20,y:0},.54),'enclosed far room must be reachable by a single body');
assert(sites.normalSites.length>100);
for(const point of sites.normalSites){
    assert(point.x<0,'ordinary spawn regions still use the wide route');
    const bayDistance=Math.hypot(Math.max(-20-point.x,0,point.x+16),Math.max(13-point.y,0));
    assert(bayDistance>=2.5,'setback follows the indented coastline');
}
const onlySite=(map,point)=>{
    const sample={...map,fieldSpawnGround:{...map.fieldSpawnGround,bossSites:[point]}};
    const boss={kind:'evilCentipede',x:0,y:0,radius:.52,alert:5};
    return pickBossSpawn(sample,boss,[],[],[],()=>0);
};
const doorway={x:.5,y:.5},farRoom={x:20.5,y:.5};
assert.equal(onlySite(chamber,doorway),null,'blocking the only passage is forbidden');
assert.deepEqual(onlySite(chamber,farRoom),farRoom,'a reachable room beyond a narrow entrance is eligible');
const wideDoor=passable.map((line,row)=>row>=29 && row<=33 ? line.slice(0,36)+'111111111'+line.slice(45) : line);
const connected=applyConfiguredMonsterSpawns({...chamber,collisionGrid:{...chamber.collisionGrid,passable:wideDoor}});
assert(!connected.fieldSpawnGround.contains(doorway,.52+3.5));
assert.deepEqual(onlySite(connected,doorway),doorway,'combat in a five-unit passage leaves a bypass');
const oldSite={x:-14.5,y:10.5},newSite={x:18.5,y:10.5};
const sampleBoss={kind:'evilCentipede',...oldSite,radius:.52,alert:5};
const sampleMap={...connected,fieldSpawnGround:{...connected.fieldSpawnGround,bossSites:[oldSite,newSite]}};
const selectSite=(normals=[],players=[])=>pickBossSpawn(sampleMap,sampleBoss,normals,[],players,()=>0,oldSite,oldSite);
const fringeAdd={x:newSite.x+8,y:newSite.y,radius:.52,alert:5};
assert.deepEqual(selectSite(),newSite);
assert.deepEqual(selectSite([fringeAdd]),newSite,'one outer add is preferred over the old site');
assert.deepEqual(selectSite([{...fringeAdd,x:newSite.x+6}]),oldSite,'never accept inner adds');
assert.deepEqual(selectSite([fringeAdd,{...fringeAdd,x:newSite.x-8}]),oldSite,'never accept two outer adds');
assert.deepEqual(selectSite([], [{...newSite,x:newSite.x+6.99}]),oldSite);
assert.equal(selectSite([], [oldSite,newSite]),null,'players can temporarily block both sites');
const firstSite=(map,cooldowns=[],bosses=[])=>pickBossSpawn(map,sampleBoss,[],bosses,[],()=>0,undefined,undefined,cooldowns);
assert.deepEqual(firstSite(sampleMap),oldSite);
assert.deepEqual(firstSite(sampleMap,[oldSite]),newSite,'leave other pending countdowns clear');
assert.deepEqual(firstSite(sampleMap,[{x:oldSite.x+2,y:oldSite.y}]),newSite,'compare projected markers, not just equal coordinates');
assert(firstSite(sampleMap,[oldSite,newSite]),'cooldowns cannot block a legal spawn indefinitely');
const onlyOld={...sampleMap,fieldSpawnGround:{...sampleMap.fieldSpawnGround,bossSites:[oldSite]}};
assert.deepEqual(firstSite(onlyOld,[oldSite]),oldSite);
const leftBoss={...sampleBoss,x:-26.5,y:-21.5};
assert.deepEqual(firstSite(onlyOld,[],[leftBoss]),oldSite);
assert.deepEqual(firstSite(sampleMap,[],[leftBoss]),newSite,'spread bosses between halves when possible');
const cliff={assetId:'wall',x:40+oldSite.x,y:33-oldSite.y,depth:34-oldSite.y,layer:'objects',pivot:[.5,.5],scale:1};
const scene={sourceWidth:80,sourceHeight:64,assets:{wall:{width:4,height:6}},props:[cliff]};
const covered={...sampleMap,scene};
const parts=monsterFootprint(sampleBoss.kind,sampleBoss);
assert(bossViewObstructed(covered,parts,bossMeleeApproach(covered,parts).stance));
assert.deepEqual(firstSite(covered),newSite);
assert.deepEqual(firstSite({...onlyOld,scene}),oldSite,'foreground preference preserves legal narrow passages');
assert.deepEqual(firstSite({...covered,scene:{...scene,props:[{...cliff,layer:'rear'}]}}),oldSite);
const reloadMap={...maps.find(map=>map.id==='scorchingCanyon'),monsterSpawnSeed:7919};
const beforeReload=new Battle(data,reloadMap).units.filter(unit=>unit.kind==='fireDragonGod');
const marker={x:beforeReload[0].x,y:beforeReload[0].y};
const pendingId=beforeReload[3].origin.spawnId;
const restored=new Battle(data,{...reloadMap,bossHistory:{now:killedAt,
    spawns:{[pendingId]:{deathPosition:marker,availableAt:killedAt+60000}}}});
const pending=restored.units[beforeReload[3].id];
assert.equal(pending.hp,0);
assert.equal(restored.respawnRemainingMs(pending),60000);
assert.deepEqual(pending.deathPosition,marker);
for(const slot of beforeReload.slice(0,3)){
    const other=restored.units[slot.id];
    assert(other.hp>0&&!bossMarkersConflict(expandedMapGeometry(reloadMap),marker,other));
}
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
    assert.equal(farFromFirst.size, first.enemyCount, map.id+' every spawn slot varies across seeds');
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
    for (const attempt of ['attach', 'restart']) {
        if (attempt === 'restart') b.restart(map.heroSpawn, map.monsterSpawnSeed);
        for (const boss of b.units.filter(unit => MONSTER_TEMPLATES[unit.kind]?.category === 'boss')) {
            const lastDeath = killed.spawns[boss.economyKey].deathPosition;
            assert(distance(boss, lastDeath) >= map.fieldSpawnGround.bossGap / 2,
                map.id + ' avoids the saved death position after offline expiry on ' + attempt);
        }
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
