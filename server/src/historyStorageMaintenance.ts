import { createHash } from 'node:crypto';
import { isUtf8 } from 'node:buffer';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { unpackPlayerSave } from '../../Project/assets/scripts/core/PlayerSaveStorage';
import { getPool, withTransaction } from './db';
import { historyPayload, isCompressedHistory, readHistory } from './services/commandReceipt';

type Mode = 'verify' | 'upgrade' | 'startup' | 'restore' | 'preflight';
const MIGRATION = 'history_z2_v1';
const BATCH_BYTES = 2 * 1024 * 1024;
const FIELDS = 'id,role_id,user_id,save_revision,reason,level,vip,gold,yuanbao,client_version,create_time,update_time,' +
    'BINARY save_payload AS payload';

function snapshot(row: RowDataPacket) {
    const {payload, ...metadata} = row;
    if (!Buffer.isBuffer(payload) || !isUtf8(payload)) throw new Error('Invalid history UTF-8');
    const stored = payload.toString('utf8');
    const raw = readHistory(stored);
    if (!unpackPlayerSave(raw)) throw new Error('Invalid history checksum');
    return {stored, raw, metadata: JSON.stringify(metadata)};
}

// Only startup and its read-only preflight trust the cursor. Explicit verification, upgrade and rollback also
// cover older IDs, including any rows re-imported during offline maintenance.
export async function scanHistory(mode: Mode) {
    const pool = getPool();
    const upgrading = mode === 'startup' || mode === 'upgrade';
    const resume = mode === 'startup' || mode === 'preflight';
    const digest = createHash('sha256');
    // Never rely on transaction rollback if an imported schema changed the storage engine.
    const [tables] = await pool.query<RowDataPacket[]>(
        "SELECT table_name AS name, engine AS engine FROM information_schema.tables WHERE table_schema=DATABASE() " +
        "AND table_name IN ('game_role_save_history','game_storage_migration')");
    const engines = new Map(tables.map(row => [row.name, row.engine]));
    if (engines.get('game_role_save_history') !== 'InnoDB' ||
        ((upgrading || engines.has('game_storage_migration')) && engines.get('game_storage_migration') !== 'InnoDB')) {
        throw new Error('History storage and migration progress require InnoDB');
    }
    let checkpoint = 0;
    if (upgrading || resume) {
        const [progress] = await pool.execute<RowDataPacket[]>(
            'SELECT last_id FROM game_storage_migration WHERE migration_key=?', [MIGRATION]);
        checkpoint = Number(progress[0]?.last_id ?? 0);
    } else if (mode === 'restore' && engines.has('game_storage_migration')) {
        // A pre-005 V2 database may have compressed history but no progress table.
        await pool.execute('DELETE FROM game_storage_migration WHERE migration_key=?', [MIGRATION]);
    }
    let cursor = resume ? checkpoint : 0;
    let scanned = 0, compressed = 0, changed = 0, beforeBytes = 0, afterBytes = 0;
    const [[{last}]] = await pool.query<RowDataPacket[]>('SELECT MAX(id) AS last FROM game_role_save_history');
    while (cursor < last) {
        // Cap both the row count and the total stored bytes. A large single snapshot
        // gets its own transaction. Only one inflated snapshot is needed at a time.
        const [sizes] = await pool.execute<RowDataPacket[]>(
            'SELECT id, OCTET_LENGTH(save_payload) AS bytes FROM game_role_save_history ' +
            'WHERE id>? AND id<=? ORDER BY id LIMIT 64', [cursor, last]);
        let end = cursor, bytes = 0;
        for (const row of sizes) {
            if (end !== cursor && bytes + row.bytes > BATCH_BYTES) break;
            bytes += row.bytes;
            end = row.id;
        }
        if (end === cursor) throw new Error('History changed during offline maintenance');
        await withTransaction(async conn => {
            const [rows] = await conn.execute<RowDataPacket[]>(
                'SELECT ' + FIELDS + ' FROM game_role_save_history WHERE id>? AND id<=? ORDER BY id' +
                (mode === 'verify' || mode === 'preflight' ? '' : ' FOR UPDATE'), [cursor, end]);
            if (rows.at(-1)?.id !== end || rows.some((row, i) => row.id !== sizes[i]?.id)) {
                throw new Error('History changed during offline maintenance');
            }
            for (const row of rows) {
                try {
                    const {stored, raw, metadata} = snapshot(row);
                    let next = stored;
                    if (upgrading && !isCompressedHistory(stored)) next = historyPayload(raw);
                    if (mode === 'restore') next = raw;
                    if (next !== stored) {
                        const [result] = await conn.execute<ResultSetHeader>(
                            'UPDATE game_role_save_history SET save_payload=? WHERE id=?', [next, row.id]);
                        if (result.affectedRows !== 1) throw new Error('Expected exactly one history row');
                        const [[saved]] = await conn.execute<RowDataPacket[]>(
                            'SELECT ' + FIELDS + ' FROM game_role_save_history WHERE id=? FOR UPDATE', [row.id]);
                        const check = snapshot(saved);
                        if (check.stored !== next || check.raw !== raw || check.metadata !== metadata) {
                            throw new Error('History read-back differs from original bytes or metadata');
                        }
                        changed++;
                    }
                    // Hash the exact envelope, not a parse/stringify of its JSON.
                    digest.update(metadata).update('\0').update(raw).update('\0');
                    scanned++;
                    if (isCompressedHistory(next)) compressed++;
                    beforeBytes += row.payload.length;
                    afterBytes += Buffer.byteLength(next);
                } catch (error) {
                    throw new Error('History ' + row.id + ' failed', {cause: error});
                }
            }
            if (upgrading && end > checkpoint) {
                // A crash commits either the entire verified batch and its cursor, or neither.
                await conn.execute('INSERT INTO game_storage_migration (migration_key,last_id) VALUES (?,?) ' +
                    'ON DUPLICATE KEY UPDATE last_id=VALUES(last_id)', [MIGRATION, end]);
            }
        });
        cursor = end;
    }
    return {scanned, compressed, changed, beforeBytes, afterBytes, sha256: digest.digest('hex')};
}
