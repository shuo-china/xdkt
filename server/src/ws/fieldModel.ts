import fs from 'node:fs';
import type { MonsterView } from './worldIndex';
import path from 'node:path';
import {
    MapConfig,
    Point,
    Unit
} from '../../../Project/assets/scripts/core/Battle';
import {
    HealthRecovery
} from '../../../Project/assets/scripts/core/CharacterAttributes';
import type {
    EquipmentInstance
} from '../../../Project/assets/scripts/core/EconomyStore';
import type {
    FieldAttackPayload,
    FieldAttackStartPayload,
    FieldCombatStatsPayload,
    FieldGroundDropSnapshot,
    FieldMonsterSnapshot,
    FieldPlayerSnapshot
} from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import {
    applyConfiguredMonsterSpawns
} from '../../../Project/assets/scripts/core/MapMonsterSpawns';
import { approvedDisplayMap } from '../../../Project/assets/scripts/core/MonsterRoster';
import {
    canAttackPlayer,
    resolvePkNameColor
} from '../../../Project/assets/scripts/core/PkRules';
import type { SkillId } from '../../../Project/assets/scripts/core/ProjectUIState';
import {
    ACTIVE_SKILLS
} from '../../../Project/assets/scripts/core/SkillConfig';
import { type InputCadence,type MoveBuffer,type PacingWarnings } from './playerPacing';


export const MONSTER_SYNC_INTERVAL_MS = 200;
export const MONSTER_REGEN_SYNC_INTERVAL_MS = 1000;
export const MIN_MOVE_BROADCAST_MS = 120;
export const SELF_HP_REGEN_SYNC_MS = 500;
export const PEER_HP_REGEN_SYNC_INTERVAL_MS = 1000;
export const PEER_HP_REGEN_SETTLE_MS = 2500;
export const PEER_HP_REGEN_DELTA_RATIO = 0.02;
export const SERVER_MOVE_COLLISION_TOLERANCE = 0.02;
export const SERVER_SELF_CORRECTION_THRESHOLD = 0.05;
export const NETWORK_REACH_TOLERANCE = 1.65;
export const COMMITTED_MONSTER_SWING_WINDOW_MS = 1200;
export const DEFAULT_HERO_MOVE_SPEED = 4.6;
/** Rectangular viewport AOI matching phone viewport (14.6x26) + margin. */
export const FIELD_AOI_ENTER_HALF_X = 11.5;
export const FIELD_AOI_ENTER_HALF_Y = 17.5;
export const FIELD_AOI_LEAVE_HALF_X = 13.5;
export const FIELD_AOI_LEAVE_HALF_Y = 19.5;
/** Monster movement AOI matching collapsed minimap (35x33 -> +-17.5) + margin. */
export const FIELD_MONSTER_AOI_HALF_X = 18.0;
export const FIELD_MONSTER_AOI_HALF_Y = 18.0;
export const MINIMAP_SYNC_MIN_INTERVAL_MS = 2000;
export const MINIMAP_PLAYERS_SYNC_INTERVAL_MS = 3000;
export const RECENT_HP_TTL_MS = 5 * 60_000;
/** Crystal MonsterObject.EXPOwnerDelay = 5000ms: ownership expires 5s after owner's last >0 damage hit. */
export const MONSTER_EXP_OWNER_DELAY_MS = 5000;

import { GAME_DATA_ROOT } from '../utils/paths';

export const DATA_ROOT = GAME_DATA_ROOT;

export function loadJson(relPath: string): any {
    const raw = fs.readFileSync(path.join(DATA_ROOT, relPath), 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
}

export const originalData = loadJson('original.json');
export const economyConfig = loadJson('economy-config.json');
export const mapCatalog = loadJson('map-catalog.json');

export const skillConfigIndex = new Map<string, any>();
for (const row of economyConfig.skills || []) {
    if (row && row.skillId && row.toLevel !== undefined) {
        skillConfigIndex.set(`${row.skillId}:${row.toLevel}`, row);
    }
}

export interface FieldMapMeta {
    id: string;
    name: string;
    resource: string;
    config: MapConfig;
}

export const fieldMaps = new Map<string, FieldMapMeta>();
for (const entry of mapCatalog.maps || []) {
    if (entry && entry.mode === 'field' && !entry.previewOnly && entry.enabled !== false) {
        const relResource = String(entry.resource).replace(/^data\//, '');
        const rawMap = loadJson(`${relResource}.json`) as MapConfig;
        const configured = approvedDisplayMap(
            applyConfiguredMonsterSpawns(
                { ...rawMap, id: entry.id, name: entry.sceneName ?? entry.name },
                rawMap.seed
            )
        );
        fieldMaps.set(String(entry.id), {
            id: String(entry.id),
            name: String(entry.name),
            resource: String(entry.resource),
            config: configured,
        });
    }
}

export interface AttackTiming {
    paralyzedUntil?: number;
    nextStartAt: number;
    nextHitAt: number;
    pairedAttacks: boolean;
    skillCooldownUntil: Record<'kaitian' | 'zhuri' | 'liehuo', number>;
}

export interface SwingAim {
    origin: Point;
    direction: Point;
}

export function aimSwing(attacker: ServerPlayerState, target: Point): SwingAim {
    const dx = target.x - attacker.x, dy = target.y - attacker.y;
    const length = Math.hypot(dx, dy);
    return {
        origin: { x: attacker.x, y: attacker.y },
        direction: length > 1e-5 ? { x: dx / length, y: dy / length } : { x: attacker.facing, y: 0 },
    };
}

export interface SwingIntent {
    targetKind: 'monster' | 'player';
    targetId: number;
    start: FieldAttackStartPayload | null;
    release: FieldAttackPayload | null;
    intervalMs: number;
    expiresAt: number;
}

export interface ServerPlayerState extends FieldPlayerSnapshot, AttackTiming {
    joinId?: number;
    seq: number;
    lastMoveBroadcastAt: number;
    lastMoveCheckAt: number;
    moveSpeed: number;
    moveAllowance: number;
    moveBuffer: MoveBuffer;
    warnings: PacingWarnings;
    pendingMoveBroadcast: boolean;
    aoiCellKey: string;
    visiblePeers: Set<number>;
    visibleMonsters: Set<number>;
    monsterView: MonsterView;
    delayedHealth: Set<number>;
    delayedMonsters: Set<number>;
    knownProfilePeers: Set<number>;
    lastMinimapSyncAt: number;
    swings: SwingIntent[];
    awaitingRelease: SwingIntent | null;
    attackCadence: InputCadence;
    lastAttackInputIntervalMs?: number;
    swingTimer: ReturnType<typeof setTimeout> | null;
    swingSequence?: number;
    swingStartedAt?: number;
    pendingMonsterSwing: { monsterId: number; startedAt: number } | null;
    skillToggles: Partial<Record<SkillId, boolean>>;
    stats: FieldCombatStatsPayload;
    recovery: HealthRecovery;
    lastSelfHpSyncHp: number;
    lastSelfHpSyncAt: number;
    lastPeerHpBroadcastHp: number;
    lastPeerHpBroadcastAt: number;
    pkPoints: number;
    grayUntilMs: number;
    lastPkDecayAt: number;
    pausedPkElapsedMs?: number;
    persistedPkPoints: number;
    pkEpoch: number;
}

export interface ServerGroundDrop {
    dropId: string;
    instance: EquipmentInstance;
    name: string;
    x: number;
    y: number;
    expiresAtMs: number;
    victimName?: string;
    claiming: boolean;
}

export interface ServerMonsterState {
    paralyzedUntil?: number;
    id: number;
    spawnId: string;
    kind: Exclude<Unit['kind'], 'hero'>;
    origin: Point;
    x: number;
    y: number;
    facing: 1 | -1;
    state: 'idle' | 'run' | 'attack' | 'die';
    hp: number;
    maxHp: number;
    radius: number;
    hurtRadius: number;
    speed: number;
    alert: number;
    chase: number;
    attackRange: [number, number];
    defenseRange: [number, number];
    skillRange: number;
    delayMs: number;
    attackIntervalMs: number;
    bulletDmgBps: number;
    respawnMs: number;
    respawnAt: number;
    spawnRetryAt?: number;
    pendingSettlement?:boolean;
    lastKillId: string;
    deathPosition?: { x: number; y: number };
    targetUserId: number;
    ownerUserId: number;
    ownerExpiresAt: number;
    searchTimerMs: number;
    windupHitAt: number;
    windupAttack: number;
    windupTargetUserId: number;
    nextAttackAt: number;
    moveReadyAt: number;
    regeneration?: { rateMilli: number; clock: HealthRecovery };
    dirty: boolean;
    regenDirty: boolean;
    lastHpSyncAt: number;
    lastSyncedX: number;
    lastSyncedY: number;
    lastSyncedFacing: 1 | -1;
    lastSyncedState: 'idle' | 'run' | 'attack' | 'die';
    lastSyncedHp: number;
    lastSyncedOwnerId: number;
    lastSyncedOwnerName: string;
    forceSyncOwner: boolean;
}

export function sanitizeCoord(value: unknown, limit: number, fallback = 0): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    const clamped = Math.max(-limit, Math.min(limit, num));
    return Math.round(clamped * 1000) / 1000;
}

export function sanitizeFacing(value: unknown, fallback: 1 | -1 = 1): 1 | -1 {
    const num = Number(value);
    if (num < 0) return -1;
    if (num > 0) return 1;
    return fallback;
}

export function sanitizeNickname(value: unknown, userId: number): string {
    const clean = typeof value === 'string' ? value.trim().slice(0, 32) : '';
    return clean || `少侠_${userId}`;
}

export function canHitPlayer(attacker: ServerPlayerState, victim: ServerPlayerState, now: number): boolean {
    return canAttackPlayer(attacker.pkMode, resolvePkNameColor(victim.pkPoints, victim.grayUntilMs, now));
}

export function extractSkillToggles(input: any): Partial<Record<SkillId, boolean>> | undefined {
    const raw = input?.skillToggles;
    if (!raw || typeof raw !== 'object') return undefined;
    const out: Partial<Record<SkillId, boolean>> = {};
    for (const id of ['gongsha', 'cisha', 'liehuo', 'kaitian', 'zhuri'] as const) {
        if (typeof raw[id] === 'boolean') out[id] = raw[id];
    }
    return out;
}

export function applySkillTogglesToStats(
    profileStats: FieldCombatStatsPayload,
    toggles: Partial<Record<SkillId, boolean>>
): FieldCombatStatsPayload {
    return {
        ...profileStats,
        skills: {
            gongsha: toggles.gongsha === false ? 0 : profileStats.skills.gongsha,
            cisha: toggles.cisha === false ? 0 : profileStats.skills.cisha,
            liehuo: toggles.liehuo === false ? 0 : profileStats.skills.liehuo,
            kaitian: toggles.kaitian === false ? 0 : profileStats.skills.kaitian,
            zhuri: toggles.zhuri === false ? 0 : profileStats.skills.zhuri,
        },
    };
}

export function roundCoord2(v: number): number {
    return Math.round(v * 10) / 10;
}

export function inFieldEnterAoi(ax: number, ay: number, bx: number, by: number): boolean {
    return (
        Math.abs(ax - bx) <= FIELD_AOI_ENTER_HALF_X &&
        Math.abs(ay - by) <= FIELD_AOI_ENTER_HALF_Y
    );
}

export function inFieldLeaveAoi(ax: number, ay: number, bx: number, by: number): boolean {
    return (
        Math.abs(ax - bx) <= FIELD_AOI_LEAVE_HALF_X &&
        Math.abs(ay - by) <= FIELD_AOI_LEAVE_HALF_Y
    );
}

export function inFieldMonsterAoi(ax: number, ay: number, bx: number, by: number): boolean {
    return (
        Math.abs(ax - bx) <= FIELD_MONSTER_AOI_HALF_X &&
        Math.abs(ay - by) <= FIELD_MONSTER_AOI_HALF_Y
    );
}

export function passiveTriggerChanceBps(skillId: 'gongsha' | 'cisha', level: number): number {
    if (level <= 0) return 0;
    const row = skillConfigIndex.get(`${skillId}:${level}`);
    const chance = Number(row?.triggerChanceBps);
    if (Number.isFinite(chance) && chance >= 0) {
        return Math.min(10000, Math.floor(chance));
    }
    return 10000;
}

export function toPlayerSnapshot(p: ServerPlayerState, now = Date.now()): FieldPlayerSnapshot {
    return {
        userId: p.userId,
        slot:p.slot,
        nickname: p.nickname,
        paralysisRemainingMs: Math.max(0,(p.paralyzedUntil ?? 0)-now),
        level: p.level,
        x: p.x,
        y: p.y,
        facing: p.facing,
        moving: p.moving,
        outfitId: p.outfitId,
        weaponId: p.weaponId,
        hp: p.hp,
        maxHp: p.maxHp,
        dead: p.dead,
        pkMode: p.pkMode,
        pkPoints: p.pkPoints,
        nameColor: resolvePkNameColor(p.pkPoints, p.grayUntilMs, now),
    };
}

export function toGroundDropSnapshot(drop: ServerGroundDrop): FieldGroundDropSnapshot {
    return {
        dropId: drop.dropId,
        catalogId: drop.instance.catalogId,
        name: drop.name,
        x: drop.x,
        y: drop.y,
        enhancement: drop.instance.enhancement,
        expiresAtMs: drop.expiresAtMs,
        ...(drop.victimName ? { victimName: drop.victimName } : {}),
    };
}

export function toMonsterSnapshot(
    m: ServerMonsterState,
    now: number,
    owner: ServerPlayerState | null
): FieldMonsterSnapshot {
    return {
        id: m.id,
        spawnId: m.spawnId,
        paralysisRemainingMs: Math.max(0,(m.paralyzedUntil ?? 0)-now),
        kind: m.kind,
        x: Math.round(m.x * 1000) / 1000,
        y: Math.round(m.y * 1000) / 1000,
        facing: m.facing,
        state: m.hp <= 0 ? 'die' : m.state,
        hp: m.hp,
        maxHp: m.maxHp,
        ...(m.deathPosition ? { deathPosition: { ...m.deathPosition } } : {}),
        respawnRemainingMs: m.hp <= 0 ? Math.max(0, m.respawnAt - now) : 0,
        ownerUserId: owner ? owner.userId : 0,
        ownerName: owner ? owner.nickname : '',
    };
}

export function resolveSkillConfig(skillId: 'kaitian' | 'zhuri' | 'liehuo', level: number): {
    multiplier: number;
    cooldownMs: number;
    range: number;
} {
    const base = ACTIVE_SKILLS[skillId];
    const row = skillConfigIndex.get(`${skillId}:${level}`);
    return {
        multiplier: Number(row?.damageMultiplierBps) || base.multiplier,
        cooldownMs: Number(row?.cooldownMs) || base.cooldownMs,
        range: base.range,
    };
}
