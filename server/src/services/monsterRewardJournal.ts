import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { serverConfig } from '../config';
import { getPool } from '../db';
import { resolveServerPath } from '../utils/paths';
import { settleAuthoritativeMonsterKill, type MonsterKill } from './roleService';
import type { EconomySave } from '../../../Project/assets/scripts/core/EconomyStore';

// Keep independent databases (including test databases) in separate journals.
const { host, port, database } = serverConfig.db;
const databaseKey = createHash('sha256').update(JSON.stringify([host, port, database])).digest('hex').slice(0, 24);
const directory = path.join(process.env.MONSTER_REWARD_DIR || resolveServerPath('data', 'pending-rewards'), databaseKey);
const active = new Set<string>();
const solo = new Map<string, MonsterKill>();
let ready = false;

function rememberSolo(kill: MonsterKill): void {
    if (kill.isMultiplayer) return;
    const key = JSON.stringify([kill.userId, kill.mapId, kill.spawnId]);
    if ((solo.get(key)?.killedAt ?? 0) <= kill.killedAt) solo.set(key, kill);
}

export function pendingSoloRespawn(userId: number, mapId: string, saved: EconomySave['spawns']): EconomySave['spawns'] {
    const spawns = { ...saved };
    for (const kill of solo.values()) {
        if (kill.userId !== userId || kill.mapId !== mapId || kill.respawnAt <= Date.now()) continue;
        const previous = spawns[kill.spawnId];
        if ((previous?.availableAt ?? 0) >= kill.respawnAt) continue;
        spawns[kill.spawnId] = {
            generation: previous?.generation ?? 0, availableAt: kill.respawnAt,
            deathPosition: kill.deathPosition,
        };
    }
    return spawns;
}

function syncDirectory(): void {
    if (process.platform === 'win32') return;
    const fd = fs.openSync(directory, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function ensureDirectory(): void {
    if (ready) return;
    fs.mkdirSync(directory, { recursive: true });
    ready = true;
}

/** Record a lethal hit before the room can announce it or start the respawn timer. */
export function recordMonsterKill(input: Omit<MonsterKill, 'killId'>): MonsterKill {
    ensureDirectory();
    const kill = { ...input, killId: randomUUID() };
    const file = path.join(directory, kill.killId);
    const tmp = file + '.tmp';
    try {
        const fd = fs.openSync(tmp, 'wx');
        try {
            fs.writeFileSync(fd, JSON.stringify(kill));
            fs.fsyncSync(fd);
        } finally {
            fs.closeSync(fd);
        }
        fs.renameSync(tmp, file);
    } catch (error) {
        fs.rmSync(tmp, { force: true });
        throw error;
    }
    // Once published, recovery may already see the kill. Never turn that hit back into a miss.
    try { syncDirectory(); } catch (error) { console.error('Reward directory sync failed', kill.killId, error.message); }
    rememberSolo(kill);
    return kill;
}

type Settlement = Awaited<ReturnType<typeof settleAuthoritativeMonsterKill>>;

async function finishReceipt(killId: string): Promise<void> {
    // A crash between removing the pending entry and pruning the SQL receipt must be recoverable too.
    syncDirectory();
    await getPool().execute('DELETE FROM game_monster_reward_receipt WHERE kill_id = ?', [killId]);
    await fs.promises.rm(path.join(directory, killId + '.done'), { force: true });
}

export async function deliverMonsterKill(kill: MonsterKill): Promise<Settlement> {
    const file = path.join(directory, kill.killId);
    if (active.has(file)) return null;
    active.add(file);
    try {
        // Recheck the journal under the SQL role lock in case another worker completed cleanup.
        const result = await settleAuthoritativeMonsterKill(kill, () => fs.existsSync(file));
        try {
            await fs.promises.rename(file, file + '.done');
        } catch (err) {
            if (err.code === 'ENOENT') return result;
            throw err;
        }
        await finishReceipt(kill.killId)
            .catch(err => console.error('Monster reward receipt cleanup failed', kill.killId, err.message));
        return result;
    } finally {
        active.delete(file);
        if (!kill.isMultiplayer && !fs.existsSync(file)) {
            const key = JSON.stringify([kill.userId, kill.mapId, kill.spawnId]);
            if (solo.get(key)?.killId === kill.killId) solo.delete(key);
        }
    }
}

export async function recoverMonsterKills(onRecovered: (userId: number, result: NonNullable<Settlement>) => void): Promise<void> {
    ensureDirectory();
    for (const name of await fs.promises.readdir(directory)) {
        if (/^[a-f0-9-]{36}\.done$/.test(name)) {
            await finishReceipt(name.slice(0, -5)).catch(err => console.error('Pending receipt cleanup', name, err.message));
            continue;
        }
        if (!/^[a-f0-9-]{36}$/.test(name)) continue;
        const file = path.join(directory, name);
        if (active.has(file)) continue;
        try {
            const kill: MonsterKill = JSON.parse(await fs.promises.readFile(file, 'utf8'));
            if (kill.killId !== name) throw new Error('Reward journal ID mismatch');
            rememberSolo(kill);
            const result = await deliverMonsterKill(kill);
            if (result) onRecovered(kill.userId, result);
        } catch (err) {
            if (err.code !== 'ENOENT') console.error('Monster reward still pending', name, err.message);
        }
    }
}
