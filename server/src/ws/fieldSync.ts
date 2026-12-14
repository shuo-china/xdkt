import { actorPriority } from '../../../Project/assets/scripts/core/ActorSync';
import { actorBatchPeriod, collectMovement, movementDue, visibleMoves } from './ActorMovement';
import { receivedHit, hitTuple } from './CombatResults';
import { receivedAction, isOpponent } from './PkSync';
import {
    type BinaryFieldTickData,
    type BinaryMonsterSyncTuple,
} from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import { wsHub } from './wsHub';
import { inFieldLeaveAoi,MONSTER_SYNC_INTERVAL_MS,roundCoord2 } from './fieldModel';
import { projectMonster, sendMonsterUpdates } from './fieldVisibility';

import type { FieldRoom } from './fieldRoom';

// The expanded map covers the entire field, regardless of the room's player count.
function includeDistantMonster(room: FieldRoom, t: BinaryMonsterSyncTuple, viewerId: number) {
    return room.players.size === 1 || t[6] === viewerId || room.isBossMonster(t[0]);
}

export function publishTick(this: FieldRoom, now:number) {
    this.maybeBroadcastMinimapPlayers(now);
    // 2b. Unified high-density room tick (players.size > 4) vs low-latency single events (<= 4)
    const crowdedMode = this.isMultiplayer && this.players.size > 4;
    if (!crowdedMode) {
        if (this.isMultiplayer) {
            const pending=collectMovement(this.players,now,true);
            if (pending.size) for (const v of this.players.values()) {
                const mv=visibleMoves(this.players,v,pending);
                if(!mv.length)continue;
                if(wsHub.supportsBinary(v.userId))wsHub.sendTick(v.userId,{mv},mv.some(t=>!t[4])?1:2);
                else wsHub.sendToUser(v.userId,{type:'field.tick',mapId:this.meta.id,mv});
            }
        }
        if (this.pendingPlayerAttackStarts.length > 0) {
            const pendingStarts = this.pendingPlayerAttackStarts.splice(0);
            if (this.isMultiplayer && this.players.size > 1) {
                for (const action of pendingStarts) {
                    const [
                    uid,
                    targetKindFlag,
                    targetId,
                    facing,
                    castSpeedBps,
                    ox,
                    oy,
                    dx,
                    dy,
                    swingId,
                    ] = action;
                    const actor=this.players.get(uid);
                    if (!actor) continue;
                    wsHub.broadcastToUsers(
                        Array.from(actor.visiblePeers).filter(id=>this.players.get(id)?.visiblePeers.has(uid) && !receivedAction(action,id)),
                        {
                            type: 'field.player.attack_start',
                            mapId: this.meta.id,
                            userId: uid,
                            swingId,
                            targetKind: targetKindFlag === 1 ? 'player' : 'monster',
                            targetId,
                            facing,
                            castSpeedBps,
                            origin: { x: ox, y: oy },
                            direction: { x: dx, y: dy },
                        },
                        uid
                    );
                }
            }
        }

        if (this.pendingPlayerAttacks.length > 0) {
            const pendingAttacks = this.pendingPlayerAttacks.splice(0);
            if (this.isMultiplayer && this.players.size > 1) {
                for (const action of pendingAttacks) {
                    const [
                    uid,
                    targetKindFlag,
                    targetId,
                    facing,
                    ability,
                    gongshaFlag,
                    cishaFlag,
                    castSpeedBps,
                    ox,
                    oy,
                    dx,
                    dy,
                    swingId,
                    swingAgeMs,
                    ] = action;
                    const actor=this.players.get(uid);
                    if (!actor) continue;
                    wsHub.broadcastToUsers(
                        Array.from(actor.visiblePeers).filter(id=>this.players.get(id)?.visiblePeers.has(uid) && !receivedAction(action,id)),
                        {
                            type: 'field.player.attack',
                            mapId: this.meta.id,
                            userId: uid,
                            swingId,
                            swingAgeMs,
                            targetKind: targetKindFlag === 1 ? 'player' : 'monster',
                            targetId,
                            facing,
                            ability,
                            gongshaEnabled: gongshaFlag === 1,
                            cishaEnabled: cishaFlag === 1,
                            castSpeedBps,
                            origin: { x: ox, y: oy },
                            direction: { x: dx, y: dy },
                        },
                        uid
                    );
                }
            }
        }

        if (this.pendingMonsterAttacks.length === 1) {
            const singleAtk = this.pendingMonsterAttacks[0];
            this.pendingMonsterAttacks.length = 0;
            const recipients = this.isMultiplayer && this.players.size > 1
                ? this.nearbyPlayerIds(singleAtk.x, singleAtk.y, [singleAtk.targetUserId])
                : Array.from(this.players.keys());
            if (this.isMultiplayer) {
                for (const id of recipients) {
                    this.players.get(id)?.monsterView.remember(singleAtk.monsterId, singleAtk.x, singleAtk.y);
                }
            }
            wsHub.broadcastToUsers(
                recipients,
                {
                    type: 'field.monster.attack',
                    mapId: this.meta.id,
                    ...singleAtk,
                }
            );
        } else if (this.pendingMonsterAttacks.length > 1) {
            const batchAtks = this.pendingMonsterAttacks.splice(0);
            if (this.isMultiplayer) {
                for (const viewer of this.players.values()) {
                    for (const a of batchAtks) viewer.monsterView.remember(a.monsterId, a.x, a.y);
                }
            }
            wsHub.broadcastToUsers(this.players.keys(), {
                type: 'field.monsters.attack',
                mapId: this.meta.id,
                attacks: batchAtks,
            });
        }

        if (this.pendingTickHits.length > 0) {
            const batchHits = this.pendingTickHits.splice(0);
            this.flushHits(batchHits);
        }

        if (now - this.lastMonsterSyncAt >= MONSTER_SYNC_INTERVAL_MS) {
            this.lastMonsterSyncAt = now;
            const updates = this.collectChangedMonsters(now);
            if (!updates.length) return;
            for (const viewer of this.players.values()) {
                if (!this.isMultiplayer) {
                    sendMonsterUpdates(this, viewer, updates);
                    continue;
                }
                const ms: BinaryMonsterSyncTuple[] = [];
                for (const t of updates) {
                    const always = includeDistantMonster(this, t, viewer.userId);
                    const update = projectMonster(this, viewer, t, now, always);
                    if (update) ms.push(update);
                }
                sendMonsterUpdates(this, viewer, ms);
            }
        }
        return;
    }

    let maxVisible = 0,urgentMove=false;
    for (const p of this.players.values()) {
        if(movementDue(p,now))urgentMove=true;
        if (p.visiblePeers.size > maxVisible) maxVisible = p.visiblePeers.size;
    }
    const loadLevel = wsHub.getBandwidthLoadLevel();
    const batchIntervalMs = actorBatchPeriod(maxVisible,loadLevel);
    const syncMovement=now-this.lastMoveBatchSyncAt>=batchIntervalMs;
    if (!syncMovement && !urgentMove && !this.pendingPlayerAttacks.length && !this.pendingPlayerAttackStarts.length && !this.pendingTickHits.length && !this.pendingMonsterAttacks.length) {
        return;
    }
    if(syncMovement)this.lastMoveBatchSyncAt = now;

    const movedById=collectMovement(this.players,now,syncMovement);
    const asTuples =
        this.pendingPlayerAttackStarts.length > 0
            ? this.pendingPlayerAttackStarts.splice(0)
            : undefined;
    const atTuples =
        this.pendingPlayerAttacks.length > 0
            ? this.pendingPlayerAttacks.splice(0)
            : undefined;
    const maTuples =
        this.pendingMonsterAttacks.length > 0
            ? this.pendingMonsterAttacks
                  .splice(0)
                  .map(a => [a.monsterId, a.targetUserId, a.x, a.y, a.facing] as const)
            : undefined;
    const rawHits =
        this.pendingTickHits.length > 0 ? this.pendingTickHits.splice(0) : undefined;
    const htTuples=rawHits?.map(hitTuple);

    let msTuples: BinaryMonsterSyncTuple[] | undefined;
    const monsterIntervalMs = maxVisible >= 36 || loadLevel >= 1 ? 280 : 220;
    if (now - this.lastMonsterSyncAt >= monsterIntervalMs) {
        this.lastMonsterSyncAt = now;
        const changed = this.collectChangedMonsters(now);
        if (changed.length) msTuples = changed;
    }

    if (syncMovement || movedById.size || asTuples || atTuples || maTuples || htTuples || msTuples) {
        // Per-viewer rectangular viewport AOI slicing: guarantees 100% in-viewport visibility with zero off-screen waste.
        for (const viewer of this.players.values()) {
            const vx = viewer.x;
            const vy = viewer.y;
            const vid = viewer.userId;
            const viewerCrowded = viewer.visiblePeers.size >= 16 || loadLevel === 2;
            const vMv=movedById.size?visibleMoves(this.players,viewer,movedById):undefined;
            let viewerCritical=vMv?.some(t=>!t[4])??false;
            const close=(x:number,y:number)=>actorPriority((x-vx)**2+(y-vy)**2,viewer.visiblePeers.size)===1;
            // A room tick may follow a join or a change of crowd size. Never
            // replay a swing already queued on the connection, or leak it beyond AOI.
            const pending=(t:NonNullable<BinaryFieldTickData['as']>[number] | NonNullable<BinaryFieldTickData['at']>[number])=>
                t[0]!==vid && viewer.visiblePeers.has(t[0]) && this.players.get(t[0])?.visiblePeers.has(vid) && !receivedAction(t,vid);
            const vAs=asTuples?.filter(pending);
            const vAt=atTuples?.filter(pending);
            const vMa = maTuples
                ? maTuples.filter(t => {
                      if (t[1] === vid) return true;
                      return inFieldLeaveAoi(t[2], t[3], vx, vy);
                  })
                : undefined;
            const vHt =
                htTuples && rawHits
                    ? htTuples.filter((t, idx) => {
                          const h = rawHits[idx];
                          if (receivedHit(h,vid)) return false;
                          if (
                              (h.attackerKind === 'player' && h.attackerId === vid) ||
                              (h.targetKind === 'player' && h.targetId === vid) ||
                              h.ownerUserId === vid
                          ) {
                              if (h.ownerUserId !== undefined) viewerCritical = true;
                              return true;
                          }
                          if(viewerCrowded && h.targetHp>0 && h.targetKind==='player'){
                              if(!viewer.visiblePeers.has(h.targetId))return false;
                              const peer=this.players.get(h.targetId);
                              if(peer&&(loadLevel===2||!close(peer.x,peer.y))&&!isOpponent(viewer,peer,now)){
                                  // Only the health bar matters here. Sample current HP, never replay old hits.
                                  viewer.delayedHealth.add(h.targetId);
                                  return false;
                              }
                          }
                          if (h.targetKind === 'monster') {
                              const m = this.monsters.get(h.targetId);
                              if (!m) return false;
                              if(viewerCrowded&&h.targetHp>0&&viewer.pendingMonsterSwing?.monsterId!==m.id&&!close(m.x,m.y)){
                                  if(inFieldLeaveAoi(m.x,m.y,vx,vy))viewer.delayedMonsters.add(m.id);
                                  return false;
                              }
                              if (inFieldLeaveAoi(m.x, m.y, vx, vy)) {
                                  if (h.ownerUserId !== undefined) viewerCritical = true;
                                  return true;
                              }
                              return false;
                          }
                          return viewer.visiblePeers.has(h.targetId);
                      })
                    : undefined;
            // Match WorldEvents order when one tick contains both an attack and a newer position.
            for (const a of vMa ?? []) viewer.monsterView.remember(a[0], a[2], a[3]);
            let vMs: BinaryMonsterSyncTuple[] | undefined;
            for (const t of msTuples ?? []) {
                const always = includeDistantMonster(this, t, vid);
                const update = projectMonster(this, viewer, t, now, always);
                if (!update) continue;
                if (update.length > 6 || update[4] === 'idle') viewerCritical = true;
                (vMs ??= []).push(update);
            }

            if(viewer.delayedMonsters.size&&syncMovement){
                for(const id of viewer.delayedMonsters){
                    const m=this.monsters.get(id);
                    if(!m||m.hp<=0||!inFieldLeaveAoi(m.x,m.y,vx,vy)||vMs?.some(t=>t[0]===id))continue;
                    const owner=this.resolveValidMonsterOwner(m,now);
                    const update = projectMonster(this, viewer, [id,roundCoord2(m.x),roundCoord2(m.y),m.facing,m.state,
                        m.hp,owner?.userId??0,owner?.nickname??''], now, true);
                    if (update) (vMs ??= []).push(update);
                }
                viewer.delayedMonsters.clear();
            }
            const hasAny =
                (vMv && vMv.length > 0) ||
                (vAs && vAs.length > 0) ||
                (vAt && vAt.length > 0) ||
                (vMa && vMa.length > 0) ||
                (vHt && vHt.length > 0) ||
                (vMs && vMs.length > 0);
            if (!hasAny) continue;

            const droppable = !viewerCritical && !(vAt && vAt.length) && !(vHt && vHt.length);
            if (wsHub.supportsBinary(vid)) {
                const binPayload: BinaryFieldTickData = {};
                if (vMv && vMv.length) binPayload.mv = vMv;
                if (vAs && vAs.length) binPayload.as = vAs;
                if (vAt && vAt.length) binPayload.at = vAt;
                if (vMa && vMa.length) binPayload.ma = vMa;
                if (vHt && vHt.length) binPayload.ht = vHt;
                if (vMs && vMs.length) binPayload.ms = vMs;
                const direct=vHt?.some(t=>t[0]&&t[1]===vid||t[2]&&t[3]===vid);
                const near=viewerCritical||vAt?.some(t=>t[1]&&t[2]===vid||close(t[8],t[9]))
                    ||vAs?.some(t=>t[1]&&t[2]===vid||close(t[5],t[6]))||vMa?.some(t=>t[1]===vid||close(t[2],t[3]))
                    ||vMs?.some(t=>close(t[1],t[2]));
                wsHub.sendTick(vid,binPayload,direct?0:near?1:2);
            } else {
                const tickPacket: Record<string, unknown> = {
                    type: 'field.tick',
                    mapId: this.meta.id,
                };
                if (vMv && vMv.length) tickPacket.mv = vMv;
                if (vAs && vAs.length) tickPacket.as = vAs;
                if (vAt && vAt.length) tickPacket.at = vAt;
                if (vMa && vMa.length) tickPacket.ma = vMa;
                if (vHt && vHt.length) tickPacket.ht = vHt;
                if (vMs && vMs.length) tickPacket.ms = vMs;
                wsHub.sendToUser(vid, tickPacket, { droppable });
            }
        }
    }
}

export function collectChangedMonsters(this: FieldRoom, now: number): BinaryMonsterSyncTuple[] {
    const changed: BinaryMonsterSyncTuple[] = [];
    for (const m of this.monsters.values()) {
        if (!m.dirty || m.hp <= 0) continue;
        const owner = this.resolveValidMonsterOwner(m, now);
        const ownerId = owner ? owner.userId : 0;
        const ownerName = owner ? owner.nickname : '';
        const rx = roundCoord2(m.x);
        const ry = roundCoord2(m.y);
        const ownerChanged =
            m.forceSyncOwner ||
            ownerId !== m.lastSyncedOwnerId ||
            ownerName !== m.lastSyncedOwnerName;
        const stateOrHpChanged =
            m.state !== m.lastSyncedState ||
            m.facing !== m.lastSyncedFacing ||
            m.hp !== m.lastSyncedHp;
        const posDelta = Math.hypot(rx - m.lastSyncedX, ry - m.lastSyncedY);
        const minDelta = m.state === 'idle' ? 0.005 : 0.035;

        if (!ownerChanged && !stateOrHpChanged && posDelta < minDelta) {
            if (m.state === 'idle') {
                m.dirty = false;
            }
            continue;
        }

        m.dirty = false;
        m.regenDirty = false;
        m.forceSyncOwner = false;
        m.lastHpSyncAt = now;
        m.lastSyncedX = rx;
        m.lastSyncedY = ry;
        m.lastSyncedFacing = m.facing;
        m.lastSyncedState = m.state;
        m.lastSyncedHp = m.hp;
        m.lastSyncedOwnerId = ownerId;
        m.lastSyncedOwnerName = ownerName;

        changed.push(ownerChanged
            ? [m.id, rx, ry, m.facing, m.state, m.hp, ownerId, ownerName]
            : [m.id, rx, ry, m.facing, m.state, m.hp]);
    }
    return changed;
}
