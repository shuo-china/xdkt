import type { FieldMultiplayerController } from '../FieldMultiplayerController';
import { actorPriority } from '../core/ActorSync';
import { MotionTrack } from '../network/Motion';
import type { Unit } from '../core/Battle';
import type { FieldGroundDropSnapshot, FieldMonsterSnapshot, FieldServerEvent } from '../core/FieldPresenceTypes';
import { PK_SWITCH_HINT, PK_GROUND_PICKUP_RANGE } from '../core/PkRules';
export function stepGroundDropAutoPickup(this: FieldMultiplayerController): void {
    if (this.groundDrops.size === 0) return;
    const hero = this.host.battle.hero;
    if (!hero || hero.hp <= 0) return;
    const now = Date.now();
    for (const drop of this.groundDrops.values()) {
        const dist = Math.hypot(hero.x - drop.x, hero.y - drop.y);
        if (dist > PK_GROUND_PICKUP_RANGE) continue;
        const lastAttempt = this.groundDropPickupAttemptAt.get(drop.dropId) ?? 0;
        if (now - lastAttempt < 450) continue;
        this.groundDropPickupAttemptAt.set(drop.dropId, now);
        this.session.sendFieldGroundDropPickup(drop.dropId);
        break;
    }
}

export function stepMonsters(this: FieldMultiplayerController, dt: number): void {
    const safeDt = dt > 0 ? Math.min(dt, 0.1) : 0;
    const battle=this.host.battle,hero=battle.hero,now=this.session.serverClock;
    for(const [id,motion] of this.monsterMotions){
        const unit=battle.units[id];
        if(!unit || unit.kind==='hero'||unit.hp<=0){
            this.monsterMotions.delete(id);
            continue;
        }
        const dx=motion.targetX-hero.x,dy=motion.targetY-hero.y;
        const priority=actorPriority(dx*dx+dy*dy,this.remotes.size,id===hero.target);
        motion.renderX=unit.x;
        motion.renderY=unit.y;
        motion.track.advance(motion,now,safeDt,Math.max(2.2,unit.speed||3.4),priority<2);
        unit.x=motion.renderX;
        unit.y=motion.renderY;
    }
}

export function monsterEvent(this: FieldMultiplayerController, event:FieldServerEvent){
    if (event.type === 'drops.spawn') {
        const added: FieldGroundDropSnapshot[] = [];
        for (const drop of event.drops) {
            if (!drop?.dropId || this.groundDrops.has(drop.dropId)) continue;
            this.groundDrops.set(drop.dropId, drop);
            added.push(drop);
        }
        if (added.length > 0) {
            this.host.onGroundDropsSpawn?.(added);
        }
        return;
    }

    if (event.type === 'drops.remove') {
        const removed: string[] = [];
        for (const dropId of event.dropIds) {
            if (this.groundDrops.delete(dropId)) {
                removed.push(dropId);
            }
            this.groundDropPickupAttemptAt.delete(dropId);
        }
        if (removed.length > 0) {
            this.host.onGroundDropsRemove?.(removed, event.pickedByUserId);
        }
        return;
    }

    if (event.type === 'drop.pickup_result') {
        if (event.ok && event.catalogId) {
            this.host.onGroundDropPickedUp?.(event.catalogId, event.name || event.catalogId);
        }
        return;
    }

    if (event.type === 'summary') {
        // Entry summaries and distant deaths update the same units as a full
        // snapshot. Only a change of life should rebuild or hide an actor.
        const points: FieldMonsterSnapshot[] = [];
        const data = event.data;
        for (let i = 0; i + 4 < data.length; i += 5) {
            const unit = this.host.battle.units[data[i]];
            if (!unit || unit.kind === 'hero') continue;
            points.push({
                id: unit.id, kind: unit.kind, spawnId: unit.origin.spawnId ?? '',
                x: data[i + 1] / 100, y: data[i + 2] / 100, hp: data[i + 3], maxHp: unit.maxHp,
                facing: data[i + 4] ? 1 : -1, state: data[i + 3] > 0 ? 'idle' : 'die', respawnRemainingMs: 0,
            });
        }
        this.applyMonsterSnapshots(points, 'correction');
        return;
    }

    if (event.type === 'monsters.reconcile') {
        if (event.mode !== (this.host.isMultiplayer ? 'multi' : 'solo')) return;
        // A rejected swing can involve two living copies at different positions.
        // Apply the authoritative point without replaying a spawn, hit or reward.
        const battle = this.host.battle;
        const rejected = event.rejectedAttack;
        if (rejected && rejected.cseq === this.localMoveSeq && battle.hero.hp > 0 && battle.hero.state !== 'run' &&
            event.monsters.some(m => m.id === battle.hero.target)) {
            this.inputs.clear(rejected.cseq);
            this.queueLocalCorrection(rejected);
            battle.cancelMonsterAttack(battle.hero.target);
        }
        this.applyMonsterSnapshots(event.monsters, 'correction');
        return;
    }

    if (event.type === 'monsters.sync') {
        for (const m of event.monsters) {
            const unit = this.host.battle.units[m.id];
            if (!unit || unit.kind === 'hero') continue;
            if (unit.hp <= 0 || unit.state === 'die') {
                // Only an ordered handoff can establish a new life. Ignore stale motion deltas.
                if (m.snap && m.hp > 0) this.applyMonsterSnapshots([{
                    ...m, kind: unit.kind, spawnId: unit.origin.spawnId ?? '',
                    maxHp: m.maxHp ?? unit.maxHp, respawnRemainingMs: 0,
                }]);
                continue;
            }
            if (m.snap) {
                // A handoff from a distant marker has no continuous trajectory.
                this.monsterMotions.delete(m.id);
                unit.x = m.x;
                unit.y = m.y;
                unit.state = m.state;
            } else {
                let motion=this.monsterMotions.get(m.id);
                if (!motion) {
                    motion={renderX:unit.x,renderY:unit.y,targetX:m.x,targetY:m.y,track:new MotionTrack()};
                    motion.track.record(unit.x,unit.y,false,this.session.frameTime-150,Date.now()-150);
                }
                motion.targetX=m.x;
                motion.targetY=m.y;
                motion.track.record(m.x, m.y, m.state === 'run', this.session.frameTime);
                this.monsterMotions.set(m.id, motion);
            }
            unit.facing = m.facing;
            unit.hp = m.hp;
            if (m.maxHp !== undefined && m.maxHp > 0) {
                unit.maxHp = m.maxHp;
            }
            if (m.ownerUserId !== undefined) {
                this.applyUnitOwnership(
                    unit,
                    unit.hp > 0 ? m.ownerUserId : 0,
                    unit.hp > 0 ? m.ownerName : ''
                );
            }
            if (unit.hp > 0 && m.state !== 'attack') {
                unit.state = m.state;
            }
        }
        return;
    }

    if (event.type === 'monster.attack') {
        const unit = this.host.battle.units[event.monsterId];
        if (unit && unit.kind !== 'hero' && unit.hp > 0) {
            this.monsterMotions.delete(event.monsterId);
            unit.x = event.x;
            unit.y = event.y;
            unit.facing = event.facing;
            unit.state = 'attack';
            this.host.onMonsterAttack(event.monsterId, event.x, event.y, event.facing);
        }
        return;
    }

    if (event.type === 'loot.fx') {
        if (event.ownerUserId > 0 && event.ownerUserId !== this.session.userId) {
            this.host.onRemoteLootFx?.(
                event.ownerUserId,
                event.x,
                event.y,
                event.items,
                event.recycled
            );
        }
        return;
    }

    if (event.type === 'monster.death') {
        const unit = this.host.battle.units[event.monsterId];
        if (unit && unit.kind !== 'hero') {
            unit.x = event.x;
            unit.y = event.y;
            unit.hp = 0;
            unit.state = 'die';
            unit.deathPosition = { x: event.x, y: event.y };
            unit.serverRespawnAt = Date.now() + event.respawnRemainingMs;
            this.applyUnitOwnership(unit, 0, '');
            this.monsterMotions.delete(event.monsterId);
            this.host.battle.releaseTargetLock(event.monsterId);
            const rewardOwnerUserId = event.ownerUserId || event.killerUserId;
            this.host.onMonsterDeath(
                event.monsterId,
                event.spawnId,
                event.kind,
                event.x,
                event.y,
                event.respawnRemainingMs,
                rewardOwnerUserId === this.session.userId,
                event.killId,
                event.reward
            );
        }
        return;
    }

    if (event.type === 'monster.spawn') {
        const m = event.monster;
        const unit = this.host.battle.units[m.id];
        if (unit && unit.kind !== 'hero') {
            unit.x = m.x;
            unit.y = m.y;
            unit.facing = m.facing;
            unit.hp = m.hp;
            unit.maxHp = m.maxHp;
            unit.state = 'idle';
            unit.deathPosition = undefined;
            unit.serverRespawnAt = undefined;
            unit.paralyzedUntil = 0;
            this.applyUnitOwnership(unit, m.ownerUserId, m.ownerName);
            this.monsterMotions.delete(m.id);
            this.host.onMonsterSpawn(m);
        }
        return;
    }

    if (event.type === 'pk.rejected' && (event.reason === 'peace_mode' || event.reason === 'protected_target')) {
        this.host.showWarningToast(event.message || PK_SWITCH_HINT);
    }
}

export function applyMonsterSnapshots(this: FieldMultiplayerController, snapshots: FieldMonsterSnapshot[], mode: 'initial' | 'correction' = 'initial'): void {
    const now = Date.now();
    for (const m of snapshots) {
        const unit = this.host.battle.units[m.id];
        if (!unit || unit.kind === 'hero') continue;
        const wasDead = unit.hp <= 0 || unit.state === 'die';
        // A lethal hit sets HP to zero before its death event closes the actor.
        const deathApplied = wasDead && unit.serverRespawnAt !== undefined;
        unit.x = m.x;
        unit.y = m.y;
        unit.facing = m.facing;
        unit.hp = m.hp;
        unit.maxHp = m.maxHp;
        unit.state = m.hp <= 0 ? 'die' : m.state;
        unit.deathPosition = m.deathPosition ? { ...m.deathPosition } : undefined;
        unit.paralyzedUntil = now + (m.paralysisRemainingMs ?? 0);
        unit.serverRespawnAt =
            m.hp <= 0 ? now + Math.max(0, m.respawnRemainingMs) : undefined;
        this.applyUnitOwnership(
            unit,
            m.hp > 0 ? m.ownerUserId : 0,
            m.hp > 0 ? m.ownerName : ''
        );
        this.monsterMotions.delete(m.id);
        if (m.hp <= 0) this.host.battle.releaseTargetLock(m.id);
        if (mode === 'correction' && (m.hp > 0 ? !wasDead : deathApplied)) continue;
        if (m.hp > 0) {
            this.host.onMonsterSpawn(m);
        } else {
            this.host.onMonsterDeath(
                m.id,
                m.spawnId,
                m.kind,
                m.x,
                m.y,
                m.respawnRemainingMs,
                false,
                ''
            );
        }
    }
}

export function applyUnitOwnership(this: FieldMultiplayerController, unit: Unit, ownerUserId?: number, ownerName?: string): void {
    const uid = Number(ownerUserId) || 0;
    if (uid > 0) {
        unit.ownerUserId = uid;
        unit.ownerName = typeof ownerName === 'string' ? ownerName.trim() : '';
    } else {
        unit.ownerUserId = 0;
        unit.ownerName = '';
    }
}

export function clearOwnershipForUser(this: FieldMultiplayerController, userId: number): void {
    if (!userId) return;
    for (const unit of this.host.battle.units) {
        if (unit && unit.kind !== 'hero' && unit.ownerUserId === userId) {
            unit.ownerUserId = 0;
            unit.ownerName = '';
        }
    }
}

export function clearAllMonsterOwnership(this: FieldMultiplayerController): void {
    for (const unit of this.host.battle.units) {
        if (unit && unit.kind !== 'hero') {
            unit.ownerUserId = 0;
            unit.ownerName = '';
        }
    }
}
