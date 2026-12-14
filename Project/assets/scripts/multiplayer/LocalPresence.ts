import type { FieldMultiplayerController } from '../FieldMultiplayerController';
import type { BattleEvent } from '../core/Battle';
import type { FieldEnterPayload, PkMode } from '../core/FieldPresenceTypes';
import { canAttackPlayer } from '../core/PkRules';

export function buildEnterPayload(this: FieldMultiplayerController): FieldEnterPayload | null {
    if (this.destroyed) return null;
    const hero = this.host.battle.hero;
    const appearance = this.host.getLocalAppearance();
    const pkMode = this.host.getPkMode();
    const skillToggles = this.host.getSkillToggles();

    this.lastSentX = hero.x;
    this.lastSentY = hero.y;
    this.lastSentFacing = hero.facing < 0 ? -1 : 1;
    this.lastSentMoving = hero.state === 'run';
    this.lastStateFingerprint = JSON.stringify({ appearance, pkMode, skillToggles });

    return {
        mapId: this.host.mapId,
        mode: this.host.isMultiplayer ? 'multi' : 'solo',
        x: hero.x,
        y: hero.y,
        facing: this.lastSentFacing,
        moving: this.lastSentMoving,
        pkMode,
        skillToggles,
    };
}

export function syncLocalState(this: FieldMultiplayerController): void {
    if (this.destroyed) return;
    const appearance = this.host.getLocalAppearance();
    const pkMode = this.host.getPkMode();
    const skillToggles = this.host.getSkillToggles();
    const fingerprint = JSON.stringify({ appearance, pkMode, skillToggles });
    if (fingerprint === this.lastStateFingerprint) return;
    this.lastStateFingerprint = fingerprint;
    this.session.sendFieldState({
        pkMode,
        skillToggles,
    });
}

export function setPkMode(this: FieldMultiplayerController, pkMode: PkMode): void {
    if (this.destroyed) return;
    this.session.sendFieldPkMode(pkMode);
    this.syncLocalState();
}

export function notifyLocalTeleport(this: FieldMultiplayerController, x: number, y: number, facing: 1 | -1): void {
    if (this.destroyed) return;
    this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
    this.lastSentX = x;
    this.lastSentY = y;
    this.lastSentFacing = facing;
    this.lastSentMoving = false;
    this.pacing.reset();
    this.inputs.clear(this.localMoveSeq);
}

export function canAttackRemote(this: FieldMultiplayerController, userId: number): boolean {
    const target = this.remotes.get(userId);
    return this.host.isMultiplayer && !!target && !target.dead && target.hp > 0 &&
        canAttackPlayer(this.host.getPkMode(), target.nameColor);
}

export function notifyLocalAttackStart(this: FieldMultiplayerController, event: BattleEvent, playPk?: () => void): void {
    this.cancelPkWindup();
    if (this.destroyed || !this.host.battle.fieldSynchronized) return;
    const hero = this.host.battle.hero;
    if (!hero || hero.hp <= 0) return;

    const origin = event.origin ?? { x: hero.x, y: hero.y };
    const direction = event.direction ?? { x: hero.facing < 0 ? -1 : 1, y: 0 };
    const facing: 1 | -1 =
        Math.abs(direction.x) > 0.001
            ? direction.x >= 0
                ? 1
                : -1
            : hero.facing < 0
            ? -1
            : 1;

    const targetKind: 'player' | 'monster' | null =
        event.remoteTargetUserId !== undefined
            ? this.canAttackRemote(event.remoteTargetUserId)
                ? 'player'
                : null
            : event.target !== undefined && event.target >= 1
            ? 'monster'
            : null;
    if (!targetKind) return;
    if (targetKind === 'player') {
        const peer = this.remotes.get(event.remoteTargetUserId!);
        if (peer) peer.liveUntil = this.pacing.fastUntil = Date.now()+3500;
    }

    const targetId =
        targetKind === 'player' ? event.remoteTargetUserId! : event.target!;

    // Flush the attacker's settled stop position before broadcasting attack_start
    // so the server's origin matches where the swing actually began.
    const needsPositionFlush =
        this.lastSentMoving ||
        Number.isNaN(this.lastSentX) ||
        Math.hypot(hero.x - this.lastSentX, hero.y - this.lastSentY) > 0.01 ||
        facing !== this.lastSentFacing;
    if (needsPositionFlush) {
        const nextSeq = ++this.localMoveSeq;
        const sent = this.session.sendFieldMove({
            x: Math.round(hero.x * 100) / 100,
            y: Math.round(hero.y * 100) / 100,
            facing,
            moving: false,
            cseq: nextSeq,
        });
        if (sent) {
            this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
            this.inputs.remember(nextSeq,hero.x,hero.y);
            this.moveSendTimer = 0;
            this.lastSentX = hero.x;
            this.lastSentY = hero.y;
            this.lastSentFacing = facing;
            this.lastSentMoving = false;
        }
    }

    this.session.sendFieldAttackStart({
        ...(targetKind === 'player' && playPk ? { reqId: this.waitForPkWindup(targetId, playPk) } : {}),
        targetKind,
        targetId,
        facing,
        origin,
        direction,
    });
}

export function notifyLocalAttackRelease(this: FieldMultiplayerController, event: BattleEvent): void {
    if (this.destroyed || !this.host.battle.fieldSynchronized) return;
    const hero = this.host.battle.hero;
    const origin = event.origin ?? { x: hero.x, y: hero.y };
    const direction = event.direction ?? { x: hero.facing < 0 ? -1 : 1, y: 0 };

    if (event.remoteTargetUserId !== undefined) {
        if (!this.canAttackRemote(event.remoteTargetUserId)) return;
        this.session.sendFieldAttack({
            targetKind: 'player',
            targetId: event.remoteTargetUserId,
            ability: event.ability || 'cisha',
            gongshaEnabled: Boolean(event.gongshaEnabled),
            cishaEnabled: Boolean(event.cishaEnabled),
            origin,
            direction,
        });
        return;
    }

    if (event.target !== undefined && event.target >= 1) {
        this.session.sendFieldAttack({
            targetKind: 'monster',
            targetId: event.target,
            ability: event.ability || 'cisha',
            gongshaEnabled: Boolean(event.gongshaEnabled),
            cishaEnabled: Boolean(event.cishaEnabled),
            origin,
            direction,
        });
    }
}

export function applyPendingLocalNudge(this: FieldMultiplayerController, dt: number): void {
    if (!this.hasPendingCorrection) return;
    const hero = this.host.battle.hero;
    if (!hero || hero.hp <= 0) {
        this.pendingLocalNudgeX = 0;
        this.pendingLocalNudgeY = 0;
        return;
    }
    if (this.host.battle.time < (hero.moveReadyAt ?? 0)) return;
    const length = Math.hypot(this.pendingLocalNudgeX, this.pendingLocalNudgeY);
    const budget = hero.speed * Math.min(dt, .05);
    if (!(budget > 0)) return;
    const fraction = Math.min(1, budget / length);
    // The server has already resolved player contact. Keep terrain and fixed
    // monster blockers, without projecting the hero against delayed peer poses twice.
    const next = this.host.battle.resolveHeroMovement(hero, {
        x: hero.x + this.pendingLocalNudgeX * fraction,
        y: hero.y + this.pendingLocalNudgeY * fraction,
    }, false);
    const dx = next.x - hero.x, dy = next.y - hero.y;
    const leftX = this.pendingLocalNudgeX - dx, leftY = this.pendingLocalNudgeY - dy;
    if (Math.hypot(dx, dy) > budget + 1e-6 || Math.hypot(leftX, leftY) >= length) {
        this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
        return;
    }
    this.pendingLocalNudgeX = leftX;
    this.pendingLocalNudgeY = leftY;
    // An ordinary correction keeps the current route and attack intact.
    hero.x = next.x;
    hero.y = next.y;
    this.inputs.rebase(dx, dy);
    this.lastSentX += dx;
    this.lastSentY += dy;
}

export function flushLocalMove(this: FieldMultiplayerController, dt: number): void {
    const hero = this.host.battle.hero;
    if (!hero || hero.hp <= 0) return;
    const now=Date.now(),lock=this.host.battle.lockedRemotePlayer;
    const selected=lock && this.canAttackRemote(lock.userId)?lock.userId:0;
    if(this.host.isMultiplayer)this.pacing.track(selected,now,this.sendFocus);
    if(this.hasPendingCorrection && hero.state === 'idle') return;
    this.sendPosition(dt,hero.x,hero.y,hero.facing<0?-1:1,hero.state==='run',!!selected,now);
}
