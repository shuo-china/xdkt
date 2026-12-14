import assert from 'node:assert/strict';
import { closePool } from '../src/db';
import { fieldPresence } from '../src/ws/fieldPresence';
import { wsHub } from '../src/ws/wsHub';

function makeProfile(attack: number) {
    return {
        level: 20,
        outfitId: 'hero_01',
        weaponId: '',
        moveSpeed: 4.6,
        pendingDefeat: false,
        spawns: {},
        stats: {
            maxHp: 500,
            hpRegenMilli: 0,
            attackRange: [attack, attack] as [number, number],
            defenseRange: [0, 0] as [number, number],
            attackIntervalMs: 500,
            attackLuck: 0,
            criticalRateBps: 0,
            criticalDamageBps: 15000,
            monsterDamageBonusBps: 0,
            skills: {
                gongsha: 0,
                cisha: 0,
                liehuo: 0,
                kaitian: 0,
                zhuri: 0,
            },
        },
    };
}

async function run(): Promise<void> {
    const sent: Array<{ type: string; payload: any }> = [];
    const origBroadcast = wsHub.broadcastToUsers.bind(wsHub);
    const origSendToUser = wsHub.sendToUser.bind(wsHub);

    (wsHub as any).broadcastToUsers = (_userIds: Iterable<number>, payload: Record<string, unknown>) => {
        sent.push({ type: String(payload.type || ''), payload: JSON.parse(JSON.stringify(payload)) });
    };
    (wsHub as any).sendToUser = (_userId: number, payload: Record<string, unknown>) => {
        // Per-viewer AOI hit packets. Inspect a single ordered recipient stream.
        if(_userId!==2)return;
        sent.push({ type: String(payload.type || ''), payload: JSON.parse(JSON.stringify(payload)) });
    };

    try {
        const room = (fieldPresence as any).getOrCreateRoom('test_crowded:squareForest', 'squareForest', true);
        assert.ok(room, 'Failed to create multiplayer squareForest room');

        // Pick a living monster and set deterministic HP/defense so 2 hits of 20 damage kill it.
        const monster = Array.from<any>(room.monsters.values()).find(m => m.hp > 0);
        assert.ok(monster, 'Expected at least one living monster');
        monster.hp = 30;
        monster.maxHp = 30;
        monster.defenseRange = [0, 0];

        // Add 5 players (> 4) to activate crowdedMode hit batching.
        for (let uid = 1; uid <= 5; uid++) {
            room.enterWithProfile(uid, `P${uid}`, { x: monster.x + 0.5, y: monster.y }, makeProfile(20));
            const p = room.players.get(uid);
            p.x = monster.x + 0.4;
            p.y = monster.y;
            room.playerIndex.update(p);
        }
        assert.equal(room.players.size, 5);
        sent.length = 0;

        // Player 1 lands non-lethal hit (30 -> 10), buffered into pendingTickHits in crowdedMode.
        room.handleAttack(1, {
            targetKind: 'monster',
            targetId: monster.id,
            ability: 'cisha',
            gongshaEnabled: false,
            cishaEnabled: false,
            origin: { x: monster.x + 0.4, y: monster.y },
            direction: { x: -1, y: 0 },
        });
        assert.equal(monster.hp, 10);
        assert.equal(room.pendingTickHits.length, 1, 'First non-lethal hit should be queued in crowdedMode');

        // Player 2 lands lethal hit (10 -> 0) within the same tick window.
        room.handleAttack(2, {
            targetKind: 'monster',
            targetId: monster.id,
            ability: 'cisha',
            gongshaEnabled: false,
            cishaEnabled: false,
            origin: { x: monster.x + 0.4, y: monster.y },
            direction: { x: -1, y: 0 },
        });
        assert.equal(monster.hp, 0);
        assert.equal(room.pendingTickHits.length, 0, 'Lethal hit must flush pendingTickHits immediately');

        // Advance room tick past batchIntervalMs so any stale buffered hit would have flushed.
        room.lastMoveBatchSyncAt = 0;
        room.tick();

        // Collect chronological HP updates and death events for this monster.
        const timeline: Array<{ kind: 'hit' | 'death'; hp: number; packetType: string }> = [];
        for (const msg of sent) {
            if (msg.type === 'field.combat.hit' && Array.isArray(msg.payload.hits)) {
                for (const h of msg.payload.hits) {
                    if (h.targetKind === 'monster' && h.targetId === monster.id) {
                        timeline.push({ kind: 'hit', hp: h.targetHp, packetType: msg.type });
                    }
                }
            } else if (msg.type === 'field.tick' && Array.isArray(msg.payload.ht)) {
                for (const t of msg.payload.ht) {
                    if (Number(t[2]) === 0 && Number(t[3]) === monster.id) {
                        timeline.push({ kind: 'hit', hp: Number(t[6]), packetType: msg.type });
                    }
                }
            } else if (msg.type === 'field.monster.death' && msg.payload.monsterId === monster.id) {
                timeline.push({ kind: 'death', hp: 0, packetType: msg.type });
            }
        }

        assert.ok(timeline.length >= 3, `Expected hit(10), hit(0), death; got ${JSON.stringify(timeline)}`);
        assert.equal(timeline[0].kind, 'hit');
        assert.equal(timeline[0].hp, 10);
        assert.equal(timeline[1].kind, 'hit');
        assert.equal(timeline[1].hp, 0);

        let seenZeroOrDeath = false;
        for (const ev of timeline) {
            if (seenZeroOrDeath) {
                assert.equal(
                    ev.hp,
                    0,
                    `Stale positive HP (${ev.hp}) arrived after monster death via ${ev.packetType}: ${JSON.stringify(timeline)}`
                );
            }
            if (ev.kind === 'death' || ev.hp <= 0) {
                seenZeroOrDeath = true;
            }
        }

        console.log('PASS: crowdedMode monster death hit ordering verified:', timeline);
    } finally {
        (wsHub as any).broadcastToUsers = origBroadcast;
        (wsHub as any).sendToUser = origSendToUser;
        fieldPresence.clear();
        await closePool().catch(() => {});
    }
    process.exit(0);
}

run().catch(err => {
    console.error(err);
    process.exit(1);
});
