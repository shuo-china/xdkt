import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mock } from 'node:test';
import { performance } from 'node:perf_hooks';
import { setImmediate as yieldIO } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import { serverConfig } from '../src/config';
import { closePool, getPool, withTransaction } from '../src/db';
import { runMigrations } from '../src/migrate';
import { createServerApp } from '../src/app';
import { commitRoleSave, getOrCreateRoleInTx, loadAuthoritativeEconomySync, loadAuthoritativeRoleProfile } from '../src/services/roleService';
import { computeAuthoritativeCombatProfile, mutateAuthoritativeRoleSave } from '../src/services/roleValidator';
import { fieldPresence } from '../src/ws/fieldPresence';
import { townPresence } from '../src/ws/townPresence';
import { wsHub } from '../src/ws/wsHub';
import { disposeMoveBuffer, moveBuffer, updatePositionCorrection } from '../src/ws/playerPacing';

const mapId = 'squareForest';
// Simulate relative combat time from a live instant inside MySQL's receipt window.
const epoch = Math.floor(Date.now() / 1000) * 1000;
const manager = fieldPresence as any;

function correctionDelivery() {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch });
    const buffer = moveBuffer();
    const received: number[] = [];
    const correct = (sequence: number) =>
        updatePositionCorrection(buffer, Date.now(), () => received.push(sequence));
    try {
        correct(1);
        correct(2);
        assert.deepEqual(received, [1, 2], 'ordinary corrections are immediate');
        buffer.cadence.restrictedUntil = epoch + 5000;
        correct(3);
        mock.timers.tick(499);
        correct(4);
        assert.deepEqual(received, [1, 2]);
        mock.timers.tick(1);
        assert.deepEqual(received, [1, 2, 4], 'deliver the final sequence even without more input');
        correct(5);
        updatePositionCorrection(buffer, Date.now(), null);
        mock.timers.tick(500);
        correct(6);
        correct(7);
        disposeMoveBuffer(buffer);
        mock.timers.tick(500);
        assert.deepEqual(received, [1, 2, 4, 6], 'superseded or departed players get no stale reply');
    } finally {
        disposeMoveBuffer(buffer);
        mock.timers.reset();
    }
}

async function newRole() {
    const [row] = await getPool().execute<mysql.ResultSetHeader>(
        'INSERT INTO game_user(nickname) VALUES (?)', ['Pacing fixture']);
    const uid = row.insertId;
    const { role } = await withTransaction(conn => getOrCreateRoleInTx(conn, uid, '', '1.0.3', '127.0.0.1'));
    return { uid, role, profile: computeAuthoritativeCombatProfile(role.savePayload) };
}

function stopMonsterAI(room: any) {
    room.tickTimer?.();
    room.tickTimer = null;
}

async function scenario(rate: number, multi: boolean, interval: number) {
    const { uid, profile } = await newRole();
    let seed = 37;
    const rng = mock.method(crypto, 'randomInt', (lo: number, hi: number) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return lo + Math.floor(seed / 4294967296 * (hi - lo));
    });
    const hits: number[] = [], skills: number[] = [];
    const payments: Array<{gold: number; yuanbao: number; experience: number; items: string[]}> = [];
    const broadcast = mock.method(wsHub, 'broadcastToUsers', (_ids, msg) => {
        if (msg.type !== 'field.combat.hit') return;
        hits.push(Date.now() - epoch);
        if (msg.hits.some(hit => hit.ability === 'liehuo')) skills.push(Date.now() - epoch);
    });
    const notify = mock.method(wsHub, 'sendToUser', (_uid, msg) => {
        if (msg.type !== 'field.monster.death') return;
        assert.ok(msg.reward, 'The death must have a committed MySQL reward');
        const { gold, yuanbao, experience, items } = msg.reward;
        payments.push({ gold, yuanbao, experience, items });
    });
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch });
    try {
        profile.stats.attackIntervalMs = interval;
        profile.stats.skills = { gongsha: 0, cisha: 0, liehuo: 1, zhuri: 0, kaitian: 0 };
        profile.stats.attackRange = [20, 20];
        profile.stats.criticalRateBps = 0;
        const room = manager.getOrCreateRoom('fixture', mapId, multi);
        room.enterWithProfile(uid, 'Fixture', {}, profile);
        stopMonsterAI(room);
        const hero = room.players.get(uid);
        const pack = Array.from<any>(room.monsters.values()).slice(0, 5);
        assert.equal(pack.length, 5);
        const point = { x: pack[0].x, y: pack[0].y };
        Object.assign(hero, point);
        for (const [index, monster] of pack.entries()) {
            Object.assign(monster, point, { hp: index === 4 ? 1e6 : 80, defenseRange: [0, 0] });
        }
        const period = interval / rate;
        const windup = Math.ceil(interval * room.windupFraction / rate);
        let target = 0;
        for (let ms = 0; ms < 60000; ms++) {
            if (ms) mock.timers.tick(1);
            const enemy = pack[target];
            const intent = { targetKind: 'monster', targetId: enemy.id, ability: 'liehuo' };
            if (ms % period === 0) room.handleAttackStart(uid, intent);
            if (ms % period === windup) room.handleAttack(uid, intent);
            if (enemy.hp === 0) {
                target++;
                mock.timers.tick(20); // allow the settlement group to close before blocking simulated time
                const timeout = performance.now() + 5000;
                while (payments.length < target && performance.now() < timeout) await yieldIO();
                ms+=20;
                assert.equal(payments.length, target);
            }
        }
        assert.equal(payments.length, 4);
        assert.ok(payments.some(p => p.items.length > 0), 'include a nonempty equipment roll');
        assert.equal(hits.length, 60000 / interval);
        assert.ok(hits.slice(1).every((t, i) => t - hits[i] >= interval));
        const cooldown = 8000; // Configured level-one Liehuo cooldown.
        assert.equal(skills.length, 8);
        assert.equal(hero.skillCooldownUntil.liehuo, epoch + skills.at(-1)! + cooldown);
        assert.ok(skills.slice(1).every((t, i) => t - skills[i] >= cooldown));
        const wallet = (await loadAuthoritativeEconomySync(uid))!.economySnapshot;
        assert.equal(wallet.gold, payments.reduce((n, r) => n + r.gold, 0));
        assert.equal(wallet.yuanbao, payments.reduce((n, r) => n + r.yuanbao, 0));
        return { hits, skills, payments, gold: wallet.gold, diamonds: wallet.yuanbao,
            xp: [wallet.experienceBase, wallet.experienceMilli], gear: wallet.instances.map(i => i.catalogId) };
    } finally {
        fieldPresence.clear();
        mock.timers.reset();
        rng.mock.restore();
        broadcast.mock.restore();
        notify.mock.restore();
    }
}

async function jitterProfile() {
    const { uid, role, profile } = await newRole();
    const { extracted } = mutateAuthoritativeRoleSave(role.savePayload, eco => {
        (eco as any).transaction(save => { save.vip = 10; });
        const starter = eco.snapshot.instances.find(i => i.instanceId === eco.equipped.weapon)!;
        const [fast] = eco.receiveTransferredItems([{
            catalogId: starter.catalogId, instanceId: '', locked: false, protected: false,
            enhancement: 0, invested: { gold: 0, yuanbao: 0 }, credit: { gold: 0, yuanbao: 0 },
            equipmentAffixes: [{ stat: 'attackSpeedBps', value: 50 }],
        }]);
        eco.equip('weapon', fast.instanceId);
    });
    const equipped = computeAuthoritativeCombatProfile(extracted.normalizedRaw);
    const interval = equipped.stats.attackIntervalMs;
    assert.ok(interval < profile.stats.attackIntervalMs, 'equipped speed bonus must apply');
    return { uid, equipped };
}

type LagPattern = 'stable' | 'single' | 'alternating';
function lagMs(i: number, pattern: LagPattern): number {
    if (pattern === 'stable') return 0;
    if (pattern === 'single') return i === 15 ? 350 : 0;
    return i % 2 ? 350 : 0;
}

function jitterCombat(uid: number, equipped: ReturnType<typeof computeAuthoritativeCombatProfile>,
    rate: number, pattern: LagPattern, interval = equipped.stats.attackIntervalMs) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch });
    const landed: number[] = [];
    const broadcast = mock.method(wsHub, 'broadcastToUsers', (_ids, msg) => {
        if (msg.type === 'field.combat.hit') landed.push(Date.now() - epoch);
    });
    const warnings = mock.method(console, 'warn', () => {});
    try {
        const room = manager.getOrCreateRoom('fixture', mapId, false);
        room.enterWithProfile(uid, 'Equipped', {}, { ...equipped, stats: { ...equipped.stats, attackIntervalMs: interval } });
        stopMonsterAI(room);
        const monster = room.monsters.values().next().value;
        monster.hp = monster.maxHp = 1e6;
        Object.assign(room.players.get(uid), { x: monster.x, y: monster.y });
        const intent = { targetKind: 'monster', targetId: monster.id, ability: 'cisha' };
        const windup = Math.ceil(interval * room.windupFraction);
        const packets: Array<{ at: number; start: boolean }> = [];
        let lastArrival = 0;
        for (let i = 0; (i * interval + windup) / rate < 60000; i++) {
            const delay = lagMs(i, pattern);
            for (const start of [true, false]) {
                const sent = Math.ceil((i * interval + (start ? 0 : windup)) / rate);
                lastArrival = Math.max(lastArrival, sent + delay); // WebSocket preserves order.
                packets.push({ at: lastArrival, start });
            }
        }
        let index = 0;
        for (let ms = 0; ms <= 60000 + 400 + interval; ms++) {
            if (ms) mock.timers.tick(1);
            while (packets[index]?.at === ms) {
                if (packets[index++].start) room.handleAttackStart(uid, intent);
                else room.handleAttack(uid, intent);
            }
        }
        const issued = packets.length / 2;
        const firstMinute = landed.filter(ms => ms < 60000).length;
        assert.ok(landed.every((t, i) => t >= windup + interval * i));
        assert.ok(landed.slice(1).every((t, i) => t - landed[i] >= interval));
        if (rate === 1) {
            assert.equal(landed.length, issued, 'all legal swings eventually settle: ' + pattern + ' interval ' + interval);
            assert.equal(warnings.mock.callCount(), 0, 'ordinary network jitter');
        }
        const maximum = Math.ceil((60000 - windup) / interval);
        assert.ok(firstMinute <= maximum);
        assert.ok(landed.length <= maximum, 'late packets must not add a surplus swing in this run');
        console.log('combat', interval, 'ms', pattern, rate + 'x:', issued, 'issued,', firstMinute,
            'settled in 60 s,', landed.length - firstMinute, 'settled after cutoff');
        return firstMinute;
    } finally {
        fieldPresence.clear();
        broadcast.mock.restore();
        warnings.mock.restore();
        mock.timers.reset();
    }
}

async function jitterMovement(uid: number, equipped: ReturnType<typeof computeAuthoritativeCombatProfile>,
    world: 'town' | 'field', rate: number, pattern: LagPattern) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch });
    const warnings = mock.method(console, 'warn', () => {});
    let corrections = 0, correctionBytes = 0;
    const notify = mock.method(wsHub, 'sendToUser', (_uid, msg) => {
        if (msg.type === world + '.position') {
            corrections++;
            correctionBytes += Buffer.byteLength(JSON.stringify(msg));
        }
    });
    try {
        let presence: any;
        if (world === 'town') {
            presence = townPresence;
            await townPresence.enter(uid, 'Fixture', { mapId: 'mengzhong' });
            townPresence.refreshAuthoritativeProfile(uid, equipped);
        } else {
            presence = manager.getOrCreateRoom('fixture', mapId, false);
            presence.enterWithProfile(uid, 'Fixture', {}, equipped);
            stopMonsterAI(presence);
        }
        const p = presence.players.get(uid);
        const speed = equipped.moveSpeed;
        p.x = 0;
        p.y = world === 'town' ? 2 : 0;
        let path = 0, firstMinute = 0;
        const move = presence.move.bind(presence);
        // Include server timer retries when measuring every committed segment.
        const traced = mock.method(presence, 'move', (...args) => {
            const old = { x: p.x, y: p.y };
            move(...args);
            path += Math.hypot(p.x - old.x, p.y - old.y);
            const elapsed = Date.now() - epoch;
            assert.ok(path <= elapsed / 1000 * speed + .002, 'authoritative movement budget');
            if (elapsed <= 60000) firstMinute = path;
        });
        try {
            let delivered = 0, previousArrival = 0;
            for (let i = 1; i <= 600 * rate; i++) {
                const sourceMs = i * 100;
                const sent = sourceMs / rate;
                const at = Math.max(previousArrival, sent + lagMs(i, pattern));
                mock.timers.tick(at - delivered);
                delivered = previousArrival = at;
                const phase = sourceMs % 2000;
                const x = Math.round(speed * Math.min(phase, 2000 - phase) / 10) / 100;
                presence.move(uid, { x, y: p.y, moving: i < 600 * rate, cseq: i });
            }
            mock.timers.tick(1000);
            assert.ok(path <= speed * 60 + .002, 'no surplus distance after the final packets');
            if (rate === 1) {
                assert.ok(Math.abs(path - speed * 60) < .1, world + ' path ' + path);
                assert.equal(corrections, 0, 'no position corrections during legitimate jitter');
                assert.equal(warnings.mock.callCount(), 0);
                assert.ok(Math.abs(p.x) <= .01, 'arrives at the final stop');
            } else {
                assert.ok(corrections > 0);
                // One minute at two corrections per second, plus initial detection and the final flush.
                assert.ok(corrections <= 125, world + ' sent ' + corrections + ' position corrections');
            }
            console.log(world, pattern, rate + 'x:', firstMinute.toFixed(2), 'units in 60 s,',
                path.toFixed(2), 'including final packets,', corrections, 'corrections,', correctionBytes, 'JSON bytes');
        } finally {
            traced.mock.restore();
        }
    } finally {
        townPresence.clear(); fieldPresence.clear();
        notify.mock.restore(); warnings.mock.restore(); mock.timers.reset();
    }
}

async function jitterComparisons() {
    const { uid, equipped } = await jitterProfile();
    for (const pattern of ['stable', 'single', 'alternating'] as const) {
        for (const rate of [1, 2, 5]) {
            const hits = jitterCombat(uid, equipped, rate, pattern);
            if (rate === 1) assert.equal(hits, 65);
            for (const world of ['town', 'field'] as const) await jitterMovement(uid, equipped, world, rate, pattern);
        }
    }
    for (const rate of [1, 2, 5]) jitterCombat(uid, equipped, rate, 'alternating', 250);
}

async function movementAndReconnect() {
    const { uid, profile } = await newRole();
    const warning = mock.method(console, 'warn', () => {});
    let skillCooldownsMs: unknown;
    const notify = mock.method(wsHub, 'sendToUser', (recipient, message) => {
        if (recipient === uid && message.type === 'field.snapshot') {
            skillCooldownsMs = (message.self as { skillCooldownsMs?: unknown }).skillCooldownsMs;
        }
    });
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: epoch });
    try {
        for (const world of ['town', 'field']) {
            for (const rate of [1, 2, 5]) {
                let presence: any;
                if (world === 'town') {
                    presence = townPresence;
                    await townPresence.enter(uid, 'Fixture', { mapId: 'mengzhong' });
                } else {
                    presence = manager.getOrCreateRoom('fixture', mapId, false);
                    presence.enterWithProfile(uid, 'Fixture', {}, profile);
                    stopMonsterAI(presence);
                }
                const player = presence.players.get(uid);
                // A short unobstructed section traversed back and forth for exactly one minute.
                player.x = 0;
                player.y = world === 'town' ? 2 : 0;
                if (rate === 1) {
                    const step = profile.moveSpeed * .2;
                    presence.move(uid, { x: step, y: player.y, moving: false });
                    assert.equal(player.x, 0, 'buffered stop cannot borrow future distance');
                    mock.timers.tick(201);
                    assert.ok(Math.abs(player.x - step) < .001);
                    presence.move(uid, { x: step * 2, y: player.y, moving: false });
                    presence.move(uid, { x: step, y: player.y, moving: true });
                    mock.timers.tick(201);
                    assert.ok(Math.abs(player.x - step) < .01, 'newer input cancels the previous stop');
                    presence.move(uid, { x: 0, y: player.y, moving: false });
                }
                const packetMs = 100 / rate;
                let moved = 0;
                for (let t = packetMs; t <= 60000; t += packetMs) {
                    mock.timers.tick(packetMs);
                    const x = player.x;
                    const sign = Math.floor((t - 1) / 500) % 2 ? -1 : 1;
                    presence.move(uid, { x: x + sign * profile.moveSpeed / 10, y: player.y, moving: true });
                    moved += Math.abs(player.x - x);
                }
                assert.ok(moved > 0 && moved <= profile.moveSpeed * 60 + .002, world + ' moved ' + moved);
                if (rate === 1) assert.ok(Math.abs(moved - profile.moveSpeed * 60) < .02);
                const x = player.x;
                mock.timers.tick(1000);
                for (let i = 1; i <= 5; i++) presence.move(uid, { x: x + i * profile.moveSpeed / 5, y: player.y, moving: true });
                assert.ok(Math.abs(player.x - x - profile.moveSpeed) < .01, 'batched legitimate movement');
                mock.timers.tick(60000);
                const before = player.x;
                presence.move(uid, { x: before - 20, y: player.y, moving: true });
                assert.ok(Math.abs(before - player.x) <= 1.55 * profile.moveSpeed + .001, 'idle burst cap');
                presence.leave(uid);
                console.log(world, rate + 'x', moved.toFixed(2), 'world units / 60 s');
            }
        }
        assert.ok(warning.mock.callCount() > 0);
        const enter = async () => {
            assert.ok(await fieldPresence.enter(uid, 'Fixture', { mapId, mode: 'solo' }));
            const room = manager.rooms.get(manager.userRoomKey.get(uid));
            stopMonsterAI(room);
            return room;
        };
        await getPool().execute('UPDATE game_role SET map_id=? WHERE user_id=?', [mapId, uid]);
        let room = await enter();
        const prepare = () => {
            const monster = room.monsters.values().next().value;
            const p = room.players.get(uid);
            p.x = monster.x; p.y = monster.y;
            p.stats.attackIntervalMs = 500;
            p.stats.skills.liehuo = 1;
            monster.hp = monster.maxHp = 1e6;
            return { monster, p, intent: { targetKind: 'monster', targetId: monster.id, ability: 'liehuo' } };
        };
        let { monster, p, intent } = prepare();
        room.handleAttackStart(uid, intent);
        room.handleAttack(uid, intent);
        mock.timers.tick(Math.ceil(500 * room.windupFraction));
        const deadline = p.nextHitAt;
        const cooldown = p.skillCooldownUntil.liehuo;
        assert.ok(cooldown > deadline);
        const hp = monster.hp;
        room.handleAttack(uid, intent);
        assert.equal(monster.hp, hp, 'duplicate release');
        const nextStart = p.nextStartAt;
        mock.timers.tick(nextStart - Date.now() - 50);
        room.handleAttackStart(uid, intent);
        room.handleAttack(uid, intent);
        assert.ok(p.swings[0]?.release, 'one early swing buffered');
        fieldPresence.leave(uid);
        fieldPresence.clearPlayerHpCache(uid);
        room = await enter();
        ({ monster, p, intent } = prepare());
        assert.equal(p.nextHitAt, deadline);
        assert.equal(p.skillCooldownUntil.liehuo, cooldown);
        assert.deepEqual(skillCooldownsMs, { kaitian: 0, zhuri: 0, liehuo: cooldown - Date.now() });
        assert.equal(p.swings.length, 0);
        room.handleAttack(uid, intent);
        mock.timers.tick(60000);
        assert.equal(monster.hp, 1e6, 'no queued damage after reconnect or resume');
        room = await enter();
        ({ monster, p, intent } = prepare());
        assert.deepEqual(skillCooldownsMs, { kaitian: 0, zhuri: 0, liehuo: 0 });
        for (let i = 0; i < 5; i++) {
            room.handleAttackStart(uid, intent);
            room.handleAttack(uid, intent);
        }
        mock.timers.tick(Math.ceil(500 * room.windupFraction));
        const resumedHp = monster.hp;
        assert.ok(resumedHp < 1e6);
        mock.timers.tick(2000);
        assert.equal(monster.hp, resumedHp, 'a batch after resume must settle just one swing');
        console.log('PASS reconnect, duplicates, pending swing cancellation and cooldown carry');
    } finally {
        townPresence.clear(); fieldPresence.clear();
        mock.timers.reset(); warning.mock.restore(); notify.mock.restore();
    }
}

async function townSaveAndRestore() {
    const { uid, role } = await newRole();
    const app = await createServerApp({ logger: false });
    try {
        await getPool().execute('UPDATE game_role SET pos_x=1,pos_y=2 WHERE user_id=?', [uid]);
        const enter = () => townPresence.enter(uid, 'Fixture', { mapId: 'mengzhong', x: 0, y: 2 });
        await enter();
        assert.deepEqual(townPresence.getAuthoritativePosition(uid), { x: 1, y: 2 });
        await new Promise(resolve => setTimeout(resolve, 150));
        townPresence.move(uid, { x: 1.25, y: 2, moving: true });
        const accepted = { x: 1.25, y: 2 };
        assert.deepEqual(townPresence.getAuthoritativePosition(uid), accepted);
        await enter();
        assert.deepEqual(townPresence.getAuthoritativePosition(uid), accepted);
        const save = (baseRevision: number) => commitRoleSave({ userId: uid, sessionId: '', clientVersion: '1.0.3',
            baseRevision, savePayload: role.savePayload, mapId: 'mengzhong', posX: 0, posY: 2, ip: '127.0.0.1' });
        const saved = await save(role.saveRevision);
        townPresence.leave(uid);
        await save(saved.saveRevision);
        const stored = await loadAuthoritativeRoleProfile(uid);
        assert.deepEqual({ x: stored.posX, y: stored.posY }, accepted);
        await enter();
        assert.deepEqual(townPresence.getAuthoritativePosition(uid), accepted);
        console.log('PASS town entry, save, late save and position restore');
    } finally {
        await app.close();
    }
}

async function fixture() {
    correctionDelivery();
    assert.match(serverConfig.db.database, /^xdkt_test_[0-9a-f]{32}$/);
    await runMigrations();
    for (const multi of [false, true]) {
        for (const interval of [500, 250]) {
            const normal = await scenario(1, multi, interval);
            for (const rate of [2, 5]) {
                const accelerated = await scenario(rate, multi, interval);
                assert.ok(accelerated.hits.every((t, i) => t >= normal.hits[i]));
                assert.ok(accelerated.skills.every((t, i) => t >= normal.skills[i]));
                assert.deepEqual({ ...accelerated, hits: accelerated.hits.length, skills: accelerated.skills.length },
                    { ...normal, hits: normal.hits.length, skills: normal.skills.length });
            }
            console.log(multi ? 'multi' : 'solo', interval, 'ms, 1x/2x/5x matched', normal.hits.length,
                'hits,', normal.skills.length, 'skills,', normal.payments.length, 'kills,', normal.gold, 'gold,',
                normal.payments.flatMap(p => p.items).length, 'equipment drops');
        }
    }
    await jitterComparisons();
    await movementAndReconnect();
    await townSaveAndRestore();
}

async function main() {
    if (process.argv[2] === '--fixture') return fixture();
    const name = 'xdkt_test_' + crypto.randomUUID().replace(/-/g, '');
    const { database: _database, ...options } = serverConfig.db;
    const admin = await mysql.createConnection(options);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xdkt-pacing-'));
    try {
        await admin.query('CREATE DATABASE ' + name + ' CHARACTER SET utf8mb4');
        const run = spawnSync(process.execPath, ['--require', require.resolve('tsx/cjs'), __filename, '--fixture'],
            { env: { ...process.env, DB_NAME: name, MONSTER_REWARD_DIR: dir }, stdio: 'inherit', timeout: 120000 });
        assert.ifError(run.error);
        assert.equal(run.status, 0);
    } finally {
        await admin.query('DROP DATABASE IF EXISTS ' + name);
        await admin.end();
        fs.rmSync(dir, { recursive: true, force: true });
    }
}
main().catch(err => { console.error(err); process.exitCode = 1; }).finally(closePool);
