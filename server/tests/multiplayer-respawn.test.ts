import {fixtureSocket} from './v2Socket';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { HERO_COLLISION_RADIUS } from '../../Project/assets/scripts/MapTerrain';
import { normalAttackIntervalMs } from '../../Project/assets/scripts/WarriorProgression';
import {
    getSpawnRule,
    MAP_MONSTER_SPAWNS,
    MULTIPLAYER_NORMAL_RESPAWN_FACTOR,
    resolveMonsterRespawnMs,
} from '../../Project/assets/scripts/MapMonsterSpawns';
import {
    MONSTER_TEMPLATES,
    monsterTemplateForMap,
} from '../../Project/assets/scripts/MonsterTemplates';
import {
    MULTIPLAYER_CURRENCY_MULTIPLIER,
    MULTIPLAYER_DROP_BONUS_BPS,
    MULTIPLAYER_EXPERIENCE_BONUS_BPS,
} from '../../Project/assets/scripts/EconomyStore';
import { createInitialRoleSave, mutateAuthoritativeRoleSave } from '../src/services/roleValidator';
import { createServerApp } from '../src/app';
import { closePool, getPool } from '../src/db';
import { fieldPresence } from '../src/ws/fieldPresence';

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

async function run(): Promise<void> {
    // 1. Dynamic helper verification (not hardcoded)
    assert.equal(MULTIPLAYER_NORMAL_RESPAWN_FACTOR, 0.5);
    assert.equal(resolveMonsterRespawnMs(13000, false, false), 13000);
    assert.equal(resolveMonsterRespawnMs(13000, false, true), 6500);
    assert.equal(resolveMonsterRespawnMs(24680, false, true), 12340);
    assert.equal(resolveMonsterRespawnMs(210000, true, false), 210000);
    assert.equal(resolveMonsterRespawnMs(210000, true, true), 210000);
    assert.equal(resolveMonsterRespawnMs(1200000, true, true), 1200000);

    // 2. Verify all 7 field maps in FieldRoom (solo vs multiplayer)
    const mapIds = Object.keys(MAP_MONSTER_SPAWNS);
    assert.ok(mapIds.length >= 7, `Expected >= 7 field maps, got ${mapIds.length}`);
    let checkedNormals = 0;
    let checkedBosses = 0;

    for (const mapId of mapIds) {
        const soloRoom = (fieldPresence as any).getOrCreateRoom(`test_solo:${mapId}`, mapId, false);
        const multiRoom = (fieldPresence as any).getOrCreateRoom(`test_multi:${mapId}`, mapId, true);
        assert.ok(soloRoom && multiRoom, `Failed to create rooms for ${mapId}`);
        assert.equal(
            soloRoom.monsters.size,
            multiRoom.monsters.size,
            `Monster count mismatch for ${mapId}`
        );

        for (const [id, soloM] of soloRoom.monsters.entries()) {
            const multiM = multiRoom.monsters.get(id);
            assert.ok(multiM, `Missing monster ${id} in multiRoom for ${mapId}`);
            assert.equal(multiM.kind, soloM.kind);
            const tpl = monsterTemplateForMap(mapId, soloM.kind);
            const isBoss = (tpl?.category ?? MONSTER_TEMPLATES[soloM.kind]?.category) === 'boss';
            const rule = getSpawnRule(mapId, soloM.kind, soloM.spawnId);
            const expectedSoloMs = Number(rule?.respawn?.delayMs) || 15000;

            assert.equal(
                soloM.respawnMs,
                expectedSoloMs,
                `Solo respawnMs mismatch for ${mapId}/${soloM.kind}`
            );

            if (isBoss) {
                checkedBosses++;
                assert.equal(
                    multiM.respawnMs,
                    soloM.respawnMs,
                    `Boss respawnMs must stay unchanged in multiplayer for ${mapId}/${soloM.kind}`
                );
            } else {
                checkedNormals++;
                assert.equal(
                    multiM.respawnMs,
                    Math.round(soloM.respawnMs / 2),
                    `Normal monster respawnMs must be halved in multiplayer for ${mapId}/${soloM.kind}`
                );
            }
        }
        const sample = [...multiRoom.monsters.values()].find((m: any) =>
            MONSTER_TEMPLATES[m.kind].category === 'normal' && !m.spawnId.endsWith('starter-extra')) as any;
        assert.ok([...soloRoom.monsters.values()].some((m:any) => {
            const peer = multiRoom.monsters.get(m.id);
            return MONSTER_TEMPLATES[m.kind].category === 'normal' && (m.x !== peer.x || m.y !== peer.y);
        }), mapId + ' independently opened rooms have the same layout');
        const area = multiRoom.meta.config.normalSpawnRegions.get(sample.spawnId);
        for (let life=0; life<20; life++) {
            const previous = {...sample.origin};
            const death = {x:sample.x+1, y:sample.y};
            Object.assign(sample, death, {hp:0, deathPosition:death, respawnAt:1});
            multiRoom.fastForwardRespawns(Date.now());
            assert.ok(sample.hp > 0 && area.sites.some((p:any) => p.x===sample.x && p.y===sample.y));
            assert.ok(Math.hypot(sample.x-previous.x,sample.y-previous.y)>=4);
            assert.ok(Math.hypot(sample.x-death.x,sample.y-death.y)>=4);
            assert.deepEqual(sample.origin,{x:sample.x,y:sample.y,spawnId:sample.spawnId});
        }
    }
    fieldPresence.clear();
    assert.ok(checkedNormals > 0 && checkedBosses >= 7, `Checked ${checkedNormals} normals and ${checkedBosses} bosses`);
    console.log(
        `PASS 1/3: All ${mapIds.length} maps verified (${checkedNormals} normal spawns halved, ${checkedBosses} boss spawns unchanged)`
    );

    // 3. Verify respawn times and multiplayer bonuses for regular monsters and bosses.
    assert.equal(MULTIPLAYER_DROP_BONUS_BPS, 5000);
    assert.equal(MULTIPLAYER_EXPERIENCE_BONUS_BPS, 2000);
    assert.equal(MULTIPLAYER_CURRENCY_MULTIPLIER, 1.5);
    const sheepRule = getSpawnRule('squareForest', 'sheep')!;
    const bossRule = getSpawnRule('squareForest', 'evilCentipede')!;
    const initialRaw = createInitialRoleSave().normalizedRaw;
    const { result: receipts } = mutateAuthoritativeRoleSave(initialRaw, eco => {
        const soloSheep = eco.claimKill(sheepRule.spawnId, 0, 'squareForest', 'sheep');
        const beforeMultiSheep = eco.snapshot.experienceMilli;
        const multiSheep = eco.claimMultiplayerKill('squareForest', 'sheep', sheepRule.spawnId, 'k_sheep_1');
        const sheepDeltaMilli = eco.snapshot.experienceMilli - beforeMultiSheep;
        const soloBoss = eco.claimKill(bossRule.spawnId, 0, 'squareForest', 'evilCentipede');
        const beforeMultiBoss = eco.snapshot.experienceMilli;
        const multiBoss = eco.claimMultiplayerKill('squareForest', 'evilCentipede', bossRule.spawnId, 'k_boss_1');
        const bossDeltaMilli = eco.snapshot.experienceMilli - beforeMultiBoss;
        return { soloSheep, multiSheep, soloBoss, multiBoss, sheepDeltaMilli, bossDeltaMilli };
    });
    const { soloSheep, multiSheep, soloBoss, multiBoss } = receipts;

    assert.ok(soloSheep && multiSheep && soloBoss && multiBoss);
    assert.equal(soloSheep.respawnMs, sheepRule.respawn.delayMs);
    assert.equal(multiSheep.respawnMs, Math.round(sheepRule.respawn.delayMs / 2));
    assert.equal(soloBoss.respawnMs, bossRule.respawn.delayMs);
    assert.equal(multiBoss.respawnMs, bossRule.respawn.delayMs);
    assert.ok(soloSheep.experience > 0 && soloBoss.experience > 0);
    assert.equal(receipts.sheepDeltaMilli, soloSheep.experience * 1200);
    assert.equal(receipts.bossDeltaMilli, soloBoss.experience * 1200);
    assert.ok(Number.isSafeInteger(multiSheep.gold) && Number.isSafeInteger(multiSheep.yuanbao));
    assert.equal(
        multiBoss.gold,
        Math.round(soloBoss.gold * 1.5),
        `Multiplayer boss gold must be 1.5x solo (${soloBoss.gold} -> ${multiBoss.gold})`
    );

    // VIP1 grants +10% of base experience, on top of the multiplayer +20%.
    const { result: vip1Exp } = mutateAuthoritativeRoleSave(initialRaw, eco => {
        eco.grantVerifiedGiftReward('test_vip_grant', { gold: 10000000, yuanbao: 1000000 });
        eco.upgradeMembership();
        assert.equal(eco.vip, 1);
        const expBeforeSolo = eco.snapshot.experienceMilli;
        eco.claimKill(sheepRule.spawnId, 0, 'squareForest', 'sheep');
        const soloDeltaMilli = eco.snapshot.experienceMilli - expBeforeSolo;
        const expBeforeMulti = eco.snapshot.experienceMilli;
        eco.claimMultiplayerKill('squareForest', 'sheep', sheepRule.spawnId, 'k_sheep_vip1');
        const multiDeltaMilli = eco.snapshot.experienceMilli - expBeforeMulti;
        return { soloDeltaMilli, multiDeltaMilli };
    });
    assert.equal(
        vip1Exp.soloDeltaMilli,
        soloSheep.experience * 1100,
        `VIP1 solo sheep expMilli mismatch`
    );
    assert.equal(
        vip1Exp.multiDeltaMilli,
        soloSheep.experience * 1300,
        'VIP1 multiplayer sheep must grant 130% of base experience'
    );
    console.log(
        `PASS 2/3: EconomyStore receipt respawnMs & +50% drop/currency, +20% exp verified (sheep solo=${soloSheep.experience} multi=${multiSheep.experience}, boss solo=${soloBoss.experience} multi=${multiBoss.experience}, bossGold ${soloBoss.gold}->${multiBoss.gold}, VIP1 multi=${vip1Exp.multiDeltaMilli / 1000})`
    );

    // 4. End-to-end WebSocket verification: kill a normal monster in solo vs multiplayer squareForest
    const app = await createServerApp({ logger: false });
    const address = await app.listen({ host: '127.0.0.1', port: 0 });
    const urlObj = new URL(address);
    const baseHttp = `http://127.0.0.1:${urlObj.port}`;
    const baseWs = `ws://127.0.0.1:${urlObj.port}/ws`;
    const createdUserIds: number[] = [];
    const pool = getPool();

    try {
        const res = await fetch(`${baseHttp}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                platform: 'taptap_mini',
                code: `mock_tap_respawn_${Date.now()}`,
                clientVersion: '2.1.0',
                nickname: '刷新验证',
            }),
        });
        assert.equal(res.status, 200);
        const loginData: any = await res.json();
        createdUserIds.push(loginData.user.userId);

        const ws = fixtureSocket(
            `${baseWs}?token=${encodeURIComponent(loginData.token)}&clientVersion=2.1.0&platform=taptap_mini`
        );
        await waitWsMessage(ws, m => m.type === 'connected', 6000, 'connected');

        const runAction = async (action: string, params: Record<string, unknown> = {}) => {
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
        };
        await runAction('redeem_gift_code', { code: 'xdkt666' });
        await runAction('upgrade_stone');

        const killSheepInMode = async (
            mode: 'solo' | 'multi'
        ): Promise<{ respawnRemainingMs: number; rewardExperience: number; dbExpDeltaMilli: number }> => {
            const [beforeRows]: any = await pool.query(
                `SELECT experience_milli FROM game_role WHERE user_id = ? LIMIT 1`,
                [loginData.user.userId]
            );
            const expBeforeMilli = Number(beforeRows[0]?.experience_milli) || 0;
            // A vacated solo room is destroyed. Pick the target in the room this socket will enter.
            const roomKey = mode === 'solo' ? `solo:${loginData.user.userId}:squareForest` : 'multi:squareForest';
            const room = (fieldPresence as any).getOrCreateRoom(roomKey, 'squareForest', mode === 'multi');
            // Choose a legal entry within basic attack range, including the monster entry clearance.
            const sheep = [...room.monsters.values()].filter((m: any) => m.kind === 'sheep' && m.hp > 0);
            let target: any;
            let entry: { x: number; y: number };
            for (const candidate of sheep as any[]) {
                const radius = HERO_COLLISION_RADIUS + candidate.radius + 0.45;
                for (let step = 0; step < 16; step++) {
                    const angle = Math.PI * step / 8;
                    const point = { x: candidate.x + radius * Math.cos(angle), y: candidate.y + radius * Math.sin(angle) };
                    const safe = room.resolveSafeEntryPosition(point, loginData.user.userId);
                    if (Math.hypot(safe.x - point.x, safe.y - point.y) > 0.01) continue;
                    target = candidate;
                    entry = point;
                    break;
                }
                if (target) break;
            }
            assert.ok(target && entry, `Expected reachable sheep in ${mode} squareForest`);
            const snapNearP = waitWsMessage(ws, m => m.type === 'field.snapshot' && m.mapId === 'squareForest');
            ws.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode,
                    x: entry.x,
                    y: entry.y,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const snapNear = await snapNearP;
            const liveTarget = snapNear.monsters.find((m: any) => m.id === target.id && m.hp > 0);
            assert.ok(liveTarget);
            let curX = Number(snapNear.self.x);
            let curY = Number(snapNear.self.y);
            let monX = Number(liveTarget.x);
            let monY = Number(liveTarget.y);
            let deathEvt: any = null;
            const seenTypes = new Set<string>();

            const onMsg = (raw: WebSocket.RawData) => {
                const m = JSON.parse(raw.toString('utf8'));
                seenTypes.add(String(m.type));
                if (m.type === 'field.position') {
                    curX = Number(m.x);
                    curY = Number(m.y);
                } else if (m.type === 'field.monsters.sync' && Array.isArray(m.monsters)) {
                    const updated = m.monsters.find((u: any) => u.id === liveTarget.id);
                    if (updated) {
                        monX = Number(updated.x);
                        monY = Number(updated.y);
                    }
                } else if (m.type === 'field.monster.death' && m.monsterId === liveTarget.id) {
                    deathEvt = m;
                }
            };
            ws.on('message', onMsg);
            try {
                for (let swing = 0; swing < 8 && !deathEvt; swing++) {
                    ws.send(
                        JSON.stringify({
                            type: 'field.attack',
                            targetKind: 'monster',
                            targetId: liveTarget.id,
                            ability: 'cisha',
                            gongshaEnabled: true,
                            cishaEnabled: true,
                            origin: { x: curX, y: curY },
                            direction: { x: monX - curX, y: monY - curY },
                        })
                    );
                    await new Promise(r => setTimeout(r, normalAttackIntervalMs(1, 0) + 50));
                }
            } finally {
                ws.off('message', onMsg);
            }
            assert.ok(
                deathEvt,
                `Expected sheep death in ${mode} (cur=${curX.toFixed(2)},${curY.toFixed(2)} mon=${monX.toFixed(2)},${monY.toFixed(2)} dist=${Math.hypot(monX - curX, monY - curY).toFixed(2)} seen=${[...seenTypes].join(',')})`
            );
            const [afterRows]: any = await pool.query(
                `SELECT experience_milli FROM game_role WHERE user_id = ? LIMIT 1`,
                [loginData.user.userId]
            );
            const expAfterMilli = Number(afterRows[0]?.experience_milli) || 0;
            return {
                respawnRemainingMs: Number(deathEvt.respawnRemainingMs),
                rewardExperience: Number(deathEvt.reward?.experience || 0),
                dbExpDeltaMilli: expAfterMilli - expBeforeMilli,
            };
        };

        const soloDeath = await killSheepInMode('solo');
        const multiDeath = await killSheepInMode('multi');

        const expectedMultiRespawn = Math.round(sheepRule.respawn.delayMs / 2);
        assert.ok(
            soloDeath.respawnRemainingMs <= sheepRule.respawn.delayMs &&
                soloDeath.respawnRemainingMs >= sheepRule.respawn.delayMs - 500,
            `Unexpected solo respawnRemainingMs: ${soloDeath.respawnRemainingMs}`
        );
        assert.ok(
            multiDeath.respawnRemainingMs <= expectedMultiRespawn &&
                multiDeath.respawnRemainingMs >= expectedMultiRespawn - 500,
            `Unexpected multi respawnRemainingMs: ${multiDeath.respawnRemainingMs}`
        );
        assert.equal(soloDeath.rewardExperience, soloSheep.experience);
        assert.equal(multiDeath.rewardExperience, Math.floor(soloSheep.experience * 1.2));
        assert.equal(soloDeath.dbExpDeltaMilli, soloSheep.experience * 1000);
        assert.equal(multiDeath.dbExpDeltaMilli, soloSheep.experience * 1200);
        console.log(
            `PASS 3/3: Live WS field.monster.death verified (sheep solo=${soloDeath.respawnRemainingMs}ms/+${soloDeath.rewardExperience}exp, multi=${multiDeath.respawnRemainingMs}ms/+${multiDeath.rewardExperience}exp)`
        );

        ws.close();
    } finally {
        fieldPresence.clear();
        if (createdUserIds.length) {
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
    console.error(err);
    process.exit(1);
});
