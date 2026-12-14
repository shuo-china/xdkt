import {fixtureSocket} from './v2Socket';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { fieldPresence } from '../src/ws/fieldPresence';
import { normalAttackIntervalMs } from '../../Project/assets/scripts/WarriorProgression';
import { createServerApp } from '../src/app';
import { closePool, getPool } from '../src/db';

function waitWsMessage(
    ws: WebSocket,
    predicate: (msg: any) => boolean,
    timeoutMs = 6000,
    label = 'ws'
): Promise<any> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`WebSocket message timeout (${label})`));
        }, timeoutMs);
        const onMessage = (raw: WebSocket.RawData) => {
            const parsed = JSON.parse(raw.toString('utf8'));
            if (predicate(parsed)) {
                cleanup();
                resolve(parsed);
            }
        };
        const onError = (err: Error) => {
            cleanup();
            reject(err);
        };
        const cleanup = () => {
            clearTimeout(timer);
            ws.off('message', onMessage);
            ws.off('error', onError);
        };
        ws.on('message', onMessage);
        ws.on('error', onError);
    });
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function isMonsterAttackOn(msg: any, monsterId: number, targetUserId?: number): boolean {
    if (msg.type === 'field.monster.attack') {
        return (
            msg.monsterId === monsterId &&
            (targetUserId === undefined || msg.targetUserId === targetUserId)
        );
    }
    if (msg.type === 'field.monsters.attack' && Array.isArray(msg.attacks)) {
        return msg.attacks.some(
            (a: any) =>
                a.monsterId === monsterId &&
                (targetUserId === undefined || a.targetUserId === targetUserId)
        );
    }
    return false;
}

async function run(): Promise<void> {
    const app = await createServerApp({ logger: false });
    const address = await app.listen({ host: '127.0.0.1', port: 0 });
    const urlObj = new URL(address);
    const baseHttp = `http://127.0.0.1:${urlObj.port}`;
    const baseWs = `ws://127.0.0.1:${urlObj.port}/ws`;
    const createdUserIds: number[] = [];
    const pool = getPool();

    try {
        const loginPlayer = async (tag: string, nickname: string) => {
            const res = await fetch(`${baseHttp}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    platform: 'taptap_mini',
                    code: `mock_tap_crystal_aggro_${tag}_${Date.now()}`,
                    clientVersion: '2.1.0',
                    nickname,
                }),
            });
            assert.equal(res.status, 200);
            const data: any = await res.json();
            createdUserIds.push(data.user.userId);
            return data;
        };

        const connectWs = async (token: string) => {
            const ws = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            await waitWsMessage(ws, m => m.type === 'connected', 6000, 'connected');
            return ws;
        };

        const runAction = async (
            ws: WebSocket,
            action: string,
            params: Record<string, unknown> = {}
        ) => {
            const reqId = `a_1_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const ackP = waitWsMessage(
                ws,
                m =>
                    (m.type === 'role.action.ack' || m.type === 'role.action.error') &&
                    m.reqId === reqId,
                6000,
                `action:${action}`
            );
            ws.send(JSON.stringify({ type: 'role.action', reqId, action, params }));
            const res = await ackP;
            assert.equal(res.type, 'role.action.ack', `Action ${action} failed: ${res.message}`);
            return res;
        };

        const boostStone = async (ws: WebSocket) => {
            await runAction(ws, 'redeem_gift_code', { code: 'xdkt666' });
            await runAction(ws, 'upgrade_stone');
        };

        const walkCloseTo = async (
            ws: WebSocket,
            cur: { x: number; y: number },
            getGoal: () => { x: number; y: number },
            maxDist = 1.5
        ) => {
            for (let s = 0; s < 10; s++) {
                const g = getGoal();
                const dx = g.x - cur.x;
                const dy = g.y - cur.y;
                const d = Math.hypot(dx, dy);
                if (d <= maxDist) break;
                const step = Math.min(0.7, d - (maxDist - 0.3));
                cur.x += (dx / d) * step;
                cur.y += (dy / d) * step;
                ws.send(
                    JSON.stringify({
                        type: 'field.move',
                        x: cur.x,
                        y: cur.y,
                        facing: dx >= 0 ? 1 : -1,
                        moving: true,
                    })
                );
                await sleep(160);
            }
            ws.send(
                JSON.stringify({
                    type: 'field.move',
                    x: cur.x,
                    y: cur.y,
                    facing: getGoal().x >= cur.x ? 1 : -1,
                    moving: false,
                })
            );
            return cur;
        };

        const swingUntilPositiveHit = async (
            attackerWs: WebSocket,
            observerWs: WebSocket,
            attackerUid: number,
            monsterId: number,
            pos: { x: number; y: number },
            getMonsterPos: () => { x: number; y: number },
            label: string
        ) => {
            for (let attempt = 0; attempt < 8; attempt++) {
                await walkCloseTo(attackerWs, pos, getMonsterPos);
                const mPos = getMonsterPos();
                const dirX: 1 | -1 = mPos.x >= pos.x ? 1 : -1;
                const hitP = waitWsMessage(
                    observerWs,
                    m =>
                        m.type === 'field.combat.hit' &&
                        m.hits?.some(
                            (h: any) =>
                                h.targetKind === 'monster' &&
                                h.targetId === monsterId &&
                                h.attackerId === attackerUid
                        ),
                    4000,
                    label
                );
                attackerWs.send(
                    JSON.stringify({
                        type: 'field.attack',
                        targetKind: 'monster',
                        targetId: monsterId,
                        ability: 'cisha',
                        gongshaEnabled: false,
                        cishaEnabled: false,
                        origin: { x: pos.x, y: pos.y },
                        direction: { x: dirX, y: 0 },
                    })
                );
                const evt = await hitP;
                const hit = evt.hits.find(
                    (h: any) => h.targetKind === 'monster' && h.targetId === monsterId
                );
                if (hit && hit.amount > 0) return hit;
                await sleep(normalAttackIntervalMs(1, 0) + 50);
            }
            throw new Error(`Failed to land >0 damage hit (${label})`);
        };

        const loginA = await loginPlayer('a', '仇恨甲');
        const loginB = await loginPlayer('b', '仇恨乙');
        const wsA = await connectWs(loginA.token);
        const wsB = await connectWs(loginB.token);
        await boostStone(wsA);
        await boostStone(wsB);

        // =====================================================================
        // TEST 1: Monster is chasing Player A (who is kiting/running away).
        //         Player B attacks the monster and deals >0 damage.
        //         Crystal MonsterObject.Attacked: monster MUST immediately switch
        //         aggro target to Player B and attack Player B, while keeping
        //         Player A as EXPOwner within 5s.
        // =====================================================================
        {
            const probeSnapP = waitWsMessage(
                wsA,
                m => m.type === 'field.snapshot' && m.mapId === 'squareForest'
            );
            wsA.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode: 'multi',
                    x: 0,
                    y: 0,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const probeSnap = await probeSnapP;
            const boss = [...probeSnap.monsters]
                .filter((m: any) => m.kind === 'evilCentipede' && m.hp > 100)
                .sort((a: any, b: any) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
            assert.ok(boss, 'Expected living evilCentipede in squareForest');
            wsA.send(JSON.stringify({ type: 'field.leave' }));
            await sleep(60);

            const snapAP = waitWsMessage(
                wsA,
                m => m.type === 'field.snapshot' && m.mapId === 'squareForest'
            );
            wsA.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode: 'multi',
                    x: boss.x - 1.1,
                    y: boss.y,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const snapA = await snapAP;
            const posA = { x: snapA.self.x, y: snapA.self.y };

            const snapBP = waitWsMessage(
                wsB,
                m => m.type === 'field.snapshot' && m.mapId === 'squareForest'
            );
            wsB.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode: 'multi',
                    x: boss.x + 1.1,
                    y: boss.y,
                    facing: -1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const snapB = await snapBP;
            const posB = { x: snapB.self.x, y: snapB.self.y };

            const liveBossPos = { x: boss.x, y: boss.y };
            const trackBoss = (raw: WebSocket.RawData) => {
                const msg = JSON.parse(raw.toString('utf8'));
                if (msg.type === 'field.monsters.sync' && Array.isArray(msg.monsters)) {
                    const u = msg.monsters.find((m: any) => m.id === boss.id);
                    if (u) {
                        liveBossPos.x = u.x;
                        liveBossPos.y = u.y;
                    }
                } else if (msg.type === 'field.monster.attack' && msg.monsterId === boss.id) {
                    liveBossPos.x = msg.x;
                    liveBossPos.y = msg.y;
                }
            };
            wsA.on('message', trackBoss);

            // Step 1: Player A lands >0 damage on boss -> boss targets A & A is EXPOwner
            // Use two surviving, positive-hit attackers for this case. The following case covers misses.
            const room = fieldPresence['getOrCreateRoom']('multi:squareForest', 'squareForest', true);
            for (const uid of [loginA.user.userId, loginB.user.userId]) {
                const player = room.players.get(uid);
                player.stats.attackRange = [12, 12];
                player.stats.defenseRange = [100, 100];
            }
            const hitA = await swingUntilPositiveHit(
                wsA,
                wsA,
                loginA.user.userId,
                boss.id,
                posA,
                () => liveBossPos,
                'A initial hit'
            );
            assert.equal(hitA.ownerUserId, loginA.user.userId, 'A should become EXPOwner');

            // Confirm boss attacks A first
            await waitWsMessage(
                wsA,
                m => isMonsterAttackOn(m, boss.id, loginA.user.userId),
                4000,
                'boss attacks A'
            );

            // Step 2: Player A starts kiting/running away to the left (~3.5 units away, still inside chase)
            for (let s = 0; s < 5; s++) {
                posA.x -= 0.7;
                wsA.send(
                    JSON.stringify({
                        type: 'field.move',
                        x: posA.x,
                        y: posA.y,
                        facing: -1,
                        moving: true,
                    })
                );
                await sleep(160);
            }

            // Step 3: While boss is chasing A, Player B hits boss for >0 damage!
            const bossAttacksBP = waitWsMessage(
                wsB,
                m => isMonsterAttackOn(m, boss.id, loginB.user.userId),
                4500,
                'boss switches aggro to B'
            );
            const hitB = await swingUntilPositiveHit(
                wsB,
                wsB,
                loginB.user.userId,
                boss.id,
                posB,
                () => liveBossPos,
                'B aggro-pull hit'
            );
            // EXPOwner still belongs to A (within 5s), NOT stolen by B
            assert.equal(
                hitB.ownerUserId,
                loginA.user.userId,
                'B switching aggro must NOT steal EXPOwner from A within 5s'
            );

            // Boss must now attack B!
            await bossAttacksBP;

            wsA.off('message', trackBoss);
            wsA.send(JSON.stringify({ type: 'field.leave' }));
            wsB.send(JSON.stringify({ type: 'field.leave' }));
            await sleep(80);
            console.log(
                'PASS 1/2: >0 damage hit from Player B immediately switches monster aggro from kiting Player A to Player B while preserving EXPOwner'
            );
        }

        // =====================================================================
        // TEST 2: 0-damage MISS must NOT steal aggro from an existing target
        //         (Crystal MonsterObject.Attacked returns early at armour >= damage).
        // =====================================================================
        {
            const probeSnapP = waitWsMessage(
                wsA,
                m => m.type === 'field.snapshot' && m.mapId === 'womaTemple'
            );
            wsA.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'womaTemple',
                    mode: 'multi',
                    x: 0,
                    y: 0,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const probeSnap = await probeSnapP;
            const womaMob = probeSnap.monsters.find((m: any) => m.hp > 0);
            assert.ok(womaMob, 'Expected living high-defense monster in womaTemple');
            wsA.send(JSON.stringify({ type: 'field.leave' }));
            await sleep(60);

            // Player A enters next to womaMob first, hits it (0-damage MISS aggros idle mob per Crystal line 2571),
            // then kites away so A stays alive while womaMob chases A.
            const snapAP = waitWsMessage(
                wsA,
                m => m.type === 'field.snapshot' && m.mapId === 'womaTemple'
            );
            wsA.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'womaTemple',
                    mode: 'multi',
                    x: womaMob.x - 1.05,
                    y: womaMob.y,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const snapA = await snapAP;
            const posA = { x: snapA.self.x, y: snapA.self.y };

            // Keep the observed target alive even when unrelated monsters spawn beside the kiting route.
            // Retain the starter attack so the later hit still resolves as a genuine MISS.
            const room = fieldPresence['getOrCreateRoom']('multi:womaTemple', 'womaTemple', true);
            room.players.get(loginA.user.userId).stats.defenseRange = [1000, 1000];
            let aDied = false;
            const onWsAMsg = (raw: WebSocket.RawData) => {
                const msg = JSON.parse(raw.toString('utf8'));
                if (msg.type === 'field.player.death' && msg.userId === loginA.user.userId) {
                    aDied = true;
                }
            };
            wsA.on('message', onWsAMsg);

            // A swings (0-damage MISS) -> aggros idle womaMob
            const aMissP = waitWsMessage(
                wsA,
                m =>
                    m.type === 'field.combat.hit' &&
                    m.hits?.some(
                        (h: any) =>
                            h.targetKind === 'monster' &&
                            h.targetId === womaMob.id &&
                            h.attackerId === loginA.user.userId
                    ),
                4000,
                'A 0-damage miss on idle womaMob'
            );
            wsA.send(
                JSON.stringify({
                    type: 'field.attack',
                    targetKind: 'monster',
                    targetId: womaMob.id,
                    ability: 'cisha',
                    gongshaEnabled: false,
                    cishaEnabled: false,
                    origin: { x: posA.x, y: posA.y },
                    direction: { x: 1, y: 0 },
                })
            );
            await aMissP;

            // Player A steps back out of melee range (still inside chase) so womaMob chases A without killing A
            for (let s = 0; s < 5; s++) {
                posA.x -= 0.7;
                wsA.send(
                    JSON.stringify({
                        type: 'field.move',
                        x: posA.x,
                        y: posA.y,
                        facing: -1,
                        moving: true,
                    })
                );
                await sleep(120);
            }

            // Player B enters right next to womaMob (inside melee range) and lands a guaranteed 0-damage MISS
            const snapBP = waitWsMessage(
                wsB,
                m => m.type === 'field.snapshot' && m.mapId === 'womaTemple'
            );
            wsB.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'womaTemple',
                    mode: 'multi',
                    x: womaMob.x + 1.0,
                    y: womaMob.y,
                    facing: -1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const snapB = await snapBP;

            let womaAttackedB = false;
            const onWsBMsg = (raw: WebSocket.RawData) => {
                const msg = JSON.parse(raw.toString('utf8'));
                if (isMonsterAttackOn(msg, womaMob.id, loginB.user.userId)) {
                    womaAttackedB = true;
                }
            };
            wsB.on('message', onWsBMsg);

            const missHitP = waitWsMessage(
                wsB,
                m =>
                    m.type === 'field.combat.hit' &&
                    m.hits?.some(
                        (h: any) =>
                            h.targetKind === 'monster' &&
                            h.targetId === womaMob.id &&
                            h.attackerId === loginB.user.userId
                    ),
                4000,
                'B 0-damage miss on womaMob'
            );
            wsB.send(
                JSON.stringify({
                    type: 'field.attack',
                    targetKind: 'monster',
                    targetId: womaMob.id,
                    ability: 'cisha',
                    gongshaEnabled: false,
                    cishaEnabled: false,
                    origin: { x: snapB.self.x, y: snapB.self.y },
                    direction: { x: -1, y: 0 },
                })
            );
            const missEvt = await missHitP;
            const missHit = missEvt.hits.find((h: any) => h.targetId === womaMob.id);
            assert.equal(
                missHit.amount,
                0,
                'Expected Lv.1 hit on womaTemple mob to be 0-damage MISS'
            );

            // Wait 1200ms while A keeps kiting: womaMob must NOT attack B even though B is standing in melee range!
            for (let s = 0; s < 4; s++) {
                posA.x -= 0.4;
                wsA.send(
                    JSON.stringify({
                        type: 'field.move',
                        x: posA.x,
                        y: posA.y,
                        facing: -1,
                        moving: true,
                    })
                );
                await sleep(300);
            }
            assert.equal(aDied, false, 'Player A should stay alive while kiting');
            assert.equal(
                womaAttackedB,
                false,
                '0-damage MISS from Player B must NOT steal aggro from Player A'
            );

            wsA.off('message', onWsAMsg);
            wsB.off('message', onWsBMsg);
            wsA.send(JSON.stringify({ type: 'field.leave' }));
            wsB.send(JSON.stringify({ type: 'field.leave' }));
            await sleep(60);
            console.log('PASS 2/2: 0-damage MISS does not steal aggro from existing target');
        }

        wsA.close();
        wsB.close();
        await sleep(80);
    } finally {
        if (createdUserIds.length > 0) {
            const ph = createdUserIds.map(() => '?').join(',');
            await pool.query(
                `DELETE FROM game_gift_redemption WHERE user_id IN (${ph})`,
                createdUserIds
            );
            await pool.query(
                `DELETE FROM game_role_save_history WHERE user_id IN (${ph})`,
                createdUserIds
            );
            await pool.query(`DELETE FROM game_role WHERE user_id IN (${ph})`, createdUserIds);
            await pool.query(
                `DELETE FROM game_user_auth WHERE user_id IN (${ph})`,
                createdUserIds
            );
            await pool.query(`DELETE FROM game_user WHERE id IN (${ph})`, createdUserIds);
        }
        await app.close();
        await closePool();
    }
}

run().catch(err => {
    console.error('MONSTER AGGRO SERVER TEST FAILED:', err);
    process.exit(1);
});
