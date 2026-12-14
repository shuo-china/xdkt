import { BOSS_HOME_ID, fixedBossReturn } from '../../../Project/assets/scripts/core/BossHome';
import {
    clamp,
    distance,
    Point
} from '../../../Project/assets/scripts/core/Battle';
import {
    crystalPhysicalDamage
} from '../../../Project/assets/scripts/core/CharacterAttributes';
import { pickBossSpawn, pickNormalSpawn } from '../../../Project/assets/scripts/core/FieldPopulation';
import {
    canPlayerStandAt,
    HERO_COLLISION_RADIUS
} from '../../../Project/assets/scripts/core/MapTerrain';
import {
    isStationaryMonster,
    monsterAttackDurationMs
} from '../../../Project/assets/scripts/core/MonsterConfig';
import {
    MONSTER_TEMPLATES
} from '../../../Project/assets/scripts/core/MonsterTemplates';
import { randomInt } from '../../../Project/assets/scripts/core/WarriorProgression';
import {
    csprngFloat
} from '../services/roleValidator';
import { disposeMoveBuffer } from './playerPacing';
import { wsHub } from './wsHub';


import { inFieldMonsterAoi,roundCoord2,ServerMonsterState,ServerPlayerState } from './fieldModel';
import type { FieldRoom } from './fieldRoom';

export function stepMonsterAi(this: FieldRoom, m: ServerMonsterState, dtMs: number, now: number): void {
    if (m.windupHitAt > 0 && now >= m.windupHitAt) {
        m.windupHitAt = 0;
        const swingTargetId = m.windupTargetUserId;
        m.windupTargetUserId = 0;
        const target = this.players.get(swingTargetId);
        if (target && !target.dead && target.hp > 0) {
            const hit = crystalPhysicalDamage(
                m.windupAttack,
                target.stats.defenseRange,
                m.bulletDmgBps,
                csprngFloat
            );
            target.hp = Math.max(0, target.hp - hit.amount);
            target.lastSelfHpSyncHp = target.hp;
            target.lastSelfHpSyncAt = now;
            target.lastPeerHpBroadcastHp = target.hp;
            target.lastPeerHpBroadcastAt = now;
            this.pendingTickHits.push({
                attackerKind: 'monster',
                attackerId: m.id,
                targetKind: 'player',
                targetId: target.userId,
                amount: hit.amount,
                critical: false,
                targetHp: target.hp,
                targetMaxHp: target.maxHp,
            });
            if (target.hp <= 0) {
                if (this.pendingTickHits.length > 0) {
                    const batchHits = this.pendingTickHits.splice(0);
                    this.flushHits(batchHits);
                }
                target.dead = true;
                disposeMoveBuffer(target.moveBuffer);
                this.cancelSwing(target);
                target.moving = false;
                this.clearMonsterOwnershipForUser(target.userId);
                this.handlePlayerDeath(
                    target,
                    'monster',
                    m.id,
                    MONSTER_TEMPLATES[m.kind]?.name || m.kind,
                    now,
                    MONSTER_TEMPLATES[m.kind]?.category === 'boss'
                );
            }
        }
    }

    if ((m.paralyzedUntil ?? 0) > now) {
        if (!m.windupHitAt && m.state !== 'idle') { m.state = 'idle'; m.dirty = true; }
        return;
    }
    if (now < m.moveReadyAt) {
        return;
    }

    let target = m.targetUserId ? this.players.get(m.targetUserId) : undefined;
    if (!target || target.dead || target.hp <= 0 || distance(m, target) > m.chase) {
        target = undefined;
        m.targetUserId = 0;
    }

    m.searchTimerMs += dtMs;
    if (!target && m.searchTimerMs >= 500) {
        m.searchTimerMs %= 500;
        let bestDist = m.alert;
        for (const candidate of (this.players.size<12?this.players.values():this.playerIndex.near(m.x,m.y,m.alert))) {
            if (candidate.dead || candidate.hp <= 0) continue;
            const d = distance(m, candidate);
            if (d <= bestDist) {
                bestDist = d;
                target = candidate;
            }
        }
        m.targetUserId = target?.userId ?? 0;
    }

    if (!target) {
        if (m.state !== 'idle') {
            m.state = 'idle';
            m.dirty = true;
        }
        return;
    }

    const reach = m.radius + HERO_COLLISION_RADIUS + m.skillRange;
    const inRange = distance(m, target) <= reach && this.clearAttack(m, target);

    if (isStationaryMonster(m.kind)) {
        const nextFacing: 1 | -1 = target.x >= m.x ? 1 : -1;
        if (nextFacing !== m.facing) {
            m.facing = nextFacing;
            m.dirty = true;
        }
        if (inRange && now >= m.nextAttackAt) {
            this.triggerMonsterAttack(m, target, now);
        } else if (m.state !== 'idle' && now >= m.moveReadyAt) {
            m.state = 'idle';
            m.dirty = true;
        }
        return;
    }

    if (inRange) {
        const nextFacing: 1 | -1 = target.x >= m.x ? 1 : -1;
        if (nextFacing !== m.facing) {
            m.facing = nextFacing;
            m.dirty = true;
        }
        if (now >= m.nextAttackAt) {
            this.triggerMonsterAttack(m, target, now);
        } else if (m.state === 'run') {
            m.state = 'idle';
            m.dirty = true;
        }
        return;
    }

    this.moveMonsterToward(m, target, dtMs);
}

export function triggerMonsterAttack(this: FieldRoom,
    m: ServerMonsterState,
    target: ServerPlayerState,
    now: number
): void {
    m.facing = target.x >= m.x ? 1 : -1;
    m.state = 'attack';
    m.windupHitAt = now + m.delayMs;
    m.windupTargetUserId = target.userId;
    m.windupAttack = m.attackRange[0] + randomInt(m.attackRange[1] - m.attackRange[0] + 1, csprngFloat);
    m.nextAttackAt = now + m.attackIntervalMs;
    m.moveReadyAt = now + monsterAttackDurationMs(m.kind, m.delayMs);

    const rx = roundCoord2(m.x);
    const ry = roundCoord2(m.y);
    this.pendingMonsterAttacks.push({
        monsterId: m.id,
        targetUserId: target.userId,
        x: rx,
        y: ry,
        facing: m.facing,
    });
}

export function moveMonsterToward(this: FieldRoom, m: ServerMonsterState, target: Point, dtMs: number): void {
    const dx = target.x - m.x;
    const dy = target.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001 || m.speed <= 0) return;

    const step = (m.speed * dtMs) / 1000;
    const stepX = (dx / dist) * Math.min(step, dist);
    const stepY = (dy / dist) * Math.min(step, dist);
    const halfW = this.meta.config.width / 2 - m.radius;
    const halfH = this.meta.config.height / 2 - m.radius;

    let nx = clamp(m.x + stepX, -halfW, halfW);
    let ny = clamp(m.y + stepY, -halfH, halfH);

    for (const ob of this.meta.config.obstacles || []) {
        const r = ob.radius + m.radius;
        const ox = nx - ob.x;
        if (ox >= r || ox <= -r) continue;
        const oy = ny - ob.y;
        if (oy >= r || oy <= -r) continue;
        const dSq = ox * ox + oy * oy;
        if (dSq < r * r) {
            const d = Math.sqrt(dSq);
            const ux = d > 1e-5 ? ox / d : 1;
            const uy = d > 1e-5 ? oy / d : 0;
            nx = ob.x + ux * r;
            ny = ob.y + uy * r;
        }
    }

    for (const other of this.monsterIndex.near(nx,ny,this.largestMonster+m.radius+1)) {
        if (other.id === m.id || other.hp <= 0) continue;
        const r = (m.radius + other.radius) * 0.82;
        const ox = nx - other.x;
        if (ox >= r || ox <= -r) continue;
        const oy = ny - other.y;
        if (oy >= r || oy <= -r) continue;
        const dSq = ox * ox + oy * oy;
        if (dSq < r * r && dSq > 1e-10) {
            const inv = r / Math.sqrt(dSq);
            nx = other.x + ox * inv;
            ny = other.y + oy * inv;
        }
    }
    for (const p of this.playerIndex.near(nx,ny,m.radius+2)) {
        if (p.dead || p.hp <= 0) continue;
        const r = (m.radius + HERO_COLLISION_RADIUS) * 0.82;
        const ox = nx - p.x;
        if (ox >= r || ox <= -r) continue;
        const oy = ny - p.y;
        if (oy >= r || oy <= -r) continue;
        const dSq = ox * ox + oy * oy;
        if (dSq < r * r && dSq > 1e-10) {
            const inv = r / Math.sqrt(dSq);
            nx = p.x + ox * inv;
            ny = p.y + oy * inv;
        }
    }

    if (!canPlayerStandAt(this.meta.config, nx, ny, m.radius)) {
        if (canPlayerStandAt(this.meta.config, nx, m.y, m.radius)) {
            ny = m.y;
        } else if (canPlayerStandAt(this.meta.config, m.x, ny, m.radius)) {
            nx = m.x;
        } else {
            if (m.state !== 'idle') {
                m.state = 'idle';
                m.dirty = true;
            }
            return;
        }
    }

    nx = clamp(nx, -halfW, halfW);
    ny = clamp(ny, -halfH, halfH);
    const moved = Math.hypot(nx - m.x, ny - m.y);
    if (moved < 0.0005) {
        if (m.state !== 'idle') {
            m.state = 'idle';
            m.dirty = true;
        }
        return;
    }

    if (Math.abs(nx - m.x) > 0.001) {
        m.facing = nx > m.x ? 1 : -1;
    }
    m.x = nx;
    m.y = ny;
    this.monsterIndex.update(m);
    m.state = 'run';
    m.dirty = true;
}

export function pickMonsterRespawnPoint(this: FieldRoom, m: ServerMonsterState, now = Date.now()): Point | null {
    const normals: ServerMonsterState[] = [], bosses: ServerMonsterState[] = [];
    const cooldowns: Point[] = [];
    const spawningBoss = MONSTER_TEMPLATES[m.kind].category === 'boss';
    for (const other of this.monsters.values()) {
        if (other.id === m.id) continue;
        if (other.hp <= 0) {
            if (spawningBoss && MONSTER_TEMPLATES[other.kind].category === 'boss' &&
                (other.pendingSettlement || other.respawnAt > now || (other.spawnRetryAt ?? 0) > now)) {
                cooldowns.push(other.deathPosition ?? other);
            }
            continue;
        }
        if (MONSTER_TEMPLATES[other.kind].category === 'boss') bosses.push(other);
        else normals.push(other);
    }
    const players = Array.from(this.players.values()).filter(player => !player.dead && player.hp > 0)
        .map(player => ({ x: player.x, y: player.y, radius: HERO_COLLISION_RADIUS }));
    if (this.meta.id === BOSS_HOME_ID) {
        return fixedBossReturn(this.meta.config, m, [...players, ...bosses, ...normals]);
    }
    if (spawningBoss) {
        return pickBossSpawn(this.meta.config, m, normals, bosses, players, csprngFloat,
            m.origin, m.deathPosition ?? m, cooldowns);
    }
    return pickNormalSpawn(this.meta.config, m.spawnId, m.radius, m.alert, normals, players, bosses, csprngFloat,
        m.origin, m.deathPosition ?? m);
}

export function respawnMonsterAt(this: FieldRoom,
    m: ServerMonsterState,
    pos: Point,
    now: number
): void {
    m.origin = { x: pos.x, y: pos.y, spawnId: m.spawnId };
    m.spawnRetryAt = undefined;
    m.x = pos.x;
    m.y = pos.y;
    this.monsterIndex.update(m);
    m.paralyzedUntil = 0;
    m.hp = m.maxHp;
    m.state = 'idle';
    m.deathPosition = undefined;
    m.respawnAt = 0;
    m.lastKillId = '';
    m.targetUserId = 0;
    m.ownerUserId = 0;
    m.ownerExpiresAt = 0;
    m.windupHitAt = 0;
    m.windupTargetUserId = 0;
    m.moveReadyAt = 0;
    m.nextAttackAt = 0;
    m.regeneration?.clock.reset();
    m.dirty = false;
    m.regenDirty = false;
    m.forceSyncOwner = false;
    m.lastHpSyncAt = now;
    m.lastSyncedX = roundCoord2(pos.x);
    m.lastSyncedY = roundCoord2(pos.y);
    m.lastSyncedFacing = m.facing;
    m.lastSyncedState = 'idle';
    m.lastSyncedHp = m.hp;
    m.lastSyncedOwnerId = 0;
    m.lastSyncedOwnerName = '';

    if (this.players.size > 0) {
        if (this.isMultiplayer) {
            for (const viewer of this.players.values()) {
                viewer.monsterView.remember(m.id, m.x, m.y);
                if (inFieldMonsterAoi(m.x, m.y, viewer.x, viewer.y)) viewer.visibleMonsters.add(m.id);
                else viewer.visibleMonsters.delete(m.id);
            }
        }
        wsHub.broadcastToUsers(this.players.keys(), {
            type: 'field.monster.spawn',
            mapId: this.meta.id,
            monster: this.snapshotMonster(m, now),
        });
    }
}
