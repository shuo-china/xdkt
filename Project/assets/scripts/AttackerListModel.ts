import type { PkNameColor } from './core/PkRules';

export const MAX_ATTACKER_ENTRIES = 3;
export const ATTACKER_EXPIRE_MS = 10_000;

export interface AttackerEntry {
    userId: number;
    nickname: string;
    level: number;
    hp: number;
    maxHp: number;
    nameColor: PkNameColor;
    lastAttackedAt: number;
}

export interface AttackerRecordInput {
    userId: number;
    nickname: string;
    level: number;
    hp: number;
    maxHp: number;
    nameColor?: PkNameColor;
}

export interface AttackerStatePatch {
    nickname?: string;
    level?: number;
    hp?: number;
    maxHp?: number;
    nameColor?: PkNameColor;
    dead?: boolean;
}

function clampHp(hp: number, maxHp: number): { hp: number; maxHp: number } {
    const safeMax = Math.max(1, Math.floor(Number.isFinite(maxHp) ? maxHp : 1));
    const safeHp = Math.max(0, Math.min(safeMax, Math.floor(Number.isFinite(hp) ? hp : 0)));
    return { hp: safeHp, maxHp: safeMax };
}

/**
 * Pure client-side queue of hostile players who recently attacked the local hero.
 * Zero extra network traffic: driven strictly by existing FieldServerEvent frames.
 * - Most recent attacker is always promoted to index 0.
 * - Capped at MAX_ATTACKER_ENTRIES (3); a 4th distinct attacker evicts the oldest entry.
 * - Entries are removed when the remote player dies, leaves the map, or on clear().
 */
export class AttackerListModel {
    private readonly items: AttackerEntry[] = [];
    private version = 0;

    get entries(): readonly AttackerEntry[] {
        return this.items;
    }

    get revision(): number {
        return this.version;
    }

    has(userId: number): boolean {
        return this.items.some(item => item.userId === userId);
    }

    recordAttack(attacker: AttackerRecordInput, nowMs = Date.now()): boolean {
        if (!Number.isFinite(attacker.userId) || attacker.userId <= 0) return false;
        const { hp, maxHp } = clampHp(attacker.hp, attacker.maxHp);
        if (hp <= 0) return false;
        const level = Math.max(1, Math.floor(Number.isFinite(attacker.level) ? attacker.level : 1));
        const nickname = (attacker.nickname || '').trim() || `玩家${attacker.userId}`;
        const existingIndex = this.items.findIndex(item => item.userId === attacker.userId);
        const prevColor = existingIndex >= 0 ? this.items[existingIndex].nameColor : 'white';
        const entry: AttackerEntry = {
            userId: attacker.userId,
            nickname,
            level,
            hp,
            maxHp,
            nameColor: attacker.nameColor ?? prevColor,
            lastAttackedAt: nowMs,
        };
        if (existingIndex >= 0) {
            this.items.splice(existingIndex, 1);
        }
        this.items.unshift(entry);
        if (this.items.length > MAX_ATTACKER_ENTRIES) {
            this.items.length = MAX_ATTACKER_ENTRIES;
        }
        this.version++;
        return true;
    }

    syncPlayer(userId: number, patch: AttackerStatePatch): boolean {
        const index = this.items.findIndex(item => item.userId === userId);
        if (index < 0) return false;
        if (patch.dead || (patch.hp !== undefined && patch.hp <= 0)) {
            this.items.splice(index, 1);
            this.version++;
            return true;
        }
        const entry = this.items[index];
        let changed = false;
        if (patch.nickname !== undefined) {
            const clean = patch.nickname.trim() || entry.nickname;
            if (clean !== entry.nickname) {
                entry.nickname = clean;
                changed = true;
            }
        }
        if (patch.level !== undefined && Number.isFinite(patch.level)) {
            const level = Math.max(1, Math.floor(patch.level));
            if (level !== entry.level) {
                entry.level = level;
                changed = true;
            }
        }
        if (patch.hp !== undefined || patch.maxHp !== undefined) {
            const next = clampHp(
                patch.hp !== undefined ? patch.hp : entry.hp,
                patch.maxHp !== undefined ? patch.maxHp : entry.maxHp
            );
            if (next.hp <= 0) {
                this.items.splice(index, 1);
                this.version++;
                return true;
            }
            if (next.hp !== entry.hp || next.maxHp !== entry.maxHp) {
                entry.hp = next.hp;
                entry.maxHp = next.maxHp;
                changed = true;
            }
        }
        if (patch.nameColor !== undefined && patch.nameColor !== entry.nameColor) {
            entry.nameColor = patch.nameColor;
            changed = true;
        }
        if (changed) this.version++;
        return changed;
    }

    removePlayer(userId: number): boolean {
        const index = this.items.findIndex(item => item.userId === userId);
        if (index < 0) return false;
        this.items.splice(index, 1);
        this.version++;
        return true;
    }

    /**
     * Removes entries that have not attacked the local hero within `expireMs` (default 10s),
     * while keeping the currently locked target alive until unlocked.
     */
    pruneExpired(nowMs = Date.now(), lockedUserId: number | null = null, expireMs = ATTACKER_EXPIRE_MS): boolean {
        if (this.items.length === 0) return false;
        let removed = false;
        for (let i = this.items.length - 1; i >= 0; i--) {
            const entry = this.items[i];
            if (lockedUserId !== null && entry.userId === lockedUserId) continue;
            if (nowMs - entry.lastAttackedAt >= expireMs) {
                this.items.splice(i, 1);
                removed = true;
            }
        }
        if (removed) this.version++;
        return removed;
    }

    clear(): boolean {
        if (this.items.length === 0) return false;
        this.items.length = 0;
        this.version++;
        return true;
    }
}
