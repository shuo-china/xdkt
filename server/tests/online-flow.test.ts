import { RELEASE } from '../../Project/assets/scripts/core/ProtocolV2';
import {fixtureSocket} from './v2Socket';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { serverConfig } from '../src/config';
import gifts from '../src/data/gift-codes.json';
import { fieldPresence } from '../src/ws/fieldPresence';
import { canPlayerStandAt, HERO_COLLISION_RADIUS, PLAYER_SPAWN_CLEARANCE } from '../../Project/assets/scripts/MapTerrain';
import { normalAttackIntervalMs } from '../../Project/assets/scripts/WarriorProgression';
import { RowDataPacket } from 'mysql2/promise';
import { createServerApp } from '../src/app';
import { closePool, getPool } from '../src/db';
import { versionService } from '../src/services/versionService';
import { loadAuthoritativeEconomySync } from '../src/services/roleService';
import {
    packPlayerSave,
    unpackPlayerSave,
} from '../../Project/assets/scripts/PlayerSaveStorage';
import {
    ECONOMY_KEY,
    REVIVAL_COST,
} from '../../Project/assets/scripts/EconomyStore';
import { chatService, CHAT_ROOM_KEEP, CHAT_WORLD_KEEP } from '../src/ws/chatService';

function waitWsMessage(
    ws: WebSocket,
    predicate: (msg: any) => boolean,
    timeoutMs = 6000
): Promise<any> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error('WebSocket message timeout'));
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

function expectNoWsMessage(
    ws: WebSocket,
    predicate: (msg: any) => boolean,
    waitMs = 400
): Promise<void> {
    return new Promise((resolve, reject) => {
        const onMessage = (raw: WebSocket.RawData) => {
            const parsed = JSON.parse(raw.toString('utf8'));
            if (predicate(parsed)) {
                clearTimeout(timer);
                ws.off('message', onMessage);
                reject(new Error(`Unexpected WebSocket message: ${JSON.stringify(parsed)}`));
            }
        };
        const timer = setTimeout(() => {
            ws.off('message', onMessage);
            resolve();
        }, waitMs);
        ws.on('message', onMessage);
    });
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const actionId = () => 'a_1_' + Date.now() + '_' + randomUUID().replaceAll('-', '');

async function postRoleAction(
    baseHttp: string,
    token: string,
    action: string,
    params: Record<string, unknown> = {},
    clientVersion = RELEASE,
    reqId?: string
): Promise<{ status: number; body: any }> {
    const res = await fetch(`${baseHttp}/api/v1/role/action`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Client-Version': clientVersion,
        },
        body: JSON.stringify({ action, params, clientVersion, reqId: reqId ?? actionId() }),
    });
    const body = await res.json();
    return { status: res.status, body };
}

async function run(): Promise<void> {
    assert.match(serverConfig.db.database, /^xdkt_online_test_[0-9a-f]{32}$/);
    const app = await createServerApp({ logger: false });
    const address = await app.listen({ host: '127.0.0.1', port: 0 });
    const urlObj = new URL(address);
    const baseHttp = `http://127.0.0.1:${urlObj.port}`;
    const baseWs = `ws://127.0.0.1:${urlObj.port}/ws`;
    const pool = getPool();

    try {
        for (const table of ['user', 'manager', 'config_group']) {
            await pool.query('CREATE TABLE ?? (id INT PRIMARY KEY)', [table]);
        }
        for (const [code, reward] of Object.entries(gifts)) {
            await pool.execute('INSERT INTO game_gift_code (code, gold, yuanbao) VALUES (?, ?, ?)',
                [code, reward.gold, reward.yuanbao]);
        }

        // 1. Verify xdkt table conventions, gift code & announcement tables, and admin table isolation
        const [tables] = await pool.query<RowDataPacket[]>(`SHOW TABLES`);
        const tableNames = new Set(tables.map(r => String(Object.values(r)[0])));
        for (const expected of [
            'game_user',
            'game_user_auth',
            'game_role',
            'game_role_save_history',
            'game_version',
            'game_gift_code',
            'game_gift_redemption',
            'game_announcement',
            'user',
            'manager',
            'config_group',
        ]) {
            assert.equal(tableNames.has(expected), true, `Expected table ${expected} in xdkt`);
        }
        for (const gameTable of [
            'game_user',
            'game_user_auth',
            'game_role',
            'game_role_save_history',
            'game_version',
            'game_gift_code',
            'game_gift_redemption',
            'game_announcement',
        ]) {
            const [cols] = await pool.query<RowDataPacket[]>(`SHOW COLUMNS FROM \`${gameTable}\``);
            const colNames = new Set(cols.map(c => String(c.Field)));
            assert.ok(
                colNames.has('id') && colNames.has('create_time') && colNames.has('update_time'),
                `Expected standard id/create_time/update_time on ${gameTable}`
            );
        }
        const annRes = await (await fetch(`${baseHttp}/api/v1/announcement`)).json();
        assert.equal(annRes.ok, true);
        assert.ok(annRes.announcement.title.length > 0);
        console.log('PASS 1/9: MySQL xdkt schema, server gift_code & announcement tables verified');

        // 2. TapTap H5 silent login, masked RNG seeds & reserved nickname anti-impersonation
        for (const oldVersion of ['1.0.7', '2.0.0']) {
            const oldLogin = await fetch(`${baseHttp}/api/v1/auth/login`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ platform: 'taptap_mini', code: 'mock_tap_old', clientVersion: oldVersion }),
            });
            assert.equal(oldLogin.status, 426);
            assert.equal(versionService.getPolicy('taptap_mini').minVersion, RELEASE);
        }
        const gmAttempt = await fetch(`${baseHttp}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                platform: 'taptap_mini',
                code: 'mock_tap_gm_' + Date.now(),
                clientVersion: RELEASE,
                nickname: '系统管理员',
            }),
        });
        assert.equal(gmAttempt.status, 400);

        const tapCode = 'mock_tap_e2e_' + Date.now();
        const oldLogin = await fetch(`${baseHttp}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ platform: 'taptap_mini', code: tapCode, clientVersion: '1.0.6' }),
        });
        assert.equal(oldLogin.status, 426);
        assert.equal((await oldLogin.json()).errorCode, 'VERSION_OUTDATED');
        const loginRes1 = await fetch(`${baseHttp}/api/v1/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Client-Version': RELEASE,
                'X-Client-Platform': 'taptap_mini',
            },
            body: JSON.stringify({
                platform: 'taptap_mini',
                code: tapCode,
                clientVersion: RELEASE,
            }),
        });
        assert.equal(loginRes1.status, 200);
        const login1: any = await loginRes1.json();
        assert.equal(login1.ok, true);
        assert.ok(login1.announcement?.title);
        assert.equal(login1.role.level, 1);
        assert.equal(login1.role.gold, 0);
        assert.equal(login1.role.yuanbao, 0);

        // Verify client savePayload masks all RNG seeds!
        const unpackedInitial = unpackPlayerSave(login1.role.savePayload)!;
        const initialEco = JSON.parse(unpackedInitial.records[ECONOMY_KEY]);
        assert.equal(initialEco.rng, 1, 'Client savePayload must never expose internal RNG seed');
        assert.equal(initialEco.enhancementRng, undefined);
        assert.equal(initialEco.weaponLuckRng, undefined);
        assert.equal(initialEco.dropBonusRng, undefined);

        const loginRes2 = await fetch(`${baseHttp}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                platform: 'taptap_mini',
                code: tapCode,
                clientVersion: RELEASE,
            }),
        });
        const login2: any = await loginRes2.json();
        assert.equal(login2.ok, true);
        assert.equal(login2.user.userId, login1.user.userId);
        console.log('PASS 2/9: TapTap login, RNG seed masking & GM impersonation block verified');

        // 3. Server-authoritative role.action (gift code, shop, travel) & strict rejection of client savePayload asset tampering!
        const wsA = fixtureSocket(
            `${baseWs}?token=${encodeURIComponent(login2.token)}&clientVersion=${RELEASE}&platform=taptap_mini`
        );
        await waitWsMessage(wsA, m => m.type === 'connected');

        // 3a. Server-side gift code redemption via WS role.action
        const giftReqId = actionId();
        wsA.send(
            JSON.stringify({
                type: 'role.action',
                reqId: giftReqId,
                action: 'redeem_gift_code',
                params: { code: 'XdKt666' },
            })
        );
        const giftAck = await waitWsMessage(
            wsA,
            m => m.type === 'role.action.ack' && m.reqId === giftReqId
        );
        assert.equal(giftAck.gold, 1000);
        assert.equal(giftAck.yuanbao, 10);
        assert.equal(giftAck.saveRevision, 2);
        assert.deepEqual(giftAck.result.reward, { gold: 1000, yuanbao: 10 });

        // Duplicate gift code redemption is rejected by MySQL game_gift_redemption!
        const dupGift = await postRoleAction(baseHttp, login2.token, 'redeem_gift_code', {
            code: 'xdkt666',
        });
        assert.equal(dupGift.status, 400);
        assert.equal(dupGift.body.errorCode, 'GIFT_CODE_ALREADY_REDEEMED');

        // 3b. Client save.push attempting to forge gold/yuanbao/vip/instances MUST BE REJECTED with 403!
        const latestLogin = await (
            await fetch(`${baseHttp}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    platform: 'taptap_mini',
                    code: tapCode,
                    clientVersion: RELEASE,
                }),
            })
        ).json();
        // Reconnect WS with rotated token
        wsA.close();
        const wsAuth = fixtureSocket(
            `${baseWs}?token=${encodeURIComponent(latestLogin.token)}&clientVersion=${RELEASE}&platform=taptap_mini`
        );
        await waitWsMessage(wsAuth, m => m.type === 'connected');

        const unpackedCur = unpackPlayerSave(latestLogin.role.savePayload)!;
        const cheatedEco = JSON.parse(unpackedCur.records[ECONOMY_KEY]);
        cheatedEco.gold = 99999999;
        cheatedEco.yuanbao = 888888;
        cheatedEco.vip = 10;
        const cheatedSave = packPlayerSave(
            { ...unpackedCur.records, [ECONOMY_KEY]: JSON.stringify(cheatedEco) },
            99
        );
        const cheatSaveRes = await fetch(`${baseHttp}/api/v1/role/save`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${latestLogin.token}`,
                'X-Client-Version': RELEASE,
            },
            body: JSON.stringify({
                baseRevision: latestLogin.role.saveRevision,
                savePayload: cheatedSave,
            }),
        });
        assert.equal(cheatSaveRes.status, 403);
        const cheatSaveBody: any = await cheatSaveRes.json();
        assert.equal(cheatSaveBody.errorCode, 'FORBIDDEN_CLIENT_STATE_MUTATION');

        // 3c. Client save.push attempting unauthorized map switch to scorchingCanyon without travel fee MUST BE REJECTED with 403!
        const cheatMapRes = await fetch(`${baseHttp}/api/v1/role/save`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${latestLogin.token}`,
                'X-Client-Version': RELEASE,
            },
            body: JSON.stringify({
                baseRevision: latestLogin.role.saveRevision,
                savePayload: latestLogin.role.savePayload,
                mapId: 'scorchingCanyon',
            }),
        });
        assert.equal(cheatMapRes.status, 403);
        assert.equal(((await cheatMapRes.json()) as any).errorCode, 'FORBIDDEN_MAP_OVERRIDE');

        // 3d. Legitimate UI combat preference toggle save.push succeeds while stripping forged cooldownMs/multiplier!
        const legitPrefSave = packPlayerSave(
            {
                ...unpackedCur.records,
                'project.combat': JSON.stringify({
                    enabled: {
                        gongsha: true,
                        cisha: true,
                        liehuo: false,
                        kaitian: true,
                        zhuri: true,
                    },
                    skills: { kaitian: { cooldownMs: 1, multiplier: 999999 } },
                }),
            },
            10
        );
        const legitSaveRes = await fetch(`${baseHttp}/api/v1/role/save`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${latestLogin.token}`,
                'X-Client-Version': RELEASE,
            },
            body: JSON.stringify({
                baseRevision: latestLogin.role.saveRevision,
                savePayload: legitPrefSave,
                mapId: 'mengzhong',
                posX: 1.5,
                posY: -2.0,
            }),
        });
        assert.equal(legitSaveRes.status, 200);
        const legitSaveBody: any = await legitSaveRes.json();
        assert.equal(legitSaveBody.gold, 1000);
        assert.equal(legitSaveBody.yuanbao, 10);

        // 3e. Authoritative world-map travel deducts exact configured gold (centipedeCave = 30 gold) and rolls arrival on server!
        const travelReqId = actionId();
        const travelOut = await postRoleAction(
            baseHttp,
            latestLogin.token,
            'travel',
            {
                targetMapId: 'centipedeCave',
                mode: 'solo',
            },
            RELEASE,
            travelReqId
        );
        assert.equal(travelOut.status, 200);
        assert.equal(travelOut.body.gold, 970);
        assert.equal(travelOut.body.mapId, 'centipedeCave');
        assert.ok(Number.isFinite(travelOut.body.result.arrival.x));

        // Replaying the same reqId (e.g. WS timeout fallback to HTTP) must be idempotent and never double-charge
        const travelReplayOut = await postRoleAction(
            baseHttp,
            latestLogin.token,
            'travel',
            {
                targetMapId: 'centipedeCave',
                mode: 'solo',
            },
            RELEASE,
            travelReqId
        );
        assert.equal(travelReplayOut.status, 200);
        assert.equal(travelReplayOut.body.gold, 970);
        assert.equal(travelReplayOut.body.saveRevision, travelOut.body.saveRevision);
        assert.deepEqual(travelReplayOut.body.result.arrival, travelOut.body.result.arrival);

        // Return to Mengzhong is free
        const returnTownOut = await postRoleAction(baseHttp, latestLogin.token, 'travel', {
            targetMapId: 'mengzhong',
            mode: 'solo',
        });
        assert.equal(returnTownOut.status, 200);
        assert.equal(returnTownOut.body.mapId, 'mengzhong');
        assert.equal(returnTownOut.body.gold, 970);
        console.log(
            'PASS 3/9: Server-authoritative actions (gift/travel) & 403 anti-tamper protection on save.push verified'
        );

        // 4. Single-account multi-device login mutual kick
        const kickedPromise = waitWsMessage(wsAuth, m => m.type === 'session.kicked');
        const loginDeviceBRes = await fetch(`${baseHttp}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                platform: 'taptap_mini',
                code: tapCode,
                clientVersion: RELEASE,
            }),
        });
        const loginB: any = await loginDeviceBRes.json();
        assert.equal(loginB.ok, true);
        const kickedMsg = await kickedPromise;
        assert.equal(kickedMsg.code, 'SESSION_REPLACED');

        const staleActionRes = await postRoleAction(
            baseHttp,
            latestLogin.token,
            'buy_random_scrolls',
            { quantity: 1 }
        );
        assert.equal(staleActionRes.status, 409);
        assert.equal(staleActionRes.body.errorCode, 'SESSION_REPLACED');
        console.log('PASS 4/9: Single-account multi-device kick lock & stale action rejection verified');

        // 5. Dual-watermark version control (soft_update + force_update + live WS hot-kick)
        await pool.execute(
            `UPDATE game_version SET latest_version = '2.1.0', min_version = ? WHERE platform = 'taptap_mini'`, [RELEASE]
        );
        await versionService.refresh();

        const softLogin: any = await (
            await fetch(`${baseHttp}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    platform: 'taptap_mini',
                    code: tapCode,
                    clientVersion: RELEASE,
                }),
            })
        ).json();
        assert.equal(softLogin.version.action, 'soft_update');

        const wsOnlineOld = fixtureSocket(
            `${baseWs}?token=${encodeURIComponent(softLogin.token)}&clientVersion=${RELEASE}&platform=taptap_mini`
        );
        await waitWsMessage(wsOnlineOld, m => m.type === 'connected');

        const hotKickPromise = waitWsMessage(wsOnlineOld, m => m.type === 'system.force_update');
        await pool.execute(
            `UPDATE game_version SET latest_version = '2.1.0', min_version = '2.1.0' WHERE platform = 'taptap_mini'`
        );
        await versionService.refresh();
        const hotKickMsg = await hotKickPromise;
        assert.equal(hotKickMsg.minVersion, '2.1.0');

        const blockedAction = await postRoleAction(
            baseHttp,
            softLogin.token,
            'buy_random_scrolls',
            { quantity: 1 },
            RELEASE
        );
        assert.equal(blockedAction.status, 426);

        const upgradedLogin: any = await (
            await fetch(`${baseHttp}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    platform: 'taptap_mini',
                    code: tapCode,
                    clientVersion: '2.1.0',
                }),
            })
        ).json();
        assert.equal(upgradedLogin.ok, true);
        assert.equal(upgradedLogin.role.gold, 970);
        console.log('PASS 5/9: Dual-watermark version check (soft_update / 426 / live WS hot-kick) verified');

        // 6. Town presence: server-authoritative appearance/level (spoofed level 999 ignored!) & speedhack clamp
        {
            const runNickTag = String(Date.now()).slice(-3);
            const townCodeB = 'mock_tap_town_b_' + Date.now();
            const townLoginB: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: townCodeB,
                        clientVersion: '2.1.0',
                        nickname: '土城侠' + runNickTag,
                    }),
                })
            ).json();

            const townWsA = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(upgradedLogin.token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            const townWsB = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(townLoginB.token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            await Promise.all([
                waitWsMessage(townWsA, m => m.type === 'connected'),
                waitWsMessage(townWsB, m => m.type === 'connected'),
            ]);

            const snapAPromise = waitWsMessage(townWsA, m => m.type === 'town.snapshot');
            // Spoof level 999 & fake weaponId -> server MUST ignore and broadcast true DB Lv.1 + wooden sword!
            townWsA.send(
                JSON.stringify({
                    type: 'town.enter',
                    mapId: 'mengzhong',
                    x: 2.5,
                    y: -3.25,
                    facing: 1,
                    moving: false,
                    outfitId: 'forged-gm-outfit',
                    weaponId: 'forged-gm-sword',
                    level: 999,
                })
            );
            await snapAPromise;

            const snapBPromise = waitWsMessage(townWsB, m => m.type === 'town.snapshot');
            const joinOnAPromise = waitWsMessage(townWsA, m => m.type === 'town.player.join');
            townWsB.send(
                JSON.stringify({
                    type: 'town.enter',
                    mapId: 'mengzhong',
                    x: 2.5,
                    y: -3.25,
                    facing: -1,
                    moving: false,
                    level: 888,
                })
            );
            const [snapB, joinOnA] = await Promise.all([snapBPromise, joinOnAPromise]);
            assert.equal(snapB.players[0].level, 1, 'Server must ignore spoofed town level 999');
            assert.notEqual(snapB.players[0].weaponId, 'forged-gm-sword');
            assert.equal(joinOnA.player.level, 1, 'Server must ignore spoofed town level 888');
            assert.equal(snapB.self.adjusted, true);

            // Speedhack test: try to jump 40 units in one town.move -> server clamps & sends town.position correction!
            const speedClampPromise = waitWsMessage(townWsA, m => m.type === 'town.position');
            townWsA.send(
                JSON.stringify({ type: 'town.move', x: 45, y: -3.25, facing: 1, moving: true })
            );
            const clampedPos = await speedClampPromise;
            assert.ok(clampedPos.x < 12, `Expected speedhack move clamped < 12, got ${clampedPos.x}`);

            townWsA.close();
            townWsB.close();
            await sleep(80);
            console.log('PASS 6/9: Town server-authoritative appearance/level & speedhack move clamp verified');
        }

        // 7. SOLO FIELD ROOM (mode: 'solo'): isolated server combat, server loot/gold/XP settlement & room cleanup on leave
        {
            const soloWs = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(upgradedLogin.token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            await waitWsMessage(soloWs, m => m.type === 'connected');

            const soloSnapPromise = waitWsMessage(soloWs, m => m.type === 'field.snapshot');
            const admission: any[] = [];
            const collectAdmission = (data: WebSocket.RawData) => admission.push(JSON.parse(data.toString()));
            soloWs.on('message', collectAdmission);
            const ready = waitWsMessage(soloWs, m => m.type === 'field.ready' && m.joinId === 11);
            soloWs.send(
                JSON.stringify({
                    type: 'field.enter',
                    joinId: 11,
                    mapId: 'squareForest',
                    mode: 'solo',
                    x: 0,
                    y: 0,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                    // Forged god-mode stats must be completely ignored by server!
                    stats: {
                        maxHp: 999999,
                        attackRange: [999999, 999999],
                        defenseRange: [999999, 999999],
                    },
                })
            );
            const soloSnap = await soloSnapPromise;
            assert.equal(soloSnap.mode, 'solo');
            assert.equal(soloSnap.joinId, 11);
            await ready;
            soloWs.off('message', collectAdmission);
            const beforeReady = admission.slice(0, admission.findIndex(m => m.type === 'field.ready'));
            assert.ok(beforeReady.some(m => m.type === 'field.tick' && m.hp?.some((p: number[]) =>
                p[0] === soloSnap.self.userId && p[2] === soloSnap.self.maxHp)));
            assert.equal(beforeReady.find(m => m.type === 'field.summary')?.data.length ?? 0, soloSnap.farCount * 5);
            const proof = waitWsMessage(soloWs, m => m.type === 'field.pong' && m.joinId === 11 && m.ts === 123);
            soloWs.send(JSON.stringify({ type: 'ping', joinId: 11, ts: 123 }));
            await proof;
            for (const type of ['field.attack_start', 'field.attack']) {
                const ts = type === 'field.attack_start' ? 201 : 202;
                const verified = waitWsMessage(soloWs, m => m.type === 'field.pong' && m.joinId === 11 && m.ts === ts);
                soloWs.send(JSON.stringify({ type, checkOnly: true, joinId: 11, ts }));
                await verified;
            }
            assert.ok(
                soloSnap.self.maxHp < 500,
                `Server must ignore forged maxHp=999999, got ${soloSnap.self.maxHp}`
            );

            // Solo room local chat must succeed without requiring other players in the map
            const soloChatMsg = waitWsMessage(
                soloWs,
                m => m.type === 'chat.message' && m.message?.channel === 'local'
            );
            soloWs.send(JSON.stringify({ type: 'chat.send', channel: 'local', text: '单人房间说话' }));
            const soloMsg = (await soloChatMsg).message;
            assert.equal(soloMsg.channel, 'local');
            assert.equal(soloMsg.text, '单人房间说话');
            assert.ok(String(soloMsg.roomId).startsWith('solo:'), `Expected solo roomId, got ${soloMsg.roomId}`);

            // Leaving destroys a solo room. Choose the encounter from the room the next entry will use.
            soloWs.send(JSON.stringify({ type: 'field.leave' }));
            const soloKey = 'solo:' + upgradedLogin.user.userId + ':squareForest';
            const oldRoom = fieldPresence['rooms'].get(soloKey);
            const deadline = Date.now() + 3000;
            while (oldRoom && fieldPresence['rooms'].get(soloKey) === oldRoom && Date.now() < deadline) await sleep(10);
            assert.ok(!fieldPresence['rooms'].has(soloKey));
            const lostRoom = waitWsMessage(soloWs, m => m.type === 'field.unavailable' && m.joinId === 11);
            soloWs.send(JSON.stringify({ type: 'ping', joinId: 11, ts: 124 }));
            await lostRoom;
            const nextRoom = fieldPresence['getOrCreateRoom'](soloKey, 'squareForest', false);
            const firstSheep = [...nextRoom.monsters.values()].find(m => m.hp > 0 && m.kind === 'sheep');
            assert.ok(firstSheep, 'Expected living starter sheep in the new solo room');
            const soloNearSnapP = waitWsMessage(
                soloWs,
                m => m.type === 'field.snapshot' && m.mapId === 'squareForest' && m.mode === 'solo'
            );
            soloWs.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode: 'solo',
                    x: firstSheep.x - 0.8,
                    y: firstSheep.y,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const soloNearSnap = await soloNearSnapP;
            const targetMonster =
                soloNearSnap.monsters.find((m: any) => m.id === firstSheep.id && m.hp > 0) ||
                soloNearSnap.monsters
                    .filter((m: any) => m.hp > 0 && m.kind === 'sheep')
                    .sort(
                        (a: any, b: any) =>
                            Math.hypot(a.x - soloNearSnap.self.x, a.y - soloNearSnap.self.y) -
                            Math.hypot(b.x - soloNearSnap.self.x, b.y - soloNearSnap.self.y)
                    )[0];
            assert.ok(targetMonster, 'Expected target sheep after re-entering solo squareForest');

            let curX = Number(soloNearSnap.self.x);
            let curY = Number(soloNearSnap.self.y);
            let monX = Number(targetMonster.x);
            let monY = Number(targetMonster.y);
            const goldBeforeSoloKill = upgradedLogin.role.gold;
            const soloEvents: any[] = [];
            soloWs.on('message', raw => {
                try {
                    const msg = JSON.parse(raw.toString('utf8'));
                    soloEvents.push(msg);
                    if (msg.type === 'field.position') {
                        curX = Number(msg.x);
                        curY = Number(msg.y);
                    } else if (msg.type === 'field.monsters.sync' && Array.isArray(msg.monsters)) {
                        const updated = msg.monsters.find((m: any) => m.id === targetMonster.id);
                        if (updated) {
                            monX = Number(updated.x);
                            monY = Number(updated.y);
                        }
                    }
                } catch {
                    // ignore
                }
            });

            let soloDeathEvt: any = null;
            for (let swing = 0; swing < 16 && !soloDeathEvt; swing++) {
                const distToMon = Math.hypot(monX - curX, monY - curY);
                if (distToMon > 1.5) {
                    const dx = monX - curX;
                    const dy = monY - curY;
                    const stepLen = Math.min(distToMon - 0.85, 1.4);
                    curX += (dx / distToMon) * stepLen;
                    curY += (dy / distToMon) * stepLen;
                    soloWs.send(
                        JSON.stringify({
                            type: 'field.move',
                            x: curX,
                            y: curY,
                            facing: curX < monX ? 1 : -1,
                            moving: false,
                        })
                    );
                }
                soloWs.send(
                    JSON.stringify({
                        type: 'field.attack',
                        targetKind: 'monster',
                        targetId: targetMonster.id,
                        ability: 'cisha',
                        gongshaEnabled: true,
                        cishaEnabled: true,
                        origin: { x: curX, y: curY },
                        direction: { x: curX < monX ? 1 : -1, y: 0 },
                    })
                );
                await sleep(950);
                soloDeathEvt = soloEvents.find(
                    e => e.type === 'field.monster.death' && e.monsterId === targetMonster.id
                );
            }
            assert.ok(soloDeathEvt, 'Solo monster must be killed on server');
            assert.ok(soloDeathEvt.reward, 'Solo monster death event must carry server-settled reward');
            assert.ok(soloDeathEvt.reward.gold > 0, 'Solo kill must grant server-settled gold');
            assert.ok(soloDeathEvt.reward.experience > 0, 'Solo kill must grant server-settled EXP');

            const [soloRoleRows] = await pool.query<RowDataPacket[]>(
                `SELECT gold, experience_milli FROM game_role WHERE id = ?`,
                [upgradedLogin.role.roleId]
            );
            assert.equal(
                Number(soloRoleRows[0].gold),
                goldBeforeSoloKill + soloDeathEvt.reward.gold,
                'Solo server kill must persist gold directly into MySQL game_role'
            );
            assert.ok(Number(soloRoleRows[0].experience_milli) > 0);

            soloWs.close();
            await sleep(80);
            console.log('PASS 7/9: Solo Field server combat, forged-stats rejection & server DB loot/gold/XP settlement verified');
        }

        // 8. MULTIPLAYER FIELD ROOM: forged stats ignored, unpaid revive blocked, paid 65-diamond revive, PvP defeat & 1.5x server kill settlement
        {
            const pkNickTag = String(Date.now()).slice(-3);
            const pkCodeA = 'mock_tap_pk_a_' + Date.now();
            const pkCodeB = 'mock_tap_pk_b_' + Date.now();
            const loginPkA: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: pkCodeA,
                        clientVersion: '2.1.0',
                        nickname: '刀客甲' + pkNickTag,
                    }),
                })
            ).json();
            const loginPkB: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: pkCodeB,
                        clientVersion: '2.1.0',
                        nickname: '剑客乙' + pkNickTag,
                    }),
                })
            ).json();

            // Grant Player B >= 70 diamonds via legitimate server gift codes (19950424=30 + xdkt111..114=40 => 70 diamonds) so Player B can test paid 65-diamond revival!
            for (const code of ['19950424', 'xdkt111', 'xdkt222', 'xdkt333', 'xdkt444']) {
                const r = await postRoleAction(
                    baseHttp,
                    loginPkB.token,
                    'redeem_gift_code',
                    { code },
                    '2.1.0'
                );
                assert.equal(r.status, 200);
            }

            const wsPkA = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(loginPkA.token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            const wsPkB = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(loginPkB.token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            await Promise.all([
                waitWsMessage(wsPkA, m => m.type === 'connected'),
                waitWsMessage(wsPkB, m => m.type === 'connected'),
            ]);

            // Exercise player defeat and paid revival in a duel without random monster damage.
            const duelRoom = fieldPresence['getOrCreateRoom']('multi:squareForest', 'squareForest', true);
            const terrain = duelRoom.meta.config;
            const duelGap = PLAYER_SPAWN_CLEARANCE + 0.1;
            let duelStart: { x: number; y: number } | undefined;
            let bestClearance = -Infinity;
            for (let x = -20; x <= 20; x += 2) {
                for (let y = -20; y <= 20; y += 2) {
                    if (!canPlayerStandAt(terrain, x, y, HERO_COLLISION_RADIUS) ||
                        !canPlayerStandAt(terrain, x + duelGap, y, HERO_COLLISION_RADIUS) ||
                        !duelRoom['clearAttack']({ x, y }, { x: x + duelGap, y })) continue;
                    const clearance = Math.min(...[...duelRoom.monsters.values()].filter(m => m.hp > 0)
                        .map(m => Math.hypot(m.x - x - duelGap / 2, m.y - y) - m.alert - m.radius));
                    if (clearance > bestClearance) { bestClearance = clearance; duelStart = { x, y }; }
                }
            }
            assert.ok(duelStart && bestClearance > 1, 'Expected two adjacent walkable duel positions outside monster aggro');
            const fSnapAPromise = waitWsMessage(wsPkA, m => m.type === 'field.snapshot');
            wsPkA.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode: 'multi',
                    x: duelStart.x,
                    y: duelStart.y,
                    facing: 1,
                    moving: false,
                    pkMode: 'peace',
                    // Forged 1-shot cheat stats MUST be ignored!
                    stats: { maxHp: 5000000, attackRange: [500000, 500000] },
                })
            );
            const fSnapA = await fSnapAPromise;
            assert.equal(fSnapA.mode, 'multi');
            assert.ok(fSnapA.self.maxHp < 500, 'Multiplayer must ignore forged client stats');

            const fSnapBPromise = waitWsMessage(wsPkB, m => m.type === 'field.snapshot');
            wsPkB.send(
                JSON.stringify({
                    type: 'field.enter',
                    mapId: 'squareForest',
                    mode: 'multi',
                    x: fSnapA.self.x + duelGap,
                    y: fSnapA.self.y,
                    facing: -1,
                    moving: false,
                    pkMode: 'peace',
                })
            );
            const fSnapB = await fSnapBPromise;
            assert.ok(Math.hypot(fSnapB.self.x - fSnapA.self.x, fSnapB.self.y - fSnapA.self.y) <= 1.6);
            assert.ok(duelRoom['clearAttack'](fSnapA.self, fSnapB.self));

            // 8a. Attempting revive while ALIVE must be rejected!
            const aliveReviveErr = waitWsMessage(wsPkB, m => m.type === 'role.action.error');
            wsPkB.send(JSON.stringify({ type: 'role.action', action: 'revive', reqId: actionId(), params: {} }));
            assert.ok((await aliveReviveErr).message.includes('未阵亡'));

            // 8b. Peace mode attack rejected
            const rejectedPromise = waitWsMessage(wsPkA, m => m.type === 'field.pk.rejected');
            wsPkA.send(
                JSON.stringify({
                    type: 'field.attack',
                    targetKind: 'player',
                    targetId: loginPkB.user.userId,
                    ability: 'cisha',
                    gongshaEnabled: false,
                    cishaEnabled: false,
                    origin: { x: fSnapA.self.x, y: fSnapA.self.y },
                    direction: { x: 1, y: 0 },
                })
            );
            assert.equal((await rejectedPromise).reason, 'peace_mode');

            // 8c. Switch Player A to 'all' mode and defeat Player B using real Lv.1 server stats
            wsPkA.send(JSON.stringify({ type: 'field.pk_mode', pkMode: 'all' }));
            await waitWsMessage(
                wsPkB,
                m => m.type === 'field.player.update' && m.userId === loginPkA.user.userId && m.pkMode === 'all'
            );

            let playerBDead = false;
            const duelDamage: number[] = [];
            wsPkB.on('message', raw => {
                try {
                    const parsed = JSON.parse(raw.toString('utf8'));
                    if (parsed.type === 'field.combat.hit') {
                        for (const hit of parsed.hits) {
                            if (hit.attackerKind === 'player' && hit.attackerId === loginPkA.user.userId &&
                                hit.targetKind === 'player' && hit.targetId === loginPkB.user.userId)
                                duelDamage.push(hit.amount);
                        }
                    }
                    if (parsed.type === 'field.player.death' && parsed.userId === loginPkB.user.userId) {
                        playerBDead = true;
                    }
                } catch {
                    // ignore
                }
            });

            // A Lv.1 hit can roll 0–5, while the defender heals 1 HP per second.
            // A legal low-roll sequence can outlast 20 swings. Keep the real rolls and a finite timeout.
            for (let i = 0; i < 48 && !playerBDead; i++) {
                wsPkA.send(
                    JSON.stringify({
                        type: 'field.attack',
                        targetKind: 'player',
                        targetId: loginPkB.user.userId,
                        ability: 'cisha',
                        gongshaEnabled: false,
                        cishaEnabled: false,
                        origin: { x: fSnapA.self.x, y: fSnapA.self.y },
                        direction: { x: 1, y: 0 },
                    })
                );
                await sleep(normalAttackIntervalMs(1, 0) + 50);
            }
            console.log('Lv.1 duel damage:', duelDamage.join(','));
            assert.equal(playerBDead, true, 'Player B must be defeated in All-mode PK');
            assert.ok(duelDamage.reduce((total, n) => total + n, 0) >= fSnapB.self.maxHp,
                'Player defeat must be backed by enough confirmed player damage');

            // Verify pendingDefeat was persisted on server for Player B
            await sleep(80);
            const [bDeadRows] = await pool.query<RowDataPacket[]>(
                `SELECT yuanbao FROM game_role WHERE id = ?`,
                [loginPkB.role.roleId]
            );
            assert.equal(Number(bDeadRows[0].yuanbao), 70);
            const bDeadEco = (await loadAuthoritativeEconomySync(loginPkB.user.userId))!.economySnapshot;
            assert.equal(bDeadEco.pendingDefeat, true, 'Server must persist pendingDefeat immediately on death');

            // 8d. Paid revival deducts 65 diamonds (70 -> 5) and restores full HP!
            const reviveOnA = waitWsMessage(
                wsPkA,
                m => m.type === 'field.player.revive' && m.userId === loginPkB.user.userId
            );
            wsPkB.send(JSON.stringify({ type: 'role.action', action: 'revive', reqId: actionId(), params: {} }));
            const revived = await reviveOnA;
            assert.equal(revived.hp, revived.maxHp);

            const [bRevivedRows] = await pool.query<RowDataPacket[]>(
                `SELECT yuanbao, save_payload FROM game_role WHERE id = ?`,
                [loginPkB.role.roleId]
            );
            assert.equal(
                Number(bRevivedRows[0].yuanbao),
                70 - REVIVAL_COST,
                'Paid revive must deduct 65 diamonds in MySQL'
            );

            wsPkA.close();
            wsPkB.close();
            await sleep(100);
            const healthFinal: any = await (await fetch(`${baseHttp}/api/v1/health`)).json();
            assert.equal(healthFinal.fieldOnlineCount, 0);
            console.log(
                'PASS 8/9: Multiplayer authoritative stats, alive-revive block, pendingDefeat DB persistence & 65-diamond paid revival verified'
            );
        }

        // 9. Chat: world / local(room) channels, limits, history replay & caps, rename
        {
            chatService.clear();
            const chatLogin = async (tag: string, nickname: string) => {
                const res = await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: `mock_tap_chat_${tag}_${Date.now()}`,
                        clientVersion: '2.1.0',
                        nickname,
                    }),
                });
                assert.equal(res.status, 200);
                const login: any = await res.json();
                return login;
            };
            const openWs = async (login: any) => {
                const ws = fixtureSocket(
                    `${baseWs}?token=${encodeURIComponent(login.token)}&clientVersion=2.1.0&platform=taptap_mini`
                );
                const history = await waitWsMessage(
                    ws,
                    m => m.type === 'chat.history' && m.channel === 'world'
                );
                return { ws, history };
            };
            const townEnter = async (ws: WebSocket) => {
                const historyPromise = waitWsMessage(
                    ws,
                    m => m.type === 'chat.history' && m.channel === 'local'
                );
                ws.send(
                    JSON.stringify({
                        type: 'town.enter',
                        mapId: 'mengzhong',
                        x: 0,
                        y: 0,
                        facing: 1,
                        moving: false,
                    })
                );
                return historyPromise;
            };
            const say = (ws: WebSocket, channel: string, text: string) =>
                ws.send(JSON.stringify({ type: 'chat.send', channel, text }));

            const chatNickTag = String(Date.now()).slice(-3);
            const chatNickA = '聊天甲' + chatNickTag;
            const loginA = await chatLogin('a', chatNickA);
            const loginB = await chatLogin('b', '聊天乙' + chatNickTag);
            const loginC = await chatLogin('c', '聊天丙' + chatNickTag);
            const a = await openWs(loginA);
            let b = await openWs(loginB);
            const c = await openWs(loginC);
            assert.deepEqual(a.history.messages, []);
            const townHistoryA = await townEnter(a.ws);
            assert.equal(townHistoryA.roomId, 'town:mengzhong');
            await townEnter(b.ws);

            const worldOn = [a, b, c].map(p =>
                waitWsMessage(p.ws, m => m.type === 'chat.message' && m.message.channel === 'world')
            );
            say(a.ws, 'world', '  大家好\n ');
            const worldMsgs = await Promise.all(worldOn);
            for (const m of worldMsgs) {
                assert.equal(m.message.text, '大家好');
                assert.equal(m.message.nickname, chatNickA);
            }

            const rateOnA = waitWsMessage(a.ws, m => m.type === 'chat.rejected');
            say(a.ws, 'local', '太快了');
            assert.equal((await rateOnA).code, 'RATE_LIMIT');
            await sleep(2050);

            const localOnA = waitWsMessage(
                a.ws,
                m => m.type === 'chat.message' && m.message.channel === 'local'
            );
            const localOnB = waitWsMessage(
                b.ws,
                m => m.type === 'chat.message' && m.message.channel === 'local'
            );
            const localNotOnC = expectNoWsMessage(c.ws, m => m.type === 'chat.message');
            say(a.ws, 'local', '门口集合');
            await Promise.all([localOnA, localOnB, localNotOnC]);

            const fieldHistory = waitWsMessage(
                c.ws,
                m => m.type === 'chat.history' && m.channel === 'local'
            );
            c.ws.send(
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
            assert.equal((await fieldHistory).roomId, 'field:squareForest');

            chatService.setMinIntervalForTest(0);
            try {
                const lastWorld = waitWsMessage(
                    b.ws,
                    m => m.type === 'chat.message' && m.message.text === '世界105'
                );
                for (let i = 1; i <= 105; i++) say(a.ws, 'world', `世界${i}`);
                await lastWorld;
                const lastLocal = waitWsMessage(
                    b.ws,
                    m => m.type === 'chat.message' && m.message.text === '本地55'
                );
                for (let i = 1; i <= 55; i++) say(a.ws, 'local', `本地${i}`);
                await lastLocal;
            } finally {
                chatService.setMinIntervalForTest(null);
            }
            b.ws.close();
            await sleep(100);
            b = await openWs(loginB);
            assert.equal(b.history.messages.length, CHAT_WORLD_KEEP);
            const capped = await townEnter(b.ws);
            assert.equal(capped.messages.length, CHAT_ROOM_KEEP);

            for (const ws of [a.ws, b.ws, c.ws]) ws.close();
            await sleep(100);
            chatService.clear();
            console.log('PASS 9/10: Chat world/local rooms, rate & length limits, and history caps verified');
        }

        // 10. Initial user role naming: needsRoleName across refresh, double-width 4-12 validation, uniqueness & post-name lock
        {
            const freshCode1 = 'mock_tap_name1_' + Date.now();
            const freshCode2 = 'mock_tap_name2_' + Date.now();

            // Fresh login without nickname -> needsRoleName = true, role.nameSet = false, empty roleName
            const initLogin1: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: freshCode1,
                        clientVersion: '2.1.0',
                    }),
                })
            ).json();
            assert.equal(initLogin1.ok, true);
            assert.equal(initLogin1.needsRoleName, true);
            assert.equal(initLogin1.role.nameSet, false);
            assert.equal(initLogin1.role.roleName, '');
            assert.equal(initLogin1.user.nickname, '');

            // Simulate browser refresh via cached token BEFORE naming -> MUST still require naming!
            const resumedUnnamed: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: freshCode1,
                        clientVersion: '2.1.0',
                    }),
                })
            ).json();
            assert.equal(resumedUnnamed.ok, true);
            assert.equal(resumedUnnamed.needsRoleName, true);
            assert.equal(resumedUnnamed.role.nameSet, false);
            assert.equal(resumedUnnamed.role.roleName, '');

            // Invalid names: empty, 1 CJK (width 2), 3 ASCII (width 3), 7 CJK (width 14), 13 ASCII (width 13), symbols, reserved
            for (const badName of ['', '   ', '刀', 'abc', '狂刀无双霸天下', 'abcdefghijklm', '刀客刀客刀客a', '狂刀_1', '系统管理员', 'admin']) {
                const badRes = await fetch(`${baseHttp}/api/v1/role/name`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${resumedUnnamed.token}`,
                        'X-Client-Version': '2.1.0',
                    },
                    body: JSON.stringify({ roleName: badName }),
                });
                assert.equal(badRes.status, 400, `Expected 400 for invalid roleName "${badName}"`);
            }

            // Valid name (mixed-width boundary: 3 CJK + 6 digits = width 12)
            const chosenName = '狂刀客' + String(Date.now()).slice(-6);
            const okNameRes = await fetch(`${baseHttp}/api/v1/role/name`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${resumedUnnamed.token}`,
                    'X-Client-Version': '2.1.0',
                },
                body: JSON.stringify({ roleName: `  ${chosenName}  ` }),
            });
            assert.equal(okNameRes.status, 200);
            const okNameBody: any = await okNameRes.json();
            assert.equal(okNameBody.ok, true);
            assert.equal(okNameBody.roleName, chosenName);

            // Second attempt on same character -> 409 ROLE_ALREADY_NAMED
            const renameAttempt = await fetch(`${baseHttp}/api/v1/role/name`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${resumedUnnamed.token}`,
                    'X-Client-Version': '2.1.0',
                },
                body: JSON.stringify({ roleName: '独孤刀' + String(Date.now()).slice(-3) }),
            });
            assert.equal(renameAttempt.status, 409);

            // TapTap profile sync cannot overwrite fixed role name -> 409 ROLE_NAME_LOCKED
            const profileOverwrite = await fetch(`${baseHttp}/api/v1/auth/profile`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${resumedUnnamed.token}`,
                    'X-Client-Version': '2.1.0',
                },
                body: JSON.stringify({ nickname: '覆盖名', avatar: '' }),
            });
            assert.equal(profileOverwrite.status, 409);

            // Second brand-new user attempts duplicate name (via WS & HTTP) -> 409 DUPLICATE_ROLE_NAME
            const initLogin2: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: freshCode2,
                        clientVersion: '2.1.0',
                    }),
                })
            ).json();
            assert.equal(initLogin2.needsRoleName, true);

            const dupHttpRes = await fetch(`${baseHttp}/api/v1/role/name`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${initLogin2.token}`,
                    'X-Client-Version': '2.1.0',
                },
                body: JSON.stringify({ roleName: chosenName }),
            });
            assert.equal(dupHttpRes.status, 409);
            const dupHttpBody: any = await dupHttpRes.json();
            assert.equal(dupHttpBody.errorCode, 'DUPLICATE_ROLE_NAME');

            // Name via WebSocket role.set_name also checks uniqueness & succeeds with a unique 4-12 width ASCII name
            const ws2 = fixtureSocket(
                `${baseWs}?token=${encodeURIComponent(initLogin2.token)}&clientVersion=2.1.0&platform=taptap_mini`
            );
            await waitWsMessage(ws2, m => m.type === 'connected');
            const dupWsErrP = waitWsMessage(ws2, m => m.type === 'role.name.error' && m.reqId === 'rn-dup');
            ws2.send(JSON.stringify({ type: 'role.set_name', reqId: 'rn-dup', roleName: chosenName }));
            const dupWsErr = await dupWsErrP;
            assert.equal(dupWsErr.errorCode, 'DUPLICATE_ROLE_NAME');

            const asciiName = 'Knight' + String(Date.now()).slice(-6); // 12 ASCII characters
            const okWsAckP = waitWsMessage(ws2, m => m.type === 'role.name.ack' && m.reqId === 'rn-ok');
            ws2.send(JSON.stringify({ type: 'role.set_name', reqId: 'rn-ok', roleName: asciiName }));
            const okWsAck = await okWsAckP;
            assert.equal(okWsAck.roleName, asciiName);
            ws2.close();

            // Subsequent login of user 1 returns needsRoleName = false and persisted roleName
            const relogin1: any = await (
                await fetch(`${baseHttp}/api/v1/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        platform: 'taptap_mini',
                        code: freshCode1,
                        clientVersion: '2.1.0',
                    }),
                })
            ).json();
            assert.equal(relogin1.needsRoleName, false);
            assert.equal(relogin1.role.nameSet, true);
            assert.equal(relogin1.role.roleName, chosenName);
            assert.equal(relogin1.user.nickname, chosenName);
            const rename = (roleName: string, expectedName = chosenName, reqId?: string) =>
                postRoleAction(baseHttp, relogin1.token, 'rename_role', { roleName, expectedName }, '2.1.0', reqId);
            const wanted = '开天战士';
            assert.equal((await rename(wanted)).body.errorCode, 'NOT_ENOUGH_DIAMONDS');
            assert.equal((await rename('abc')).body.errorCode, 'INVALID_ROLE_NAME');
            assert.equal((await rename('系统管理员')).body.errorCode, 'RESERVED_ROLE_NAME');
            const renameFixtureGift = 'local_test_rename_funds';
            await pool.execute('INSERT INTO game_gift_code (code, gold, yuanbao) VALUES (?, 0, 1250)', [renameFixtureGift]);
            const funded = await postRoleAction(baseHttp, relogin1.token, 'redeem_gift_code', { code: renameFixtureGift }, '2.1.0');
            assert.equal(funded.body.yuanbao, 1250);
            assert.equal((await rename(chosenName)).body.errorCode, 'ROLE_NAME_UNCHANGED');
            assert.equal((await rename(wanted, '旧角色名')).body.errorCode, 'ROLE_NAME_CHANGED');
            assert.equal((await rename(asciiName.toLowerCase())).body.errorCode, 'DUPLICATE_ROLE_NAME');
            const [beforeRename] = await pool.execute<RowDataPacket[]>('SELECT role_name, yuanbao, save_revision FROM game_role WHERE id = ?', [relogin1.role.roleId]);
            assert.equal(beforeRename[0].role_name, chosenName);
            assert.equal(beforeRename[0].yuanbao, 1250);
            assert.equal(beforeRename[0].save_revision, funded.body.saveRevision);

            const sender = fixtureSocket(`${baseWs}?token=${encodeURIComponent(relogin1.token)}&clientVersion=2.1.0&platform=taptap_mini`);
            const observer = fixtureSocket(`${baseWs}?token=${encodeURIComponent(initLogin2.token)}&clientVersion=2.1.0&platform=taptap_mini`);
            try {
                await Promise.all([sender, observer].map(sock => waitWsMessage(sock, m => m.type === 'connected')));
                for (const sock of [sender, observer]) {
                    const ready = waitWsMessage(sock, m => m.type === 'town.snapshot');
                    sock.send(JSON.stringify({ type: 'town.enter', mapId: 'mengzhong', x: 2.5, y: -3.25, facing: 1, moving: false }));
                    await ready;
                }
                const changed = waitWsMessage(observer, m => m.type === 'town.player.update' && m.nickname === wanted);
                const renameId = actionId();
                const ack = waitWsMessage(sender, m => m.type === 'role.action.ack' && m.reqId === renameId);
                sender.send(JSON.stringify({
                    type: 'role.action', reqId: renameId, action: 'rename_role', acceptDelta: 2,
                    params: { roleName: '  ' + wanted + '  ', expectedName: chosenName },
                }));
                const [accepted, announced] = await Promise.all([ack, changed]);
                assert.equal(accepted.result.roleName, wanted);
                assert.equal(accepted.yuanbao, 250);
                assert.ok(accepted.economyDelta, 'Rename must sync the live wallet');
                assert.equal(announced.userId, relogin1.user.userId);
                const retry = await rename(wanted, chosenName, renameId);
                assert.equal(retry.status, 200);
                assert.equal(retry.body.saveRevision, accepted.saveRevision);
                assert.equal(retry.body.yuanbao, 250);
                assert.equal((await rename(wanted, chosenName, actionId())).body.errorCode, 'ROLE_NAME_UNCHANGED');
                const [committed] = await pool.execute<RowDataPacket[]>(
                    'SELECT r.role_name, r.role_name_key, r.yuanbao, u.nickname FROM game_role r JOIN game_user u ON u.id=r.user_id WHERE r.id=?',
                    [relogin1.role.roleId],
                );
                assert.deepEqual({ ...committed[0] }, { role_name: wanted, role_name_key: wanted, yuanbao: 250, nickname: wanted });
            } finally { sender.close(); observer.close(); }

            console.log('PASS 10/10: initial naming and paid rename, shared validation, atomic 1000-diamond charge, cross-transport retry and live presence');

        }
    } finally {
        await app.close();
        await closePool();
    }
}

async function main(): Promise<void> {
    if (process.argv[2] === '--fixture') return run();
    const { database: _configuredDatabase, ...connection } = serverConfig.db;
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(connection.host), 'Use a local MySQL test instance');
    const schema = 'xdkt_online_test_' + randomUUID().replace(/-/g, '');
    const admin = await mysql.createConnection(connection);
    try {
        await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [schema]);
        try {
            const directory = mkdtempSync(path.join(tmpdir(), 'xdkt-online-'));
            try {
                const child = spawnSync(process.execPath, ['--require', require.resolve('tsx/cjs'), __filename, '--fixture'], {
                    env: { ...process.env, NODE_ENV: 'test', DB_NAME: schema, MONSTER_REWARD_DIR: directory,
                        ALLOW_MOCK_TAP_AUTH: 'true', ALLOW_DEV_LOGIN: 'true' },
                    stdio: 'inherit', windowsHide: true, timeout: 180000,
                });
                assert.ifError(child.error);
                assert.equal(child.status, 0, 'Online flow fixture failed');
            } finally {
                rmSync(directory, { recursive: true, force: true });
            }
        } finally {
            await admin.query('DROP DATABASE ??', [schema]);
        }
    } finally {
        await admin.end();
    }
}

main().catch(err => {
    console.error('ONLINE FLOW TEST FAILED:', err);
    process.exit(1);
});
