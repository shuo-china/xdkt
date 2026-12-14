export type PkNameColor = 'white' | 'gray' | 'yellow' | 'red';
export type PkMode = 'peace' | 'justice' | 'all';

export const PK_SWITCH_HINT = '请切换攻击模式';

export const PK_MODE_HINT: Record<PkMode, string> = {
    peace: '和平模式：仅可攻击怪物。',
    justice: '善恶模式：仅可攻击红名、褐名玩家。',
    all: '全体模式：可攻击所有其他玩家。',
};

export function sanitizePkMode(value: unknown, fallback: PkMode = 'peace'): PkMode {
    return value === 'all' || value === 'justice' || value === 'peace' ? value : fallback;
}

export function canAttackPlayer(mode: PkMode, targetColor: PkNameColor): boolean {
    return mode === 'all' || (mode === 'justice' && (targetColor === 'red' || targetColor === 'gray'));
}

export type PkKillerKind = 'player' | 'monster';

export const PK_YELLOW_THRESHOLD = 100;
export const PK_RED_THRESHOLD = 200;
export const PK_KILL_GAIN = 100;
export const PK_GRAY_DURATION_MS = 30_000;
export const PK_DECAY_INTERVAL_MS = 10_000;
export const PK_LAST_HITTER_WINDOW_MS = 10_000;
export const PK_GROUND_DROP_TTL_MS = 120_000;
export const PK_GROUND_PICKUP_RANGE = 2.2;

export interface PkDropRule {
    equippedChance: number;
    equippedCap: number;
    bagChance: number;
    bagCap: number;
}

export interface PkDropCandidate {
    instanceId: string;
    catalogId: string;
    kind?: string;
    stored?: boolean;
}

export interface PkDropSelection {
    equippedIds: string[];
    bagIds: string[];
}

export function sanitizePkPoints(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
    return Math.max(0, Math.floor(value));
}

export function resolvePkNameColor(
    pkPoints: number,
    grayUntilMs: number,
    now: number
): PkNameColor {
    const cleanPk = sanitizePkPoints(pkPoints);
    if (cleanPk >= PK_RED_THRESHOLD) return 'red';
    if (Number.isFinite(grayUntilMs) && now < grayUntilMs) return 'gray';
    if (cleanPk >= PK_YELLOW_THRESHOLD) return 'yellow';
    return 'white';
}

export type PkBannerState = 'white' | 'yellow' | 'red';

// 褐名是临时状态，左上角和详情弹窗始终按 PK 点数显示。
export function resolvePkBannerState(points: number, _nameColor: PkNameColor): PkBannerState | null {
    const clean = sanitizePkPoints(points);
    if (clean >= PK_RED_THRESHOLD) return 'red';
    if (clean >= PK_YELLOW_THRESHOLD) return 'yellow';
    return clean > 0 ? 'white' : null;
}

export function isLawfulPkTarget(
    pkPoints: number,
    grayUntilMs: number,
    now: number
): boolean {
    const cleanPk = sanitizePkPoints(pkPoints);
    if (cleanPk >= PK_RED_THRESHOLD) return false;
    if (Number.isFinite(grayUntilMs) && now < grayUntilMs) return false;
    return true;
}

export function pkNameColorRgb(color: PkNameColor): readonly [number, number, number] {
    switch (color) {
        case 'red':
            return [255, 77, 79];
        case 'gray':
            return [188, 124, 72];
        case 'yellow':
            return [255, 213, 79];
        default:
            return [255, 246, 230];
    }
}

export function getDeathDropRule(
    victimPkPoints: number,
    killerKind: PkKillerKind
): PkDropRule {
    const cleanPk = sanitizePkPoints(victimPkPoints);
    if (cleanPk >= PK_RED_THRESHOLD) {
        return {
            equippedChance: 0.08,
            equippedCap: 2,
            bagChance: 0.24,
            bagCap: Number.POSITIVE_INFINITY,
        };
    }
    if (killerKind !== 'player') {
        return {
            equippedChance: 0,
            equippedCap: 0,
            bagChance: 0,
            bagCap: 0,
        };
    }
    if (cleanPk >= PK_YELLOW_THRESHOLD) {
        return {
            equippedChance: 0.04,
            equippedCap: 1,
            bagChance: 0.12,
            bagCap: 3,
        };
    }
    return {
        equippedChance: 0.02,
        equippedCap: 1,
        bagChance: 0.06,
        bagCap: 2,
    };
}

export function sampleUpTo<T>(
    items: readonly T[],
    cap: number,
    random: () => number
): T[] {
    if (!items.length || cap <= 0) return [];
    if (!Number.isFinite(cap) || items.length <= cap) return [...items];
    const pool = [...items];
    for (let i = 0; i < cap; i++) {
        const j = i + Math.floor(random() * (pool.length - i));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
    }
    return pool.slice(0, cap);
}

function isEligibleDeathDrop(item: PkDropCandidate): boolean {
    if (!item || !item.instanceId) return false;
    if (item.stored) return false;
    if (item.kind === 'bloodstone') return false;
    return true;
}

export function rollDeathDropSelection(
    equipped: readonly PkDropCandidate[],
    bag: readonly PkDropCandidate[],
    victimPkPoints: number,
    killerKind: PkKillerKind,
    random: () => number
): PkDropSelection {
    const rule = getDeathDropRule(victimPkPoints, killerKind);
    if (rule.equippedChance <= 0 && rule.bagChance <= 0) {
        return { equippedIds: [], bagIds: [] };
    }

    const equippedHits: string[] = [];
    if (rule.equippedChance > 0 && rule.equippedCap > 0) {
        for (const item of equipped) {
            if (!isEligibleDeathDrop(item)) continue;
            if (random() < rule.equippedChance) {
                equippedHits.push(item.instanceId);
            }
        }
    }

    const bagHits: string[] = [];
    if (rule.bagChance > 0 && rule.bagCap > 0) {
        for (const item of bag) {
            if (!isEligibleDeathDrop(item)) continue;
            if (random() < rule.bagChance) {
                bagHits.push(item.instanceId);
            }
        }
    }

    return {
        equippedIds: sampleUpTo(equippedHits, rule.equippedCap, random),
        bagIds: sampleUpTo(bagHits, rule.bagCap, random),
    };
}

export function computePkDecay(
    pkPoints: number,
    lastDecayAt: number,
    now: number
): { pkPoints: number; lastDecayAt: number; decayed: number } {
    const cleanPk = sanitizePkPoints(pkPoints);
    if (cleanPk <= 0) {
        return { pkPoints: 0, lastDecayAt: now, decayed: 0 };
    }
    const elapsed = now - lastDecayAt;
    if (elapsed < PK_DECAY_INTERVAL_MS) {
        return { pkPoints: cleanPk, lastDecayAt, decayed: 0 };
    }
    const steps = Math.floor(elapsed / PK_DECAY_INTERVAL_MS);
    const decayed = Math.min(cleanPk, steps);
    const nextPk = cleanPk - decayed;
    return {
        pkPoints: nextPk,
        lastDecayAt: nextPk === 0 ? now : lastDecayAt + decayed * PK_DECAY_INTERVAL_MS,
        decayed,
    };
}
