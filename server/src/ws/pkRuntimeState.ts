import {
    computePkDecay,
    PK_GRAY_DURATION_MS,
    sanitizePkPoints,
} from '../../../Project/assets/scripts/core/PkRules';

interface CarriedPkState {
    pkPoints: number;
    persistedPkPoints: number;
    lastPkDecayAt: number;
    pausedPkElapsedMs?: number;
    savedAt: number;
}

const CARRIED_PK_TTL_MS = 10 * 60_000;

/**
 * Lightweight in-memory cross-room PK runtime state.
 * Preserves 30s gray-name status across map switches / town returns / reconnects,
 * and carries un-flushed PK decay across room transitions without forcing extra DB writes or WS packets.
 */
class PkRuntimeStateStore {
    private readonly grayUntilByUser = new Map<number, number>();
    private readonly carriedPkByUser = new Map<number, CarriedPkState>();

    getActiveGrayUntil(userId: number, now = Date.now()): number {
        const until = this.grayUntilByUser.get(userId);
        if (!until) return 0;
        if (now >= until) {
            this.grayUntilByUser.delete(userId);
            return 0;
        }
        return until;
    }

    markGray(userId: number, now = Date.now()): number {
        const nextUntil = now + PK_GRAY_DURATION_MS;
        const current = this.grayUntilByUser.get(userId) ?? 0;
        const applied = Math.max(current, nextUntil);
        this.grayUntilByUser.set(userId, applied);
        return applied;
    }

    clearGray(userId: number): void {
        this.grayUntilByUser.delete(userId);
    }

    /**
     * Save un-flushed in-memory PK decay when a player leaves a room so entering
     * the next room (town or another field) immediately inherits the latest value
     * even before async DB persistence finishes.
     */
    rememberOnLeave(
        userId: number,
        pkPoints: number,
        persistedPkPoints: number,
        lastPkDecayAt: number,
        now = Date.now(),
        pausedPkElapsedMs?: number
    ): void {
        const cleanPk = sanitizePkPoints(pkPoints);
        const cleanPersisted = sanitizePkPoints(persistedPkPoints);
        this.carriedPkByUser.set(userId, {
            pkPoints: cleanPk,
            persistedPkPoints: cleanPersisted,
            lastPkDecayAt,
            pausedPkElapsedMs,
            savedAt: now,
        });
    }

    /**
     * Resolve initial PK points when entering a room, merging any recent carried
     * un-flushed decay with authoritative DB state while respecting external DB edits.
     */
    resolveOnEnter(
        userId: number,
        dbPkPoints: number,
        now = Date.now()
    ): { pkPoints: number; persistedPkPoints: number; lastPkDecayAt: number } {
        const cleanDb = sanitizePkPoints(dbPkPoints);
        const carried = this.carriedPkByUser.get(userId);
        this.carriedPkByUser.delete(userId);

        if (!carried || now - carried.savedAt > CARRIED_PK_TTL_MS) {
            return {
                pkPoints: cleanDb,
                persistedPkPoints: cleanDb,
                lastPkDecayAt: now,
            };
        }

        // The DB may hold either side of an in-flight flush.
        if (cleanDb === carried.pkPoints ||
            (cleanDb === carried.persistedPkPoints && carried.pkPoints <= cleanDb)) {
            // A solo room carries only the progress earned before entering it.
            const lastDecayAt = carried.pausedPkElapsedMs === undefined
                ? carried.lastPkDecayAt
                : now - carried.pausedPkElapsedMs;
            const decayed = computePkDecay(carried.pkPoints, lastDecayAt, now);
            return {
                pkPoints: decayed.pkPoints,
                persistedPkPoints: cleanDb,
                lastPkDecayAt: decayed.lastDecayAt,
            };
        }

        // DB changed externally (e.g. kill settlement or admin adjustment) -> trust DB.
        return {
            pkPoints: cleanDb,
            persistedPkPoints: cleanDb,
            lastPkDecayAt: now,
        };
    }

    clearAll(): void {
        this.grayUntilByUser.clear();
        this.carriedPkByUser.clear();
    }
}

export const pkRuntimeState = new PkRuntimeStateStore();
