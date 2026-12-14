import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { serverConfig } from '../src/config';
import { closePool, getPool, withTransaction } from '../src/db';
import { runMigrations } from '../src/migrate';
import { createServerApp } from '../src/app';
import { deliverMonsterKill, pendingSoloRespawn, recordMonsterKill } from '../src/services/monsterRewardJournal';
import {
    getOrCreateRoleInTx, loadAuthoritativeEconomySync, settleAuthoritativeMonsterKill,
    settleAuthoritativePlayerDeathDrop,
} from '../src/services/roleService';
import { mutateAuthoritativeRoleSave, sanitizeLocation } from '../src/services/roleValidator';
import { commitRolePrefsAndLocation, registerPositionHook } from '../src/services/roleService';
import { scanRoleStorage } from '../src/roleStorageMaintenance';
import { hydrateRole } from '../src/services/roleSaveParts';
import { unpackPlayerSave } from '../../Project/assets/scripts/PlayerSaveStorage';
import { getSpawnRule } from '../../Project/assets/scripts/MapMonsterSpawns';

function child(mode: string, env = process.env): void {
    const run = spawnSync(process.execPath, ['--require', require.resolve('tsx/cjs'), __filename, mode], {
        env, stdio: 'inherit', timeout: 60000,
    });
    assert.ifError(run.error);
    assert.equal(run.status, 0);
}

async function test(): Promise<void> {
    await runMigrations();
    const pool = getPool();
    const ids: number[] = [];
    for (const name of ['victim', 'recipient']) {
        const [row] = await pool.execute<mysql.ResultSetHeader>('INSERT INTO game_user(nickname) VALUES (?)', [name]);
        ids.push(row.insertId);
        const { role } = await withTransaction(conn => getOrCreateRoleInTx(conn, row.insertId, '', '1.0.3', '127.0.0.1'));
        const { extracted } = mutateAuthoritativeRoleSave(role.savePayload, eco => {
            const template = eco.snapshot.instances[0];
            eco.receiveTransferredItems(Array.from({ length: 100 }, () => template));
        });
        await pool.execute('UPDATE game_role SET save_payload=?, save_checksum=? WHERE user_id=?',
            [extracted.normalizedRaw, extracted.saveChecksum, row.insertId]);
    }
    const [victim, recipient] = ids;
    // Legacy JSON whitespace is significant for a byte-exact rollback, but not for the envelope checksum.
    const [originalRows] = await pool.query<mysql.RowDataPacket[]>('SELECT save_payload FROM game_role WHERE user_id=?', [victim]);
    const oldBytes = JSON.stringify(JSON.parse(originalRows[0].save_payload), null, 2);
    await pool.execute('UPDATE game_role SET save_payload=? WHERE user_id=?', [oldBytes, victim]);
    const legacy = await scanRoleStorage('verify');
    assert.equal(legacy.split, 0);
    // A damaged last role must not strand earlier users on the new format or lock out 1.0.7.
    await pool.query("UPDATE game_version SET min_version='1.0.7',latest_version='1.0.7'");
    const versions = async () => (await pool.query('SELECT * FROM game_version ORDER BY id'))[0];
    const originalVersions = await versions();
    const [[last]] = await pool.query<mysql.RowDataPacket[]>('SELECT save_checksum FROM game_role WHERE user_id=?', [recipient]);
    await pool.execute("UPDATE game_role SET save_checksum='invalid' WHERE user_id=?", [recipient]);
    await assert.rejects(createServerApp({logger:false}), /Role .* failed/);
    assert.deepEqual(await versions(), originalVersions);
    await pool.execute('UPDATE game_role SET save_checksum=? WHERE user_id=?', [last.save_checksum, recipient]);
    assert.deepEqual(await scanRoleStorage('verify'), legacy);
    await pool.query('ALTER TABLE game_v2_command ENGINE=MyISAM');
    await assert.rejects(runMigrations(), /require InnoDB for game_v2_command/);
    assert.deepEqual(await versions(), originalVersions);
    await pool.query('ALTER TABLE game_v2_command ENGINE=InnoDB');
    await pool.query("CREATE TRIGGER fail_convert BEFORE UPDATE ON game_role FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='offline test failure'");
    await assert.rejects(scanRoleStorage('upgrade'), /Role .* failed/);
    await pool.query('DROP TRIGGER fail_convert');
    assert.deepEqual(await scanRoleStorage('verify'), legacy);
    const [rolledBackParts] = await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS n FROM game_role_save_part');
    assert.equal(Number(rolledBackParts[0].n), 0);
    await pool.query("CREATE TRIGGER fail_second BEFORE UPDATE ON game_role FOR EACH ROW BEGIN IF OLD.user_id=" +
        recipient + " THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='interrupted startup'; END IF; END");
    await assert.rejects(createServerApp({ logger: false }), /Role .* failed/);
    assert.deepEqual(await scanRoleStorage('verify'), { ...legacy, split: 1 });
    await pool.query('DROP TRIGGER fail_second');
    child('--restart');
    assert.equal((await scanRoleStorage('startup')).roles, 0);
    assert.equal((await scanRoleStorage('upgrade')).changed, 0);
    assert.deepEqual(await scanRoleStorage('verify'), { ...legacy, split: 2 });

    // A transaction reading one character must not block a neighbour inserting equipment.
    await withTransaction(async reader => {
        const [[parent]] = await reader.query<mysql.RowDataPacket[]>(
            'SELECT * FROM game_role WHERE user_id=? FOR UPDATE', [recipient]
        );
        await hydrateRole(reader, parent);
        const writer = await pool.getConnection();
        try {
            await writer.query('SET SESSION innodb_lock_wait_timeout=2');
            await writer.beginTransaction();
            const [[other]] = await writer.query<mysql.RowDataPacket[]>(
                'SELECT id FROM game_role WHERE user_id=? FOR UPDATE', [victim]
            );
            await writer.execute('INSERT INTO game_role_save_part VALUES (?, ?, ?)', [other.id, 'zz-probe', '1']);
        } finally {
            await writer.rollback();
            await writer.query('SET SESSION innodb_lock_wait_timeout=DEFAULT');
            writer.release();
        }
    });

    const login = async () => (await withTransaction(conn =>
        getOrCreateRoleInTx(conn, recipient, '', '1.0.4', '127.0.0.1'))).role;
    const prefs = (combatRecord?: string) => commitRolePrefsAndLocation({
        userId: recipient, sessionId: '', clientVersion: '1.0.4', ip: '127.0.0.1', combatRecord,
    });
    const configured = await prefs('{"enabled":{"cisha":false}}');
    const saved = await login();
    await pool.query("CREATE TRIGGER reject_noop BEFORE UPDATE ON game_role FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='unexpected role update'");
    await pool.query("CREATE TRIGGER reject_snapshot BEFORE INSERT ON game_role_save_history FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='unexpected snapshot'");
    for (let i = 0; i < 10; i++) {
        const same = await prefs('{ "enabled": { "cisha": false, "gongsha": true } }');
        assert.deepEqual(same, configured);
    }
    await pool.query('DROP TRIGGER reject_noop');
    const point = sanitizeLocation('mengzhong', saved.posX + 0.5, saved.posY);
    assert.notEqual(point.posX, saved.posX);
    registerPositionHook(() => ({ x: point.posX + 0.0001, y: point.posY }));
    const moved = await prefs();
    assert.equal(moved.saveRevision, configured.saveRevision + 1);
    assert.deepEqual(await prefs(), moved);
    const relog = await login();
    assert.equal(relog.saveChecksum, saved.saveChecksum);
    assert.equal(relog.savePayload, saved.savePayload);
    assert.equal(relog.posX, point.posX);
    await pool.query('DROP TRIGGER reject_snapshot');
    registerPositionHook(() => null);

    const killRule = getSpawnRule('squareForest', 'sheep')!;
    const kill = recordMonsterKill({ mapId: 'squareForest', kind: 'sheep', spawnId: killRule.spawnId,
        userId: recipient, isMultiplayer: true, killedAt: Date.now(), respawnAt: Date.now()+1000, deathPosition: { x: 0, y: 0 } });
    const economyBefore = (await loadAuthoritativeEconomySync(recipient))!.economySnapshot;
    const [payment] = await Promise.all([deliverMonsterKill(kill), prefs('{"enabled":{"liehuo":false}}')]);
    assert.ok(payment?.reward);
    const latest = await login();
    const economyAfter = (await loadAuthoritativeEconomySync(recipient))!.economySnapshot;
    assert.ok(economyAfter.experienceMilli > economyBefore.experienceMilli);
    assert.deepEqual(economyAfter.instances.slice(0, economyBefore.instances.length), economyBefore.instances);
    assert.equal(latest.posX, point.posX);
    assert.equal(JSON.parse(unpackPlayerSave(latest.savePayload)!.records['project.combat']).enabled.liehuo, false);
    const paidDigest = (await scanRoleStorage('verify')).sha256;
    assert.equal((await scanRoleStorage('restore')).sha256, paidDigest);
    const [verbatim] = await pool.query<mysql.RowDataPacket[]>('SELECT save_payload FROM game_role WHERE user_id=?', [victim]);
    assert.equal(verbatim[0].save_payload, oldBytes);
    const [restored] = await pool.query<mysql.RowDataPacket[]>('SELECT save_payload FROM game_role WHERE user_id=?', [recipient]);
    assert.equal(restored[0].save_payload, latest.savePayload);
    assert.equal((await scanRoleStorage('restore')).changed, 0);
    assert.equal((await scanRoleStorage('upgrade')).sha256, paidDigest);
    console.log('PASS exact offline upgrade/rollback, 10 no-write saves, position-only save, concurrent kill/settings and relog');
    const state = async (id: number) => (await loadAuthoritativeEconomySync(id))!;
    const both = () => Promise.all(ids.map(state));
    const failWrite = (id: number) => pool.query(
        "CREATE TRIGGER fail_write BEFORE UPDATE ON game_role FOR EACH ROW BEGIN IF OLD.user_id = " + id +
        " THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test write failed'; END IF; END"
    );
    const settle = (v: number, k: number) => settleAuthoritativePlayerDeathDrop({
        victimUserId: v, killerUserId: k, victimPkPoints: 200, killerKind: 'player', grantKillerPkPoints: true,
    });
    const before = await both();
    await failWrite(recipient);
    await assert.rejects(settle(victim, recipient), /test write failed/);
    assert.deepEqual(await both(), before);
    await pool.query('DROP TRIGGER fail_write');
    const result = await settle(victim, recipient);
    const after = await both();
    assert.equal(after[0].economySnapshot.instances.length, before[0].economySnapshot.instances.length - result.droppedSummaries.length);
    assert.equal(after[1].economySnapshot.instances.length, before[1].economySnapshot.instances.length + result.droppedSummaries.length);
    assert.deepEqual(result.killerSync.receivedCatalogIds, result.droppedSummaries.map(d => d.catalogId));
    assert.equal(result.groundDrops.length, 0);
    const reciprocal = await Promise.all([settle(victim, recipient), settle(recipient, victim)]);
    assert.ok(reciprocal.every(s => s.killerSync && s.victimSync));
    assert.equal((await both()).reduce((n, s) => n + s.economySnapshot.instances.length, 0),
        before.reduce((n, s) => n + s.economySnapshot.instances.length, 0));
    const ground = await settle(victim, 999999);
    assert.deepEqual(ground.groundDrops.map(d => d.instance), ground.droppedSummaries.map(d => d.instance));
    console.log('PASS PK rollback, transfer, reciprocal kills and missing-recipient ground fallback');

    const rule = getSpawnRule('squareForest', 'sheep')!;
    const death = Date.now();
    const make = (multi: boolean, when: number) => recordMonsterKill({
        mapId: 'squareForest', kind: 'sheep', spawnId: rule.spawnId, userId: victim, isMultiplayer: multi,
        killedAt: when, respawnAt: when + rule.respawn.delayMs, deathPosition: { x: 2, y: 3 },
    });
    const wallet = async () => (await state(victim)).economySnapshot;
    const original = await wallet();
    const solo = make(false, death);
    await failWrite(victim);
    await assert.rejects(deliverMonsterKill(solo), /test write failed/);
    assert.deepEqual(await wallet(), original);
    assert.equal(pendingSoloRespawn(victim, solo.mapId, {})[rule.spawnId].availableAt, solo.respawnAt);
    await pool.query('DROP TRIGGER fail_write');
    child('--restart');
    const recovered = await wallet();
    assert.ok(recovered.experienceMilli > original.experienceMilli);
    assert.equal(recovered.spawns[rule.spawnId].availableAt, solo.respawnAt);
    child('--restart');
    assert.deepEqual(await wallet(), recovered);
    const multi = make(true, death + 1);
    // Commit the payout but leave the journal intact, as if the process exited before its ACK.
    const committed = await settleAuthoritativeMonsterKill(multi, () => true);
    assert.ok(committed.reward);
    const once = await wallet();
    child('--restart');
    assert.deepEqual(await wallet(), once);
    await deliverMonsterKill(multi);
    assert.deepEqual(await wallet(), once);
    const later = make(false, death + 2 * rule.respawn.delayMs);
    const earlier = make(false, death + rule.respawn.delayMs);
    await deliverMonsterKill(later);
    await deliverMonsterKill(earlier);
    const final = await wallet();
    assert.equal(final.spawns[rule.spawnId].availableAt, later.respawnAt);
    assert.equal(final.spawns[rule.spawnId].generation, 3);
    assert.equal(final.experienceMilli - once.experienceMilli, 2 * (recovered.experienceMilli - original.experienceMilli));
    console.log('PASS reward rollback, retry after restart, ambiguous commit, replay and reordered solo cooldowns');

    const app = await createServerApp({ logger: false });
    try {
        const queued = make(true, Date.now());
        await failWrite(victim);
        await assert.rejects(deliverMonsterKill(queued), /test write failed/);
        await pool.query('DROP TRIGGER fail_write');
        const deadline = Date.now() + 12000;
        let current = await wallet();
        while (current.revision === final.revision && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 100));
            current = await wallet();
        }
        assert.equal(current.experienceMilli - final.experienceMilli, once.experienceMilli - recovered.experienceMilli);
        console.log('PASS live timer recovers a failed kill without reconnection or server restart');
    } finally {
        await app.close();
    }
    const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS n FROM game_monster_reward_receipt');
    assert.equal(Number(rows[0].n), 0);
}

async function main() {
    if (process.argv[2]) assert.match(serverConfig.db.database, /^xdkt_test_[0-9a-f]{32}$/);
    if (process.argv[2] === '--restart') {
        const app = await createServerApp({ logger: false });
        await app.close();
        return;
    }
    if (process.argv[2] === '--fixture') return test();
    // Provision a private schema so SQL fault injection cannot affect other games or tests.
    const name = 'xdkt_test_' + randomUUID().replace(/-/g, '');
    const { database: _database, ...options } = serverConfig.db;
    const admin = await mysql.createConnection(options);
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xdkt-reward-test-'));
    try {
        await admin.query('CREATE DATABASE ' + name + ' CHARACTER SET utf8mb4');
        child('--fixture', { ...process.env, DB_NAME: name, MONSTER_REWARD_DIR: directory });
    } finally {
        await admin.query('DROP DATABASE IF EXISTS ' + name);
        await admin.end();
        fs.rmSync(directory, { recursive: true, force: true });
    }
}
main().catch(err => { console.error(err); process.exitCode = 1; }).finally(closePool);
