import { PlayerViews, type Avatar, type AvatarHost } from './render/PlayerViews';
import { Color } from 'cc';
import type { Node, SpriteFrame } from 'cc';
import { PkNameColor,pkNameColorRgb,resolvePkNameColor } from './core/PkRules';
import type { OnlineSaveSession } from './OnlineSaveSession';
import { HERO_COLLISION_RADIUS, PLAYER_COLLISION_DIAMETER, type PlayerCollisionBody } from './core/MapTerrain';
import type { TownEnterPayload, TownMovePayload, TownPlayerSnapshot, TownServerEvent } from './core/TownPresenceTypes';

export interface TownRemoteHost extends AvatarHost {
    readonly mapId:string;
    readonly shadowFrame:SpriteFrame;
    getLocalHeroState(): {
        x: number;
        y: number;
        facing: 1 | -1;
        moving: boolean;
        outfitId: string;
        weaponId: string;
        level: number;
    };
    onSnapshotApplied?(): void;
    onSelfNameColorChanged?(color: PkNameColor): void;
    onSelfPkPointsChanged?(pkPoints: number): void;
}

export class TownRemotePlayers extends PlayerViews<Avatar,TownRemoteHost> {
    private readonly unsubEvents: () => void;
    private readonly initialSnapshotWaiters = new Set<(received: boolean) => void>();
    private initialSnapshotReceived = false;
    private lastSentOutfitId = '';
    private lastSentWeaponId = '';
    private lastSentLevel = 0;

    protected sendMove(m:TownMovePayload){return this.session.sendTownMove(m);}

    constructor(session:OnlineSaveSession, host:TownRemoteHost) {
        super(session,host);
        this.unsubEvents = this.session.subscribeTownEvents(event => this.handleServerEvent(event));
        this.session.setTownPresenceProvider(() => this.buildEnterPayload());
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

    getCollisionBodies(): PlayerCollisionBody[] {
        const bodies: PlayerCollisionBody[] = [];
        for (const entry of this.remotes.values()) {
            bodies.push({
                id: entry.userId,
                x: entry.renderX,
                y: entry.renderY,
                radius: HERO_COLLISION_RADIUS,
            });
        }
        return bodies;
    }

    getRemoteRoot(userId: number): Node | undefined { return this.remotes.get(userId)?.root; }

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
        facing: 1 | -1;
        moving: boolean;
        outfitId: string;
        weaponId: string;
        nameColor: PkNameColor;
        label: string;
    }> {
        return Array.from(this.remotes.values()).map(entry => ({
            userId: entry.userId,
            nickname: entry.nickname,
            level: entry.level,
            x: entry.renderX,
            y: entry.renderY,
            facing: entry.facing,
            moving: entry.animation === 'run',
            outfitId: entry.appliedOutfitId,
            weaponId: entry.appliedWeaponId,
            nameColor: entry.nameColor,
            label: entry.label.string,
        }));
    }

    isAppearanceInUse(kind: 'outfit' | 'weapon', id: string): boolean {
        if (!id) return false;
        for (const entry of this.remotes.values()) {
            if (kind === 'outfit') {
                if (entry.desiredOutfitId === id || entry.appliedOutfitId === id) return true;
            } else {
                if (entry.desiredWeaponId === id || entry.appliedWeaponId === id) return true;
            }
        }
        return false;
    }

    private buildEnterPayload(): TownEnterPayload | null {
        if (this.destroyed) return null;
        const local = this.host.getLocalHeroState();
        this.lastSentX = local.x;
        this.lastSentY = local.y;
        this.lastSentFacing = local.facing;
        this.lastSentMoving = local.moving;
        this.lastSentOutfitId = local.outfitId;
        this.lastSentWeaponId = local.weaponId;
        this.lastSentLevel = local.level;
        return {
            mapId: this.host.mapId,
            x: local.x,
            y: local.y,
            facing: local.facing,
            moving: local.moving,
            outfitId: local.outfitId,
            weaponId: local.weaponId,
            level: local.level,
        };
    }

    syncLocalState(): void {
        if (this.destroyed) return;
        const local = this.host.getLocalHeroState();
        if (
            local.outfitId === this.lastSentOutfitId &&
            local.weaponId === this.lastSentWeaponId &&
            local.level === this.lastSentLevel
        ) {
            return;
        }
        this.lastSentOutfitId = local.outfitId;
        this.lastSentWeaponId = local.weaponId;
        this.lastSentLevel = local.level;
        this.session.sendTownState({
            outfitId: local.outfitId,
            weaponId: local.weaponId,
            level: local.level,
        });
    }

    update(dt: number): void {
        if (this.destroyed) return;
        let hero=this.host.getLocalHeroState();
        if (Math.abs(this.pendingLocalNudgeX)>=1e-4 || Math.abs(this.pendingLocalNudgeY)>=1e-4){
            this.smoothCorrection(hero.x,hero.y,dt);
            hero=this.host.getLocalHeroState();
        }
        this.sendPosition(dt,hero.x,hero.y,hero.facing,hero.moving);
        const scale=this.host.heroDisplayScale(),clock=this.session.serverClock,now=Date.now();
        const safeDt=Math.max(0,Math.min(dt,.1));
        for(const entry of this.remotes.values()){
            if(this.stepAvatar(entry,hero.x,hero.y,scale,safeDt,now,clock))this.locomotion(entry);
        }
    }

    private handleServerEvent(event: TownServerEvent): void {
        if (this.destroyed) return;

        if (event.type === 'disconnected') {
            this.pacing.reset();
            this.inputs.clear(this.localMoveSeq);
            this.pendingLocalNudgeX=this.pendingLocalNudgeY=0;
            this.clearAllRemotes();
            return;
        }

        if (event.mapId !== this.host.mapId) return;

        if (event.type === 'snapshot') {
            this.pacing.reset();
            this.inputs.clear(this.localMoveSeq);
            this.pendingLocalNudgeX=this.pendingLocalNudgeY=0;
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
            this.applyInitialNonOverlappingPlacement(event.self);
            if (event.self?.nameColor) {
                this.host.onSelfNameColorChanged?.(event.self.nameColor);
            }
            if (typeof event.self?.pkPoints === 'number') {
                this.host.onSelfPkPointsChanged?.(event.self.pkPoints);
            }
            this.host.onSnapshotApplied?.();
            this.resolveInitialSnapshot(true);
            return;
        }

        if (event.type === 'position') {
            const local = this.host.getLocalHeroState();
            const corrected=this.inputs.reconcile(event.cseq,event,local,p=>this.host.resolveSafeLocalPosition(p));
            if(!corrected)return;
            const dist = Math.hypot(corrected.x - local.x, corrected.y - local.y);
            if (dist < 0.08) {
                return;
            }
            if (local.moving && dist < 0.85) {
                this.pendingLocalNudgeX = corrected.x - local.x;
                this.pendingLocalNudgeY = corrected.y - local.y;
                return;
            }
            this.pendingLocalNudgeX = 0;
            this.pendingLocalNudgeY = 0;
            this.host.relocateLocalHero(corrected.x, corrected.y, false);
            this.lastSentX = corrected.x;
            this.lastSentY = corrected.y;
            return;
        }

        if (event.type === 'join') {
            if (!event.player || event.player.userId === this.session.userId) return;
            this.upsertRemote(event.player, true);
            const local = this.host.getLocalHeroState();
            if (
                local.moving &&
                Math.hypot(local.x - event.player.x, local.y - event.player.y) <
                    PLAYER_COLLISION_DIAMETER - 0.02
            ) {
                const safe = this.host.resolveSafeLocalPosition({ x: local.x, y: local.y });
                if (safe.adjusted) {
                    this.host.relocateLocalHero(safe.x, safe.y, false);
                    this.lastSentX = safe.x;
                    this.lastSentY = safe.y;
                    this.session.sendTownMove({
                        x: safe.x,
                        y: safe.y,
                        facing: local.facing,
                        moving: local.moving,
                    });
                }
            }
            return;
        }

        if (event.type === 'move') {
            if (event.userId === this.session.userId) return;
            const entry = this.remotes.get(event.userId);
            if (!entry) return;
            this.receiveMove(entry,event);
            return;
        }

        if (event.type === 'update') {
            if (event.userId === this.session.userId) {
                if (event.nameColor) {
                    this.host.onSelfNameColorChanged?.(event.nameColor);
                }
                if (typeof event.pkPoints === 'number') {
                    this.host.onSelfPkPointsChanged?.(event.pkPoints);
                }
                return;
            }
            const entry = this.remotes.get(event.userId);
            if (!entry) return;
            entry.nickname = event.nickname || entry.nickname;
            entry.level = Math.max(1, Math.floor(event.level || entry.level));
            entry.label.string = this.formatName(entry.level, entry.nickname);
            const nextColor =
                event.nameColor ??
                (event.pkPoints !== undefined
                    ? resolvePkNameColor(event.pkPoints, 0, Date.now())
                    : undefined);
            if (nextColor) {
                entry.nameColor = nextColor;
                const [r, g, b] = pkNameColorRgb(nextColor);
                entry.label.color = new Color(r, g, b);
            }
            this.syncRemoteOutfit(entry, event.outfitId);
            this.syncRemoteWeapon(entry, event.weaponId);
            return;
        }

        if (event.type === 'leave') {
            this.removeRemote(event.userId);
        }
    }

    private applyInitialNonOverlappingPlacement(selfPos?: {
        x: number;
        y: number;
        adjusted?: boolean;
    }): void {
        const local = this.host.getLocalHeroState();
        const overlapsRemote = (x: number, y: number) => {
            for (const entry of this.remotes.values()) {
                if (Math.hypot(x - entry.renderX, y - entry.renderY) < PLAYER_COLLISION_DIAMETER - 1e-3) {
                    return true;
                }
            }
            return false;
        };

        const localOverlaps = overlapsRemote(local.x, local.y);
        if (!selfPos?.adjusted && !localOverlaps) {
            return;
        }

        const preferred = selfPos ? { x: selfPos.x, y: selfPos.y } : { x: local.x, y: local.y };
        const resolved = overlapsRemote(preferred.x, preferred.y)
            ? this.host.resolveSafeLocalPosition(preferred)
            : { x: preferred.x, y: preferred.y, adjusted: true };

        this.host.relocateLocalHero(resolved.x, resolved.y, !local.moving);
        this.lastSentX = resolved.x;
        this.lastSentY = resolved.y;

        if (!selfPos || Math.hypot(resolved.x - selfPos.x, resolved.y - selfPos.y) > 0.01) {
            this.session.sendTownMove({
                x: resolved.x,
                y: resolved.y,
                facing: local.facing,
                moving: false,
            });
        }
    }

    private upsertRemote(player: TownPlayerSnapshot, snapPosition: boolean): void {
        const existing = this.remotes.get(player.userId);
        if (existing) {
            existing.nickname = player.nickname || existing.nickname;
            existing.level = Math.max(1, Math.floor(player.level || 1));
            existing.label.string = this.formatName(existing.level, existing.nickname);
            const nextColor =
                player.nameColor ??
                (player.pkPoints !== undefined
                    ? resolvePkNameColor(player.pkPoints, 0, Date.now())
                    : undefined);
            if (nextColor) {
                existing.nameColor = nextColor;
                const [r, g, b] = pkNameColorRgb(nextColor);
                existing.label.color = new Color(r, g, b);
            }
            this.resetPose(existing,player,snapPosition);
            return;
        }
        const avatar=this.createAvatar(player,this.host.shadowFrame,false,false);
        if(avatar)this.attachAvatar(avatar,player);
    }

    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        this.resolveInitialSnapshot(false);
        this.unsubEvents();
        this.session.setTownPresenceProvider(null);
        this.session.sendTownLeave();
        this.clearAllRemotes();
    }
}
