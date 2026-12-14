import { BOSS_HOME_ID } from '../../../Project/assets/scripts/core/BossHome';
import { publishMovement, resetMoveRecipients } from './ActorMovement';
import { clearDuel } from './PkSync';
import { rememberPosition } from '../services/positionWriter';
import {
    distance,
    Point
} from '../../../Project/assets/scripts/core/Battle';
import {
    canPlayerStandAt,
    HERO_COLLISION_RADIUS,
    resolvePlayerMoveCollision,
    segmentFitsGrid
} from '../../../Project/assets/scripts/core/MapTerrain';
import {
    monsterMovementObstacles,
    isStationaryMonster
} from '../../../Project/assets/scripts/core/MonsterConfig';
import {
    MONSTER_TEMPLATES
} from '../../../Project/assets/scripts/core/MonsterTemplates';
import { PARALYSIS_TRAVEL_MESSAGE } from '../../../Project/assets/scripts/core/ParalysisRing';
import {
    wrapSeq16,
    type BinaryMoveTuple
} from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import {
    csprngFloat
} from '../services/roleValidator';
import { acceptMovement,cancelPendingMove,checkedSequence,disposeMoveBuffer,limitMovement,moveBuffer,updatePositionCorrection } from './playerPacing';
import { wsHub } from './wsHub';


import { roundCoord2,sanitizeCoord,sanitizeFacing,SERVER_MOVE_COLLISION_TOLERANCE,SERVER_SELF_CORRECTION_THRESHOLD,ServerMonsterState } from './fieldModel';
import type { FieldRoom } from './fieldRoom';

export function move(this: FieldRoom, userId: number, input: any, retry = false): void {
    const state = this.players.get(userId);
    if (!state || state.dead || state.hp <= 0) return;

    const now = Date.now();
    if ((state.paralyzedUntil ?? 0) > now) return;
    const clientSeq = checkedSequence(input?.cseq);
    if(!retry&&!acceptMovement(state.moveBuffer,userId,clientSeq,now))return;
    cancelPendingMove(state.moveBuffer);
    const requestedX = sanitizeCoord(input.x, this.coordLimitX, state.x);
    const requestedY = sanitizeCoord(input.y, this.coordLimitY, state.y);
    const distance = Math.hypot(requestedX - state.x, requestedY - state.y);
    const limit = limitMovement(state, distance, requestedX, requestedY, now, this.meta.id, retry);
    let rawX = sanitizeCoord(state.x + (requestedX - state.x) * limit.scale, this.coordLimitX, state.x);
    let rawY = sanitizeCoord(state.y + (requestedY - state.y) * limit.scale, this.coordLimitY, state.y);
    let blockedByWall = false;

    const grid = this.meta.config.collisionGrid;
    if (
        grid &&
        Math.hypot(rawX - state.x, rawY - state.y) > 0.45 &&
        !segmentFitsGrid(grid, { x: state.x, y: state.y }, { x: rawX, y: rawY })
    ) {
        let lo = 0;
        let hi = 1;
        for (let iter = 0; iter < 6; iter++) {
            const mid = (lo + hi) * 0.5;
            const cand = {
                x: state.x + (rawX - state.x) * mid,
                y: state.y + (rawY - state.y) * mid,
            };
            if (segmentFitsGrid(grid, { x: state.x, y: state.y }, cand)) {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        rawX = sanitizeCoord(state.x + (rawX - state.x) * lo, this.coordLimitX, state.x);
        rawY = sanitizeCoord(state.y + (rawY - state.y) * lo, this.coordLimitY, state.y);
        blockedByWall = true;
    }

    const nextMoving = Boolean(input?.moving);
    const stationaryStop =
        !nextMoving && !retry && limit.scale === 1 && !blockedByWall && Math.hypot(rawX - state.x, rawY - state.y) < 0.06;
    const peers = stationaryStop
        ? []
        : this.otherPlayerBodies(userId, {
              x: state.x,
              y: state.y,
              maxDist: HERO_COLLISION_RADIUS * 2 + Math.hypot(rawX - state.x, rawY - state.y) + 1.5,
          });

    // Match the client's central and coil blockers around each fire dragon.
    const fixedBodies: Array<Point & {radius:number}> = [];
    if (!stationaryStop && (this.meta.id === 'scorchingCanyon' || this.meta.id === BOSS_HOME_ID)) {
        for (const m of this.monsters.values()) {
            if (m.hp > 0 && isStationaryMonster(m.kind)) {
                fixedBodies.push(...monsterMovementObstacles(m,HERO_COLLISION_RADIUS));
            }
        }
    }
    const resolved = stationaryStop
        ? { x: state.x, y: state.y }
        : resolvePlayerMoveCollision(
              this.meta.config,
              { x: state.x, y: state.y },
              { x: rawX, y: rawY },
              peers,
              {
                  radius: HERO_COLLISION_RADIUS,
                  tolerance: SERVER_MOVE_COLLISION_TOLERANCE,
                  extraObstacles: fixedBodies,
              }
          );

    const nextX = sanitizeCoord(resolved.x, this.coordLimitX, state.x);
    const nextY = sanitizeCoord(resolved.y, this.coordLimitY, state.y);
    const actualMoved = Math.hypot(nextX - state.x, nextY - state.y);
    state.moveAllowance -= actualMoved;

    const nextFacing = sanitizeFacing(input?.facing, state.facing);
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

    const edge = state.moving !== nextMoving || nextFacing !== state.facing;
    const dx=nextX-state.x,dy=nextY-state.y;
    const changed =
        nextX !== state.x ||
        nextY !== state.y ||
        nextFacing !== state.facing ||
        nextMoving !== state.moving;

    if (changed) {
        if (nextX !== state.x || nextY !== state.y) {
            rememberPosition(userId, wsHub.sessionFor(userId), this.isMultiplayer ? 'multi:' + this.meta.id : this.meta.id, nextX, nextY);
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
            type: 'field.position',
            mapId: this.meta.id,
            x: roundCoord2(state.x),
            y: roundCoord2(state.y),
            seq: state.seq,
            ...(clientSeq !== undefined ? { cseq: clientSeq } : {}),
        });
    } : null, nextMoving&&wsHub.getBandwidthLoadLevel()>0);
    if (!changed) return;

    if (!this.isMultiplayer) return;
    if (!corrected) state.seq++;
    publishMovement(this.players,state,now,edge,dx,dy,false);
}

/** Purely pick and validate a random scroll destination without mutating room state. */
export function pickRandomScrollDestination(this: FieldRoom, userId: number): Point {
    const state = this.players.get(userId);
    if (!state || state.dead || state.hp <= 0) {
        throw new Error('当前状态无法使用随机卷轴');
    }
    if ((state.paralyzedUntil ?? 0) > Date.now()) throw new Error(PARALYSIS_TRAVEL_MESSAGE.random);
    const map = this.meta.config;
    const radius = HERO_COLLISION_RADIUS + 0.35;
    const limitX = map.width / 2 - Math.min(11, map.width / 3);
    const limitY = map.height / 2 - Math.min(18, map.height / 3);
    const livingMonsters: ServerMonsterState[] = [];
    for (const m of this.monsters.values()) {
        if (m.hp > 0) livingMonsters.push(m);
    }
    const ground = map.fieldSpawnGround;
    const sites = ground
        ? [...(ground.normalSites || []), ...(ground.bossSites || [])]
        : [];

    let destination: Point | undefined;
    for (let attempt = 0; attempt < 160; attempt++) {
        const point: Point =
            sites.length > 0 && attempt < 112
                ? sites[Math.floor(csprngFloat() * sites.length)]
                : {
                      x: (csprngFloat() * 2 - 1) * Math.max(1, limitX),
                      y: (csprngFloat() * 2 - 1) * Math.max(1, limitY),
                  };
        if (Math.abs(point.x) > limitX || Math.abs(point.y) > limitY) continue;
        if (ground && ground.distanceToExterior(point) < 5) continue;
        if (distance(state, point) < 3) continue;
        if (!canPlayerStandAt(map, point.x, point.y, radius)) continue;
        if (
            livingMonsters.some(
                unit =>
                    distance(unit, point) <
                    Math.max(
                        radius + unit.radius + 2,
                        MONSTER_TEMPLATES[unit.kind]?.category === 'boss'
                            ? unit.alert + 0.35
                            : 0
                    )
            )
        ) {
            continue;
        }
        destination = point;
        break;
    }
    if (!destination) {
        throw new Error('地图暂无可用落点');
    }

    const safe = this.resolveSafeEntryPosition(destination, userId);
    return {
        x: sanitizeCoord(safe.x, this.coordLimitX, state.x),
        y: sanitizeCoord(safe.y, this.coordLimitY, state.y),
    };
}

/** Commit a pre-picked random scroll teleport into room state after DB transaction succeeds. */
export function applyRandomScrollTeleport(this: FieldRoom, userId: number, destination: Point): Point {
    const state = this.players.get(userId);
    if (!state || state.dead || state.hp <= 0) {
        return destination;
    }
    clearDuel(this,state);
    resetMoveRecipients(state);
    state.pendingMoveBroadcast=false;
    state.x = sanitizeCoord(destination.x, this.coordLimitX, state.x);
    state.y = sanitizeCoord(destination.y, this.coordLimitY, state.y);
    state.moving = false;
    state.seq += 1;
    state.lastMoveCheckAt = Date.now();
    state.moveAllowance = 0;
    disposeMoveBuffer(state.moveBuffer);
    state.moveBuffer = moveBuffer();
    this.cancelSwing(state);
    state.lastMoveBroadcastAt = state.lastMoveCheckAt;

    if (this.isMultiplayer) {
        this.reconcileAoiForPlayer(state, true);
        if (state.visiblePeers.size > 0) {
            wsHub.broadcastToUsers(
                state.visiblePeers,
                {
                    type: 'field.player.move',
                    mapId: this.meta.id,
                    userId,
                    x: state.x,
                    y: state.y,
                    facing: state.facing,
                    moving: false,
                    snap: true,
                    seq: wrapSeq16(state.seq),
                },
                userId
            );
        }
    }

    return { x: state.x, y: state.y };
}

/** Server-only random scroll teleport after authoritative randomScrolls deduction. */
export function pickAndApplyRandomScrollTeleport(this: FieldRoom, userId: number): Point {
    const destination = this.pickRandomScrollDestination(userId);
    return this.applyRandomScrollTeleport(userId, destination);
}
