import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { fieldPresence } from '../src/ws/fieldPresence';
import { wsHub } from '../src/ws/wsHub';

// A mismatch must be resolved by the action that exposed it, without waiting for a timer.
for (const multi of [true, false]) {
    test(`stale monster intents only correct the issuer, including a missed death (${multi ? 'multi' : 'solo'})`, () => {
        const service = fieldPresence as any;
        const room = service.getOrCreateRoom('test:life-sync:' + multi, 'squareForest', multi);
        const uid = 901;
        const now = Date.now();
        const clock = mock.method(Date, 'now', () => now);
        const packets: any[] = [];
        const send = mock.method(wsHub, 'sendToUser', (to, packet) => packets.push({ to, ...packet }));
        const broadcast = mock.method(wsHub, 'broadcastToUsers', () => {});
        try {
            const m = room.monsters.get(1);
            const origin = { x: -4, y: -3 };
            room.monsters.clear();
            room.monsterIndex.clear();
            room.monsters.set(1, m);
            room.respawnMonsterAt(m, { x: 20, y: -3 }, now);
            room.enterWithProfile(uid, 'test', {}, {
                level: 1, moveSpeed: 3.5,
                stats: { maxHp: 100, attackIntervalMs: 1386, skills: {} },
            }, { authoritativeSpawn: origin });
            const p = room.players.get(uid);
            p.moveBuffer.lastSeq = 7;
            packets.length = 0;
            broadcast.mock.resetCalls();
            const input = { targetKind: 'monster', targetId: m.id, facing: 1, origin, direction: { x: 1, y: 0 } };
            // Legacy release-only path and the paired windup must both reject invalid range.
            room.handleAttack(uid, input);
            room.handleAttackStart(uid, input);
            room.handleAttack(uid, input);
            assert.equal(packets.length, 2, 'no duplicate response to the paired release');
            assert.equal(m.hp, m.maxHp);
            assert.equal(packets[0].monsters[0].x, m.x);
            assert.equal(packets[0].monsters[0].hp, m.maxHp);
            assert.deepEqual(packets[0].rejectedAttack, { x: p.x, y: p.y, cseq: 7 });

            // Being close enough is insufficient when the line of sight is blocked.
            room.respawnMonsterAt(m, { x: p.x + 1.4, y: p.y }, now);
            broadcast.mock.resetCalls();
            const blocked = mock.method(room, 'clearAttack', () => false);
            room.handleAttackStart(uid, input);
            blocked.mock.restore();
            assert.equal(packets.length, 3);
            m.hp = 0;
            m.respawnAt = now + 3000;
            room.handleAttackStart(uid, input);
            assert.equal(packets.length, 4);
            assert.equal(packets[3].monsters[0].hp, 0);
            assert.equal(packets[3].monsters[0].respawnRemainingMs, 3000);
            assert.equal(p.swings.length, 0);
            assert.equal(broadcast.mock.callCount(), 0);
            for (const packet of packets) {
                assert.equal(packet.to, uid);
                assert.equal(packet.type, 'field.monsters.reconcile');
                assert.equal(packet.mode, multi ? 'multi' : 'solo');
                assert.equal(packet.mapId, 'squareForest');
                assert.equal(packet.monsters.length, 1);
                assert.equal('reward' in packet || 'killId' in packet, false);
                assert.equal('reward' in packet.monsters[0] || 'killId' in packet.monsters[0], false);
            }
        } finally {
            broadcast.mock.restore();
            send.mock.restore();
            clock.mock.restore();
            room.destroy();
            service.rooms.delete(room.roomKey);
        }
    });
}
