import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { BOSS_HOME_ID, bossHomeSpawnIds } from '../../Project/assets/scripts/core/BossHome';
import { FIELD_BALANCE, HUANGQUAN_BALANCE } from '../../Project/assets/scripts/core/FieldBalance';
import { monsterFootprint } from '../../Project/assets/scripts/core/MonsterConfig';
import {
    computeAuthoritativeCombatProfile, createInitialRoleSave,
    getAuthoritativeWorldMapTravelCost, pickServerTravelArrival,
} from '../src/services/roleValidator';
import { fieldPresence } from '../src/ws/fieldPresence';
import { wsHub } from '../src/ws/wsHub';

const center = { x: .125, y: .375 };
const profile = computeAuthoritativeCombatProfile(createInitialRoleSave().normalizedRaw);
function home(multi: boolean, spawns = {}) {
    return (fieldPresence as any).getOrCreateRoom('home-' + multi, BOSS_HOME_ID, multi, spawns);
}

test('both BOSS home modes have eight fixed stations and half their own source room timers', () => {
    assert.deepEqual(getAuthoritativeWorldMapTravelCost(BOSS_HOME_ID), { gold: 0, yuanbao: 100 });
    assert.deepEqual(pickServerTravelArrival(BOSS_HOME_ID), center);
    try {
        for (const multi of [false, true]) {
            const room = home(multi);
            const monsters = Array.from<any>(room.monsters.values());
            assert.equal(monsters.length, 8);
            const seconds: Record<string, number> = { zumaLeader: 330, huangquanLeader: 420, magicDragonLord: 450, fireDragonGod: 600 };
            for (const kind of Object.keys(seconds)) {
                const pair = monsters.filter(m => m.kind === kind);
                assert.deepEqual(pair.map(m => m.spawnId), bossHomeSpawnIds(kind));
            }
            for (const m of monsters) {
                const kind = m.kind;
                assert(room.isBossMonster(m.id) && m.hp === m.maxHp);
                assert.equal(m.respawnMs, seconds[kind] * 1000);
                if (kind === 'huangquanLeader') {
                    assert.equal(m.maxHp, 8000);
                    assert.equal(m.respawnMs * 2, HUANGQUAN_BALANCE.respawnMs);
                } else {
                    const map = FIELD_BALANCE[kind].mapId;
                    const source = (fieldPresence as any).getOrCreateRoom('source-' + map + multi, map, multi);
                    const originals = Array.from<any>(source.monsters.values()).filter(b => b.kind === kind);
                    assert(originals.length > 0 && originals.every(b => b.respawnMs === m.respawnMs * 2));
                }
                const origin = { ...m.origin }, due = Date.now() + m.respawnMs;
                Object.assign(m, { hp: 0, state: 'die', respawnAt: due, ownerUserId: 32,
                    x: center.x, y: center.y, deathPosition: center });
                room.fastForwardRespawns(due - 1);
                assert.equal(m.hp, 0);
                room.fastForwardRespawns(due);
                assert.equal(m.hp, m.maxHp);
                assert.equal(m.ownerUserId, 0);
                assert.equal(m.deathPosition, undefined);
                assert.deepEqual({ x: m.x, y: m.y, spawnId: m.spawnId }, origin);
            }
        }
    } finally { fieldPresence.clear(); }
});

test('solo room rebuild honors the saved station, while an empty shared room catches up independently', () => {
    const now = Date.now(), due = now + 420000;
    const [key, otherKey] = bossHomeSpawnIds('huangquanLeader');
    const save = { [key]: { generation: 2, availableAt: due, respawnMs: 420000, deathPosition: center } };
    const snapshots: any[] = [];
    const clock = mock.method(Date, 'now', () => now);
    const send = mock.method(wsHub, 'sendToUser', (_id, packet) => {
        if (packet.type === 'field.snapshot') snapshots.push(packet);
    });
    try {
        const solo = home(false, save), shared = home(true, save);
        const boss = (room: any) => Array.from<any>(room.monsters.values()).find(m => m.spawnId === key);
        assert.equal(boss(solo).hp, 0);
        assert.equal(Array.from<any>(solo.monsters.values()).find(m => m.spawnId === otherKey).hp, 8000);
        assert.equal(boss(solo).respawnAt, due);
        assert.deepEqual(boss(solo).deathPosition, center);
        assert.equal(boss(shared).hp, 8000);
        const m = boss(shared);
        Object.assign(m, { hp: 0, state: 'die', respawnAt: due, deathPosition: center });
        clock.mock.mockImplementation(() => due - 1);
        shared.enterWithProfile(1, 'A', {}, profile);
        shared.enterWithProfile(2, 'B', {}, profile);
        assert.deepEqual(snapshots.map(s => s.monsters.find((b: any) => b.id === m.id).respawnRemainingMs), [1, 1]);
        const a = shared.players.get(1), b = shared.players.get(2);
        assert.deepEqual({ x: a.x, y: a.y }, center);
        assert(Math.hypot(a.x - b.x, a.y - b.y) >= 1.08);
        shared.leave(1);
        shared.leave(2);
        clock.mock.mockImplementation(() => due);
        shared.enterWithProfile(3, 'C', {}, profile);
        assert.equal(snapshots[2].monsters.find((b: any) => b.id === m.id).hp, 8000);
        assert.equal(boss(solo).hp, 0);
        solo.fastForwardRespawns(due);
        assert.equal(boss(solo).hp, 8000);
    } finally {
        fieldPresence.clear();
        clock.mock.restore();
        send.mock.restore();
    }
});

test('occupying a dragon coil delays that station only, without relocating it or extending the kill deadline', () => {
    try {
        const room = home(true);
        const [m, other] = Array.from<any>(room.monsters.values()).filter(b => b.kind === 'fireDragonGod');
        const station = { ...m.origin };
        const coil = monsterFootprint(m.kind, m)[1];
        const due = Date.now() + 600000;
        room.enterWithProfile(1, 'A', {}, profile);
        const player = room.players.get(1);
        Object.assign(player, { x: coil.x - .6, y: coil.y });
        assert(Math.hypot(player.x - m.x, player.y - m.y) > m.radius + .54);
        Object.assign(m, { hp: 0, state: 'die', respawnAt: due, deathPosition: center });
        Object.assign(other, { hp: 0, state: 'die', respawnAt: due, deathPosition: center });
        room.fastForwardRespawns(due);
        assert.equal(m.hp, 0);
        assert.equal(other.hp, other.maxHp);
        assert.equal(m.respawnAt, due);
        assert.equal(m.spawnRetryAt, due + 500);
        Object.assign(player, center);
        room.fastForwardRespawns(due + 499);
        assert.equal(m.hp, 0);
        room.fastForwardRespawns(due + 500);
        assert.equal(m.hp, m.maxHp);
        assert.deepEqual(m.origin, station);
    } finally { fieldPresence.clear(); }
});
