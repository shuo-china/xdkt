import { createHash } from 'node:crypto';
import { isUtf8 } from 'node:buffer';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { acceptsReceipt, type ReceiptWindow } from './commandRetention';

export const commandId = (scope: string, id: string) =>
    createHash('sha256').update(scope + '|' + id).digest().subarray(0, 16);

export async function findResult(conn: PoolConnection, id: Buffer) {
    // One consistent read sees either the full receipt or its permanent key.
    // A key without a result is already settled and must never run again.
    const [rows] = await conn.execute<RowDataPacket[]>(
        'SELECT result FROM game_v2_command WHERE command_id=? UNION ALL ' +
        'SELECT NULL FROM game_v2_command_legacy_key WHERE command_id=?', [id,id]);
    return rows.length ? (rows[0].result ? JSON.parse(rows[0].result.toString()) : true) : null;
}

export async function saveResult(conn: PoolConnection, id: Buffer, issuedAt: number, result?: unknown) {
    // Keep legacy expires_at inert. Only the guarded issuance time participates in cleanup.
    // The transaction holds the shared window lock. Even a legacy ID containing
    // a valid future timestamp cannot be reused after its original row is gone.
    const [saved] = await conn.execute<ResultSetHeader>(
        'INSERT INTO game_v2_command(command_id,expires_at,result,gc_issued_at) ' +
        'SELECT ?,4294967295,?,? FROM DUAL WHERE NOT EXISTS ' +
        '(SELECT 1 FROM game_v2_command_legacy_key WHERE command_id=?)',
        [id, result === undefined ? null : Buffer.from(JSON.stringify(result)), issuedAt, id]);
    if (saved.affectedRows === 1) return true;
    if (saved.affectedRows === 0 && await findResult(conn,id)) return false;
    throw new Error('Command receipt was not stored');
}

// The caller holds the role lock and commits this insert together with the reward.
// A new kill needs only the primary-key insert. Never ignore a failed insert unless
// this exact key is already present, even if another unique index caused the error.
export async function claimKillReceipt(conn: PoolConnection, killId: string, killedAt: number, window: ReceiptWindow): Promise<boolean> {
    const id = commandId('kill', killId);
    const issuedAt = Math.floor(killedAt / 1000);
    if (!Number.isSafeInteger(killedAt) || !killId.startsWith('k_' + killedAt + '_') ||
        killedAt < Date.now() - 3500000 || !acceptsReceipt(window, issuedAt)) {
        if (await findResult(conn, id)) return false;
        throw new Error('Expired settlement');
    }
    try {
        return await saveResult(conn, id, issuedAt);
    } catch (error) {
        if ((error as {code?: string})?.code === 'ER_DUP_ENTRY' && await findResult(conn, id)) return false;
        throw error;
    }
}

const HISTORY_PREFIX = '@z2/';
export function isCompressedHistory(payload: string): boolean {
    return payload.startsWith(HISTORY_PREFIX);
}

export function historyPayload(raw: string): string {
    if (raw.length < 1024 || isCompressedHistory(raw)) return raw;
    const packed = HISTORY_PREFIX + deflateRawSync(raw, {level: 1}).toString('base64');
    return packed.length < Buffer.byteLength(raw) ? packed : raw;
}

export function readHistory(payload: string): string {
    if (!isCompressedHistory(payload)) return payload;
    const body = payload.slice(HISTORY_PREFIX.length);
    const bytes = Buffer.from(body, 'base64');
    if (bytes.toString('base64') !== body) throw new Error('Invalid history encoding');
    const raw = inflateRawSync(bytes, {maxOutputLength: 16777215});
    if (!isUtf8(raw)) throw new Error('Invalid compressed history UTF-8');
    return raw.toString('utf8');
}
