import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { distance } from '../../Project/assets/scripts/Battle';
import { MAP_MONSTER_SPAWNS } from '../../Project/assets/scripts/MapMonsterSpawns';
import { bossSpawnRadius } from '../../Project/assets/scripts/MonsterConfig';
import { pickNormalSpawn } from '../../Project/assets/scripts/FieldPopulation';
import { MONSTER_TEMPLATES } from '../../Project/assets/scripts/MonsterTemplates';
import { computeAuthoritativeCombatProfile, createInitialRoleSave } from '../src/services/roleValidator';
import { fieldPresence } from '../src/ws/fieldPresence';
import { wsHub } from '../src/ws/wsHub';

test('players already in the field see the same respawn as a player arriving at cooldown expiry', () => {
    const room = (fieldPresence as any).getOrCreateRoom('respawn-visibility', 'squareForest', true);
    const boss = Array.from<any>(room.monsters.values()).find(m => MONSTER_TEMPLATES[m.kind].category === 'boss');
    const profile = computeAuthoritativeCombatProfile(createInitialRoleSave().normalizedRaw);
    const enter = (userId: number) => room.enterWithProfile(userId, 'P' + userId, {}, profile);
    const recipientLists: number[][] = [];
    const snapshots = new Map<number, any>();
    const broadcast = mock.method(wsHub, 'broadcastToUsers', (ids, packet) => {
        if (packet.type === 'field.monster.spawn' && packet.monster.id === boss.id) {
            assert.equal(packet.monster.hp, boss.maxHp);
            recipientLists.push([...ids]);
        }
    });
    const send = mock.method(wsHub, 'sendToUser', (id, packet) => {
        if (packet.type === 'field.snapshot') snapshots.set(id, packet.monsters.find(m => m.id === boss.id));
    });
    const due = Date.UTC(2026, 11, 9, 16);
    let now = due - 1;
    const clock = mock.method(Date, 'now', () => now);
    try {
        Object.assign(boss, { hp: 0, state: 'die', respawnAt: due });
        enter(101);
        assert.equal(snapshots.get(101).hp, 0);
        assert.equal(snapshots.get(101).respawnRemainingMs, 1);
        now = due;
        enter(102);
        assert.equal(snapshots.get(102).hp, boss.maxHp);
        room.tick();
        assert.deepEqual(recipientLists, [[101]], 'resident receives exactly one spawn when entry advances the timer');

        Object.assign(boss, { hp: 0, state: 'die', respawnAt: ++now });
        room.tick();
        assert.deepEqual(recipientLists, [[101], [101, 102]], 'regular ticks notify both players');

        room.leave(101);
        room.leave(102);
        Object.assign(boss, { hp: 0, state: 'die', respawnAt: ++now });
        enter(103);
        assert.equal(snapshots.get(103).hp, boss.maxHp);
        assert.equal(recipientLists.length, 2, 'the first arrival in an empty room gets the snapshot');
    } finally {
        fieldPresence.clear();
        clock.mock.restore();
        send.mock.restore();
        broadcast.mock.restore();
    }
});

test('all bosses change sites without changing their saved slot or cooldown in either room mode', () => {
    try {
        for (const [mapId, rows] of Object.entries(MAP_MONSTER_SPAWNS)) {
            const rules = rows.filter(row => MONSTER_TEMPLATES[row.monsterId].category === 'boss');
            for (const multiplayer of [false, true]) {
                const room = (fieldPresence as any).getOrCreateRoom('all-bosses-' + mapId + multiplayer, mapId, multiplayer);
                const monsters = Array.from<any>(room.monsters.values());
                const bosses = monsters.filter(monster => room.isBossMonster(monster.id));
                const ground = room.meta.config.fieldSpawnGround;
                assert.deepEqual(bosses.map(monster => monster.spawnId), rules.map(row => row.spawnId));
                for (const boss of bosses) {
                    assert.equal(boss.respawnMs, rules.find(row => row.spawnId === boss.spawnId)?.respawn.delayMs);
                    const previous = { x: boss.x, y: boss.y };
                    const due = Date.now();
                    Object.assign(boss, { hp: 0, state: 'die', respawnAt: due, deathPosition: previous });
                    room.fastForwardRespawns(due - 1);
                    assert.equal(boss.hp, 0);
                    room.fastForwardRespawns(due);
                    assert.equal(boss.hp, boss.maxHp);
                    assert(ground.bossSites.some(site => distance(boss, site) === 0));
                    assert(distance(boss, previous) > 0);
                    assert.deepEqual(boss.origin, { x: boss.x, y: boss.y, spawnId: boss.spawnId });
                    assert.equal(boss.deathPosition, undefined);
                    assert(bosses.every(other => other === boss || distance(boss, other) >= Math.max(ground.bossGap,
                        bossSpawnRadius(boss.kind, boss.radius) + bossSpawnRadius(other.kind, other.radius))));
                    const inner = Math.ceil(5 + .54 + boss.radius + .6);
                    const adds = monsters.filter(other => !room.isBossMonster(other.id) && distance(boss, other) <= inner + 2);
                    assert(adds.length <= 1 && adds.every(other => distance(boss, other) >= inner));
                }
            }
        }
    } finally {
        fieldPresence.clear();
    }
});

test('both room modes avoid another pending death marker and keep its deadline', () => {
    try {
        for (const multiplayer of [false, true]) {
            const room = (fieldPresence as any).getOrCreateRoom('cooldown-markers-' + multiplayer, 'scorchingCanyon', multiplayer);
            const [ready, waiting] = Array.from<any>(room.monsters.values()).filter(monster => room.isBossMonster(monster.id));
            const ground = room.meta.config.fieldSpawnGround;
            const marked = {x:-32.5, y:48.5}, clear = {x:-80.5, y:32.5}, previous = {x:40.5, y:-41.5};
            const due = Date.now();
            try {
                room.monsters = new Map([[ready.id, ready], [waiting.id, waiting]]);
                room.meta.config.fieldSpawnGround = {...ground, bossSites:[marked, clear]};
                Object.assign(ready, {hp:0, state:'die', respawnAt:due, origin:previous, deathPosition:previous});
                Object.assign(waiting, {hp:0, state:'die', respawnAt:due+60000, deathPosition:marked});
                room.fastForwardRespawns(due);
                assert.equal(ready.hp, ready.maxHp);
                assert.equal(distance(ready, clear), 0);
                assert.equal(waiting.hp, 0);
                assert.equal(room.snapshotMonster(waiting, due).respawnRemainingMs, 60000);
                assert.deepEqual(waiting.deathPosition, marked);
            } finally {
                room.meta.config.fieldSpawnGround = ground;
            }
        }
    } finally {
        fieldPresence.clear();
    }
});

test('simultaneous Fire Dragon God respawns wait when the remaining site crowds another boss', () => {
    try {
        for (const multiplayer of [false, true]) {
            const room = (fieldPresence as any).getOrCreateRoom('clustered-dragons-' + multiplayer, 'scorchingCanyon', multiplayer);
            const dragons = Array.from<any>(room.monsters.values()).filter(m => m.kind === 'fireDragonGod');
            const due = Date.now();
            const separation = room.meta.config.fieldSpawnGround.bossGap;
            const first = { x: -32.5, y: 48.5 }, close = { x: -25.5, y: 48.5 };
            const far = { x: -80.5, y: 32.5 };
            assert(distance(first,close) < separation && distance(close,far) > separation);
            const [a, b] = dragons;
            room.monsters = new Map([[a.id, a], [b.id, b]]);
            const originalGround = room.meta.config.fieldSpawnGround;
            try {
                room.meta.config.fieldSpawnGround = { ...originalGround, bossSites: [first, close] };
                for (const dragon of [a, b]) {
                    Object.assign(dragon, { hp: 0, state: 'die', respawnAt: due, origin: far });
                }
                room.fastForwardRespawns(due);
                assert(a.hp > 0);
                assert.equal(b.hp, 0);
                assert.equal(b.respawnAt, due);
                assert.equal(b.spawnRetryAt, due + 500);
                assert.equal(room.snapshotMonster(b, due).respawnRemainingMs, 0);
                room.meta.config.fieldSpawnGround.bossSites = [first, close, far];
                room.fastForwardRespawns(due + 499);
                assert.equal(b.hp, 0);
                room.fastForwardRespawns(due + 500);
                assert(b.hp > 0);
                assert(distance(a, b) >= separation);
            } finally {
                room.meta.config.fieldSpawnGround = originalGround;
            }
        }
    } finally {
        fieldPresence.clear();
    }
});


test('overlapping Fire Dragon attack poses cannot share the same northern camp', () => {
    const mapId = 'scorchingCanyon';
    const room = (fieldPresence as any).getOrCreateRoom('fire-dragon-visual-gap', mapId, true);
    const dragons = Array.from<any>(room.monsters.values()).filter(m => m.kind === 'fireDragonGod');
    const ground = room.meta.config.fieldSpawnGround;
    const left = ground.bossSites.find(p => p.x === -32.5 && p.y === 48.5);
    const right = ground.bossSites.find(p => p.x === -25.5 && p.y === 48.5);
    assert(left && right);
    try {
        room.meta.config.fieldSpawnGround = { ...ground, bossGap: 6, bossSites: [left, right] };
        room.respawnMonsterAt(dragons[0], left, Date.now());
        for (const dragon of dragons.slice(1)) dragon.hp = 0;
        assert.equal(distance(left, right), 7);
        assert.equal(room.pickMonsterRespawnPoint(dragons[1]), null);
    } finally {
        room.meta.config.fieldSpawnGround = ground;
        fieldPresence.clear();
    }
});

test('an expired Fire Dragon falls back to its empty old camp before the arrival snapshot', () => {
    const mapId = 'scorchingCanyon';
    const room = (fieldPresence as any).getOrCreateRoom('fire-dragon-reserved-fallback', mapId, true);
    const dragon = Array.from<any>(room.monsters.values()).find(monster => room.isBossMonster(monster.id));
    const ground = room.meta.config.fieldSpawnGround;
    const profile = computeAuthoritativeCombatProfile(createInitialRoleSave().normalizedRaw);
    const arrival = 702;
    const now = Date.now();
    const oldCamp = { x: dragon.x, y: dragon.y };
    let livingAtArrival = 0;
    const send = mock.method(wsHub, 'sendToUser', (uid, packet) => {
        if (uid === arrival && packet.type === 'field.snapshot') {
            livingAtArrival = (packet.monsters as any[]).filter(m => m.kind === 'fireDragonGod' && m.hp > 0).length;
        }
        return true;
    });
    const clock = mock.method(Date, 'now', () => now);
    try {
        room.enterWithProfile(701, 'Blocker', {}, profile);
        room.meta.config.fieldSpawnGround = { ...ground, bossSites: [oldCamp] };
        Object.assign(dragon, oldCamp, { origin: oldCamp, hp: 0, state: 'die', respawnAt: now });
        room.fastForwardRespawns(now - 1);
        assert.equal(dragon.hp, 0, 'do not revive before cooldown expires');
        room.enterWithProfile(arrival, 'Arrival', {}, profile);
        assert.equal(livingAtArrival, 4, 'arrival sees all eligible bosses, not 3');
        assert.equal(distance(oldCamp, dragon), 0);
        Object.assign(room.players.get(701), oldCamp);
        assert.equal(room.pickMonsterRespawnPoint(dragon), null, 'do not spawn on top of a player');
    } finally {
        room.meta.config.fieldSpawnGround = ground;
        clock.mock.restore();
        send.mock.restore();
        fieldPresence.clear();
    }
});



test('only living bosses protect sites, and an occupied outer ring cannot accept another add', () => {
    const room = (fieldPresence as any).getOrCreateRoom('normal-boss-guards', 'scorchingCanyon', false);
    try {
        const map = room.meta.config;
        const boss = {x: 0, y: 0, radius: 1.5};
        const centre = { x: 0, y: 0 }, fringe = { x: 9, y: 0 }, far = { x: 12, y: 0 };
        const pick = (sites, normals, bosses) => {
            const sample = { ...map, normalSpawnRegions: new Map([['sample', {
                sites, minX: 0, maxX: 12, minY: 0, maxY: 0,
            }]]) };
            return pickNormalSpawn(sample, 'sample', .55, 5, normals, [], bosses, () => .2);
        };
        assert.deepEqual(pick([centre], [], []), centre);
        assert.equal(pick([centre], [], [boss]), null);
        assert.deepEqual(pick([centre, fringe], [], [boss]), fringe);
        assert.deepEqual(pick([fringe, far], [], [boss]), far);
        assert.equal(pick([fringe], [{x: -9, y: 0, radius: .52}], [boss]), null);
    } finally {
        fieldPresence.clear();
    }
});
