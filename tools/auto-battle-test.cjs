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
    const {x,moveReadyAt,nextAttackAt} = hero;
    assert(fight.time+fight.stepMs<moveReadyAt, `${phase} should occur before movement recovery ends`);
    fight.lockTarget(next);
    fight.step();
    assert(hero.x<x && hero.state==='run', `manual retarget during ${phase} should start moving on the next step`);
    assert.equal(fight.lockedTarget,next);
    assert.equal(hero.nextAttackAt,nextAttackAt);
    const swing = () => fight.events.find(e=>e.type==='attack' && e.target===next.id && e.unit===hero.id);
    advance(fight, swing, 'did not attack the newly locked target');
    assert(swing().time>=nextAttackAt, 'retargeting sped up the next swing');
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
console.log('PASS: manual retarget moves on the next step during windup, reload and after a kill, with attack cooldown preserved');
