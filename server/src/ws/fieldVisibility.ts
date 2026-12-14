import { forgetMovement } from './ActorMovement';
import { forgetOpponent } from './PkSync';
import {
    MONSTER_TEMPLATES
} from '../../../Project/assets/scripts/core/MonsterTemplates';
import {
    resolvePkNameColor
} from '../../../Project/assets/scripts/core/PkRules';
import type { BinaryMonsterSyncTuple } from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import { visibleCandidates } from './worldIndex';
import { wsHub } from './wsHub';


import { FIELD_MONSTER_AOI_HALF_X, FIELD_MONSTER_AOI_HALF_Y, inFieldEnterAoi, inFieldLeaveAoi,
    inFieldMonsterAoi, MINIMAP_PLAYERS_SYNC_INTERVAL_MS, MINIMAP_SYNC_MIN_INTERVAL_MS,
    roundCoord2, ServerMonsterState, ServerPlayerState, toPlayerSnapshot } from './fieldModel';
import type { FieldRoom } from './fieldRoom';

export function isBossMonster(this: FieldRoom, monsterId: number): boolean {
    const m = this.monsters.get(monsterId);
    return Boolean(m && MONSTER_TEMPLATES[m.kind]?.category === 'boss');
}

export function aoiCellOf(this: FieldRoom, x: number, y: number): string {
    // Cell width (2) must satisfy 2 * cell < enterMargin (11.5 - 7.3 = 4.2) so two movers
    // cannot enter each other's viewport without at least one crossing a cell boundary.
    return `${Math.floor(x / 2)},${Math.floor(y / 2)}`;
}

export function sendPeerEnter(this: FieldRoom, viewer: ServerPlayerState, peer: ServerPlayerState): void {
    const useCache =
        (peer.paralyzedUntil ?? 0) <= Date.now() && viewer.knownProfilePeers.has(peer.userId) && wsHub.supportsBinary(viewer.userId);
    if (useCache) {
        wsHub.sendToUser(viewer.userId, {
            type: 'field.peer.in',
            u: peer.userId,
            slot:peer.slot,
            x: roundCoord2(peer.x),
            y: roundCoord2(peer.y),
            f: peer.facing,
            m: peer.moving ? 1 : 0,
            hp: peer.hp,
            mhp: peer.maxHp,
            d: peer.dead ? 1 : 0,
            pk: peer.pkMode === 'all' ? 1 : peer.pkMode === 'justice' ? 2 : 0,
            nc: resolvePkNameColor(peer.pkPoints, peer.grayUntilMs, Date.now()),
        });
    } else {
        viewer.knownProfilePeers.add(peer.userId);
        wsHub.sendToUser(viewer.userId, {
            type: 'field.player.join',
            mapId: this.meta.id,
            player: toPlayerSnapshot(peer),
        });
    }
}

export function sendPeerLeave(this: FieldRoom, viewerId: number, peerId: number): void {
    forgetOpponent(this.players.get(viewerId),peerId);
    forgetMovement(this.players.get(viewerId),peerId);
    wsHub.sendToUser(viewerId, {
        type: 'field.player.leave',
        mapId: this.meta.id,
        userId: peerId,
    });
}

export function reconcileAoiForPlayer(this: FieldRoom, mover: ServerPlayerState, force = false): void {
    this.playerIndex.update(mover);
    const nextCell = this.aoiCellOf(mover.x, mover.y);
    if (!force && nextCell === mover.aoiCellKey) return;
    mover.aoiCellKey = nextCell;
    this.groundDrops.reveal(mover,this.meta.id);

    if (this.isMultiplayer && this.players.size > 1) {
        for (const peer of visibleCandidates(this.playerIndex,this.players,mover)) {
            if (peer.userId === mover.userId) continue;
            const seesPeer = mover.visiblePeers.has(peer.userId);
            if (!seesPeer) {
                if (inFieldEnterAoi(mover.x, mover.y, peer.x, peer.y)) {
                    mover.visiblePeers.add(peer.userId);
                    this.sendPeerEnter(mover, peer);
                    if (!peer.visiblePeers.has(mover.userId)) {
                        peer.visiblePeers.add(mover.userId);
                        this.sendPeerEnter(peer, mover);
                    }
                }
            } else if (!inFieldLeaveAoi(mover.x, mover.y, peer.x, peer.y)) {
                mover.visiblePeers.delete(peer.userId);
                this.sendPeerLeave(mover.userId, peer.userId);
                if (peer.visiblePeers.delete(mover.userId)) {
                    this.sendPeerLeave(peer.userId, mover.userId);
                }
            }
        }
    }

    if (!this.isMultiplayer) return;
    const now = Date.now();
    const radius = Math.max(FIELD_MONSTER_AOI_HALF_X, FIELD_MONSTER_AOI_HALF_Y);
    const visible = new Set<number>();
    const ms: BinaryMonsterSyncTuple[] = [];
    for (const m of this.monsterIndex.near(mover.x, mover.y, radius)) {
        if (m.hp <= 0 || !inFieldMonsterAoi(m.x, m.y, mover.x, mover.y)) continue;
        visible.add(m.id);
        if (force || !mover.visibleMonsters.has(m.id)) ms.push(monsterAnchor(this, m, now));
    }
    // A player can walk up to the last point of a mob that another player has
    // led elsewhere. Confirm that location before it enters the combat viewport.
    // Update the second index only after iteration, to avoid revisiting moved bins.
    for (const old of mover.monsterView.near(mover, radius)) {
        if (visible.has(old.id) || !inFieldMonsterAoi(old.x, old.y, mover.x, mover.y)) continue;
        const m = this.monsters.get(old.id);
        if (m && m.hp > 0) ms.push(monsterAnchor(this, m, now));
    }
    mover.visibleMonsters = visible;
    sendAnchors(this, mover, ms);
}

function monsterAnchor(room: FieldRoom, m: ServerMonsterState, now: number): BinaryMonsterSyncTuple {
    const owner = room.resolveValidMonsterOwner(m, now);
    return [m.id, m.x, m.y, m.facing, m.state, m.hp, owner?.userId ?? 0, owner?.nickname ?? '', true];
}

function sendAnchors(room: FieldRoom, viewer: ServerPlayerState, ms: BinaryMonsterSyncTuple[]) {
    if (room.isMultiplayer) {
        for (const [id, x, y] of ms) viewer.monsterView.remember(id, x, y);
    }
    sendMonsterUpdates(room, viewer, ms);
}

export function sendMonsterUpdates(room: FieldRoom, viewer: ServerPlayerState, ms: BinaryMonsterSyncTuple[]) {
    if (!ms.length) return;
    if (wsHub.supportsBinary(viewer.userId)) {
        wsHub.sendTick(viewer.userId, { ms }, ms.some(t => t.length > 6 || t[4] === 'idle') ? 1 : 2);
    } else {
        wsHub.sendToUser(viewer.userId, {
            type: 'field.monsters.sync', mapId: room.meta.id,
            monsters: ms.map(([id, x, y, facing, state, hp, ownerUserId, ownerName, snap]) =>
                ({ id, x, y, facing, state, hp, ownerUserId, ownerName, snap })),
        });
    }
}

// Track both directions of a visibility change while the viewer stands still.
export function projectMonster(room: FieldRoom, viewer: ServerPlayerState, t: BinaryMonsterSyncTuple,
    now: number, includeFar: boolean): BinaryMonsterSyncTuple | undefined {
    const [id, x, y] = t;
    const close = inFieldMonsterAoi(x, y, viewer.x, viewer.y);
    const entering = close && !viewer.visibleMonsters.has(id);
    if (!close) {
        viewer.visibleMonsters.delete(id);
        if (!includeFar) return;
    } else if (entering) {
        viewer.visibleMonsters.add(id);
    }
    const m = entering || !close ? room.monsters.get(id) : undefined;
    const projected = m ? monsterAnchor(room, m, now) : t;
    viewer.monsterView.remember(id, projected[1], projected[2]);
    return projected;
}

export function collectMinimapPlayers(this: FieldRoom, excludeUserId?: number): Array<[number, number, number]> {
    const list: Array<[number, number, number]> = [];
    for (const p of this.players.values()) {
        if (p.userId === excludeUserId || p.dead || p.hp <= 0) continue;
        list.push([p.userId, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
    }
    return list;
}

export function maybeBroadcastMinimapPlayers(this: FieldRoom, now: number): void {
    if (!this.isMultiplayer || this.players.size === 0) return;
    if (!this.nextPlayerRadarAt) {
        // Each new player already receives the initial list. Spread the next samples over
        // distinct room phases, even when many maps start or change their load tier together.
        let phase = 0;
        for (const c of this.meta.id) phase = (phase * 31 + c.charCodeAt(0)) >>> 0;
        this.nextPlayerRadarAt = now + 1200 + phase % 1800;
    }
    if (now < this.nextPlayerRadarAt) return;
    this.nextPlayerRadarAt = now + MINIMAP_PLAYERS_SYNC_INTERVAL_MS + wsHub.getBandwidthLoadLevel() * 1000;
    const delta=this.radar.sample(this.players.values(),now);
    if(delta)wsHub.broadcastToUsers(this.players.keys(),{type:'mini.update',mapId:this.meta.id,...delta});
}

export function syncMinimapMonsters(this: FieldRoom, userId: number): void {
    const viewer = this.players.get(userId);
    if (!viewer) return;
    const now = Date.now();
    if (now - viewer.lastMinimapSyncAt < MINIMAP_SYNC_MIN_INTERVAL_MS) return;
    viewer.lastMinimapSyncAt = now;
    if (this.isMultiplayer) {
        wsHub.sendToUser(
            userId,
            {
                type: 'field.minimap.players',
                mapId: this.meta.id,
                players: this.collectMinimapPlayers(userId),
            },
            { droppable: true }
        );
    }
    const ms: BinaryMonsterSyncTuple[] = [];
    for (const m of this.monsters.values()) {
        if (m.hp <= 0) continue;
        const near = inFieldMonsterAoi(m.x, m.y, viewer.x, viewer.y);
        if (near && viewer.visibleMonsters.has(m.id)) {
            ms.push([m.id, roundCoord2(m.x), roundCoord2(m.y), m.facing, m.state, m.hp]);
        } else {
            ms.push(monsterAnchor(this, m, now));
        }
        if (near) viewer.visibleMonsters.add(m.id);
        else viewer.visibleMonsters.delete(m.id);
    }
    sendAnchors(this, viewer, ms);
}

export function nearbyPlayerIds(this: FieldRoom,
    x: number,
    y: number,
    alwaysInclude?: Iterable<number>
): number[] {
    const ids: number[] = [];
    const seen = alwaysInclude ? new Set<number>() : null;
    if (alwaysInclude && seen) {
        for (const uid of alwaysInclude) {
            if (uid > 0 && this.players.has(uid) && !seen.has(uid)) {
                seen.add(uid);
                ids.push(uid);
            }
        }
    }
    for (const p of this.playerIndex.near(x,y,21)) {
        const uid=p.userId;
        if (seen?.has(uid)) continue;
        if (inFieldLeaveAoi(p.x, p.y, x, y)) {
            ids.push(uid);
        }
    }
    return ids;
}
