import {fixtureSocket} from './v2Socket';
import assert from 'node:assert/strict';
import { normalAttackIntervalMs } from '../../Project/assets/scripts/WarriorProgression';
import WebSocket from 'ws';
import { fieldPresence } from '../src/ws/fieldPresence';
import { RowDataPacket } from 'mysql2/promise';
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

const starterSwingMs = normalAttackIntervalMs(1, 0) + 50;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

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
                    code: `mock_tap_crystal_owner_${tag}_${Date.now()}`,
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

        const runAction = async (ws: WebSocket, action: string, params: Record<string, unknown> = {}) => {
            const reqId = `a_1_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const ackP = waitWsMessage(
                ws,
                m => (m.type === 'role.action.ack' || m.type === 'role.action.error') && m.reqId === reqId,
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

        const loginA = await loginPlayer('a', '归属甲');
        const loginB = await loginPlayer('b', '归属乙');
        const wsA = await connectWs(loginA.token);
        const wsB = await connectWs(loginB.token);
        await boostStone(wsA);
        await boostStone(wsB);

        // 1. 0-damage MISS must NOT acquire monster ownership (Crystal MonsterObject.cs: armour >= damage returns before EXPOwner)
        //    Lv.1 starter attack [7,13] vs womaLeader defense >= 18 in womaTemple deals guaranteed 0 damage.
        {
            const snapWomaInit = waitWsMessage(wsA, m => m.type === 'field.snapshot' && m.mapId === 'womaTemple');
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
            const womaSnap0 = await snapWomaInit;
            const womaBoss = womaSnap0.monsters.find((m: any) => m.hp > 0);
            assert.ok(womaBoss, 'Expected living high-defense monster in womaTemple');

            // Re-enter at melee position next to womaLeader (after leaving room first so spawn placement applies)
            wsA.send(JSON.stringify({ type: 'field.leave' }));
            await sleep(50);
            const snapWomaMelee = waitWsMessage(wsA, m => m.type === 'field.snapshot' && m.mapId === 'womaTemple');
            wsA.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'womaTemple',
                    mode: 'multi',
                    x: womaBoss.x - 1.1,
                    y: womaBoss.y,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const womaSnap = await snapWomaMelee;

            const missHitPromise = waitWsMessage(
                wsA,
                m =>
                    m.type === 'field.combat.hit' &&
                    m.hits?.some((h: any) => h.targetKind === 'monster' && h.targetId === womaBoss.id)
            );
            wsA.send(
                JSON.stringify({
                    type: 'field.attack',
                    targetKind: 'monster',
                    targetId: womaBoss.id,
                    ability: 'cisha',
                    gongshaEnabled: false,
                    cishaEnabled: false,
                    origin: { x: womaSnap.self.x, y: womaSnap.self.y },
                    direction: { x: 1, y: 0 },
                })
            );
            const missHitEvt = await missHitPromise;
            const missHit = missHitEvt.hits.find((h: any) => h.targetId === womaBoss.id);
            assert.equal(missHit.amount, 0, 'Lv.1 hit on womaLeader must deal 0 damage (MISS)');
            assert.equal(missHit.ownerUserId, 0, '0-damage MISS must not acquire EXPOwner');
            assert.equal(missHit.ownerName, '');
            wsA.send(JSON.stringify({ type: 'field.leave' }));
            await sleep(starterSwingMs);
            console.log('PASS 1/5: 0-damage MISS hit neither acquires nor refreshes monster ownership');
        }

        // 2. First >0 damage hit acquires ownership; peer hit within 5s neither steals nor extends timer; 5s timeout clears!
        const probeSnapPromise = waitWsMessage(wsA, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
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
        const probeSnap = await probeSnapPromise;
        const boss = [...probeSnap.monsters]
            .filter((m: any) => m.kind === 'evilCentipede' && m.hp > 100)
            .sort((a: any, b: any) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
        assert.ok(boss, 'Expected living evilCentipede BOSS in squareForest');
        assert.equal(boss.ownerUserId, 0);
        assert.equal(boss.ownerName, '');
        wsA.send(JSON.stringify({ type: 'field.leave' }));
        await sleep(50);

        const snapAPromise = waitWsMessage(wsA, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsA.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: boss.x - 1.05,
                y: boss.y,
                facing: 1,
                moving: false,
                pkMode: 'peace',
            })
        );
        const snapA = await snapAPromise;

        const snapBPromise = waitWsMessage(wsB, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsB.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: boss.x + 1.05,
                y: boss.y,
                facing: -1,
                moving: false,
                pkMode: 'peace',
            })
        );
        const snapB = await snapBPromise;

        // Helper: walk player smoothly into <=1.6u of target if spawn placement pushed them >1.8u away
        const walkCloseTo = async (
            ws: WebSocket,
            cur: { x: number; y: number },
            getGoal: () => { x: number; y: number }
        ) => {
            for (let s = 0; s < 10; s++) {
                const g = getGoal();
                const dx = g.x - cur.x;
                const dy = g.y - cur.y;
                const d = Math.hypot(dx, dy);
                if (d <= 1.6) break;
                const step = Math.min(0.7, d - 1.2);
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
                await sleep(170);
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

        // Helper: swing at target monster until a >0 damage hit lands (starter min-atk vs BOSS max-def can occasionally roll 0)
        const swingUntilPositiveHit = async (
            attackerWs: WebSocket,
            observerWs: WebSocket,
            attackerUid: number,
            monsterId: number,
            pos: { x: number; y: number },
            getMonsterPos: () => { x: number; y: number },
            label: string
        ) => {
            for (let attempt = 0; attempt < 6; attempt++) {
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
                const sentAt = Date.now();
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
                const hit = evt.hits.find((h: any) => h.targetId === monsterId);
                if (hit.amount > 0) return { hit, sentAt };
                await sleep(starterSwingMs);
            }
            throw new Error(`Failed to roll >0 damage hit within 6 attempts (${label})`);
        };

        const enteredBoss = snapB.monsters.find((m: any) => m.id === boss.id);
        assert.ok(enteredBoss && enteredBoss.hp > 0, 'Both players must be in the live target room');
        let liveBossPos = { x: enteredBoss.x, y: enteredBoss.y };
        let posA = { x: snapA.self.x, y: snapA.self.y };
        let posB = { x: snapB.self.x, y: snapB.self.y };
        wsB.on('message', raw => {
            try {
                const m = JSON.parse(raw.toString('utf8'));
                if (m.type === 'field.monsters.sync' && Array.isArray(m.monsters)) {
                    const hitMon = m.monsters.find((mon: any) => mon.id === boss.id);
                    if (hitMon) liveBossPos = { x: hitMon.x, y: hitMon.y };
                }
            } catch {}
        });

        // Isolate the timed ownership case from random damage rolls and deaths during its observation window.
        const room = fieldPresence['getOrCreateRoom']('multi:squareForest', 'squareForest', true);
        for (const uid of [loginA.user.userId, loginB.user.userId]) {
            const player = room.players.get(uid);
            player.stats.attackRange = [12, 12];
            player.stats.defenseRange = [100, 100];
        }

        const { hit: firstHit, sentAt: hitStartAt } = await swingUntilPositiveHit(
            wsA,
            wsB,
            loginA.user.userId,
            boss.id,
            posA,
            () => liveBossPos,
            'firstHitA'
        );
        assert.ok(firstHit.amount > 0);
        assert.equal(firstHit.ownerUserId, loginA.user.userId);
        assert.equal(firstHit.ownerName, '归属甲');

        // Contest before the five-second owner timer expires, with time to detect an accidental extension.
        await sleep(1700);
        const { hit: contestHit } = await swingUntilPositiveHit(
            wsB,
            wsA,
            loginB.user.userId,
            boss.id,
            posB,
            () => liveBossPos,
            'contestHitB'
        );
        assert.ok(contestHit.amount > 0);
        assert.equal(contestHit.ownerUserId, loginA.user.userId);
        assert.equal(contestHit.ownerName, '归属甲');

        const expireSync = await waitWsMessage(
            wsB,
            m =>
                m.type === 'field.monsters.sync' &&
                m.monsters?.some((mon: any) => mon.id === boss.id && mon.ownerUserId === 0),
            4800
        );
        const elapsedMs = Date.now() - hitStartAt;
        assert.ok(
            elapsedMs >= 4900 && elapsedMs < 6500,
            `Expected EXPOwnerDelay ~5000ms from owner A's hit, got ${elapsedMs}ms`
        );
        const expiredBoss = expireSync.monsters.find((mon: any) => mon.id === boss.id);
        assert.equal(expiredBoss.ownerName, '');
        console.log('PASS 2/5: First >0 hit ownership, peer hit anti-steal/no-extend, and 5000ms EXPOwnerDelay timeout verified');

        // 3. Post-timeout takeover + leave-map immediate clear (fresh full-HP player G)
        const loginG = await loginPlayer('g', '归属庚');
        const wsG = await connectWs(loginG.token);
        const bossNowX = expiredBoss.x;
        const bossNowY = expiredBoss.y;
        const reSnapGP = waitWsMessage(wsG, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsG.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: bossNowX + 1.0,
                y: bossNowY,
                facing: -1,
                moving: false,
                pkMode: 'peace',
            })
        );
        const reSnapG = await reSnapGP;
        const posG = { x: reSnapG.self.x, y: reSnapG.self.y };
        const reBoss = reSnapG.monsters.find((mon: any) => mon.id === boss.id);
        if (reBoss) liveBossPos = { x: reBoss.x, y: reBoss.y };

        const { hit: takenHit } = await swingUntilPositiveHit(
            wsG,
            wsA,
            loginG.user.userId,
            boss.id,
            posG,
            () => liveBossPos,
            'takenHitG'
        );
        assert.equal(takenHit.ownerUserId, loginG.user.userId);
        assert.equal(takenHit.ownerName, '归属庚');

        const leaveClearOnA = waitWsMessage(
            wsA,
            m =>
                m.type === 'field.monsters.sync' &&
                m.monsters?.some((mon: any) => mon.id === boss.id && mon.ownerUserId === 0),
            2000,
            'leaveClearOnA'
        );
        wsG.send(JSON.stringify({ type: 'field.leave' }));
        await leaveClearOnA;
        wsG.close();
        console.log('PASS 3/5: Post-timeout ownership takeover and immediate clear on room leave verified');

        // 4. Anti-steal kill settlement: fresh full-HP Owner E owns an open-meadow sheep/deer, Peer F lands the lethal last hit ->
        //    authoritative server reward (gold, EXP) goes exclusively to Owner E, while Last-hitter F stays at 0 gold!
        wsA.close();
        wsB.close();
        await sleep(50);

        const loginE = await loginPlayer('e', '归属戊');
        const loginF = await loginPlayer('f', '归属己');
        const wsE = await connectWs(loginE.token);
        const wsF = await connectWs(loginF.token);

        const freshSnap4P = waitWsMessage(wsE, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsE.send(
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
        const freshSnap4 = await freshSnap4P;
        const sheep = [...freshSnap4.monsters]
            .filter((m: any) => m.kind === 'sheep' && m.hp > 2)
            .sort((a: any, b: any) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
        assert.ok(sheep, 'Expected open-meadow living shared sheep/deer in squareForest');
        wsE.send(JSON.stringify({ type: 'field.leave' }));
        await sleep(50);

        const sheepSnapEPromise = waitWsMessage(wsE, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsE.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: sheep.x - 0.9,
                y: sheep.y,
                facing: 1,
                moving: false,
                pkMode: 'peace',
            })
        );
        const sheepSnapE = await sheepSnapEPromise;

        let liveSheep = { x: sheep.x, y: sheep.y };
        wsE.on('message', raw => {
            try {
                const m = JSON.parse(raw.toString('utf8'));
                if (m.type === 'field.monsters.sync' && Array.isArray(m.monsters)) {
                    const sm = m.monsters.find((mon: any) => mon.id === sheep.id);
                    if (sm) liveSheep = { x: sm.x, y: sm.y };
                }
            } catch {}
        });

        const posSheepE = { x: sheepSnapE.self.x, y: sheepSnapE.self.y };
        // Put both players in range before starting the ownership clock.
        const sheepSnapFPromise = waitWsMessage(wsF, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsF.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: liveSheep.x + 0.85,
                y: liveSheep.y,
                facing: -1,
                moving: false,
                pkMode: 'peace',
            })
        );
        const sheepSnapF = await sheepSnapFPromise;
        const posSheepF = { x: sheepSnapF.self.x, y: sheepSnapF.self.y };
        await walkCloseTo(wsF, posSheepF, () => liveSheep);

        // Arrange one nonlethal hit from E and one lethal hit from F, independent of random starter damage.
        const target = room.monsters.get(sheep.id);
        const owner = room.players.get(loginE.user.userId);
        const finisher = room.players.get(loginF.user.userId);
        owner.stats.attackRange = [2, 2];
        owner.stats.defenseRange = finisher.stats.defenseRange = [100, 100];
        finisher.stats.attackRange = [target.maxHp + 10, target.maxHp + 10];
        const claim = await swingUntilPositiveHit(wsE, wsE, loginE.user.userId, sheep.id, posSheepE, () => liveSheep, 'ownerHit');
        assert.ok(claim.hit.targetHp > 0);
        assert.equal(claim.hit.ownerUserId, loginE.user.userId);
        {
            const deathEPromise = waitWsMessage(
                wsE,
                m => m.type === 'field.monster.death' && m.monsterId === sheep.id,
                6000,
                'sheepDeathE'
            );
            const deathFPromise = waitWsMessage(
                wsF,
                m => m.type === 'field.monster.death' && m.monsterId === sheep.id,
                6000,
                'sheepDeathF'
            );
            const [, deathOnE, deathOnF] = await Promise.all([
                swingUntilPositiveHit(wsF, wsF, loginF.user.userId, sheep.id, posSheepF, () => liveSheep, 'finishingHit'),
                deathEPromise, deathFPromise,
            ]);
            assert.equal(deathOnE.killerUserId, loginF.user.userId);
            assert.equal(deathOnE.ownerUserId, loginE.user.userId);
            assert.ok(deathOnE.reward && deathOnE.reward.gold > 0, 'Owner E must receive authoritative reward');
            assert.equal(deathOnF.reward, undefined, 'Non-owner killer F must receive no reward payload');
        }

        const [roleRows] = await pool.query<RowDataPacket[]>(
            `SELECT user_id, gold, experience_milli FROM game_role WHERE user_id IN (?, ?)`,
            [loginE.user.userId, loginF.user.userId]
        );
        const rowE = roleRows.find(r => Number(r.user_id) === loginE.user.userId)!;
        const rowF = roleRows.find(r => Number(r.user_id) === loginF.user.userId)!;
        assert.ok(Number(rowE.gold) > 0 && Number(rowE.experience_milli) > 0);
        assert.equal(Number(rowF.gold), 0, 'Last-hitter F must gain 0 gold in MySQL');
        assert.equal(Number(rowF.experience_milli), 0, 'Last-hitter F must gain 0 EXP in MySQL');
        wsE.close();
        wsF.close();
        console.log('PASS 4/5: Authoritative anti-steal kill settlement in MySQL verified (Owner rewarded, Last-hitter = 0)');

        // 5. PK kill on monster owner immediately clears monster ownership (fresh full-HP players on isolated sheep)
        const loginC = await loginPlayer('c', '归属丙');
        const loginD = await loginPlayer('d', '归属丁');
        const wsC = await connectWs(loginC.token);
        const wsD = await connectWs(loginD.token);
        await boostStone(wsC);

        const secondMob =
            [...freshSnap4.monsters]
                .filter((m: any) => m.kind === 'evilCentipede' && m.hp > 100)
                .sort((a: any, b: any) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0] || boss;

        const pkSnapCP = waitWsMessage(wsC, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsC.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: secondMob.x - 0.9,
                y: secondMob.y,
                facing: 1,
                moving: false,
                pkMode: 'all',
            })
        );
        const pkSnapC = await pkSnapCP;

        const pkSnapDP = waitWsMessage(wsD, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
        wsD.send(
            JSON.stringify({
                type: 'field.enter',
                mapId: 'squareForest',
                mode: 'multi',
                x: secondMob.x - 0.1,
                y: secondMob.y - 0.85,
                facing: 1,
                moving: false,
                pkMode: 'peace',
            })
        );
        const pkSnapD = await pkSnapDP;

        let liveSecondPos = { x: secondMob.x, y: secondMob.y };
        let posC = { x: pkSnapC.self.x, y: pkSnapC.self.y };
        let posD = { x: pkSnapD.self.x, y: pkSnapD.self.y };
        wsC.on('message', raw => {
            try {
                const m = JSON.parse(raw.toString('utf8'));
                if (m.type === 'field.monsters.sync' && Array.isArray(m.monsters)) {
                    const sm = m.monsters.find((mon: any) => mon.id === secondMob.id);
                    if (sm) liveSecondPos = { x: sm.x, y: sm.y };
                }
            } catch {}
        });

        await swingUntilPositiveHit(
            wsD,
            wsC,
            loginD.user.userId,
            secondMob.id,
            posD,
            () => liveSecondPos,
            'pkInitOwnD'
        );

        let dDied = false;
        let dDiedAt = 0;
        let lastKnownOwnerId = loginD.user.userId;
        let clearedAfterDeath = false;
        wsC.on('message', raw => {
            try {
                const m = JSON.parse(raw.toString('utf8'));
                if (m.type === 'field.monsters.sync' && Array.isArray(m.monsters)) {
                    const sm = m.monsters.find((mon: any) => mon.id === secondMob.id);
                    if (sm && typeof sm.ownerUserId === 'number') {
                        lastKnownOwnerId = sm.ownerUserId;
                        if (dDied && sm.ownerUserId === 0) {
                            clearedAfterDeath = true;
                        }
                    }
                }
                if (m.type === 'field.player.death' && m.userId === loginD.user.userId) {
                    dDied = true;
                    dDiedAt = Date.now();
                    if (lastKnownOwnerId === 0) {
                        clearedAfterDeath = true;
                    }
                }
            } catch {}
        });

        let lastDRefreshAt = Date.now();
        for (let step = 0; step < 18 && !dDied; step++) {
            if (Date.now() - lastDRefreshAt >= 1800) {
                lastDRefreshAt = Date.now();
                await walkCloseTo(wsD, posD, () => liveSecondPos);
                wsD.send(
                    JSON.stringify({
                        type: 'field.attack',
                        targetKind: 'monster',
                        targetId: secondMob.id,
                        ability: 'cisha',
                        gongshaEnabled: false,
                        cishaEnabled: false,
                        origin: { x: posD.x, y: posD.y },
                        direction: { x: liveSecondPos.x >= posD.x ? 1 : -1, y: 0 },
                    })
                );
                await sleep(starterSwingMs);
            }
            await walkCloseTo(wsC, posC, () => posD);
            wsC.send(
                JSON.stringify({
                    type: 'field.attack',
                    targetKind: 'player',
                    targetId: loginD.user.userId,
                    ability: 'cisha',
                    gongshaEnabled: false,
                    cishaEnabled: false,
                    origin: { x: posC.x, y: posC.y },
                    direction: { x: posD.x >= posC.x ? 1 : -1, y: 0 },
                })
            );
            await sleep(starterSwingMs);
        }
        assert.equal(dDied, true, 'Expected Player C to PK-defeat Player D');
        const waitClearDeadline = Date.now() + 1500;
        while (!clearedAfterDeath && Date.now() < waitClearDeadline) {
            await sleep(40);
        }
        assert.equal(clearedAfterDeath, true, 'PK death of owner D must immediately clear monster ownership');
        wsC.close();
        wsD.close();
        console.log(`PASS 5/5: PK defeat of monster owner immediately cleared ownership (${Date.now() - dDiedAt}ms)`);

        wsA.close();
        wsB.close();
        await sleep(80);
    } finally {
        if (createdUserIds.length > 0) {
            const ph = createdUserIds.map(() => '?').join(',');
            await pool.query(`DELETE FROM game_gift_redemption WHERE user_id IN (${ph})`, createdUserIds);
            await pool.query(`DELETE FROM game_role_save_history WHERE user_id IN (${ph})`, createdUserIds);
            await pool.query(`DELETE FROM game_role WHERE user_id IN (${ph})`, createdUserIds);
            await pool.query(`DELETE FROM game_user_auth WHERE user_id IN (${ph})`, createdUserIds);
            await pool.query(`DELETE FROM game_user WHERE id IN (${ph})`, createdUserIds);
        }
        await app.close();
        await closePool();
    }
}

run().catch(err => {
    console.error('MONSTER OWNERSHIP SERVER TEST FAILED:', err);
    process.exit(1);
});
