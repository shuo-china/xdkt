const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const mysql = require('mysql2/promise');
const {serverConfig} = require('../src/config');
const {getPool, withTransaction, closePool} = require('../src/db');
const {runMigrations} = require('../src/migrate');
const {createServerApp} = require('../src/app');
const {scanRoleStorage} = require('../src/roleStorageMaintenance');
const {scanHistory} = require('../src/historyStorageMaintenance');
const {getOrCreateRoleInTx} = require('../src/services/roleService');
const {commandId, saveResult, historyPayload, readHistory} = require('../src/services/commandReceipt');
const {packPlayerSave} = require('../../Project/assets/scripts/core/PlayerSaveStorage');

// Run only on a local MySQL test instance. No production or user-supplied SQL is used.
async function run() {
    assert.equal(serverConfig.db.host, '127.0.0.1');
    const name = 'history_qa_' + randomUUID().replaceAll('-', '');
    const {database, ...options} = serverConfig.db;
    const admin = await mysql.createConnection(options);
    try {
        await admin.query('CREATE DATABASE ' + name + ' CHARACTER SET utf8mb4');
        try {
            serverConfig.db.database = process.env.DB_NAME = name;
            await fixture();
        } finally {
            await closePool();
            assert.match(name, /^history_qa_[a-f0-9]{32}$/);
            await admin.query('DROP DATABASE ' + name);
        }
    } finally {
        await admin.end();
    }
}

function offline(mode, shouldFail = false) {
    const r = spawnSync(process.execPath, ['--require', require.resolve('tsx/cjs'),
        require.resolve('../src/roleStorageMaintenance.ts'), mode], {encoding:'utf8', timeout:60000});
    assert.ifError(r.error);
    assert.equal(r.status, shouldFail ? 1 : 0, r.stderr);
    if (shouldFail) assert.match(r.stderr, /History \d+ failed/);
}

async function fixture() {
    await runMigrations();
    const pool = getPool();
    const [u] = await pool.query("INSERT INTO game_user(nickname) VALUES ('history-fixture')");
    const {role} = await withTransaction(conn => getOrCreateRoleInTx(conn, u.insertId, '', '1.0.7', '127.0.0.1'));
    const receipt = commandId('action', 'history-fixture');
    await withTransaction(conn => saveResult(conn, receipt, Math.floor(Date.now()/1000), {action:'buy', result:{quantity:2}}));
    const small = packPlayerSave({test:'短存档'}, 1);
    const large = packPlayerSave({test:'物品🌲'.repeat(230000)}, 2);
    const original = n => JSON.stringify(JSON.parse(packPlayerSave({test:'保留空格\n🌲'.repeat(150)}, n)), null, 2) + '\r\n';
    assert.equal(historyPayload(small), small);
    assert.equal(readHistory(historyPayload(original(3))), original(3));
    assert.throws(() => readHistory('@z2/not base64'));
    const insert = raw => pool.execute(
        'INSERT INTO game_role_save_history(role_id,user_id,save_revision,reason,level,vip,gold,yuanbao,' +
        'client_version,save_payload,create_time,update_time) VALUES (?,?,9999,\'periodic\',9,2,33,77,\'1.0.7\',?,123,456)',
        [role.roleId, u.insertId, raw]);
    await insert(small);
    await insert(historyPayload(original(3)));
    for (let n = 4; n <= 135; n++) await insert(original(n));
    await insert(large);
    const history = async () => (await pool.query('SELECT * FROM game_role_save_history ORDER BY id'))[0];
    const state = async () => Promise.all(['game_user','game_role','game_role_save_part','game_role_v2_state','game_v2_command']
        .map(async t => (await pool.query('SELECT * FROM ' + t))[0]));
    const checkpoint = async () => (await pool.query('SELECT last_id FROM game_storage_migration'))[0][0]?.last_id;
    const before = await history();
    const baseline = await scanHistory('verify');
    assert.equal(baseline.scanned, 136);
    const decoded = before.map(row => ({...row, save_payload:readHistory(row.save_payload)}));

    // The offline preflight must reject a single invalid envelope before changing any roles.
    const legacy = await scanRoleStorage('verify');
    await pool.query('ALTER TABLE game_storage_migration ENGINE=MyISAM');
    await assert.rejects(scanHistory('startup'), /require InnoDB/);
    assert.equal(await checkpoint(), undefined);
    await pool.query('ALTER TABLE game_storage_migration ENGINE=InnoDB');
    await pool.execute("UPDATE game_role_save_history SET save_payload='{}' WHERE id=69");
    const beforeStartup = await state();
    await pool.query("UPDATE game_version SET min_version='1.0.7',latest_version='1.0.7'");
    const versions = async () => (await pool.query('SELECT * FROM game_version ORDER BY id'))[0];
    const legacyVersions = await versions();
    await assert.rejects(createServerApp({logger:false}), /History 69 failed/);
    assert.deepEqual(await versions(), legacyVersions);
    assert.deepEqual(await state(), beforeStartup);
    offline('upgrade', true);
    assert.deepEqual(await scanRoleStorage('verify'), legacy);
    assert.equal(await checkpoint(), undefined);
    await pool.execute('UPDATE game_role_save_history SET save_payload=? WHERE id=69', [before[68].save_payload]);
    await scanRoleStorage('upgrade');
    const protectedRows = await state();

    // A DB trigger silently changes a valid snapshot after the update. The entire
    // second batch must roll back and the restart must begin at the last commit.
    await pool.query('CREATE TRIGGER corrupt_history BEFORE UPDATE ON game_role_save_history FOR EACH ROW ' +
        'SET NEW.save_payload=IF(OLD.id=69, OLD.save_payload, NEW.save_payload)');
    await assert.rejects(createServerApp({logger:false}), /History 69 failed/);
    assert.equal(await checkpoint(), 64);
    const interrupted = await history();
    assert.match(interrupted[63].save_payload, /^@z2\//);
    assert.deepEqual(interrupted.slice(64), before.slice(64));
    await pool.query('DROP TRIGGER corrupt_history');
    const app = await createServerApp({logger:false});
    await app.close();
    assert.equal(await checkpoint(), 136);
    assert.equal((await scanRoleStorage('preflight')).roles, 0);
    assert.equal((await scanHistory('preflight')).scanned, 0);
    assert.equal((await scanHistory('startup')).scanned, 0);
    assert.equal((await scanHistory('upgrade')).changed, 0);
    const verified = await scanHistory('verify');
    assert.equal(verified.sha256, baseline.sha256);
    assert.ok(verified.afterBytes < baseline.beforeBytes);
    const saved = await history();
    assert.equal(saved[1].save_payload, small);
    assert.equal(saved[2].save_payload, before[2].save_payload);
    for (const [i, row] of saved.entries()) {
        assert.deepEqual({...row, save_payload:readHistory(row.save_payload)}, decoded[i]);
    }
    assert.deepEqual(await state(), protectedRows);
    console.log('PASS startup recovery, rollback on read-back mismatch, exact history and unchanged player/receipt rows');

    // Offline verification always checks IDs below the startup checkpoint.
    await pool.execute("UPDATE game_role_save_history SET save_payload='@z2/bad' WHERE id=3");
    assert.equal((await scanHistory('preflight')).scanned, 0);
    await assert.rejects(scanHistory('verify'), /History 3 failed/);
    await pool.execute('UPDATE game_role_save_history SET save_payload=? WHERE id=3', [saved[2].save_payload]);

    // Check real CLI rollback, including rollback interrupted after one good batch.
    await pool.query('CREATE TRIGGER corrupt_meta BEFORE UPDATE ON game_role_save_history FOR EACH ROW ' +
        'SET NEW.gold=IF(OLD.id=69, OLD.gold+1, OLD.gold)');
    await assert.rejects(scanHistory('restore'), /History 69 failed/);
    assert.equal(await checkpoint(), undefined);
    assert.equal((await history())[68].gold, before[68].gold);
    await pool.query('DROP TRIGGER corrupt_meta');
    offline('restore');
    assert.deepEqual(await history(), decoded);
    assert.equal((await scanRoleStorage('verify')).sha256, legacy.sha256);
    // Simulate the 1.0.7 schema and ensure verify is read-only before the new DDL.
    await pool.query('DROP TABLE game_storage_migration');
    offline('verify');
    assert.equal((await pool.query("SHOW TABLES LIKE 'game_storage_migration'"))[0].length, 0);
    offline('upgrade');
    assert.deepEqual(await history(), saved);
    assert.equal((await scanHistory('startup')).scanned, 0);
    assert.deepEqual(await state(), protectedRows);
    console.log('PASS offline preflight, interrupted restore, verify before DDL, upgrade and exact rollback');
}

run().catch(e => { console.error(e); process.exitCode = 1; });
