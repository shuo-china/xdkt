import { resetMoveRecipients } from './ActorMovement';
import { markDuel, sendWindup, sendStrike } from './PkSync';
import {
    CISHA,
    distance,
    Point,
    SwordAbility
} from '../../../Project/assets/scripts/core/Battle';
import {
    crystalPhysicalDamage
} from '../../../Project/assets/scripts/core/CharacterAttributes';
import type {
    FieldAttackPayload,
    FieldAttackStartPayload,
    FieldCombatHitRecord
} from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import {
    HERO_COLLISION_RADIUS
} from '../../../Project/assets/scripts/core/MapTerrain';
import {
    MONSTER_TEMPLATES
} from '../../../Project/assets/scripts/core/MonsterTemplates';
import { paralysisOnHit } from '../../../Project/assets/scripts/core/ParalysisRing';
import {
    isLawfulPkTarget,
    PK_MODE_HINT,
    PK_SWITCH_HINT,
    resolvePkNameColor
} from '../../../Project/assets/scripts/core/PkRules';
import {
    ACTIVE_SKILLS,
    gongshaAttackBonus,
} from '../../../Project/assets/scripts/core/SkillConfig';
import { rollLuckAttack } from '../../../Project/assets/scripts/core/WeaponLuckRules';
import { deliverMonsterKill,recordMonsterKill } from '../services/killSettlement';
import {
    type MonsterKill
} from '../services/roleService';
import {
    csprngFloat
} from '../services/roleValidator';
import { pkRuntimeState } from './pkRuntimeState';
import { cancelPendingMove,disposeMoveBuffer,INPUT_JITTER_MS,notePacing,recordInputDemand } from './playerPacing';
import { wsHub } from './wsHub';


import { aimSwing,canHitPlayer,COMMITTED_MONSTER_SWING_WINDOW_MS,inFieldLeaveAoi,MONSTER_EXP_OWNER_DELAY_MS,NETWORK_REACH_TOLERANCE,passiveTriggerChanceBps,resolveSkillConfig,roundCoord2,sanitizeFacing,ServerMonsterState,ServerPlayerState,SwingIntent } from './fieldModel';
import type { FieldRoom } from './fieldRoom';

// Packet encoding and queueing can fail synchronously. A failed notification must
// never interrupt hit processing or decide whether a kill has been paid.
function notifyCombat(event: string, send: () => void): void {
    try {
        send();
    } catch (error) {
        console.error('Combat notification failed', event, error);
    }
}

export function cancelSwing(this: FieldRoom, player: ServerPlayerState): void {
    this.awaitingRoomStep.delete(player);
    if (player.swingTimer) clearTimeout(player.swingTimer);
    player.swingTimer = null;
    player.swings.length = 0;
    player.awaitingRelease = null;
    player.pendingMonsterSwing = null;
}

export function advanceSwing(this: FieldRoom, player: ServerPlayerState, now: number, fromStartTimer = false): void {
    if (player.dead || player.hp <= 0) {
        this.cancelSwing(player);
        return;
    }
    while (player.swings.length) {
        const swing = player.swings[0];
        const due = swing.start ? player.nextStartAt : player.nextHitAt;
        if (now <= swing.expiresAt) {
            if (!swing.start && !swing.release) return;
            if (!swing.start && fromStartTimer && now < player.attackCadence.restrictedUntil) return;
            if (due > now) {
                if (!player.swingTimer && (swing.start || now >= player.attackCadence.restrictedUntil)) {
                    const schedulingStart = Boolean(swing.start);
                    player.swingTimer = setTimeout(() => {
                        player.swingTimer = null;
                        this.advanceSwing(player, Date.now(), schedulingStart);
                    }, Math.ceil(due - now));
                }
                return;
            }
            if (swing.start) {
                if (this.beginSwing(player, swing.start, now, swing.intervalMs)) {
                    if (player.joinId) this.awaitingRoomStep.add(player);
                    swing.start = null;
                    continue;
                }
            } else {
                if (this.awaitingRoomStep.has(player)) return;
                if (player.pairedAttacks || (player.paralyzedUntil ?? 0) <= now) this.resolveSwing(player, swing, now);
            }
        }
        player.swings.shift();
        if (player.awaitingRelease === swing) player.awaitingRelease = null;
        player.pendingMonsterSwing = null;
    }
    if (player.swingTimer) clearTimeout(player.swingTimer);
    player.swingTimer = null;
}

export function recordSwingInput(this: FieldRoom, player: ServerPlayerState, now: number): void {
    // Elapsed time since the previous input pays for that swing at its original speed.
    const interval = player.lastAttackInputIntervalMs ?? player.stats.attackIntervalMs;
    player.lastAttackInputIntervalMs = player.stats.attackIntervalMs;
    recordInputDemand(player.attackCadence, now, interval, interval + INPUT_JITTER_MS);
}

export function canBuffer(this: FieldRoom, player: ServerPlayerState, deadline: number, now: number): boolean {
    // This window admits input, never damage. Each start and hit still gets a full interval.
    if (deadline - now <= INPUT_JITTER_MS) return true;
    notePacing(player, this.meta.id, 'earlyAttacks', now);
    return false;
}

export function handleAttackStart(this: FieldRoom, userId: number, input: FieldAttackStartPayload): void {
    const player = this.players.get(userId);
    if (!player || player.dead || player.hp <= 0) return;
    if (!input || (input.targetKind !== 'monster' && input.targetKind !== 'player')) return;
    const now = Date.now();
    if ((player.paralyzedUntil ?? 0) > now) return;
    this.recordSwingInput(player, now);
    this.advanceSwing(player, now);
    player.pairedAttacks = true;
    // The ordered stream's next release belongs only to this start. An unfinished wind-up
    // may have been interrupted locally by movement or by selecting another target.
    const tail = player.swings.at(-1);
    if (tail && !tail.release) {
        player.swings.pop();
        if (!player.swings.length) this.cancelSwing(player);
    }
    player.awaitingRelease = null;
    let due = Math.max(now, player.nextStartAt);
    for (const queued of player.swings) if (queued.start) due += queued.intervalMs;
    if (!this.canBuffer(player, due, now)) return;
    const swing = { targetKind: input.targetKind, targetId: input.targetId,
        start: input, release: null, intervalMs: player.stats.attackIntervalMs, expiresAt: due + COMMITTED_MONSTER_SWING_WINDOW_MS };
    player.swings.push(swing);
    player.awaitingRelease = swing;
    this.advanceSwing(player, now);
}

function rejectMonsterSwing(room: FieldRoom, attacker: ServerPlayerState, monster: ServerMonsterState, now: number) {
    // Respond only to the issuer. A stale marker is neither a MISS nor a hit.
    if (room.isMultiplayer) attacker.monsterView.remember(monster.id, monster.x, monster.y);
    wsHub.sendToUser(attacker.userId, {
        type: 'field.monsters.reconcile', mapId: room.meta.id, mode: room.isMultiplayer ? 'multi' : 'solo',
        rejectedAttack: { x: attacker.x, y: attacker.y, cseq: attacker.moveBuffer.lastSeq ?? 0 },
        monsters: [room.snapshotMonster(monster, now)],
    });
}

export function beginSwing(this: FieldRoom, attacker: ServerPlayerState, input: FieldAttackStartPayload, now: number, intervalMs = attacker.stats.attackIntervalMs): boolean {
    if ((attacker.paralyzedUntil ?? 0) > now) return false;
    const targetId = Math.floor(Number(input.targetId));
    if (!Number.isFinite(targetId)) return false;

    let targetPos: Point | null = null;
    if (input.targetKind === 'player') {
        if (!this.isMultiplayer) return false;
        const victim = this.players.get(targetId);
        if (!victim || victim.userId === attacker.userId || victim.dead || victim.hp <= 0) return false;
        if (!canHitPlayer(attacker, victim, now)) return false;
        if (attacker.visiblePeers.has(targetId) && victim.visiblePeers.has(attacker.userId))
            markDuel(attacker,victim,now);
        targetPos = victim;
        attacker.pendingMonsterSwing = null;
    } else {
        const monster = this.monsters.get(targetId);
        if (!monster) return false;
        if (monster.hp <= 0) {
            rejectMonsterSwing(this, attacker, monster, now);
            return false;
        }
        targetPos = monster;
        let startReach = HERO_COLLISION_RADIUS + monster.radius + 0.6;
        if (
            attacker.stats.skills.zhuri > 0 &&
            now >= (attacker.skillCooldownUntil.zhuri || 0)
        ) {
            startReach = Math.max(startReach, ACTIVE_SKILLS.zhuri.range + monster.hurtRadius);
        } else if (
            attacker.stats.skills.kaitian > 0 &&
            now >= (attacker.skillCooldownUntil.kaitian || 0)
        ) {
            startReach = Math.max(startReach, ACTIVE_SKILLS.kaitian.range + monster.hurtRadius);
        }
        if (
            distance(attacker, monster) <= startReach + NETWORK_REACH_TOLERANCE &&
            this.clearAttack(attacker, monster)
        ) {
            attacker.pendingMonsterSwing = { monsterId: monster.id, startedAt: now };
        } else {
            attacker.pendingMonsterSwing = null;
            // The final legal stop may still be buffered. Re-evaluate it on release,
            // but never announce an unconfirmed windup to nearby players.
            if (!attacker.moveBuffer.timer) {
                rejectMonsterSwing(this, attacker, monster, now);
                return false;
            }
        }
    }

    attacker.nextStartAt = now + intervalMs;
    attacker.nextHitAt = Math.max(attacker.nextHitAt, now + Math.ceil(intervalMs * this.windupFraction));
    attacker.moving = false;

    const dx = targetPos.x - attacker.x;
    if (Math.abs(dx) > 0.001) {
        attacker.facing = dx >= 0 ? 1 : -1;
    } else {
        attacker.facing = sanitizeFacing(input.facing, attacker.facing);
    }
    const { origin, direction: dir } = aimSwing(attacker, targetPos);
    const castSpeedBps = Math.round(10000000 / Math.max(220, intervalMs));

    attacker.swingSequence=((attacker.swingSequence??0)%65535)+1;
    attacker.swingStartedAt=now;
    // Echo only the presentation request. Sequence, cooldown and damage stay server-owned.
    if (input.targetKind === 'player' && attacker.joinId && Number.isSafeInteger(input.reqId)) {
        wsHub.sendToUser(attacker.userId, {
            type: 'field.pk.windup', mapId: this.meta.id, joinId: attacker.joinId, targetId, reqId: input.reqId,
        });
    }
    if (this.isMultiplayer && (input.targetKind === 'player' || attacker.pendingMonsterSwing)) {
        if (this.players.size > 4) {
            const start: typeof this.pendingPlayerAttackStarts[number] = [
                attacker.userId,
                input.targetKind === 'player' ? 1 : 0,
                targetId,
                attacker.facing,
                castSpeedBps,
                roundCoord2(origin.x),
                roundCoord2(origin.y),
                roundCoord2(dir.x),
                roundCoord2(dir.y),
                attacker.swingSequence,
            ];
            this.pendingPlayerAttackStarts.push(start);
            sendWindup(this,attacker,start);
        } else {
            wsHub.broadcastToUsers(
                this.nearbyPlayerIds(origin.x, origin.y),
                {
                    type: 'field.player.attack_start',
                    swingId:attacker.swingSequence,
                    mapId: this.meta.id,
                    userId: attacker.userId,
                    targetKind: input.targetKind,
                    targetId,
                    facing: attacker.facing,
                    castSpeedBps,
                    origin: { x: roundCoord2(origin.x), y: roundCoord2(origin.y) },
                    direction: { x: roundCoord2(dir.x), y: roundCoord2(dir.y) },
                },
                attacker.userId
            );
        }
    }
    return true;
}

export function handleAttack(this: FieldRoom, userId: number, input: FieldAttackPayload): void {
    const attacker = this.players.get(userId);
    if (!attacker || attacker.dead || attacker.hp <= 0) return;
    if (!input || (input.targetKind !== 'monster' && input.targetKind !== 'player')) return;

    const now = Date.now();
    if (!attacker.pairedAttacks && (attacker.paralyzedUntil ?? 0) > now) return;
    if (!attacker.pairedAttacks) this.recordSwingInput(attacker, now);
    this.advanceSwing(attacker, now);
    if (attacker.pairedAttacks) {
        const swing = attacker.awaitingRelease;
        if (!swing || swing.targetKind !== input.targetKind || swing.targetId !== input.targetId) return;
        swing.release = input;
        attacker.awaitingRelease = null;
    } else {
        // Release-only clients lack a swing identifier. Keep at most one waiting release.
        if (attacker.swings.length || !this.canBuffer(attacker, attacker.nextHitAt, now)) return;
        attacker.swings.push({ targetKind: input.targetKind, targetId: input.targetId,
            start: null, release: input, intervalMs: attacker.stats.attackIntervalMs, expiresAt: now + COMMITTED_MONSTER_SWING_WINDOW_MS });
    }
    this.advanceSwing(attacker, now);
}

export function resolveSwing(this: FieldRoom, attacker: ServerPlayerState, swing: SwingIntent, now: number): void {
    const input = swing.release!;
    const targetId = Math.floor(Number(input.targetId));
    if (!Number.isFinite(targetId)) return;

    let ability: SwordAbility = 'cisha';
    let skillMultiplier = 10000;
    let skillRange = 0;

    const rawAbility = input.ability;
    if (rawAbility === 'kaitian' || rawAbility === 'zhuri' || rawAbility === 'liehuo') {
        const learned = attacker.stats.skills[rawAbility] || 0;
        const cdUntil = attacker.skillCooldownUntil[rawAbility] || 0;
        if (learned > 0 && now >= cdUntil) {
            const cfg = resolveSkillConfig(rawAbility, learned);
            ability = rawAbility;
            skillMultiplier = cfg.multiplier;
            skillRange = cfg.range;
        }
    }

    if (input.targetKind === 'player') {
        if (!this.isMultiplayer) return;
        const victim = this.players.get(targetId);
        // A legal windup can lose its target before release. Acknowledge the issuer
        // without broadcasting a hit or forcing an otherwise healthy room to reload.
        const reject = (reason: 'peace_mode' | 'protected_target' | 'out_of_range' | 'target_dead', message: string) => {
            wsHub.sendToUser(attacker.userId, {
                type: 'field.pk.rejected', mapId: this.meta.id, joinId: attacker.joinId, targetId, reason, message,
            });
        };
        if (!victim || victim.userId === attacker.userId || victim.dead || victim.hp <= 0) {
            reject('target_dead', '目标已失效');
            return;
        }
        if (!canHitPlayer(attacker, victim, now)) {
            if (attacker.pkMode === 'justice') reject('protected_target', PK_MODE_HINT.justice);
            else reject('peace_mode', PK_SWITCH_HINT);
            return;
        }
        const maxReach =
            ability === 'kaitian' || ability === 'zhuri'
                ? skillRange + HERO_COLLISION_RADIUS + NETWORK_REACH_TOLERANCE
                : HERO_COLLISION_RADIUS * 2 + 0.6 + NETWORK_REACH_TOLERANCE;
        if (distance(attacker, victim) > maxReach || !this.clearAttack(attacker, victim)) {
            reject('out_of_range', '目标已离开攻击范围');
            return;
        }
        this.commitPlayerSwing(attacker, now, ability, victim, 'player', swing.intervalMs);
        return;
    }

    const monster = this.monsters.get(targetId);
    if (!monster) return;
    if (monster.hp <= 0) {
        if (!attacker.pairedAttacks) rejectMonsterSwing(this, attacker, monster, now);
        return;
    }

    const pending = attacker.pendingMonsterSwing;
    const committedSwing = Boolean(
        pending &&
            pending.monsterId === monster.id &&
            now - pending.startedAt <= COMMITTED_MONSTER_SWING_WINDOW_MS
    );
    attacker.pendingMonsterSwing = null;

    if (!committedSwing) {
        const maxReach =
            ability === 'kaitian' || ability === 'zhuri'
                ? skillRange + monster.hurtRadius + NETWORK_REACH_TOLERANCE
                : HERO_COLLISION_RADIUS + monster.radius + 0.6 + NETWORK_REACH_TOLERANCE;
        if (distance(attacker, monster) > maxReach || !this.clearAttack(attacker, monster)) {
            rejectMonsterSwing(this, attacker, monster, now);
            return;
        }
    }

    this.commitPlayerSwing(attacker, now, ability, monster, 'monster', swing.intervalMs, skillMultiplier);
}

export function commitPlayerSwing(this: FieldRoom,
    attacker: ServerPlayerState,
    now: number,
    ability: SwordAbility,
    primaryTarget: ServerPlayerState | ServerMonsterState,
    primaryKind: 'player' | 'monster',
    intervalMs: number,
    precomputedMultiplier?: number
): void {
    attacker.nextHitAt = now + intervalMs;
    if (ability === 'kaitian' || ability === 'zhuri' || ability === 'liehuo') {
        const cfg = resolveSkillConfig(ability, attacker.stats.skills[ability]);
        attacker.skillCooldownUntil[ability] = now + cfg.cooldownMs;
    }

    const dx = primaryTarget.x - attacker.x;
    if (Math.abs(dx) > 0.001) {
        attacker.facing = dx >= 0 ? 1 : -1;
    }
    const { origin, direction: dir } = aimSwing(attacker, primaryTarget);

    // Server-authoritative passive sword trigger probabilities (never trusting client booleans)
    const ordinary = ability === 'cisha';
    const gongshaChance = ordinary
        ? passiveTriggerChanceBps('gongsha', attacker.stats.skills.gongsha)
        : 0;
    const cishaChance = ordinary
        ? passiveTriggerChanceBps('cisha', attacker.stats.skills.cisha)
        : 0;
    const gongsha = gongshaChance > 0 && csprngFloat() * 10000 < gongshaChance;
    const cisha = cishaChance > 0 && csprngFloat() * 10000 < cishaChance;

    const castSpeedBps = Math.round(10000000 / Math.max(220, intervalMs));
    const swingId=attacker.pairedAttacks?attacker.swingSequence:undefined;
    const swingAgeMs=swingId?Math.min(65535,Math.max(0,now-(attacker.swingStartedAt??now))):0;
    let release: typeof this.pendingPlayerAttacks[number] | undefined;
    const primaryId =
        primaryKind === 'player'
            ? (primaryTarget as ServerPlayerState).userId
            : (primaryTarget as ServerMonsterState).id;

    if (this.isMultiplayer) {
        if (this.players.size > 4) {
            release = [
                attacker.userId,
                primaryKind === 'player' ? 1 : 0,
                primaryId,
                attacker.facing,
                ability,
                gongsha ? 1 : 0,
                cisha ? 1 : 0,
                castSpeedBps,
                roundCoord2(origin.x),
                roundCoord2(origin.y),
                roundCoord2(dir.x),
                roundCoord2(dir.y),
                swingId,swingAgeMs,
            ];
            this.pendingPlayerAttacks.push(release);
        } else {
            wsHub.broadcastToUsers(
                this.nearbyPlayerIds(origin.x, origin.y),
                {
                    type: 'field.player.attack',
                    swingId,swingAgeMs,
                    mapId: this.meta.id,
                    userId: attacker.userId,
                    targetKind: primaryKind,
                    targetId: primaryId,
                    facing: attacker.facing,
                    ability,
                    gongshaEnabled: gongsha,
                    cishaEnabled: cisha,
                    castSpeedBps,
                    origin: { x: roundCoord2(origin.x), y: roundCoord2(origin.y) },
                    direction: { x: roundCoord2(dir.x), y: roundCoord2(dir.y) },
                },
                attacker.userId
            );
        }
    }

    const rolledBase = rollLuckAttack(
        attacker.stats.attackRange,
        attacker.stats.attackLuck,
        csprngFloat
    );
    const attackPower =
        rolledBase + (gongsha ? gongshaAttackBonus(attacker.stats.skills.gongsha) : 0);
    const multiplier =
        precomputedMultiplier ??
        (ability === 'kaitian' || ability === 'zhuri' || ability === 'liehuo'
            ? resolveSkillConfig(ability, attacker.stats.skills[ability]).multiplier
            : 10000);

    const hits: FieldCombatHitRecord[] = [];
    const killedMonsters: Array<{ monster: ServerMonsterState; kill: MonsterKill }> = [];
    const killedPlayers: ServerPlayerState[] = [];

    const tryParalysis = (target: ServerPlayerState | ServerMonsterState, amount: number, hitAbility?: SwordAbility) => {
        const isPlayer = 'userId' in target;
        const kind = isPlayer ? 'player' : 'monster';
        const until = paralysisOnHit(!!attacker.stats.wearsParalysisRing, hitAbility, amount, kind, target.paralyzedUntil ?? 0, now, csprngFloat);
        if (!until || target.hp <= 0) return;
        target.paralyzedUntil = until;
        if (isPlayer) {
            target.moving = false;
            cancelPendingMove(target.moveBuffer);
            resetMoveRecipients(target);
            target.pendingMoveBroadcast = true;
        } else {
            if (!target.windupHitAt) target.state = 'idle';
            target.dirty = true;
            if (this.isMultiplayer) {
                for (const viewer of this.players.values()) viewer.monsterView.remember(target.id, target.x, target.y);
            }
        }
        const observers = isPlayer ? [target.userId, ...target.visiblePeers] : this.players.keys();
        notifyCombat('paralysis', () => wsHub.broadcastToUsers(observers, {
            type: 'field.paralysis', mapId: this.meta.id, targetKind: kind, targetId: isPlayer ? target.userId : target.id,
            remainingMs: until - now, x: target.x, y: target.y,
        }));
    };
    const applyDamageToPlayer = (victim: ServerPlayerState, hitAbility?: SwordAbility) => {
        if (victim.dead || victim.hp <= 0 || victim.userId === attacker.userId) return;
        if (!canHitPlayer(attacker, victim, now)) return;
        const hit = crystalPhysicalDamage(
            attackPower,
            victim.stats.defenseRange,
            multiplier,
            csprngFloat
        );
        let amount = hit.amount;
        let critical = false;
        if (
            amount > 0 &&
            attacker.stats.criticalRateBps > 0 &&
            csprngFloat() * 10000 < attacker.stats.criticalRateBps
        ) {
            amount = Math.floor((amount * attacker.stats.criticalDamageBps) / 10000);
            critical = true;
        }
        // Note: monsterDamageBonusBps NEVER applies to player targets.
        if (
            this.isMultiplayer &&
            amount > 0 &&
            isLawfulPkTarget(victim.pkPoints, victim.grayUntilMs, now)
        ) {
            const prevColor = resolvePkNameColor(attacker.pkPoints, attacker.grayUntilMs, now);
            attacker.grayUntilMs = pkRuntimeState.markGray(attacker.userId, now);
            const nextColor = resolvePkNameColor(attacker.pkPoints, attacker.grayUntilMs, now);
            if (nextColor !== prevColor) {
                notifyCombat('attacker status', () => this.broadcastPlayerUpdate(attacker, true));
            }
        }
        victim.hp = Math.max(0, victim.hp - amount);
        tryParalysis(victim, amount, hitAbility);
        victim.lastSelfHpSyncHp = victim.hp;
        victim.lastSelfHpSyncAt = now;
        victim.lastPeerHpBroadcastHp = victim.hp;
        victim.lastPeerHpBroadcastAt = now;
        hits.push({
            swingId,
            attackerKind: 'player',
            attackerId: attacker.userId,
            targetKind: 'player',
            targetId: victim.userId,
            amount,
            critical,
            targetHp: victim.hp,
            targetMaxHp: victim.maxHp,
            ...(hitAbility ? { ability: hitAbility } : {}),
        });
        if (victim.hp <= 0) {
            victim.dead = true;
            disposeMoveBuffer(victim.moveBuffer);
            this.cancelSwing(victim);
            victim.moving = false;
            this.clearMonsterOwnershipForUser(victim.userId);
            killedPlayers.push(victim);
        }
    };

    const applyDamageToMonster = (monster: ServerMonsterState, hitAbility?: SwordAbility) => {
        if (monster.hp <= 0) return;
        const hit = crystalPhysicalDamage(
            attackPower,
            monster.defenseRange,
            multiplier,
            csprngFloat
        );
        let amount = hit.amount;
        let critical = false;
        if (amount > 0) {
            if (
                attacker.stats.criticalRateBps > 0 &&
                csprngFloat() * 10000 < attacker.stats.criticalRateBps
            ) {
                amount = Math.floor((amount * attacker.stats.criticalDamageBps) / 10000);
                critical = true;
            }
            if (attacker.stats.monsterDamageBonusBps > 0) {
                amount = Math.floor(
                    (amount * (10000 + attacker.stats.monsterDamageBonusBps)) / 10000
                );
            }

            // Crystal MonsterObject.Attacked: only >0 damage hits acquire or refresh EXPOwner.
            const currentOwner = this.resolveValidMonsterOwner(monster, now);
            if (!currentOwner) {
                monster.ownerUserId = attacker.userId;
                monster.ownerExpiresAt = now + MONSTER_EXP_OWNER_DELAY_MS;
            } else if (currentOwner.userId === attacker.userId) {
                monster.ownerExpiresAt = now + MONSTER_EXP_OWNER_DELAY_MS;
            }
        }
        const preDeathOwner = this.resolveValidMonsterOwner(monster, now);
        if (amount >= monster.hp) {
            try {
                const kill = recordMonsterKill({
                    userId: preDeathOwner?.userId ?? attacker.userId, mapId: this.meta.id,
                    kind: monster.kind, spawnId: monster.spawnId, isMultiplayer: this.isMultiplayer,
                    deathPosition: { x: Math.round(monster.x * 1000) / 1000, y: Math.round(monster.y * 1000) / 1000 },
                    killedAt: now, respawnAt: now + monster.respawnMs,
                });
                killedMonsters.push({ monster, kill });
            } catch (error) {
                console.error('Cannot record monster kill', monster.spawnId, error);
                amount = monster.hp - 1;
            }
        }
        monster.hp = Math.max(0, monster.hp - amount);
        this.activeMonsters.add(monster);
        tryParalysis(monster, amount, hitAbility);
        monster.regenDirty = false;
        monster.lastHpSyncAt = now;
        // Crystal MonsterObject.Attacked:
        // - When Target == null, even a 0-damage MISS aggros onto attacker (line 2571).
        // - When damage > armour (amount > 0), monster immediately switches Target = attacker (line 2601-2609).
        // - A 0-damage MISS against a monster that already has a target does NOT pull aggro (line 2588 returns early).
        if (monster.hp > 0 && (amount > 0 || !monster.targetUserId)) {
            monster.targetUserId = attacker.userId;
        }
        const activeOwner = monster.hp > 0 ? preDeathOwner : null;
        const activeOwnerId = activeOwner ? activeOwner.userId : 0;
        const activeOwnerName = activeOwner ? activeOwner.nickname : '';
        monster.lastSyncedHp = monster.hp;
        monster.lastSyncedOwnerId = activeOwnerId;
        monster.lastSyncedOwnerName = activeOwnerName;
        hits.push({
            swingId,
            attackerKind: 'player',
            attackerId: attacker.userId,
            targetKind: 'monster',
            targetId: monster.id,
            amount,
            critical,
            targetHp: monster.hp,
            targetMaxHp: monster.maxHp,
            ownerUserId: activeOwnerId,
            ownerName: activeOwnerName,
            ...(hitAbility ? { ability: hitAbility } : {}),
        });
        if (monster.hp <= 0) {
            monster.ownerUserId = 0;
            monster.ownerExpiresAt = 0;
            monster.state = 'die';
            monster.targetUserId = 0;
            monster.windupHitAt = 0;
            monster.windupTargetUserId = 0;
            monster.respawnAt = now + monster.respawnMs;
            if (MONSTER_TEMPLATES[monster.kind]?.category === 'boss') {
                monster.deathPosition = {
                    x: Math.round(monster.x * 1000) / 1000,
                    y: Math.round(monster.y * 1000) / 1000,
                };
            }
        }
    };

    if (ability === 'kaitian' || ability === 'zhuri') {
        const lineRange = ACTIVE_SKILLS[ability].range;
        if (this.isMultiplayer && attacker.pkMode !== 'peace') {
            for (const p of this.players.values()) {
                if (p.userId === attacker.userId || p.dead || p.hp <= 0) continue;
                const pdx = p.x - origin.x;
                const pdy = p.y - origin.y;
                const along = pdx * dir.x + pdy * dir.y;
                const side = Math.abs(pdx * dir.y - pdy * dir.x);
                const isPrimary = primaryKind === 'player' && p.userId === primaryId;
                if (
                    isPrimary ||
                    (along >= 0 &&
                        along <= lineRange + HERO_COLLISION_RADIUS &&
                        side <= 0.26 + HERO_COLLISION_RADIUS &&
                        this.clearAttack(origin, p))
                ) {
                    applyDamageToPlayer(p, ability);
                }
            }
        }
        for (const m of this.monsters.values()) {
            if (m.hp <= 0) continue;
            const mdx = m.x - origin.x;
            const mdy = m.y - origin.y;
            const along = mdx * dir.x + mdy * dir.y;
            const side = Math.abs(mdx * dir.y - mdy * dir.x);
            const isPrimary = primaryKind === 'monster' && m.id === primaryId;
            if (
                isPrimary ||
                (along >= 0 &&
                    along <= lineRange + m.hurtRadius &&
                    side <= 0.26 + m.hurtRadius &&
                    this.clearAttack(origin, m))
            ) {
                applyDamageToMonster(m, ability);
            }
        }
    } else {
        const hitTag = ability === 'liehuo' ? 'liehuo' : undefined;
        if (primaryKind === 'player') {
            applyDamageToPlayer(primaryTarget as ServerPlayerState, hitTag);
        } else {
            applyDamageToMonster(primaryTarget as ServerMonsterState, hitTag);
        }

        if (cisha) {
            for (const m of this.monsters.values()) {
                if (m.hp <= 0 || (primaryKind === 'monster' && m.id === primaryId)) continue;
                const mdx = m.x - origin.x;
                const mdy = m.y - origin.y;
                const along = mdx * dir.x + mdy * dir.y;
                const side = Math.abs(mdx * dir.y - mdy * dir.x);
                if (
                    along > 0 &&
                    along <= CISHA.range + m.hurtRadius &&
                    side <= CISHA.halfWidth + m.hurtRadius &&
                    this.clearAttack(origin, m)
                ) {
                    applyDamageToMonster(m, 'cisha');
                }
            }
            if (this.isMultiplayer && attacker.pkMode !== 'peace') {
                for (const p of this.players.values()) {
                    if (
                        p.userId === attacker.userId ||
                        p.dead ||
                        p.hp <= 0 ||
                        (primaryKind === 'player' && p.userId === primaryId)
                    ) {
                        continue;
                    }
                    const pdx = p.x - origin.x;
                    const pdy = p.y - origin.y;
                    const along = pdx * dir.x + pdy * dir.y;
                    const side = Math.abs(pdx * dir.y - pdy * dir.x);
                    if (
                        along > 0 &&
                        along <= CISHA.range + HERO_COLLISION_RADIUS &&
                        side <= CISHA.halfWidth + HERO_COLLISION_RADIUS &&
                        this.clearAttack(origin, p)
                    ) {
                        applyDamageToPlayer(p, 'cisha');
                    }
                }
            }
        }
    }

    if (release) notifyCombat('strike', () => sendStrike(this,attacker,release,hits));
    if (hits.length > 0) {
        if (
            this.isMultiplayer &&
            this.players.size > 4 &&
            killedMonsters.length === 0 &&
            killedPlayers.length === 0
        ) {
            this.pendingTickHits.push(...hits);
        } else {
            const outgoingHits =
                this.pendingTickHits.length > 0
                    ? [...this.pendingTickHits.splice(0), ...hits]
                    : hits;
            notifyCombat('hits', () => this.flushHits(outgoingHits));
        }
    }

    for (const { monster: m, kill } of killedMonsters) {
        const { killId, userId: ownerUserId } = kill;
        const ownerAtKill = this.players.get(ownerUserId);
        m.lastKillId = killId;
        const deathX = Math.round(m.x * 1000) / 1000;
        const deathY = Math.round(m.y * 1000) / 1000;

        this.nextSpawn=Math.min(this.nextSpawn,m.respawnAt);
        m.pendingSettlement = true;
        // Observers can start the death animation. Only the committed receipt confirms rewards.
        if (this.isMultiplayer) {
            // Everyone holds a map marker. Send distant ordinary deaths as a compact
            // zero-HP point, keeping full death timing for bosses and nearby actors.
            const observers = this.isBossMonster(m.id)
                ? Array.from(this.players.keys())
                : this.nearbyPlayerIds(deathX, deathY, [attacker.userId]);
            const close = new Set(observers);
            const distant: number[] = [];
            for (const viewer of this.players.values()) {
                viewer.visibleMonsters.delete(m.id);
                viewer.delayedMonsters.delete(m.id);
                viewer.monsterView.remember(m.id, deathX, deathY);
                if (!close.has(viewer.userId)) distant.push(viewer.userId);
            }
            if (distant.length) notifyCombat('distant death', () => wsHub.broadcastToUsers(distant, {
                type: 'field.summary', mapId: this.meta.id,
                data: [m.id, Math.round(deathX * 100), Math.round(deathY * 100), 0, m.facing < 0 ? 0 : 1],
            }));
            notifyCombat('nearby death', () => wsHub.broadcastToUsers(
                observers,
                {
                    type: 'field.monster.death',
                    mapId: this.meta.id,
                    monsterId: m.id,
                    spawnId: m.spawnId,
                    kind: m.kind,
                    x: deathX,
                    y: deathY,
                    respawnRemainingMs: m.respawnMs,
                    killerUserId: attacker.userId,
                    ownerUserId,
                    killId,
                },
                ownerUserId
            ));
        }

        // Settle gold, diamonds, EXP, 9-tier equipment drops, affixes, auto-recycle & solo boss timers on server!
        void deliverMonsterKill(kill)
            .then(settled => {
                if (m.lastKillId === killId) m.pendingSettlement = false;
                if(!settled) wsHub.sendToUser(ownerUserId,{type:'role.resync'});

                const stillDead = m.hp <= 0 && m.lastKillId === killId;
                // A later entry can reuse this map and monster number in a different room.
                if (!stillDead || !ownerAtKill || this.players.get(ownerUserId) !== ownerAtKill) {
                    if (settled) {
                        wsHub.sendToUser(ownerUserId, {
                            type: 'role.delta',
                            saveRevision: settled.saveRevision,
                            economyDelta: settled.economyDelta,
                        });
                    }
                    return;
                }
                wsHub.sendToUser(ownerUserId, {
                    type: 'field.monster.death',
                    mapId: this.meta.id,
                    monsterId: m.id,
                    spawnId: m.spawnId,
                    kind: m.kind,
                    x: deathX,
                    y: deathY,
                    respawnRemainingMs: Math.max(0, m.respawnAt - Date.now()),
                    killerUserId: attacker.userId,
                    ownerUserId,
                    killId,
                    reward: settled?.reward ?? null,
                    ...(settled
                        ? {
                              saveRevision: settled.saveRevision,
                              economyDelta: settled.economyDelta,
                          }
                        : {}),
                });
                if (this.isMultiplayer && settled?.reward) {
                    const droppedItems = settled.reward.items;
                    const recycledItems = settled.reward.autoRecycled?.items ?? [];
                    if (droppedItems.length > 0 || recycledItems.length > 0) {
                        const nearbyPeerIds: number[] = [];
                        for (const [peerId, peer] of this.players.entries()) {
                            if (peerId === ownerUserId) continue;
                            if (inFieldLeaveAoi(peer.x, peer.y, deathX, deathY)) {
                                nearbyPeerIds.push(peerId);
                            }
                        }
                        if (nearbyPeerIds.length > 0) {
                            wsHub.broadcastToUsers(nearbyPeerIds, {
                                type: 'field.loot.fx',
                                mapId: this.meta.id,
                                ownerUserId,
                                x: Math.round(deathX * 100) / 100,
                                y: Math.round(deathY * 100) / 100,
                                ...(droppedItems.length > 0 ? { items: droppedItems } : {}),
                                ...(recycledItems.length > 0
                                    ? { recycled: recycledItems }
                                    : {}),
                            });
                        }
                    }
                }
            }, error => {
                // Only a rejected settlement can put the monster back into play.
                console.error('Unconfirmed kill rolled back', killId, error instanceof Error ? error.message : String(error));
                if (m.lastKillId !== killId) return;
                m.pendingSettlement = false;
                m.hp = 1; m.respawnAt = 0; m.state = 'idle'; m.dirty = true;
                wsHub.broadcastToUsers(this.players.keys(), {
                    type:'field.monsters.reconcile',mapId:this.meta.id,mode:this.isMultiplayer?'multi':'solo',
                    monsters:[this.snapshotMonster(m,Date.now())],
                });
            })
            .catch(error => {
                console.error('Kill notification failed', killId, error);
                notifyCombat('role resync', () => wsHub.sendToUser(ownerUserId, {type: 'role.resync'}));
            });
    }

    for (const victim of killedPlayers) {
        this.handlePlayerDeath(victim, 'player', attacker.userId, attacker.nickname, now);
    }
}
