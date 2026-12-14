import { scanHistory } from './historyStorageMaintenance';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { RowDataPacket } from 'mysql2/promise';
import { unpackPlayerSave } from '../../Project/assets/scripts/core/PlayerSaveStorage';
import { closePool, getPool, withTransaction } from './db';
import { hydrateRole, isSplitSave, ROLE_PARTS_PREFIX, storeRoleParts, verifyRoleConversion } from './services/roleSaveParts';
import { resolveServerPath } from './utils/paths';

type Mode = 'verify' | 'upgrade' | 'restore' | 'startup' | 'preflight';

async function storageTables() {
    const [rows] = await getPool().query<RowDataPacket[]>(
        'SELECT table_name AS name, engine AS engine FROM information_schema.tables WHERE table_schema=DATABASE() ' +
        "AND table_name IN ('game_role','game_role_save_part','game_role_v2_state','game_v2_command'," +
        "'game_role_save_history','game_storage_migration','game_v2_command_window','game_v2_command_legacy_key')");
    for (const row of rows) {
        if (row.engine !== 'InnoDB') throw new Error('Storage upgrades require InnoDB for ' + row.name);
    }
    const tables = new Set(rows.map(row => row.name as string));
    // A partial restore must not silently recreate an empty ledger for active requests.
    if (tables.has('game_v2_command_window') && !tables.has('game_v2_command')) {
        throw new Error('Missing game_v2_command for existing command retention state');
    }
    if (tables.has('game_v2_command_legacy_key') && !tables.has('game_v2_command_window')) {
        throw new Error('Missing command retention state for legacy keys');
    }
    return tables;
}

// Both direct startup and the migration CLI change the minimum client version.
// Detect bad source data before DDL, version changes or the first per-role commit.
export async function preflightStorageUpgrade() {
    const tables = await storageTables();
    // A newly created character may still have an inline envelope. Only recheck
    // the rows startup will convert, not every previously compressed snapshot.
    const resume = tables.has('game_role_v2_state') && tables.has('game_storage_migration');
    if (tables.has('game_role')) await scanRoleStorage(resume ? 'preflight' : 'verify');
    if (tables.has('game_role_save_history')) await scanHistory(resume ? 'preflight' : 'verify');
}

/** Offline, resumable scan. Conversion and read-back verification commit together, one role at a time. */
export async function scanRoleStorage(mode: Mode) {
    if (mode !== 'startup' && mode !== 'preflight') await storageTables();
    let lastId = 0, roles = 0, split = 0, changed = 0;
    const digest = createHash('sha256');
    const upgrading = mode === 'upgrade' || mode === 'startup';
    const verifying = mode === 'verify' || mode === 'preflight';
    for (;;) {
        const pending = mode === 'startup' || mode === 'preflight';
        const [ids] = await getPool().query<RowDataPacket[]>(
            'SELECT id FROM game_role WHERE id>?' +
            (pending ? ' AND BINARY save_payload NOT LIKE ?' : '') + ' ORDER BY id LIMIT 256',
            pending ? [lastId, ROLE_PARTS_PREFIX + '%'] : [lastId]
        );
        if (!ids.length) break;
        for (const { id } of ids) {
            try {
                await withTransaction(async conn => {
                    const [rows] = await conn.query<RowDataPacket[]>(
                        'SELECT * FROM game_role WHERE id=?' + (verifying ? '' : ' FOR UPDATE'), [id]);
                    const row = rows[0];
                    const wasSplit = isSplitSave(row.save_payload);
                    const hydrated = await hydrateRole(conn, row, true);
                    const raw: string = hydrated.save_payload;
                    if (!unpackPlayerSave(raw) || JSON.parse(raw).checksum !== hydrated.save_checksum) throw new Error('Checksum mismatch');
                    if (verifying && !wasSplit) verifyRoleConversion(raw);
                    if (upgrading && !wasSplit) {
                        const marker = await storeRoleParts(conn, row, raw);
                        await conn.execute('UPDATE game_role SET save_payload=? WHERE id=?', [marker, id]);
                    } else if (mode === 'restore' && wasSplit) {
                        await conn.execute('UPDATE game_role SET save_payload=?,save_checksum=? WHERE id=?', [raw, hydrated.save_checksum,id]);
                        await conn.execute('DELETE FROM game_role_v2_state WHERE role_id=?', [id]);
                    }
                    if ((upgrading && !wasSplit) || (mode === 'restore' && wasSplit)) {
                        const [saved] = await conn.query<RowDataPacket[]>('SELECT * FROM game_role WHERE id=? FOR UPDATE', [id]);
                        const check = await hydrateRole(conn, saved[0], true);
                        if (check.save_payload !== raw) throw new Error('Read-back differs from original bytes');
                        changed++;
                    }
                    // Includes deleted characters and original envelope bytes, in stable primary-key order.
                    digest.update(JSON.stringify([id, row.save_revision, raw]) + '\n');
                    if (upgrading || (mode === 'verify' && wasSplit)) split++;
                    roles++;
                });
            } catch (error) {
                throw new Error('Role ' + id + ' failed', { cause: error });
            }
            lastId = id;
        }
    }
    return { roles, split, changed, sha256: digest.digest('hex') };
}

// Keep the existing offline rollback API for 1.0.7 maintenance tools.
export async function restoreHistory() {
    return (await scanHistory('restore')).changed;
}

async function main() {
    const mode = process.argv[2];
    if (mode !== 'verify' && mode !== 'upgrade' && mode !== 'restore') throw new Error('Expected verify | upgrade | restore');
    const before = await scanRoleStorage('verify');
    console.log('Verified', before);
    const historyBefore = await scanHistory('verify');
    console.log('History verified', historyBefore);
    if (mode === 'verify') return;
    if (mode === 'upgrade') {
        // Load the CLI dependency only here. migrate also imports the startup preflight.
        const { installV2Tables }: typeof import('./migrate') = require('./migrate');
        await installV2Tables();
        await getPool().query(fs.readFileSync(resolveServerPath('sql', '002_role_save_parts.sql'), 'utf8'));
    }
    const result = await scanRoleStorage(mode);
    const after = await scanRoleStorage('verify');
    if (before.sha256 !== after.sha256 || before.roles !== after.roles ||
        after.split !== (mode === 'upgrade' ? after.roles : 0)) throw new Error('Offline verification failed');
    console.log(mode, result, 'Verified after conversion', after);
    const history = await scanHistory(mode);
    const historyAfter = await scanHistory('verify');
    if (historyBefore.sha256 !== history.sha256 || historyBefore.sha256 !== historyAfter.sha256 ||
        historyBefore.scanned !== historyAfter.scanned || (mode === 'restore' && historyAfter.compressed !== 0)) {
        throw new Error('Offline history verification failed');
    }
    console.log('History', mode, history, 'Verified after conversion', historyAfter);
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; }).finally(closePool);
