const assert = require('node:assert/strict');
const { Battle } = require('../assets/scripts/Battle.ts');
const { EconomyStore } = require('../assets/scripts/EconomyStore.ts');
const data = require('../assets/resources/data/original.json');
const config = require('../assets/resources/data/economy-config.json');
const catalog = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;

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

function economicEncounter(deerSpawns) {
    const battle = encounter({x:0,y:0}, deerSpawns);
    const save = new Map();
    const economy = new EconomyStore(config, catalog, stones, {
        getItem:key=>save.get(key)??null, setItem:(key,value)=>save.set(key,value),
    });
    battle.attachEconomy(economy,battle.map,false);
    battle.attackRange=[1000,1000];
    return battle;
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
assert(b.autoBattleEnabled && b.hero.y>0 && b.hero.target===-1);
b.setInput(0,0);
b.navigateTo({x:b.hero.x,y:b.hero.y+2});
assert(b.autoBattleEnabled && b.navigationPath.length>0);
advance(b, () => b.navigationPath.length===0, 'failed to reach minimap destination during auto-battle');
assert(b.autoBattleEnabled && b.hero.y>2);
advance(b, () => b.units[2].hp===0, 'failed to resume auto-battle after manual movement and kill the second enemy');
assert(b.events.some(e=>e.type==='death' && e.unit===1));
advance(b, () => b.kills>=3, 'failed to engage a respawned enemy');
b.restart();
assert(!b.autoBattleEnabled && b.hero.target===-1);
b.setAutoBattle(true);
b.hero.hp=0;
b.step();
b.setAutoBattle(true);
assert(b.result==='defeat' && !b.autoBattleEnabled);

// Formal combat should choose the next target during recovery, with the original action deadlines.
for (const nextDistance of [1.5, 9]) {
    const fight = economicEncounter([{x:1,y:0},{x:-nextDistance,y:0}]);
    fight.units[1].hp=1;
    fight.setAutoBattle(true);
    advance(fight, () => fight.units[1].hp===0, 'did not kill the first target');
    const hero = fight.hero;
    const {x,y,moveReadyAt,nextAttackAt} = hero;
    assert(fight.time+fight.stepMs<moveReadyAt, 'the kill should land during the swing');
    fight.step();
    assert.equal(hero.target,2, 'auto-battle should retarget on the first step after a kill');
    while (fight.time<moveReadyAt) {
        assert.equal(hero.x,x);
        assert.equal(hero.y,y);
        fight.step();
    }
    if (nextDistance===9) assert(hero.x<x, 'chase should start as soon as the hero can move');
    const nextAttack = () => fight.events.find(e=>e.type==='attack' && e.unit===hero.id && e.target===2);
    advance(fight, nextAttack, 'did not attack the next target');
    assert(nextAttack().time>=nextAttackAt, 'retargeting skipped the attack cooldown');
}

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
console.log('PASS: auto-battle toggle, manual takeover, first-step retarget, recovery, respawn, long detour, blocked target, defeat and restart');

function finishesHunt(fight, target) {
    const {hero} = fight;
    let {x, y} = hero;
    const deadline = fight.time + 4000;
    advance(fight, () => {
        const moved = Math.hypot(hero.x-x, hero.y-y);
        assert(hero.state!=='run' || moved>=.00001, 'auto-battle played a run step without moving');
        ({x, y} = hero);
        assert(fight.time<=deadline, 'auto-battle failed to get past the obstruction');
        return target.hp===0;
    }, 'the hunted target survived the obstruction');
    assert(fight.autoBattleEnabled);
}

const {width, height, collisionGrid, obstacles} = require('../assets/resources/data/maps/woma-forest-temple.json');
for (const [heroSpawn, target] of [
    [{x:61.29754208688186,y:-49.4964776820748}, {x:53.96199317589759,y:-44.28210119254535}],
    [{x:60.44144405183904,y:-46.72943266287516}, {x:57.13409087394842,y:-55.09970236920463}],
]) {
    // These off-centre starts used to leave the hero stepping against a real Woma wall.
    const fight = new Battle(data, {width, height, collisionGrid, obstacles, heroSpawn, deerSpawns:[target], wolfSpawns:[], seed:48});
    fight.enabled = {kaitian:false, zhuri:false, liehuo:false};
    fight.attackRange = [1000,1000];
    const enemy = fight.units[1];
    enemy.alert = 0;
    assert.equal(enemy.x, target.x);
    assert.equal(enemy.y, target.y);
    fight.setAutoBattle(true);
    finishesHunt(fight, enemy);
}

const crowded = encounter({x:-7,y:0}, [{x:4,y:0},{x:14,y:0}]);
const [, hunted, blocker] = crowded.units;
crowded.hero.alert = 20;
crowded.setAutoBattle(true);
crowded.step();
assert.equal(crowded.hero.target, hunted.id);
Object.assign(blocker, {x:-4,y:0});
finishesHunt(crowded, hunted);
assert.equal(blocker.hp, blocker.maxHp);
console.log('PASS: auto-battle rounds both Woma wall corners and a body blocking the route without running in place');

const manual = encounter({x:0,y:0}, [{x:1.8,y:2},{x:9,y:0}]);
const [, near, far] = manual.units;
far.hp = far.maxHp = 10000;
manual.lockTarget(far);
assert.equal(manual.lockedTarget, far);
assert.equal(manual.autoBattleEnabled, false);
const swings = () => manual.events.filter(e=>e.type==='attack' && e.unit===manual.hero.id);
advance(manual, () => swings().length>=2, 'selected monster should be chased beyond the alert radius and attacked repeatedly');
assert(swings().every(e=>e.target===far.id));
assert.equal(near.hp, near.maxHp);

manual.releaseTargetLock();
const stoppedX = manual.hero.x, attacksBeforeRelease = swings().length;
assert.equal(manual.lockedTarget, null);
assert.equal(manual.autoBattleEnabled, false);
advance(manual, () => swings().length>attacksBeforeRelease, 'normal nearby attacks should resume without movement or auto-battle');
assert.equal(swings().at(-1).target, far.id);

manual.lockTarget(far);
manual.setInput(-1,0);
advance(manual, () => manual.hero.x<stoppedX-.4, 'movement should still work while a target is selected');
assert.equal(manual.lockedTarget, far);
const attacksBeforeResume = swings().length;
manual.setInput(0,0);
advance(manual, () => swings().length>attacksBeforeResume, 'target lock should resume after releasing movement');
assert.equal(swings().at(-1).target, far.id);

manual.lockTarget(near);
near.hp=1;
assert.equal(manual.lockedTarget, near);
advance(manual, () => near.hp===0, 'switching lock should attack the new target');
assert.equal(manual.lockedTarget, null);
advance(manual, () => manual.units[near.id]!==near, 'monster should respawn normally');
assert.equal(manual.lockedTarget, null, 'respawn reuses the slot but not its lock');
manual.lockTarget(far);
manual.setAutoBattle(true);
assert.equal(manual.lockedTarget, null);
assert.equal(manual.autoBattleEnabled, true);
manual.lockTarget(manual.units[near.id]);
manual.hero.hp=0;
manual.step();
assert.equal(manual.lockedTarget, null);
manual.restart();
assert.equal(manual.hero.target, -1);

const manualHunt = encounter({x:0,y:0}, [{x:9,y:0},{x:9,y:4}]);
const [, firstHuntTarget, secondHuntTarget] = manualHunt.units;
assert(manualHunt.hero.alert<firstHuntTarget.x);
manualHunt.setAutoBattle(true);
manualHunt.lockTarget(secondHuntTarget);
manualHunt.step();
assert.equal(manualHunt.hero.target, secondHuntTarget.id);
assert.equal(manualHunt.autoBattleEnabled, true);
manualHunt.releaseTargetLock();
advance(manualHunt, () => manualHunt.events.some(e=>e.type==='attack' && e.unit===0 && e.target===firstHuntTarget.id),
    'active auto-battle should resume hunting beyond the normal alert radius after release');
assert.equal(manualHunt.lockedTarget, null);
console.log('PASS: manual targeting, normal attacks and auto-battle resume, movement, switching, death and respawn');

for (const phase of ['windup', 'reload', 'kill']) {
    const fight = economicEncounter([{x:1,y:0},{x:-7,y:0}]);
    const {hero} = fight, [,first,next] = fight.units;
    first.hp = first.maxHp = phase==='kill' ? 1 : 10000;
    fight.lockTarget(first);
    advance(fight, () => phase==='kill' ? first.hp===0 : hero.castPhase===phase, `did not reach ${phase}`);
    const {x,y,moveReadyAt,nextAttackAt} = hero;
    assert(fight.time+fight.stepMs<moveReadyAt, `${phase} should occur before movement recovery ends`);
    fight.lockTarget(next);
    assert.equal(hero.state, 'attack', `manual retarget during ${phase} must keep attack state before recovery ends`);
    while (fight.time < moveReadyAt) {
        assert.equal(hero.x, x, `hero must not move before attack finishes during ${phase}`);
        assert.equal(hero.y, y, `hero must not move before attack finishes during ${phase}`);
        assert.equal(hero.state, 'attack');
        fight.step();
    }
    assert(hero.x<x && hero.state==='run', `manual retarget during ${phase} should start moving once attack ends`);
    assert.equal(fight.lockedTarget,next);
    assert.equal(hero.nextAttackAt,nextAttackAt);
    const swing = () => fight.events.find(e=>e.type==='attack' && e.target===next.id && e.unit===hero.id);
    advance(fight, swing, 'did not attack the newly locked target');
    assert(swing().time>=nextAttackAt, 'retargeting sped up the next swing');
}

// Inspecting a protected player must leave both the current swing and subsequent hunting intact.
{
    const fight = economicEncounter([{x:1,y:0},{x:6,y:0}]);
    const [,first,next] = fight.units;
    first.hp = first.maxHp = 1;
    fight.setAutoBattle(true);
    fight.lockTarget(first);
    advance(fight, () => fight.hero.castPhase === 'windup', 'did not start the monster swing');
    const player = {userId:9003, x:-2, y:0, hp:80, maxHp:80, dead:false,
        radius:fight.hero.radius, hurtRadius:.45, engageEnabled:false, inspectOnly:true};
    fight.lockRemotePlayer(player);
    assert.equal(fight.lockedRemotePlayer.userId, player.userId);
    assert.equal(fight.lockedTarget, first);
    assert.equal(fight.hero.castPhase, 'windup');
    assert.equal(fight.autoBattleEnabled, true);
    advance(fight, () => first.hp === 0, 'inspection interrupted the monster hit');
    advance(fight, () => fight.hero.target === next.id, 'inspection stopped the next monster pursuit');
    assert.equal(fight.lockedRemotePlayer.engageEnabled, false);
    fight.setRemoteEngageEnabled(true);
    assert.equal(fight.autoBattleEnabled, false);
    assert.equal(fight.hero.target, -2);
}

// Two nearby players share the proxy slot, but their wind-ups and releases must still be paired by user ID.
{
    const pk = economicEncounter([]);
    pk.multiplayerAuthoritative = true;
    const first = {userId:9001,x:1,y:0,hp:500,maxHp:500,dead:false,radius:pk.hero.radius,hurtRadius:.45,engageEnabled:true};
    const second = {...first,userId:9002,x:-1};
    pk.lockRemotePlayer(first);
    advance(pk, () => pk.hero.castPhase === 'windup', 'first PK swing never started');
    const deadline = pk.hero.nextAttackAt;
    pk.lockRemotePlayer(second);
    assert.equal(pk.hero.nextAttackAt, deadline);
    advance(pk, () => pk.events.some(e => e.type === 'attack-release'), 'new PK target never received a release');
    const swings = pk.events.filter(e => e.type === 'attack' || e.type === 'attack-release');
    assert.deepEqual(swings.map(e => [e.type,e.remoteTargetUserId,e.direction.x]),
        [['attack',9001,1],['attack',9002,-1],['attack-release',9002,-1]]);
    assert.ok(swings[1].time >= deadline);
}
// PK swings must also finish the full attack action before moving (joystick, minimap, retarget, or target fleeing).
for (const action of ['input', 'navigate', 'retarget-remote', 'flee']) {
    const pk = economicEncounter([{x:10,y:0}]);
    const {hero} = pk;
    const remote = {userId: 9001, x: 1, y: 0, hp: 500, maxHp: 500, dead: false, radius: hero.radius, hurtRadius: .45, engageEnabled: true};
    pk.lockRemotePlayer(remote);
    advance(pk, () => hero.castPhase === 'windup', `PK (${action}) did not start swing`);
    const {x, y, moveReadyAt} = hero;
    assert(pk.time + pk.stepMs < moveReadyAt, `PK (${action}) swing should lock movement`);
    if (action === 'input') {
        pk.setInput(-1, 0);
    } else if (action === 'navigate') {
        pk.navigateTo({x: -6, y: 0});
        assert.equal(hero.state, 'attack');
    } else if (action === 'retarget-remote') {
        pk.lockRemotePlayer({...remote, userId: 9002, x: -6, y: 0});
        assert.equal(hero.state, 'attack');
    } else if (action === 'flee') {
        pk.syncRemotePlayerTarget({x: 6, y: 0});
    }
    while (pk.time < moveReadyAt) {
        assert.equal(hero.x, x, `PK (${action}) moved before attack ended`);
        assert.equal(hero.y, y, `PK (${action}) moved before attack ended`);
        assert.equal(hero.state, 'attack');
        pk.step();
    }
    assert(hero.state === 'run' && hero.x !== x, `PK (${action}) should move once attack ends`);
}

const closeFight = economicEncounter([{x:1,y:0},{x:-1,y:0}]);
const {hero:closeHero} = closeFight, [,firstClose,nextClose] = closeFight.units;
advance(closeFight, () => closeHero.castPhase==='windup', 'did not start the automatic melee swing');
assert.equal(closeHero.target,firstClose.id);
const {moveReadyAt,nextAttackAt} = closeHero;
closeFight.lockTarget(firstClose);
assert.equal(closeHero.castPhase,'windup', 'locking the current target interrupted its swing');
assert.equal(closeHero.moveReadyAt,moveReadyAt);
closeFight.lockTarget(nextClose);
const closeSwing = () => closeFight.events.find(e=>e.type==='attack' && e.target===nextClose.id && e.unit===closeHero.id);
advance(closeFight, closeSwing, 'did not retarget in melee range');
assert(closeSwing().time>=nextAttackAt && closeSwing().time<nextAttackAt+closeFight.stepMs);
console.log('PASS: PVE and PK attacks finish before moving on retarget, input, navigate, or target fleeing');

// Three clients at the same boss. The only exit from between the two players is
// behind the hero, diagonally from the current grid cell. A second monster is alive.
{
    const {id,width,height,obstacles,collisionGrid} = require('../assets/resources/data/maps/woma-temple.json');
    const boss = {x:-107.5,y:-24.5};
    const peers = [{x:-106,y:-24.1,radius:.54}, {x:-107.1,y:-23,radius:.54}];
    for (const navigate of [false,true]) {
        const fight = new Battle(data,{id,width,height,obstacles,collisionGrid,seed:1,
            heroSpawn:{x:-102.55,y:-19.55},zumaLeaderSpawns:[boss],zumaGuardianSpawns:[{x:-116,y:-24.5}]});
        fight.multiplayerAuthoritative=true;
        fight.enabled={kaitian:false,zhuri:false,liehuo:false};
        fight.setRemotePlayerBodiesProvider(()=>peers);
        const hero=fight.hero, leader=fight.units.find(u=>u.kind==='zumaLeader');
        fight.setAutoBattle(true);
        if(navigate)fight.navigateTo(boss);
        const hit=()=>fight.events.find(e=>e.unit===0&&e.type==='attack-release');
        for(let i=0;i<100&&!hit();i++){
            const {x,y}=hero;
            fight.step();
            assert(Math.hypot(hero.x-x,hero.y-y)<=hero.speed*fight.stepMs/1000+1e-6);
            assert(fight.canOccupy(hero.x,hero.y,hero.radius));
            for(const p of peers)assert(Math.hypot(hero.x-p.x,hero.y-p.y)>=hero.radius+p.radius-1e-6);
            assert(hero.target===leader.id||fight.navigationPath.length>0, 'gave up on a reachable boss');
        }
        assert.equal(hit()?.target,leader.id,'failed to go around the two players and attack the boss');
        assert(fight.inRange(hero,leader)&&fight.autoBattleEnabled&&!fight.lockedTarget);
    }
}
console.log('PASS: direct auto-battle and minimap pursuit can flank two players at the Zuma boss');

// An occupied exit is temporary. Retry it while the players move away, but
// keep the existing fallback to another monster if all exits stay blocked.
for(const clear of [true,false]){
    const fight=encounter({x:0,y:0},[{x:2.6,y:0},{x:-8,y:0}]);
    const neighbors=[[1.1,0],[-1.1,0],[0,1.1],[0,-1.1]].map(([x,y])=>({x,y,radius:.54}));
    fight.multiplayerAuthoritative=true;
    fight.setRemotePlayerBodiesProvider(()=>neighbors);
    fight.setAutoBattle(true);
    for(let i=0;i<40;i++)fight.step();
    assert.equal(fight.hero.target,1,'temporary obstruction should not blacklist a target');
    if(clear)neighbors.length=0;
    for(let i=0;i<100&&!fight.events.length&&fight.hero.target===1;i++)fight.step();
    if(clear)assert(fight.events.some(e=>e.type==='attack'&&e.target===1));
    else assert.equal(fight.hero.target,2,'a completely sealed route should still time out');
}

// On this slope the player slides back and forth without ever closing the gap.
{
    const {id,width,height,obstacles,collisionGrid}=require('../assets/resources/data/maps/scorching-canyon.json');
    const boss={x:79.5,y:-4.5},peer={x:77.1991,y:-3.3778,radius:.54};
    for(const navigate of [false,true]){
        const fight=new Battle(data,{id,width,height,obstacles,collisionGrid,seed:1,
            heroSpawn:{x:73.4378,y:-1},fireDragonGodSpawns:[boss]});
        fight.enabled={kaitian:false,zhuri:false,liehuo:false};
        fight.multiplayerAuthoritative=true;
        fight.setRemotePlayerBodiesProvider(()=>[peer]);
        fight.setAutoBattle(true);
        if(navigate)fight.navigateTo(boss);
        for(let i=0;i<100&&!fight.events.length;i++)fight.step();
        assert(fight.events.some(e=>e.type==='attack'&&e.target===1),'failed to get past the player at the dragon');
    }
}
console.log('PASS: temporary and persistent blockers, sliding at Fire Dragon with and without navigation');

// Recorded approaches, a start already wedged between two players, a flank
// where dragon reach changes with direction, and a narrow opening at a wall.
for(const {map,kind,heroSpawn,boss,peers,lock} of [
    {map:'scorching-canyon',kind:'fireDragonGod',heroSpawn:{x:49.313,y:-38.597},boss:{x:44.5,y:-33.5},
        peers:[{x:46.1,y:-35.5,radius:.54},{x:47,y:-33.7,radius:.54}],lock:false},
    {map:'scorching-canyon',kind:'fireDragonGod',heroSpawn:{x:46.94684634708304,y:-34.82973791362474},boss:{x:44.5,y:-33.5},
        peers:[{x:46.1,y:-35.5,radius:.54},{x:47,y:-33.7,radius:.54}],lock:false},
    {map:'scorching-canyon',kind:'fireDragonGod',heroSpawn:{x:-87.314,y:44.004},boss:{x:-86.5,y:51.5},
        peers:[{x:-87.4,y:49.1,radius:.54},{x:-85.9,y:49.1,radius:.54}],lock:false},
    {map:'woma-temple',kind:'zumaLeader',heroSpawn:{x:-105.257,y:-39.257},boss:{x:-109.5,y:-43.5},
        peers:[{x:-107.9,y:-43.2,radius:.54},{x:-109.2,y:-41.9,radius:.54}],lock:true},
    {map:'woma-temple',kind:'zumaLeader',heroSpawn:{x:-56.944,y:118.735},boss:{x:-58.5,y:123.5},
        peers:[{x:-59.2,y:122.1,radius:.54},{x:-57.6,y:122.4,radius:.54}],lock:true},
]){
    const {id,width,height,obstacles,collisionGrid}=require('../assets/resources/data/maps/'+map+'.json');
    const fight=new Battle(data,{id,width,height,obstacles,collisionGrid,seed:1,heroSpawn,[kind+'Spawns']:[boss]});
    const hero=fight.hero,target=fight.units[1];
    fight.multiplayerAuthoritative=true;
    fight.enabled={kaitian:false,zhuri:false,liehuo:false};
    fight.setRemotePlayerBodiesProvider(()=>peers);
    fight.setAutoBattle(true);
    const hits=()=>fight.events.filter(e=>e.unit===0&&e.type==='attack-release'&&e.target===target.id);
    for(let tick=0;tick<160&&hits().length<2;tick++){
        if(lock&&tick===12)fight.lockTarget(target);
        const {x,y}=hero;
        fight.step();
        assert.equal(hero.target,target.id,'abandoned '+kind);
        assert.equal(fight.lockedTarget,lock&&tick>=12?target:null);
        assert(fight.canOccupy(hero.x,hero.y,hero.radius));
        assert(Math.hypot(hero.x-x,hero.y-y)<=hero.speed*fight.stepMs/1000+1e-6,'exceeded movement speed');
        for(const p of peers)assert(Math.hypot(hero.x-p.x,hero.y-p.y)>=hero.radius+p.radius-1e-6,'crossed player');
    }
    assert.equal(hits().length,2,'failed to flank players at '+kind);
    assert(fight.autoBattleEnabled&&fight.inRange(hero,target));
}
console.log('PASS: crowded Dragon exit and manual Zuma lock both sustain attacks without changing targets');

// The search can still be exploring a large map when players leave a blocked boss.
{
    const {id,width,height,obstacles,collisionGrid}=require('../assets/resources/data/maps/woma-temple.json');
    const fight=new Battle(data,{id,width,height,obstacles,collisionGrid,seed:1,
        heroSpawn:{x:-53.855,y:117.237},zumaLeaderSpawns:[{x:-58.5,y:123.5}]});
    const peers=[[-59.6,122.8],[-58.7,122.1],[-57.5,122.4],[-57,123.5]].map(([x,y])=>({x,y,radius:.54}));
    fight.multiplayerAuthoritative=true;
    fight.enabled={kaitian:false,zhuri:false,liehuo:false};
    fight.setRemotePlayerBodiesProvider(()=>peers);
    fight.setAutoBattle(true);
    for(let i=0;i<80;i++)fight.step();
    assert(!fight.events.length);
    peers.length=0;
    for(let i=0;i<60&&!fight.events.length;i++)fight.step();
    assert(fight.events.some(e=>e.type==='attack'&&e.target===1),'stale detour after players left');
}

// In the tomb, walking around the walls can take more than six seconds of
// incremental search. A new route must still get a chance to move.
{
    const {configureBossHome}=require('../assets/scripts/core/BossHome.ts');
    const raw=require('../assets/resources/data/maps/boss-home-tomb.json');
    const tomb=configureBossHome(raw);
    const west={x:-46.875,y:7.625},east={x:48.125,y:8.625};
    // Select by station so the nearer twin cannot mask a pathfinding failure across the tomb.
    const [south,north]=tomb.zumaLeaderSpawns, [sw,ne]=tomb.huangquanLeaderSpawns;
    const [nw,se]=tomb.fireDragonGodSpawns, [w,e]=tomb.magicDragonLordSpawns;
    const nearEast=[ne,se,e], nearWest=[nw,sw,w];
    const at=(unit,p)=>unit.origin.x===p.x&&unit.origin.y===p.y;
    for(const [map,start,living] of [
        [tomb,east,nearWest],[tomb,west,nearEast],[tomb,west,[ne]],
        [tomb,{x:-61.125,y:4.875},[e]],[tomb,tomb.heroSpawn,[north,south]],
        // Exercise the incremental planner independently of the precomputed terrain route.
        [raw,west,[ne]],[raw,east,nearWest],
    ]){
        const fight=new Battle(data,map);
        fight.multiplayerAuthoritative=true;
        fight.enabled={kaitian:false,zhuri:false,liehuo:false};
        fight.relocateHero(start);
        for(const u of fight.units.slice(1))if(!living.some(p=>at(u,p)))u.hp=0;
        const hero=fight.hero,goal=fight.units.find(u=>at(u,living[0]));
        let firstMove=0,hits=0;
        fight.setAutoBattle(true);
        for(let tick=0;tick<1400&&hits<2;tick++){
            const {x,y}=hero;
            fight.step();
            assert.equal(hero.target,goal.id,'discarded reachable '+goal.kind+' at '+fight.time+' ms');
            const step=Math.hypot(hero.x-x,hero.y-y);
            assert(step<=hero.speed*fight.stepMs/1000+1e-6&&fight.canOccupy(hero.x,hero.y,hero.radius));
            if(step>.00001&&!firstMove)firstMove=fight.time;
            if(map===tomb&&fight.time>=500)assert(firstMove,'slow departure for '+goal.kind);
            assert(!fight.navigationPath.length&&!fight.lockedTarget&&fight.autoBattleEnabled);
            hits+=fight.events.filter(e=>e.type==='attack-release'&&e.unit===0&&e.target===goal.id).length;
            fight.events.length=0;
        }
        assert.equal(hits,2,'no sustained attacks on '+goal.kind);
    }
}
console.log('PASS: tomb hunts leave promptly, retain a distant target and finish long terrain searches');
