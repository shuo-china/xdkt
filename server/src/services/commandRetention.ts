import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool, withTransaction } from '../db';

export const RECEIPT_WINDOW_SECONDS = 24 * 60 * 60;
export const RECEIPT_BATCH_SIZE = 256;
const FUTURE_SKEW_SECONDS = 5 * 60;
const MAX_BATCHES = 4;
const IDLE_MS = 30_000;

// The timestamp is part of the identity that is hashed, not a second field
// a retry could update while keeping the same command key.
export function actionIssuedAt(reqId: string): number | null {
    const match = /^a_[0-9]+_([0-9]{13})_[a-z0-9]*$/.exec(reqId);
    return match ? Math.floor(Number(match[1]) / 1000) : null;
}

export interface ReceiptWindow {
    closedThrough: number;
    now: number;
}

// Concurrent writers share the row until commit. Advancing the cutoff waits for
// admitted transactions, including those in another Node process.
export async function lockReceiptWindow(conn: PoolConnection): Promise<ReceiptWindow> {
    const [[row]] = await conn.execute<RowDataPacket[]>(
        'SELECT closed_through, UNIX_TIMESTAMP() AS db_time FROM game_v2_command_window WHERE id=1 LOCK IN SHARE MODE');
    if (!Number.isSafeInteger(row?.closed_through) || !Number.isSafeInteger(row?.db_time)) {
        throw new Error('Command retention state unavailable');
    }
    return {closedThrough: Math.max(row.closed_through, row.db_time - RECEIPT_WINDOW_SECONDS), now: row.db_time};
}

export function acceptsReceipt(window: ReceiptWindow, issuedAt: number): boolean {
    return Number.isSafeInteger(issuedAt) && issuedAt > window.closedThrough &&
        issuedAt <= window.now + FUTURE_SKEW_SECONDS;
}

// Old keys are one-way hashes. Neither savedAt nor expires_at proves that an
// old request ID cannot be accepted again. Keep its exact primary key forever.
async function retireLegacyBatch(): Promise<number> {
    return withTransaction(async conn => {
        // Serializes the move with admitted writers and other cleanup workers.
        const [[state]] = await conn.execute<RowDataPacket[]>(
            'SELECT closed_through,legacy_since,legacy_archived FROM game_v2_command_window WHERE id=1 FOR UPDATE');
        if (!Number.isSafeInteger(state?.legacy_since) || state.legacy_since <= 0 ||
            !Number.isSafeInteger(state.closed_through) || !Number.isSafeInteger(state.legacy_archived)) {
            throw new Error('Invalid legacy command state');
        }
        if (state.closed_through < state.legacy_since) return 0;
        const [rows] = await conn.execute<RowDataPacket[]>(
            'SELECT command_id FROM game_v2_command WHERE gc_issued_at IS NULL ORDER BY command_id LIMIT ' +
            RECEIPT_BATCH_SIZE + ' FOR UPDATE');
        if (!rows.length) return 0;
        const ids = rows.map(r => r.command_id as Buffer);
        const [added] = await conn.execute<ResultSetHeader>(
            'INSERT INTO game_v2_command_legacy_key(command_id) VALUES ' + ids.map(() => '(?)').join(','), ids);
        if (added.affectedRows !== ids.length) throw new Error('Legacy key insert incomplete');
        // Only matching IDs may be removed. A failed insert, changed key or
        // partial delete rolls back the entire batch, including the progress row.
        const [deleted] = await conn.execute<ResultSetHeader>(
            'DELETE c FROM game_v2_command c JOIN game_v2_command_legacy_key k ON k.command_id=c.command_id ' +
            'WHERE c.gc_issued_at IS NULL AND c.command_id IN (' + ids.map(() => '?').join(',') + ')', ids);
        if (deleted.affectedRows !== ids.length) throw new Error('Legacy key verification failed');
        const total = state.legacy_archived + ids.length;
        await conn.execute('UPDATE game_v2_command_window SET legacy_archived=? WHERE id=1', [total]);
        const [[saved]] = await conn.execute<RowDataPacket[]>(
            'SELECT legacy_archived FROM game_v2_command_window WHERE id=1');
        if (saved?.legacy_archived !== total) throw new Error('Legacy key progress verification failed');
        return ids.length;
    }, true);
}

// Commit the monotonic barrier BEFORE the first deletion. If the process dies
// between the two, extra receipts remain and can be retried or cleaned next time.
export async function cleanCommandReceipts() {
    const {cutoff, legacyDue} = await withTransaction(async conn => {
        const [[row]] = await conn.execute<RowDataPacket[]>(
            'SELECT closed_through,legacy_since,UNIX_TIMESTAMP() AS db_time, ' +
            'EXISTS(SELECT 1 FROM game_v2_command WHERE gc_issued_at IS NULL) AS has_legacy ' +
            'FROM game_v2_command_window WHERE id=1 FOR UPDATE');
        if (!Number.isSafeInteger(row?.closed_through) || !Number.isSafeInteger(row?.db_time)) {
            throw new Error('Command retention state unavailable');
        }
        const next = Math.max(row.closed_through, row.db_time - RECEIPT_WINDOW_SECONDS);
        if (next > row.closed_through) {
            const [saved] = await conn.execute<ResultSetHeader>(
                'UPDATE game_v2_command_window SET closed_through=? WHERE id=1', [next]);
            if (saved.affectedRows !== 1) throw new Error('Cannot advance command cutoff');
            const [[stored]] = await conn.execute<RowDataPacket[]>(
                'SELECT closed_through FROM game_v2_command_window WHERE id=1');
            if (stored?.closed_through !== next) throw new Error('Command cutoff verification failed');
        }
        return {cutoff:next, legacyDue:!!row.has_legacy && row.legacy_since > 0 && next >= row.legacy_since};
    }, true);
    // Give old receipts one bounded batch per round without starving live GC.
    const liveBatches = MAX_BATCHES - (legacyDue ? 1 : 0);
    let removed = 0;
    for (let batch = 0; batch < liveBatches; batch++) {
        // Indexed range excludes all NULL (unmanaged) rows. One short commit per batch.
        const [result] = await getPool().execute<ResultSetHeader>(
            'DELETE FROM game_v2_command WHERE gc_issued_at<=? ORDER BY gc_issued_at,command_id LIMIT ' +
            RECEIPT_BATCH_SIZE, [cutoff]);
        removed += result.affectedRows;
        if (result.affectedRows < RECEIPT_BATCH_SIZE) break;
    }
    const archived = legacyDue ? await retireLegacyBatch() : 0;
    return {cutoff, removed, archived, more: archived === RECEIPT_BATCH_SIZE || removed === liveBatches * RECEIPT_BATCH_SIZE};
}

export function startCommandCleanup() {
    let stopped = false;
    let active: Promise<void> | undefined;
    let timer: NodeJS.Timeout;
    function schedule(ms: number) {
        timer = setTimeout(() => {
            active = cleanCommandReceipts().then(({more}) => {
                if (!stopped) schedule(more ? 1000 : IDLE_MS);
            }).catch(error => {
                console.error('Command cleanup deferred', error instanceof Error ? error.message : String(error));
                if (!stopped) schedule(IDLE_MS);
            });
        }, ms);
        timer.unref();
    }
    schedule(10_000);
    return async () => {
        stopped = true;
        clearTimeout(timer);
        await active;
    };
}
