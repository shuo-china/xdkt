import type { ResultSetHeader } from 'mysql2/promise';
import { getPool } from '../db';
import { withUserRoleLock } from './roleLock';

interface Checkpoint {
    session: string;
    mapId: string;
    x: number;
    y: number;
    due: number;
    failures: number;
}

const dirty = new Map<number, Checkpoint>();
const active = new Map<number, Promise<boolean>>();
export const positionStats = { writes: 0, failed: 0, skipped: 0 };

export function rememberPosition(userId: number, session: string | undefined, mapId: string, x: number, y: number) {
    if (!session || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const last = dirty.get(userId);
    if (last && last.session === session && last.mapId === mapId) {
        last.x = x;
        last.y = y;
        return;
    }
    dirty.set(userId, { session, mapId, x, y, due: Date.now() + 4750, failures: 0 });
}

export function cancelPosition(userId: number) { dirty.delete(userId); }

// Never advance the economy revision for a transient coordinate. A map change, session takeover
// or an intervening committed teleport invalidates the checkpoint, even if it was already queued.
export function flushPosition(userId: number): Promise<boolean> {
    const running = active.get(userId);
    if (running) return running;
    const point = dirty.get(userId);
    if (!point) return Promise.resolve(false);
    const task = withUserRoleLock(userId, async () => {
        if (dirty.get(userId) !== point) return false;
        dirty.delete(userId);
        const x = Math.round(point.x * 100) / 100;
        const y = Math.round(point.y * 100) / 100;
        try {
            const [result] = await getPool().execute<ResultSetHeader>(
                'UPDATE game_role r JOIN game_user u ON r.user_id=u.id SET r.pos_x=?,r.pos_y=? ' +
                'WHERE r.user_id=? AND r.server_id=1 AND r.delete_time IS NULL AND u.active_session_id=? ' +
                'AND r.map_id=? AND (r.pos_x<>? OR r.pos_y<>?)',
                [x, y, userId, point.session, point.mapId, x, y]);
            if (result.affectedRows) positionStats.writes++;
            else positionStats.skipped++;
            return !!result.affectedRows;
        } catch {
            positionStats.failed++;
            if (++point.failures <= 3 && !dirty.has(userId)) {
                point.due = Date.now() + 1000 * point.failures;
                dirty.set(userId, point);
            }
            return false;
        }
    }).finally(() => active.delete(userId));
    active.set(userId, task);
    return task;
}

export function startPositionWriter() {
    const timer = setInterval(() => {
        const now = Date.now();
        for (const [id, point] of dirty) {
            if (active.size >= 12) break;
            if (point.due <= now) void flushPosition(id);
        }
    }, 200);
    timer.unref();
    return async () => {
        clearInterval(timer);
        await Promise.all(active.values());
        const ids = [...dirty.keys()];
        for (let i = 0; i < ids.length; i += 12) {
            await Promise.all(ids.slice(i, i + 12).map(flushPosition));
        }
        dirty.clear();
    };
}
