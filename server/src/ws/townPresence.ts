import { rememberPosition } from '../services/positionWriter';
import {checkedSequence,acceptMovement} from './playerPacing';
import {RoomSlots} from './worldIndex';
import {WorldIndex,visibleCandidates} from './worldIndex';
import fs from 'node:fs';
import path from 'node:path';
import type { MapConfig } from '../../../Project/assets/scripts/core/Battle';
import {
    HERO_COLLISION_RADIUS,
    mengzhongNpcFootprints,
    resolveNonOverlappingPlayerSpawn,
    resolvePlayerMoveCollision,
    segmentFitsGrid,
} from '../../../Project/assets/scripts/core/MapTerrain';
import { actorBatchPeriod, collectMovement, forgetMovement, movementDue, publishMovement, sendTownBatch, visibleMoves } from './ActorMovement';
import {
    loadAuthoritativeRoleProfile,
    persistAuthoritativePkPoints,
} from '../services/roleService';
import type { AuthoritativeCombatProfile } from '../services/roleValidator';
import {
    computePkDecay,
    PkNameColor,
    resolvePkNameColor,
    sanitizePkPoints,
} from '../../../Project/assets/scripts/core/PkRules';
import { pkRuntimeState } from './pkRuntimeState';
import { wsHub } from './wsHub';
import { refillMovement, limitMovement, cancelPendingMove, disposeMoveBuffer, updatePositionCorrection, moveBuffer, type MoveBuffer, pacingWarnings, type PacingWarnings } from './playerPacing';

export const TOWN_MAP_ID = 'mengzhong';
const TOWN_COORD_LIMIT = 76;
const SERVER_MOVE_COLLISION_TOLERANCE = 0.02;
const SERVER_SELF_CORRECTION_THRESHOLD = 0.05;
const DEFAULT_HERO_MOVE_SPEED = 4.6;
/** Rectangular viewport AOI matching phone viewport (14.6x26) + margin. */
const TOWN_AOI_ENTER_HALF_X = 11.5;
const TOWN_AOI_ENTER_HALF_Y = 17.5;
const TOWN_AOI_LEAVE_HALF_X = 13.5;
const TOWN_AOI_LEAVE_HALF_Y = 19.5;
const TOWN_SCHEDULER_TICK_MS = 80;

import { GAME_DATA_ROOT } from '../utils/paths';

const DATA_ROOT = GAME_DATA_ROOT;
const townMapConfig = JSON.parse(
    fs.readFileSync(path.join(DATA_ROOT, 'maps/mengzhong.json'), 'utf8').replace(/^\uFEFF/, '')
) as MapConfig;
const townNpcFootprints = mengzhongNpcFootprints(townMapConfig);

import type {TownPlayerSnapshot} from '../../../Project/assets/scripts/core/TownPresenceTypes';
export type {TownPlayerSnapshot} from '../../../Project/assets/scripts/core/TownPresenceTypes';

interface TownPlayerState extends TownPlayerSnapshot {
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
    knownProfilePeers: Set<number>;
    pkPoints: number;
    grayUntilMs: number;
    lastPkDecayAt: number;
    persistedPkPoints: number;
}

export interface TownEnterInput {
    mapId?: unknown;
    x?: unknown;
    y?: unknown;
    facing?: unknown;
    moving?: unknown;
    outfitId?: unknown;
    weaponId?: unknown;
    level?: unknown;
}

export interface TownMoveInput {
    x?: unknown;
    y?: unknown;
    facing?: unknown;
    moving?: unknown;
    cseq?: unknown;
}

export interface TownStateInput {
    outfitId?: unknown;
    weaponId?: unknown;
    level?: unknown;
}

function sanitizeCoord(value: unknown, fallback = 0): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    const clamped = Math.max(-TOWN_COORD_LIMIT, Math.min(TOWN_COORD_LIMIT, num));
    return Math.round(clamped * 1000) / 1000;
}

function sanitizeFacing(value: unknown, fallback: 1 | -1 = 1): 1 | -1 {
    const num = Number(value);
    if (num < 0) return -1;
    if (num > 0) return 1;
    return fallback;
}

function sanitizeNickname(value: unknown, userId: number): string {
    const clean = typeof value === 'string' ? value.trim().slice(0, 32) : '';
    return clean || `少侠_${userId}`;
}

function roundCoord1(v: number): number {
    return Math.round(v * 10) / 10;
}

function inTownEnterAoi(ax: number, ay: number, bx: number, by: number): boolean {
    return Math.abs(ax - bx) <= TOWN_AOI_ENTER_HALF_X && Math.abs(ay - by) <= TOWN_AOI_ENTER_HALF_Y;
}

function inTownLeaveAoi(ax: number, ay: number, bx: number, by: number): boolean {
    return Math.abs(ax - bx) <= TOWN_AOI_LEAVE_HALF_X && Math.abs(ay - by) <= TOWN_AOI_LEAVE_HALF_Y;
}

function toSnapshot(state: TownPlayerState, now = Date.now()): TownPlayerSnapshot {
    return {
        userId: state.userId,
        slot:state.slot,
        nickname: state.nickname,
        level: state.level,
        x: state.x,
        y: state.y,
        facing: state.facing,
        moving: state.moving,
        outfitId: state.outfitId,
        weaponId: state.weaponId,
        pkPoints: state.pkPoints,
        nameColor: resolvePkNameColor(state.pkPoints, state.grayUntilMs, now),
    };
}

class TownPresenceManager {
    private readonly slots=new RoomSlots();
    private readonly players = new Map<number, TownPlayerState>();
    private readonly playerIndex=new WorldIndex<TownPlayerState>();
    private readonly enterTickets = new Map<number, number>();
    private batchTimer: ReturnType<typeof setInterval> | null = null;
    private lastFlushAt = 0;

    private ensureBatchTimer(): void {
        if (this.batchTimer || this.players.size === 0) return;
        this.batchTimer = setInterval(() => this.flushPendingMoves(), TOWN_SCHEDULER_TICK_MS);
        this.batchTimer.unref?.();
    }

    private aoiCellOf(x: number, y: number): string {
        // Cell width (2) must satisfy 2 * cell < enterMargin (11.5 - 7.3 = 4.2) so two movers
        // cannot enter each other's viewport without at least one crossing a cell boundary.
        return `${Math.floor(x / 2)},${Math.floor(y / 2)}`;
    }

    private sendPeerEnter(viewer: TownPlayerState, peer: TownPlayerState): void {
        const useCache =
            viewer.knownProfilePeers.has(peer.userId) && wsHub.supportsBinary(viewer.userId);
        if (useCache) {
            wsHub.sendToUser(viewer.userId, {
                type: 'town.peer.in',
                u: peer.userId,
                slot:peer.slot,
                x: roundCoord1(peer.x),
                y: roundCoord1(peer.y),
                f: peer.facing,
                m: peer.moving ? 1 : 0,
                nc: resolvePkNameColor(peer.pkPoints, peer.grayUntilMs, Date.now()),
            });
        } else {
            viewer.knownProfilePeers.add(peer.userId);
            wsHub.sendToUser(viewer.userId, {
                type: 'town.player.join',
                mapId: TOWN_MAP_ID,
                player: toSnapshot(peer),
            });
        }
    }

    private sendPeerLeave(viewerId: number, peerId: number): void {
        wsHub.sendToUser(viewerId, {
            type: 'town.player.leave',
            mapId: TOWN_MAP_ID,
            userId: peerId,
        });
    }

    private reconcileAoiForPlayer(mover: TownPlayerState): void {
        if (this.players.size <= 1) return;
        this.playerIndex.update(mover);
        const nextCell = this.aoiCellOf(mover.x, mover.y);
        if (nextCell === mover.aoiCellKey) return;
        mover.aoiCellKey = nextCell;

        for (const peer of visibleCandidates(this.playerIndex,this.players,mover)) {
            if (peer.userId === mover.userId) continue;
            const seesPeer = mover.visiblePeers.has(peer.userId);
            if (!seesPeer) {
                if (inTownEnterAoi(mover.x, mover.y, peer.x, peer.y)) {
                    mover.visiblePeers.add(peer.userId);
                    this.sendPeerEnter(mover, peer);
                    if (!peer.visiblePeers.has(mover.userId)) {
                        peer.visiblePeers.add(mover.userId);
                        this.sendPeerEnter(peer, mover);
                    }
                }
            } else if (!inTownLeaveAoi(mover.x, mover.y, peer.x, peer.y)) {
                mover.visiblePeers.delete(peer.userId);
                forgetMovement(mover,peer.userId);
                forgetMovement(peer,mover.userId);
                this.sendPeerLeave(mover.userId, peer.userId);
                if (peer.visiblePeers.delete(mover.userId)) {
                    this.sendPeerLeave(peer.userId, mover.userId);
                }
            }
        }
    }

    private flushPendingMoves(): void {
        if (this.players.size === 0) {
            if (this.batchTimer) {
                clearInterval(this.batchTimer);
                this.batchTimer = null;
            }
            return;
        }
        const now = Date.now();
        let urgent = false;
        let hasPending = false;
        let maxVisible = 0;
        for (const p of this.players.values()) {
            let colorDirty = false;
            let pkPointsDirty = false;
            if (p.grayUntilMs > 0 && now >= p.grayUntilMs) {
                const prevColor = resolvePkNameColor(p.pkPoints, p.grayUntilMs, p.grayUntilMs - 1);
                p.grayUntilMs = 0;
                pkRuntimeState.clearGray(p.userId);
                const nextColor = resolvePkNameColor(p.pkPoints, 0, now);
                if (nextColor !== prevColor) colorDirty = true;
            }
            if (p.pkPoints > 0) {
                const prevColor = resolvePkNameColor(p.pkPoints, p.grayUntilMs, now);
                const decayed = computePkDecay(p.pkPoints, p.lastPkDecayAt, now);
                if (decayed.decayed > 0) {
                    p.pkPoints = decayed.pkPoints;
                    p.lastPkDecayAt = decayed.lastDecayAt;
                    pkPointsDirty = true;
                    const nextColor = resolvePkNameColor(p.pkPoints, p.grayUntilMs, now);
                    if (nextColor !== prevColor) colorDirty = true;
                    if (
                        nextColor !== prevColor ||
                        p.pkPoints === 0 ||
                        p.persistedPkPoints - p.pkPoints >= 10
                    ) {
                        this.flushPkPoints(p);
                    }
                }
            }
            if (colorDirty) {
                this.broadcastUpdate(p, true);
            } else if (pkPointsDirty) {
                this.broadcastUpdate(p, true, true);
            }
            if (p.visiblePeers.size > maxVisible) maxVisible = p.visiblePeers.size;
            if (p.pendingMoveBroadcast) {
                hasPending = true;
                if (movementDue(p,now)) urgent = true;
            }
        }
        if (!hasPending) return;
        const regular = now-this.lastFlushAt >= actorBatchPeriod(maxVisible,wsHub.getBandwidthLoadLevel());
        if (!urgent && !regular) return;
        if (regular) this.lastFlushAt=now;
        const moves=collectMovement(this.players,now,regular);
        for (const viewer of this.players.values()) {
            if(!viewer.visiblePeers.size)continue;
            const mv=visibleMoves(this.players,viewer,moves);
            if(mv.length)sendTownBatch(this.players,viewer.userId,mv,wsHub.getBandwidthLoadLevel()<2 && mv.some(t=>!t[4])?1:2);
        }
    }

    get count(): number {
        return this.players.size;
    }

    has(userId: number): boolean {
        return this.players.has(userId);
    }

    getAuthoritativePosition(userId: number): { x: number; y: number } | null {
        const state = this.players.get(userId);
        return state ? { x: state.x, y: state.y } : null;
    }

    memberIds(): number[] {
        return [...this.players.keys()];
    }

    async enter(
        userId: number,
        nickname: string,
        input: TownEnterInput,
        isStillValid?: () => boolean
    ): Promise<{ entered: boolean; clearedFieldHp: boolean }> {
        const mapId = typeof input.mapId === 'string' ? input.mapId.trim() : TOWN_MAP_ID;
        if (mapId !== TOWN_MAP_ID) {
            this.leave(userId);
            return { entered: false, clearedFieldHp: false };
        }

        const ticket = (this.enterTickets.get(userId) ?? 0) + 1;
        this.enterTickets.set(userId, ticket);

        const authRole = await loadAuthoritativeRoleProfile(userId);
        if (this.enterTickets.get(userId) !== ticket || (isStillValid && !isStillValid())) {
            return { entered: false, clearedFieldHp: false };
        }

        const authInTown = authRole?.mapId === TOWN_MAP_ID;
        const enforceStrictMap =
            process.env.STRICT_FIELD_ENTRY === 'true' ||
            (process.env.NODE_ENV === 'production' && process.env.STRICT_FIELD_ENTRY !== 'false');
        if (enforceStrictMap && authRole && !authInTown && !authRole.profile.pendingDefeat) {
            this.leave(userId);
            wsHub.sendToUser(userId, {
                type: 'error',
                code: 'MAP_ACCESS_DENIED',
                message: '请通过合法回城入口返回盟重土城',
            });
            return { entered: false, clearedFieldHp: false };
        }

        const existing = this.players.get(userId);
        const defaultSpawn = townMapConfig.heroSpawn ?? { x: 0, y: -1.6 };
        const requestedX = sanitizeCoord(input.x, existing?.x ?? defaultSpawn.x);
        const requestedY = sanitizeCoord(input.y, existing?.y ?? defaultSpawn.y);

        const otherBodies: Array<{ id: number; x: number; y: number; radius: number }> = [];
        for (const [otherId, otherState] of this.players.entries()) {
            if (otherId !== userId) {
                otherBodies.push({
                    id: otherId,
                    x: otherState.x,
                    y: otherState.y,
                    radius: HERO_COLLISION_RADIUS,
                });
            }
        }

        const spawned = resolveNonOverlappingPlayerSpawn(
            townMapConfig,
            existing ?? (authInTown ? { x: authRole.posX, y: authRole.posY } : defaultSpawn),
            otherBodies,
            {
                radius: HERO_COLLISION_RADIUS,
                extraObstacles: townNpcFootprints,
            }
        );

        const moveSpeed = authRole?.profile.moveSpeed ?? existing?.moveSpeed ?? DEFAULT_HERO_MOVE_SPEED;
        const now = Date.now();
        const initialPk = existing
            ? {
                  pkPoints: sanitizePkPoints(existing.pkPoints),
                  persistedPkPoints: sanitizePkPoints(existing.persistedPkPoints),
                  lastPkDecayAt: existing.lastPkDecayAt,
              }
            : pkRuntimeState.resolveOnEnter(userId, authRole?.profile.pkPoints ?? 0, now);
        const initialGrayUntil = existing
            ? existing.grayUntilMs
            : pkRuntimeState.getActiveGrayUntil(userId, now);
        const state: TownPlayerState = {
            slot:existing?.slot??this.slots.allocate(),
            userId,
            nickname: sanitizeNickname(nickname, userId),
            level: authRole?.profile.level ?? existing?.level ?? 1,
            x: sanitizeCoord(spawned.x, defaultSpawn.x),
            y: sanitizeCoord(spawned.y, defaultSpawn.y),
            facing: sanitizeFacing(input.facing, existing?.facing ?? 1),
            moving: Boolean(input.moving),
            outfitId: authRole?.profile.outfitId ?? existing?.outfitId ?? '',
            weaponId: authRole?.profile.weaponId ?? existing?.weaponId ?? '',
            seq: (existing?.seq ?? 0) + 1,
            lastMoveBroadcastAt: now,
            lastMoveCheckAt: now,
            moveSpeed,
            moveAllowance: 0,
            moveBuffer: moveBuffer(),
            warnings: existing?.warnings ?? pacingWarnings(),
            pendingMoveBroadcast: false,
            aoiCellKey: this.aoiCellOf(
                sanitizeCoord(spawned.x, defaultSpawn.x),
                sanitizeCoord(spawned.y, defaultSpawn.y)
            ),
            visiblePeers: new Set<number>(),
            knownProfilePeers: new Set<number>(),
            pkPoints: initialPk.pkPoints,
            grayUntilMs: initialGrayUntil,
            lastPkDecayAt: initialPk.lastPkDecayAt,
            persistedPkPoints: initialPk.persistedPkPoints,
        };

        if (existing) disposeMoveBuffer(existing.moveBuffer);
        this.playerIndex.remove(this.players.get(userId));
        this.players.set(userId, state);
        this.playerIndex.update(state);
        this.ensureBatchTimer();

        const others: TownPlayerSnapshot[] = [];
        const visibleNotifyIds: number[] = [];
        for (const [otherId, otherState] of this.players.entries()) {
            if (otherId === userId) continue;
            if (inTownEnterAoi(state.x, state.y, otherState.x, otherState.y)) {
                state.visiblePeers.add(otherId);
                state.knownProfilePeers.add(otherId);
                others.push(toSnapshot(otherState));
                otherState.visiblePeers.add(userId);
                otherState.knownProfilePeers.add(userId);
                visibleNotifyIds.push(otherId);
            } else {
                otherState.knownProfilePeers.delete(userId);
                if (otherState.visiblePeers.delete(userId)) {
                    this.sendPeerLeave(otherId, userId);
                }
            }
        }

        wsHub.sendToUser(userId, {
            type: 'town.snapshot',
            mapId: TOWN_MAP_ID,
            self: {
                x: state.x,
                y: state.y,
                pkPoints: state.pkPoints,
                nameColor: resolvePkNameColor(state.pkPoints, state.grayUntilMs, now),
                adjusted:
                    spawned.adjusted ||
                    Math.hypot(state.x - requestedX, state.y - requestedY) > 0.01,
            },
            players: others,
        });

        if (visibleNotifyIds.length > 0) {
            wsHub.broadcastToUsers(
                visibleNotifyIds,
                {
                    type: 'town.player.join',
                    mapId: TOWN_MAP_ID,
                    player: toSnapshot(state),
                },
                userId
            );
        }
        return { entered: true, clearedFieldHp: authInTown };
    }

    move(userId: number, input: TownMoveInput, retry = false): void {
        const state = this.players.get(userId);
        if (!state) return;

        const now = Date.now();
        const clientSeq = checkedSequence(input.cseq);
        if(!retry&&!acceptMovement(state.moveBuffer,userId,clientSeq,now))return;
        cancelPendingMove(state.moveBuffer);
        const requestedX = sanitizeCoord(input.x, state.x);
        const requestedY = sanitizeCoord(input.y, state.y);
        const distance = Math.hypot(requestedX - state.x, requestedY - state.y);
        const limit = limitMovement(state, distance, requestedX, requestedY, now, TOWN_MAP_ID, retry);
        let rawX = sanitizeCoord(state.x + (requestedX - state.x) * limit.scale, state.x);
        let rawY = sanitizeCoord(state.y + (requestedY - state.y) * limit.scale, state.y);
        let blockedByWall = false;

        if (
            townMapConfig.collisionGrid &&
            Math.hypot(rawX - state.x, rawY - state.y) > 0.45 &&
            !segmentFitsGrid(
                townMapConfig.collisionGrid,
                { x: state.x, y: state.y },
                { x: rawX, y: rawY }
            )
        ) {
            // Binary-search furthest unblocked point along segment to block wall-blinking
            let lo = 0;
            let hi = 1;
            for (let iter = 0; iter < 6; iter++) {
                const mid = (lo + hi) * 0.5;
                const cand = {
                    x: state.x + (rawX - state.x) * mid,
                    y: state.y + (rawY - state.y) * mid,
                };
                if (segmentFitsGrid(townMapConfig.collisionGrid, { x: state.x, y: state.y }, cand)) {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            rawX = sanitizeCoord(state.x + (rawX - state.x) * lo, state.x);
            rawY = sanitizeCoord(state.y + (rawY - state.y) * lo, state.y);
            blockedByWall = true;
        }

        const otherBodies: Array<{ id: number; x: number; y: number; radius: number }> = [];
        const nearbyLimit = HERO_COLLISION_RADIUS * 2 + Math.hypot(rawX - state.x, rawY - state.y) + 1.5;
        const nearbyLimitSq = nearbyLimit * nearbyLimit;
        for (const otherState of this.playerIndex.near(state.x,state.y,Math.sqrt(nearbyLimitSq))) {
            const otherId=otherState.userId;
            if (otherId !== userId) {
                const odx = otherState.x - state.x;
                const ody = otherState.y - state.y;
                if (odx * odx + ody * ody <= nearbyLimitSq) {
                    otherBodies.push({
                        id: otherId,
                        x: otherState.x,
                        y: otherState.y,
                        radius: HERO_COLLISION_RADIUS,
                    });
                }
            }
        }

        const resolved = resolvePlayerMoveCollision(
            townMapConfig,
            { x: state.x, y: state.y },
            { x: rawX, y: rawY },
            otherBodies,
            {
                radius: HERO_COLLISION_RADIUS,
                extraObstacles: townNpcFootprints,
                tolerance: SERVER_MOVE_COLLISION_TOLERANCE,
            }
        );
        const nextX = sanitizeCoord(resolved.x, state.x);
        const nextY = sanitizeCoord(resolved.y, state.y);
        const actualMoved = Math.hypot(nextX - state.x, nextY - state.y);
        state.moveAllowance -= actualMoved;

        const nextFacing = sanitizeFacing(input.facing, state.facing);
        const nextMoving = Boolean(input.moving);
        const collision = blockedByWall || Math.hypot(nextX - rawX, nextY - rawY) >= SERVER_SELF_CORRECTION_THRESHOLD;
        const remaining = Math.hypot(nextX - requestedX, nextY - requestedY);
        const defer = !retry && !collision && limit.waitMs > 0;
        if (defer && !nextMoving && remaining >= 0.001) {
            state.moveBuffer.timer = setTimeout(() => {
                state.moveBuffer.timer = null;
                this.move(userId, { x: requestedX, y: requestedY, facing: nextFacing, moving: nextMoving, cseq: clientSeq }, true);
            }, limit.waitMs);
        }
        const corrected = collision || (!defer && remaining >= SERVER_SELF_CORRECTION_THRESHOLD);

        const edge=state.moving!==nextMoving || nextFacing!==state.facing;
        const dx=nextX-state.x,dy=nextY-state.y;
        const changed =
            nextX !== state.x ||
            nextY !== state.y ||
            nextFacing !== state.facing ||
            nextMoving !== state.moving;

        if (changed) {
            if (nextX !== state.x || nextY !== state.y) {
                rememberPosition(userId, wsHub.sessionFor(userId), TOWN_MAP_ID, nextX, nextY);
            }
            state.x = nextX;
            state.y = nextY;
            state.facing = nextFacing;
            state.moving = nextMoving;
            this.reconcileAoiForPlayer(state);
            if (corrected) state.seq += 1;
        }

        updatePositionCorrection(state.moveBuffer, now, corrected ? () => {
            wsHub.sendToUser(userId, {
                type: 'town.position',
                mapId: TOWN_MAP_ID,
                x: roundCoord1(state.x),
                y: roundCoord1(state.y),
                seq: state.seq,
                ...(clientSeq !== undefined ? { cseq: clientSeq } : {}),
            });
        } : null, nextMoving&&wsHub.getBandwidthLoadLevel()>0);
        if (!changed) return;

        if (!corrected) state.seq++;
        publishMovement(this.players,state,now,edge,dx,dy,true);
    }

    /** Refresh appearance/level strictly from server-authoritative role DB state (never trusting client payload). */
    async updateState(userId: number, _input?: TownStateInput): Promise<void> {
        const state = this.players.get(userId);
        if (!state) return;
        const authRole = await loadAuthoritativeRoleProfile(userId);
        if (!authRole) return;
        this.refreshAuthoritativeProfile(userId, authRole.profile);
    }

    refreshAuthoritativeProfile(userId: number, profile: AuthoritativeCombatProfile): void {
        const state = this.players.get(userId);
        if (!state) return;
        const changed =
            state.level !== profile.level ||
            state.outfitId !== profile.outfitId ||
            state.weaponId !== profile.weaponId;
        state.level = profile.level;
        state.outfitId = profile.outfitId;
        state.weaponId = profile.weaponId;
        refillMovement(state, Date.now());
        state.moveSpeed = profile.moveSpeed;
        if (changed) {
            this.broadcastUpdate(state);
        }
    }

    updateNickname(userId: number, nickname: string): void {
        const state = this.players.get(userId);
        if (!state) return;
        const clean = sanitizeNickname(nickname, userId);
        if (clean === state.nickname) return;
        state.nickname = clean;
        this.broadcastUpdate(state);
    }

    leave(userId: number): void {
        this.enterTickets.delete(userId);
        const leaving = this.players.get(userId);
        if (!leaving) return;
        pkRuntimeState.rememberOnLeave(
            leaving.userId,
            leaving.pkPoints,
            leaving.persistedPkPoints,
            leaving.lastPkDecayAt,
            Date.now()
        );
        this.flushPkPoints(leaving);
        disposeMoveBuffer(leaving.moveBuffer);
        this.playerIndex.remove(this.players.get(userId));
        this.slots.release(this.players.get(userId)?.slot);
        this.players.delete(userId);
        if (this.players.size === 0 && this.batchTimer) {
            clearInterval(this.batchTimer);
            this.batchTimer = null;
        }
        const notifyIds: number[] = [];
        for (const [otherId, other] of this.players.entries()) {
            other.knownProfilePeers.delete(userId);
            if (other.visiblePeers.delete(userId)) {
                forgetMovement(other,userId);
                notifyIds.push(otherId);
            }
        }
        if (notifyIds.length > 0) {
            wsHub.broadcastToUsers(
                notifyIds,
                {
                    type: 'town.player.leave',
                    mapId: TOWN_MAP_ID,
                    userId,
                },
                userId
            );
        }
    }

    clear(): void {
        if (this.batchTimer) {
            clearInterval(this.batchTimer);
            this.batchTimer = null;
        }
        for (const player of this.players.values()) disposeMoveBuffer(player.moveBuffer);
        this.playerIndex.clear();
        this.slots.reset();
        this.players.clear();
        this.enterTickets.clear();
    }

    private flushPkPoints(state: TownPlayerState): void {
        const targetPk = state.pkPoints;
        if (targetPk === state.persistedPkPoints) return;
        state.persistedPkPoints = targetPk;
        void persistAuthoritativePkPoints(state.userId, targetPk)
            .then(synced => {
                if (synced) {
                    wsHub.sendToUser(state.userId, {
                        type: 'role.delta',
                        saveRevision: synced.saveRevision,
                        economyDelta: synced.economyDelta,
                    });
                }
            })
            .catch(() => {});
    }

    private broadcastUpdate(state: TownPlayerState, includeSelf = false, selfOnly = false): void {
        const payload = {
            type: 'town.player.update',
            mapId: TOWN_MAP_ID,
            userId: state.userId,
            nickname: state.nickname,
            level: state.level,
            outfitId: state.outfitId,
            weaponId: state.weaponId,
            pkPoints: state.pkPoints,
            nameColor: resolvePkNameColor(state.pkPoints, state.grayUntilMs, Date.now()),
        };
        if (includeSelf || selfOnly) {
            wsHub.sendToUser(state.userId, payload);
        }
        if (selfOnly) return;
        const notifyIds: number[] = [];
        for (const [otherId, other] of this.players.entries()) {
            if (otherId === state.userId) continue;
            if (other.visiblePeers.has(state.userId)) {
                notifyIds.push(otherId);
            } else {
                // Force fresh profile push next time they enter AOI.
                other.knownProfilePeers.delete(state.userId);
            }
        }
        if (notifyIds.length > 0) {
            wsHub.broadcastToUsers(notifyIds, payload, state.userId);
        }
    }
}

export const townPresence = new TownPresenceManager();
