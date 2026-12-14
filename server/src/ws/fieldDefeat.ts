import {
    distance
} from '../../../Project/assets/scripts/core/Battle';
import type {
    EquipmentInstance
} from '../../../Project/assets/scripts/core/EconomyStore';
import type {
    FieldGroundDropSnapshot
} from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import {
    isLawfulPkTarget,
    PK_GROUND_DROP_TTL_MS,
    PK_GROUND_PICKUP_RANGE,
    PK_KILL_GAIN
} from '../../../Project/assets/scripts/core/PkRules';
import {
    claimAuthoritativeGroundDrop,
    persistAuthoritativePkPoints,
    recordAuthoritativePlayerDefeat,
    settleAuthoritativePlayerDeathDrop
} from '../services/roleService';
import { pkRuntimeState } from './pkRuntimeState';
import { wsHub } from './wsHub';


import { sanitizeCoord,ServerGroundDrop,ServerPlayerState,toGroundDropSnapshot } from './fieldModel';
import type { FieldRoom } from './fieldRoom';

export function handlePlayerDeath(this: FieldRoom,
    victim: ServerPlayerState,
    killerKind: 'player' | 'monster',
    killerId: number,
    killerName: string,
    now: number,
    killerIsBoss = false
): void {
    const deathX = Math.round(victim.x * 1000) / 1000;
    const deathY = Math.round(victim.y * 1000) / 1000;
    const victimPk = victim.pkPoints;
    const wasLawful = isLawfulPkTarget(victimPk, victim.grayUntilMs, now);

    // Clear gray status immediately upon death.
    if (victim.grayUntilMs > 0) {
        victim.grayUntilMs = 0;
        pkRuntimeState.clearGray(victim.userId);
        this.broadcastPlayerUpdate(victim, true);
    } else {
        pkRuntimeState.clearGray(victim.userId);
    }

    if (!this.isMultiplayer) {
        wsHub.broadcastToUsers(this.nearbyPlayerIds(deathX,deathY,[victim.userId,killerKind==='player'?killerId:0]), {
            type: 'field.player.death',
            mapId: this.meta.id,
            userId: victim.userId,
            killerKind,
            killerId,
            killerName,
            ...(killerIsBoss ? { killerIsBoss: true } : {}),
            x: deathX,
            y: deathY,
        });
        this.persistVictimDefeat(victim.userId);
        return;
    }

    const grantKillerPkPoints =
        killerKind === 'player' && killerId !== victim.userId && wasLawful;
    const killerState = killerKind === 'player' ? this.players.get(killerId) : undefined;
    let expectedKillerEpoch = killerState?.pkEpoch ?? 0;
    let killerUnflushedDecay = 0;
    if (grantKillerPkPoints && killerState) {
        killerUnflushedDecay = Math.max(0, killerState.persistedPkPoints - killerState.pkPoints);
        killerState.pkPoints += PK_KILL_GAIN;
        killerState.persistedPkPoints = killerState.pkPoints;
        killerState.lastPkDecayAt = now;
        killerState.pkEpoch += 1;
        expectedKillerEpoch = killerState.pkEpoch;
        this.broadcastPlayerUpdate(killerState, true);
    }

    void settleAuthoritativePlayerDeathDrop({
        victimUserId: victim.userId,
        victimPkPoints: victimPk,
        killerKind,
        killerUserId: killerKind === 'player' ? killerId : undefined,
        grantKillerPkPoints,
        ...(killerUnflushedDecay > 0 ? { killerUnflushedDecay } : {}),
    })
        .then(settled => {
            if (settled.victimSync) {
                const liveVictim = this.players.get(victim.userId);
                if (liveVictim) {
                    liveVictim.persistedPkPoints = liveVictim.pkPoints;
                }
                wsHub.sendToUser(victim.userId, {
                    type: 'role.delta',
                    saveRevision: settled.victimSync.saveRevision,
                    economyDelta: settled.victimSync.economyDelta,
                });
            }
            if (settled.killerSync && killerKind === 'player') {
                const liveKiller = this.players.get(killerId);
                if (liveKiller && liveKiller.pkEpoch === expectedKillerEpoch) {
                    const changed = liveKiller.pkPoints !== settled.killerSync.pkPoints;
                    liveKiller.pkPoints = settled.killerSync.pkPoints;
                    liveKiller.persistedPkPoints = settled.killerSync.pkPoints;
                    if (changed) {
                        liveKiller.lastPkDecayAt = Date.now();
                        this.broadcastPlayerUpdate(liveKiller, true);
                    }
                }
                wsHub.sendToUser(killerId, {
                    type: 'role.delta',
                    saveRevision: settled.killerSync.saveRevision,
                    economyDelta: settled.killerSync.economyDelta,
                });
            }

            wsHub.broadcastToUsers(this.nearbyPlayerIds(deathX,deathY,[victim.userId,killerKind==='player'?killerId:0]), {
                type: 'field.player.death',
                mapId: this.meta.id,
                userId: victim.userId,
                killerKind,
                killerId,
                killerName,
                ...(killerIsBoss ? { killerIsBoss: true } : {}),
                x: deathX,
                y: deathY,
                ...(settled.droppedSummaries.length > 0
                    ? { droppedItems: settled.droppedSummaries }
                    : {}),
            });

            if (settled.groundDrops.length > 0) {
                this.spawnGroundDrops(
                    settled.groundDrops,
                    deathX,
                    deathY,
                    victim.nickname,
                    Date.now()
                );
            }
        })
        .catch(() => {
            wsHub.broadcastToUsers(this.nearbyPlayerIds(deathX,deathY,[victim.userId,killerKind==='player'?killerId:0]), {
                type: 'field.player.death',
                mapId: this.meta.id,
                userId: victim.userId,
                killerKind,
                killerId,
                killerName,
                ...(killerIsBoss ? { killerIsBoss: true } : {}),
                x: deathX,
                y: deathY,
            });
            this.persistVictimDefeat(victim.userId);
        });
}

export function spawnGroundDrops(this: FieldRoom,
    items: Array<{ instance: EquipmentInstance; name: string }>,
    originX: number,
    originY: number,
    victimName: string,
    now: number
): void {
    if (!items.length) return;
    const cols = Math.ceil(Math.sqrt(items.length));
    const rows = Math.ceil(items.length / cols);
    items.forEach((entry, index) => {
        const row = Math.floor(index / cols);
        const rowSize = Math.min(cols, items.length - row * cols);
        const rawX = originX + ((index % cols) - (rowSize - 1) / 2) * 0.72;
        const rawY = originY + ((rows - 1) / 2 - row) * 0.58;
        const x = sanitizeCoord(rawX, this.coordLimitX, originX);
        const y = sanitizeCoord(rawY, this.coordLimitY, originY);
        const dropId = `${this.meta.id}_drop_${++this.dropCounter}_${now}`;
        const drop: ServerGroundDrop = {
            dropId,
            instance: entry.instance,
            name: entry.name,
            x,
            y,
            expiresAtMs: now + PK_GROUND_DROP_TTL_MS,
            victimName,
            claiming: false,
        };
        this.groundDrops.set(dropId, drop);
    });
    for(const p of this.players.values())this.groundDrops.reveal(p,this.meta.id);
}

export function handlePickupGroundDrop(this: FieldRoom, userId: number, rawDropId: unknown): void {
    if (!this.isMultiplayer) return;
    const dropId = typeof rawDropId === 'string' ? rawDropId.trim() : '';
    if (!dropId) return;
    const picker = this.players.get(userId);
    if (!picker || picker.dead || picker.hp <= 0) return;
    const drop = this.groundDrops.get(dropId);
    if (!drop || drop.claiming) return;
    const now = Date.now();
    if (now >= drop.expiresAtMs) {
        this.groundDrops.delete(dropId);
        wsHub.broadcastToUsers(this.players.keys(), {
            type: 'field.drops.remove',
            mapId: this.meta.id,
            dropIds: [dropId],
        });
        return;
    }
    if (distance(picker, drop) > PK_GROUND_PICKUP_RANGE + 0.8) {
        wsHub.sendToUser(userId, {
            type: 'field.drop.pickup_result',
            mapId: this.meta.id,
            dropId,
            ok: false,
            reason: 'too_far',
        });
        return;
    }
    drop.claiming = true;
    void claimAuthoritativeGroundDrop(userId, drop.instance)
        .then(claimed => {
            if (!claimed) {
                drop.claiming = false;
                wsHub.sendToUser(userId, {
                    type: 'field.drop.pickup_result',
                    mapId: this.meta.id,
                    dropId,
                    ok: false,
                    reason: 'claim_failed',
                });
                return;
            }
            this.groundDrops.delete(dropId);
            wsHub.sendToUser(userId, {
                type: 'role.delta',
                saveRevision: claimed.saveRevision,
                economyDelta: claimed.economyDelta,
            });
            wsHub.sendToUser(userId, {
                type: 'field.drop.pickup_result',
                mapId: this.meta.id,
                dropId,
                ok: true,
                catalogId: claimed.catalogId,
                name: drop.name,
            });
            wsHub.broadcastToUsers(this.players.keys(), {
                type: 'field.drops.remove',
                mapId: this.meta.id,
                dropIds: [dropId],
                pickedByUserId: userId,
                pickedByName: picker.nickname,
            });
        })
        .catch(() => {
            drop.claiming = false;
            wsHub.sendToUser(userId, {
                type: 'field.drop.pickup_result',
                mapId: this.meta.id,
                dropId,
                ok: false,
                reason: 'server_error',
            });
        });
}

export function flushPkPoints(this: FieldRoom, state: ServerPlayerState): void {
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

export function persistVictimDefeat(this: FieldRoom, victimUserId: number): void {
    void recordAuthoritativePlayerDefeat(victimUserId)
        .then(synced => {
            if (synced) {
                wsHub.sendToUser(victimUserId, {
                    type: 'role.delta',
                    saveRevision: synced.saveRevision,
                    economyDelta: synced.economyDelta,
                });
            }
        })
        .catch(() => {});
}
