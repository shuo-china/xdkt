const assert = require('node:assert/strict');
const { Battle } = require('../assets/scripts/Battle.ts');
const { isStationaryMonster, monsterAttackPlaybackRate } = require('../assets/scripts/MonsterConfig.ts');
const data = require('../assets/resources/data/original.json');
const catalog = require('../assets/resources/data/monster-catalog.json');

function lastKeyTime(timeline) {
    if (!timeline || typeof timeline !== 'object') return 0;
    return Math.max(timeline.time || 0, ...Object.values(timeline).map(lastKeyTime));
}

function encounter(kind, profile = 'legacy') {
    const map = {id: profile === 'classic' ? 'attributeTrial' : 'arena', width: 48, height: 48,
        heroSpawn: {x: 0, y: 0}, wolfSpawns: [], obstacles: [], seed: 31};
    const battle = new Battle(data, map, profile);
    const monster = battle.create(1, kind, {x: 0, y: 0});
    battle.units.push(monster);
    monster.target = battle.hero.id;
    battle.hero.x = monster.radius + battle.hero.radius + monster.skill.range / 100 - .01;
    battle.hero.alert = 0;
    battle.hero.hp = battle.hero.maxHp = 10000;
    battle.step();
    assert.equal(monster.state, 'attack', kind);
    return {battle, monster};
}

const monsters = catalog.monsters.filter(row => row.skeleton && row.spawnKey);
for (const row of catalog.monsters.filter(row => row.skeleton && !row.spawnKey)) {
    assert.equal(row.previewOnly, true, row.id + ' has no combat spawn key');
    const {animations} = require('../assets/resources/' + row.skeleton + 'Pixels.json');
    assert.deepEqual(Object.keys(animations).sort(), ['attack', 'die', 'idle', 'move'], row.id);
}
const clips = [...monsters, {id: 'blackMaggot', skeleton: 'spine/black-maggot/BlackMaggot'}];
for (const {id, skeleton} of clips) {
    const attack = require('../assets/resources/' + skeleton + 'Pixels.json').animations.attack;
    const duration = lastKeyTime(attack) * 1000 / monsterAttackPlaybackRate(id);
    const {battle, monster} = encounter(id);
    const end = battle.time + duration;
    assert.ok(Math.abs(monster.moveReadyAt - end) < .001, id + ' action length');
    // Keep the escaping hero in detection range through the full animation.
    monster.alert=24;
    battle.setInput(1, 0);
    while (battle.time + battle.stepMs < end) {
        battle.step();
        assert.deepEqual([monster.x, monster.y, monster.facing, monster.state], [0, 0, 1, 'attack'], id);
    }
    battle.step();
    if (isStationaryMonster(id)) assert.deepEqual([monster.x, monster.y, monster.state], [0, 0, 'idle'], id + ' stays at its camp');
    else assert.ok(monster.x > 0 && monster.state === 'run', id + ' resumes pursuit');
    assert.equal(battle.events.filter(e => e.unit === monster.id && e.type === 'hit').length, 1, id + ' committed strike after retreat');
}

// The mace and axe each make one contact on the authored downswing.
for (const [id, contact] of [['niutoumo', 'attack_07'], ['niumoGuard', 'attack_008']]) {
    const {skeleton} = catalog.monsters.find(row => row.id === id);
    const {attack} = require('../assets/resources/' + skeleton + 'Pixels.json').animations;
    const contactTime = attack.slots.frame.attachment.find(frame => frame.name === contact).time * 1000;
    const {battle, monster} = encounter(id);
    const start = battle.time;
    while (battle.time < monster.moveReadyAt) battle.step();
    const hits = battle.events.filter(e => e.type === 'hit' && e.unit === monster.id);
    assert.deepEqual(hits.map(e => e.time - start), [contactTime], id + ' strike timing');
}

// Moving away after contact allows pursuit during cooldown. Re-entering range cannot grant an extra strike.
for (const [id, profile, expectedPeriod] of [['deer', 'legacy', 3550], ['sheep', 'classic', 3000]]) {
    const {battle, monster} = encounter(id, profile);
    const start = battle.time;
    while (battle.time < start + 400) battle.step();
    assert.equal(battle.events.filter(e => e.type === 'hit' && e.unit === monster.id).length, 1, id);
    battle.setInput(1, 0);
    while (battle.time + battle.stepMs < start + 800) {
        battle.step();
        assert.equal(monster.x, 0, id);
    }
    battle.step();
    assert.ok(monster.x > 0, id);
    battle.setInput(0, 0);
    battle.hero.x = monster.x + 1;
    while (battle.time < start + expectedPeriod) battle.step();
    assert.deepEqual(battle.events.filter(e => e.type === 'attack' && e.unit === monster.id).map(e => e.time),
        [start, start + expectedPeriod], id);
}

// Finishing the reload timer mid-chase must not interrupt a running monster.
{
    const {battle, monster} = encounter('deer');
    const start = battle.time;
    while (battle.time < start + 400) battle.step();
    battle.hero.speed = monster.speed;
    battle.setInput(1, 0);
    const reloadEnd = start + monster.skill.delayTime + monster.skill.reloadTime;
    while (battle.time < reloadEnd + 2 * battle.stepMs) {
        const previousX = monster.x;
        battle.step();
        if (battle.time >= start + 800) assert.ok(monster.x > previousX, 'pursuit stalled at ' + battle.time);
    }
}
console.log('PASS: monster attack movement for ' + clips.length + ' rigs, committed hits, recovery pursuit and repeat timing');
