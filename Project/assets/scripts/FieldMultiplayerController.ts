import { PlayerViews } from './render/PlayerViews';
import { REMOTE_NAME_GAP, remoteNameY } from './render/RemoteActorManager';
import type { FieldMovePayload } from './core/FieldPresenceTypes';
import { FrameBudget } from './render/FrameBudget';
import { Node, UITransform, Vec3 } from 'cc';
import type { Point } from './core/Battle';
import type { FieldGroundDropSnapshot, FieldServerEvent, PkMode } from './core/FieldPresenceTypes';
import { PkNameColor } from './core/PkRules';
import { HERO_COLLISION_RADIUS, PlayerCollisionBody } from './core/MapTerrain';
import { OnlineSaveSession } from './OnlineSaveSession';
import { HdHealthFramesLike, FieldMultiplayerHost, RemoteFieldPlayerView, MonsterMotionTarget } from './multiplayer/FieldTypes';
import { buildEnterPayload, syncLocalState, setPkMode, notifyLocalTeleport, canAttackRemote, notifyLocalAttackStart, notifyLocalAttackRelease, applyPendingLocalNudge, flushLocalMove } from './multiplayer/LocalPresence';
import { stepGroundDropAutoPickup, stepMonsters, monsterEvent, applyMonsterSnapshots, applyUnitOwnership, clearOwnershipForUser, clearAllMonsterOwnership } from './multiplayer/MonsterEvents';
import { stepRemotePlayers,applyInitialNonOverlappingPlacement,upsertRemote } from './multiplayer/RemotePlayers';
import { playerEvent, applyPlayerHpSync, startRemoteAttackAnimation } from './multiplayer/PlayerEvents';

export type {FieldMultiplayerHost,RemoteFieldPlayerView,HdHealthFramesLike} from './multiplayer/FieldTypes';
export class FieldMultiplayerController extends PlayerViews<RemoteFieldPlayerView,FieldMultiplayerHost> {
    readonly minimapPlayers = new Map<number, { x: number; y: number }>();
    readonly groundDrops = new Map<string, FieldGroundDropSnapshot>();
    readonly groundDropPickupAttemptAt = new Map<string, number>();
    readonly monsterMotions = new Map<number, MonsterMotionTarget>();
    private readonly unsubEvents: () => void;
    private readonly initialSnapshotWaiters = new Set<(received: boolean) => void>();
    private initialSnapshotReceived = false;
    private hasPlacedHero = false;
    private pkRequest = 0;
    private pkWindup?: { reqId: number; targetId: number; play: () => void };
    readonly sendFocus = (targetId:number) => this.session.sendCommand({type:'field.focus',targetId});
    lastStateFingerprint = '';

    protected sendMove(m:FieldMovePayload){return this.session.sendFieldMove(m);}

    constructor(session:OnlineSaveSession,host:FieldMultiplayerHost) {
        super(session,host);
        this.unsubEvents = this.session.subscribeFieldEvents(event => this.handleServerEvent(event));
        host.battle.canPredictAttack = () => this.session.fieldLink.canPredict();
        host.battle.hasHeroCorrection = () => this.hasPendingCorrection;
        this.session.setFieldPresenceProvider(() => this.buildEnterPayload(), ready => {
            if (this.destroyed) return;
            this.host.battle.setFieldSynchronized(ready);
            if (ready) this.resolveInitialSnapshot(true);
            else {
                this.cancelPkWindup();
                this.initialSnapshotReceived = false;
                this.monsterMotions.clear();
                this.pacing.reset();
                this.inputs.clear(this.localMoveSeq);
                this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
            }
        });
    }

    get count(): number {
        return this.remotes.size;
    }

    waitForInitialSnapshot(timeoutMs = 1500): Promise<boolean> {
        if (this.initialSnapshotReceived) return Promise.resolve(true);
        if (this.destroyed) return Promise.resolve(false);
        return new Promise<boolean>(resolve => {
            let timer: ReturnType<typeof setTimeout> | null = null;
            const settle = (received: boolean) => {
                if (timer !== null) {
                    clearTimeout(timer);
                    timer = null;
                }
                this.initialSnapshotWaiters.delete(settle);
                resolve(received);
            };
            this.initialSnapshotWaiters.add(settle);
            if (timeoutMs > 0) {
                timer = setTimeout(() => settle(false), timeoutMs);
            }
        });
    }

    private resolveInitialSnapshot(received: boolean): void {
        if (received) this.initialSnapshotReceived = true;
        if (!this.initialSnapshotWaiters.size) return;
        for (const settle of Array.from(this.initialSnapshotWaiters)) {
            settle(received);
        }
    }

    getRemoteView(userId: number): RemoteFieldPlayerView | undefined {
        return this.remotes.get(userId);
    }

    getCollisionBodies(): PlayerCollisionBody[] {
        const bodies: PlayerCollisionBody[] = [];
        for (const entry of this.remotes.values()) {
            if (entry.dead || entry.hp <= 0) continue;
            bodies.push({
                id: entry.userId,
                x: entry.renderX,
                y: entry.renderY,
                radius: HERO_COLLISION_RADIUS,
            });
        }
        return bodies;
    }

    collectMinimapPlayers(out: Array<{ x: number; y: number }>): void {
        out.length = 0;
        for (const entry of this.remotes.values()) {
            if (entry.dead || entry.hp <= 0) continue;
            out.push({ x: entry.renderX, y: entry.renderY });
        }
        for (const [userId, pos] of this.minimapPlayers.entries()) {
            if (this.remotes.has(userId)) continue;
            out.push(pos);
        }
    }

    getRoots(): IterableIterator<Node> {
        const self = this;
        return (function* () {
            for (const entry of self.remotes.values()) {
                yield entry.root;
            }
        })();
    }

    getSnapshotList(): Array<{
        userId: number;
        nickname: string;
        level: number;
        x: number;
        y: number;
        hp: number;
        maxHp: number;
        dead: boolean;
        pkMode: PkMode;
        nameColor: PkNameColor;
        outfitId: string;
        weaponId: string;
    }> {
        return Array.from(this.remotes.values()).map(entry => ({
            userId: entry.userId,
            nickname: entry.nickname,
            level: entry.level,
            x: entry.renderX,
            y: entry.renderY,
            hp: entry.hp,
            maxHp: entry.maxHp,
            dead: entry.dead,
            pkMode: entry.pkMode,
            nameColor: entry.nameColor,
            outfitId: entry.appliedOutfitId,
            weaponId: entry.appliedWeaponId,
        }));
    }

    isAppearanceInUse(kind: 'outfit' | 'weapon', id: string): boolean {
        if (!id) return false;
        for (const entry of this.remotes.values()) {
            if (kind === 'outfit') {
                if (entry.desiredOutfitId === id || entry.appliedOutfitId === id) return true;
            } else if (entry.desiredWeaponId === id || entry.appliedWeaponId === id) {
                return true;
            }
        }
        return false;
    }

    /** Hit-test living remote players in UI coordinates (matching monsterAt ergonomics). */
    remotePlayerAt(uiPoint: Point): RemoteFieldPlayerView | null {
        const transform = this.host.objectsLayer.getComponent(UITransform);
        if (!transform) return null;
        const local = transform.convertToNodeSpaceAR(new Vec3(uiPoint.x, uiPoint.y, 0));
        let picked: RemoteFieldPlayerView | null = null;
        let frontmost = -1;

        for (const entry of this.remotes.values()) {
            if (entry.dead || entry.hp <= 0 || !entry.root.activeInHierarchy) continue;
            const dx = local.x - entry.root.position.x;
            const dy = local.y - entry.root.position.y;
            const shadowW = entry.shadow.getComponent(UITransform)?.width || 52;
            const halfBodyW = Math.max(28, shadowW * 0.62);
            const overBody = Math.abs(dx) <= halfBodyW && dy >= -12 && dy <= entry.barY + 6;
            const overHeader =
                Math.abs(dx) <= 56 && dy >= entry.health.position.y - 6 && dy <= entry.label.node.position.y + 18;
            if (!overBody && !overHeader) continue;
            const order = entry.root.getSiblingIndex();
            if (order > frontmost) {
                frontmost = order;
                picked = entry;
            }
        }
        return picked;
    }

    readonly buildEnterPayload = buildEnterPayload;

    readonly syncLocalState = syncLocalState;

    readonly setPkMode = setPkMode;

    readonly notifyLocalTeleport = notifyLocalTeleport;

    readonly canAttackRemote = canAttackRemote;

    waitForPkWindup(targetId: number, play: () => void): number {
        const reqId = ++this.pkRequest;
        this.pkWindup = { reqId, targetId, play };
        return reqId;
    }

    cancelPkWindup(): void {
        this.pkWindup = undefined;
    }

    readonly notifyLocalAttackStart = notifyLocalAttackStart;

    readonly notifyLocalAttackRelease = notifyLocalAttackRelease;

    readonly frameBudget=new FrameBudget();
    update(dt: number): void {
        if (this.destroyed || !this.host.battle.fieldSynchronized) return;
        this.frameBudget.sample(dt);
        this.applyPendingLocalNudge(dt);
        this.flushLocalMove(dt);
        this.stepRemotePlayers(dt);
        this.stepMonsters(dt);
        this.stepGroundDropAutoPickup();
    }

    readonly stepGroundDropAutoPickup = stepGroundDropAutoPickup;

    readonly applyPendingLocalNudge = applyPendingLocalNudge;

    get hasPendingCorrection(): boolean {
        return Math.abs(this.pendingLocalNudgeX) >= 1e-4 || Math.abs(this.pendingLocalNudgeY) >= 1e-4;
    }

    queueLocalCorrection(point: Point): void {
        const hero = this.host.battle.hero;
        this.pendingLocalNudgeX = point.x - hero.x;
        this.pendingLocalNudgeY = point.y - hero.y;
    }

    readonly flushLocalMove = flushLocalMove;

    readonly stepRemotePlayers = stepRemotePlayers;

    readonly stepMonsters = stepMonsters;

    private handleServerEvent(event: FieldServerEvent): void {
        if (this.destroyed) return;

        if (event.type === 'disconnected') {
            this.pacing.reset();
            this.inputs.clear(this.localMoveSeq);
            this.pendingLocalNudgeX=this.pendingLocalNudgeY=0;
            this.host.battle.releaseRemoteTargetLock();
            this.clearAllMonsterOwnership();
            this.clearAllRemotes();
            this.minimapPlayers.clear();
            if (this.groundDrops.size > 0) {
                const ids = Array.from(this.groundDrops.keys());
                this.groundDrops.clear();
                this.groundDropPickupAttemptAt.clear();
                this.host.onGroundDropsRemove?.(ids);
            }
            return;
        }

        if (event.mapId !== this.host.mapId) return;

        if (event.type === 'pk.windup') {
            const pending = this.pkWindup;
            if (!pending || pending.reqId !== event.reqId || pending.targetId !== event.targetId) return;
            this.cancelPkWindup();
            const battle = this.host.battle;
            if (battle.hero.hp > 0 && battle.hero.castPhase !== 'none' &&
                battle.lockedRemotePlayer?.userId === event.targetId && battle.lockedRemotePlayer.engageEnabled) {
                pending.play();
            }
            return;
        }
        if (event.type === 'pk.rejected' && this.pkWindup?.targetId === event.targetId) this.cancelPkWindup();

        if(event.type==='minimap.delta'){
            if(event.full)this.minimapPlayers.clear();
            for(const uid of event.remove)this.minimapPlayers.delete(uid);
            for(let i=0;i+2<event.updates.length;i+=3){
                const uid=event.updates[i];
                if(uid!==this.session.userId)this.minimapPlayers.set(uid,{x:event.updates[i+1]/2,y:event.updates[i+2]/2});
            }
            return;
        }
        if (event.type === 'minimap.players') {
            this.minimapPlayers.clear();
            for (const t of event.players) {
                const uid = t[0];
                if (uid <= 0 || uid === this.session.userId) continue;
                this.minimapPlayers.set(uid, { x: t[1], y: t[2] });
            }
            return;
        }

        if (event.type === 'paralysis') {
            const until = Date.now() + event.remainingMs;
            if (event.targetKind === 'monster') {
                const unit = this.host.battle.units[event.targetId];
                if (unit && unit.kind !== 'hero' && unit.hp > 0) {
                    unit.paralyzedUntil = until;
                    unit.x = event.x;
                    unit.y = event.y;
                    this.monsterMotions.delete(unit.id);
                }
            } else if (event.targetId === this.session.userId) {
                this.host.battle.hero.paralyzedUntil = until;
                this.inputs.clear(this.localMoveSeq);
                this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
                this.host.battle.hero.x = event.x;
                this.host.battle.hero.y = event.y;
            } else {
                const peer = this.remotes.get(event.targetId);
                if (peer) {
                    peer.paralyzedUntil = until;
                    this.playback.reset(peer);
                    peer.pendingAttackRelease = false;
                    peer.liveUntil = Math.max(peer.liveUntil,until);
                    peer.targetX = event.x;
                    peer.targetY = event.y;
                    peer.remoteMoving = false;
                }
            }
            return;
        }
        if (event.type === 'snapshot') {
            this.pacing.reset();
            this.inputs.clear(this.localMoveSeq);
            this.pendingLocalNudgeX=this.pendingLocalNudgeY=0;
            this.host.battle.hero.paralyzedUntil = Date.now() + (event.self.paralysisRemainingMs ?? 0);
            this.minimapPlayers.clear();
            if (event.minimapPlayers?.length) {
                for (const t of event.minimapPlayers) {
                    const uid = t[0];
                    if (uid <= 0 || uid === this.session.userId) continue;
                    this.minimapPlayers.set(uid, { x: t[1], y: t[2] });
                }
            }
            const incomingIds = new Set<number>();
            for (const player of event.players) {
                if (!player || player.userId === this.session.userId) continue;
                incomingIds.add(player.userId);
                this.upsertRemote(player, true);
            }
            for (const existingId of Array.from(this.remotes.keys())) {
                if (!incomingIds.has(existingId)) {
                    this.removeRemote(existingId);
                }
            }
            this.applyMonsterSnapshots(event.monsters);
            this.host.onLocalHeroHpSync(event.self.hp, event.self.maxHp);
            if (event.self.nameColor) {
                this.host.onSelfNameColorChanged?.(event.self.nameColor);
            }
            if (typeof event.self.pkPoints === 'number') {
                this.host.onSelfPkPointsChanged?.(event.self.pkPoints);
            }
            if (this.groundDrops.size > 0) {
                const staleIds = Array.from(this.groundDrops.keys());
                this.groundDrops.clear();
                this.groundDropPickupAttemptAt.clear();
                this.host.onGroundDropsRemove?.(staleIds);
            }
            if (event.groundDrops?.length) {
                for (const drop of event.groundDrops) {
                    this.groundDrops.set(drop.dropId, drop);
                }
                this.host.onGroundDropsSpawn?.(event.groundDrops);
            }
            const resume = this.hasPlacedHero && !event.self.dead && event.self.hp > 0 &&
                !event.self.paralysisRemainingMs;
            this.applyInitialNonOverlappingPlacement(event.self, resume);
            this.hasPlacedHero = true;
            this.host.battle.syncServerSwordCooldowns(event.self.skillCooldownsMs);
            if (event.self.dead || event.self.hp <= 0) {
                this.host.onLocalHeroKilled('', 'monster');
            }
            this.host.onSnapshotApplied?.();
            return;
        }

        if (event.type === 'position') {
            const hero = this.host.battle.hero;
            const corrected=this.inputs.reconcile(event.cseq,event,hero,
                (desired,from)=>this.host.battle.resolveHeroMovement(from,desired));
            if(!corrected)return;
            // A newer absolute stop supersedes in-flight running positions.
            if (event.cseq !== undefined && event.cseq < this.localMoveSeq && !this.lastSentMoving) return;
            const dist = Math.hypot(corrected.x - hero.x, corrected.y - hero.y);
            if (dist < 0.08) {
                this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
                return;
            }
            // A discrepancy bigger than the hero's radius is a different
            // standing position, even if the server can still accept this swing.
            if (hero.state === 'attack' && dist < hero.radius) {
                if (event.cseq === this.localMoveSeq && !this.lastSentMoving) {
                    this.queueLocalCorrection(this.host.battle.resolveAttackContact(corrected));
                }
                return;
            }
            this.queueLocalCorrection(corrected);
            return;
        }

        if (event.type.startsWith('player.') || event.type === 'players.hp' || event.type === 'combat.hit') {
            this.playerEvent(event);
        } else {
            this.monsterEvent(event);
        }
    }

    readonly playerEvent = playerEvent;

    readonly monsterEvent = monsterEvent;

    readonly applyPlayerHpSync = applyPlayerHpSync;

    readonly startRemoteAttackAnimation = startRemoteAttackAnimation;

    readonly applyMonsterSnapshots = applyMonsterSnapshots;

    readonly applyInitialNonOverlappingPlacement = applyInitialNonOverlappingPlacement;

    readonly upsertRemote=upsertRemote;

    protected outfitAnchor(entry:RemoteFieldPlayerView,anchor:number,ratio:number) {
        if(entry.grayTinted){
            entry.grayTinted=false;
            this.host.paralysisAppearance.update(entry,true,entry.hitTinted);
        }
        const nameY=remoteNameY(anchor,ratio,true);
        entry.barY=nameY-REMOTE_NAME_GAP;
        entry.health.setPosition(0,entry.barY);
        return nameY;
    }

    protected releaseAvatar(entry:RemoteFieldPlayerView) {
        if(this.host.battle.lockedRemotePlayer?.userId===entry.userId)this.host.battle.releaseRemoteTargetLock();
        entry.swordEffects.destroy();
    }

    readonly applyUnitOwnership = applyUnitOwnership;

    readonly clearOwnershipForUser = clearOwnershipForUser;

    readonly clearAllMonsterOwnership = clearAllMonsterOwnership;


    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        this.cancelPkWindup();
        this.resolveInitialSnapshot(false);
        this.unsubEvents();
        this.session.setFieldPresenceProvider(null);
        this.host.battle.canPredictAttack = undefined;
        this.host.battle.hasHeroCorrection = undefined;
        this.host.battle.setFieldSynchronized(false);
        this.session.sendFieldLeave();
        this.clearAllMonsterOwnership();
        this.clearAllRemotes();
        this.minimapPlayers.clear();
        this.monsterMotions.clear();
    }
}
