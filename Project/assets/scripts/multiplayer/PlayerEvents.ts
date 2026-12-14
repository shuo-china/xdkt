import type { FieldMultiplayerController } from '../FieldMultiplayerController';
import { newerAction } from '../network/Motion';
import { Color, UIOpacity } from 'cc';
import type { FieldServerEvent } from '../core/FieldPresenceTypes';
import { pkNameColorRgb, resolvePkNameColor } from '../core/PkRules';
import { isPkHealthState, setPkHealthFrame } from '../PkHealthFrame';
import { HERO_ATTACK_SECONDS, heroAttackName, heroAttackPlaybackRate } from '../core/HeroBasicAttack';
import { RemoteFieldPlayerView } from './FieldTypes';
import { syncRemoteOverhead } from './RemotePlayers';

export function playerEvent(this: FieldMultiplayerController, event:FieldServerEvent){
    if (event.type === 'player.join') {
        if (!event.player || event.player.userId === this.session.userId) return;
        // Normal movement separates overlapping players at walking speed.
        this.upsertRemote(event.player, true);
        return;
    }

    if (event.type === 'player.move') {
        if (event.userId === this.session.userId) return;
        const entry = this.remotes.get(event.userId);
        if (!entry || entry.dead || entry.hp<=0) return;
        if(!this.receiveMove(entry,event))return;
        if(event.snap){
            entry.pendingAttackRelease=false;
            entry.lastRelease=entry.lastWindup=undefined;
        }
        return;
    }

    if (event.type === 'player.update') {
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
        entry.pkMode = event.pkMode;
        entry.hp = Math.max(0, event.hp);
        entry.maxHp = Math.max(1, event.maxHp);
        entry.dead = event.dead;
        entry.label.string = this.formatName(entry.level, entry.nickname);
        syncRemoteOverhead(entry);
        const nextColor =
            event.nameColor ??
            (event.pkPoints !== undefined
                ? resolvePkNameColor(event.pkPoints, 0, Date.now())
                : undefined);
        if (nextColor) {
            entry.nameColor = nextColor;
            const [r, g, b] = pkNameColorRgb(nextColor);
            entry.label.color = new Color(r, g, b);
            setPkHealthFrame(entry.health, isPkHealthState(nextColor) ? nextColor : null, this.host.sprites);
        }
        if (entry.dead || entry.hp <= 0) {
            this.clearOwnershipForUser(entry.userId);
        } else {
            for (const unit of this.host.battle.units) {
                if (unit && unit.kind !== 'hero' && unit.ownerUserId === entry.userId) {
                    unit.ownerName = entry.nickname;
                }
            }
        }
        this.syncRemoteOutfit(entry, event.outfitId);
        this.syncRemoteWeapon(entry, event.weaponId);
        this.host.onRemotePlayerStateChanged?.(entry.userId, {
            nickname: entry.nickname,
            level: entry.level,
            hp: entry.hp,
            maxHp: entry.maxHp,
            nameColor: entry.nameColor,
            dead: entry.dead,
        });
        return;
    }

    if (event.type === 'player.hp') {
        this.applyPlayerHpSync(event.userId, event.hp, event.maxHp);
        return;
    }

    if (event.type === 'players.hp') {
        for (const item of event.players) {
            this.applyPlayerHpSync(item.userId, item.hp, item.maxHp);
        }
        return;
    }

    if (event.type === 'player.attack_start') {
        if (event.userId === this.session.userId) return;
        const entry = this.remotes.get(event.userId);
        if (!entry || entry.dead || entry.hp <= 0) return;
        if(event.swingId&&(!newerAction(event.swingId,entry.lastWindup)||!newerAction(event.swingId,entry.lastRelease)))return;
        if (event.targetKind==='player' && event.targetId===this.session.userId)
            entry.liveUntil=this.pacing.fastUntil=Date.now()+3500;
        entry.lastWindup=event.swingId;
        this.startRemoteAttackAnimation(
            entry,
            event.origin,
            event.facing,
            event.castSpeedBps
        );
        entry.pendingAttackRelease = true;
        entry.attackStartAge = 0;
        return;
    }

    if (event.type === 'player.attack') {
        if (event.userId === this.session.userId) return;
        const entry = this.remotes.get(event.userId);
        if (!entry || entry.dead || entry.hp <= 0) return;
        if(event.swingId&&(!newerAction(event.swingId,entry.lastRelease)||event.swingId!==entry.lastWindup&&!newerAction(event.swingId,entry.lastWindup)))return;
        if (event.targetKind==='player' && event.targetId===this.session.userId)
            entry.liveUntil=this.pacing.fastUntil=Date.now()+3500;
        entry.lastRelease=event.swingId;
        const startedAtWindup = event.swingId ? event.swingId===entry.lastWindup :
            entry.pendingAttackRelease && entry.attackStartAge < .85;
        entry.pendingAttackRelease = false;
        entry.attackStartAge = 0;
        if (!startedAtWindup)
            this.startRemoteAttackAnimation(entry, event.origin, event.facing, event.castSpeedBps,event.swingAgeMs);
        const hero=this.host.battle.hero;
        if (entry.culled||!this.frameBudget.showEffect(event.origin.x-hero.x,event.origin.y-hero.y)) return;
        if (event.ability === 'liehuo') {
            entry.swordEffects.spawnLiehuoFx(event.origin, event.direction);
        } else if (event.ability === 'kaitian' || event.ability === 'zhuri') {
            entry.swordEffects.spawnSwordFx(event.ability, event.origin, event.direction);
        } else if (event.gongshaEnabled || event.cishaEnabled) {
            entry.swordEffects.spawnGongshaFx(event.origin, event.direction, event.gongshaEnabled, event.cishaEnabled);
        } else {
            return;
        }
        entry.swordEffects.lockReleasedSwordFx();
        return;
    }

    if (event.type === 'combat.hit') {
        for (const hit of event.hits) {
            if (hit.targetKind === 'player') {
                if (hit.targetId === this.session.userId) {
                    this.host.onLocalHeroHpSync(hit.targetHp, hit.targetMaxHp);
                    this.host.onLocalHeroHit(hit.amount, hit.critical);
                    if (hit.attackerKind === 'player' && hit.attackerId !== this.session.userId) {
                        const attacker = this.remotes.get(hit.attackerId);
                        if (attacker && !attacker.dead && attacker.hp > 0) {
                            this.host.onRemotePlayerAttackedLocal?.({
                                userId: attacker.userId,
                                nickname: attacker.nickname,
                                level: attacker.level,
                                hp: attacker.hp,
                                maxHp: attacker.maxHp,
                                nameColor: attacker.nameColor,
                            });
                        }
                    }
                } else {
                    const entry = this.remotes.get(hit.targetId);
                    if (entry) {
                        if (entry.dead || entry.hp <= 0) continue;
                        entry.hp = Math.max(0, hit.targetHp);
                        entry.maxHp = Math.max(1, hit.targetMaxHp);
                        syncRemoteOverhead(entry);
                        entry.hitAge = 0.12;
                        this.host.onRemotePlayerStateChanged?.(entry.userId, {
                            hp: entry.hp,
                            maxHp: entry.maxHp,
                            dead: entry.hp <= 0,
                        });
                        if (!entry.culled) {
                            this.host.spawnRemotePlayerDamage(
                                entry.renderX,
                                entry.renderY,
                                entry.nameY,
                                hit.amount,
                                hit.critical
                            );
                            this.host.spawnRemotePlayerHitSpark(entry.renderX, entry.renderY);
                        }
                        this.host.playSound('hit', entry.renderX, entry.renderY);
                    }
                }
            } else {
                const unit = this.host.battle.units[hit.targetId];
                if (unit && unit.kind !== 'hero') {
                    if (unit.hp <= 0 || unit.state === 'die') continue;
                    unit.hp = Math.max(0, hit.targetHp);
                    unit.maxHp = Math.max(1, hit.targetMaxHp);
                    if (hit.ownerUserId !== undefined) {
                        this.applyUnitOwnership(
                            unit,
                            unit.hp > 0 ? hit.ownerUserId : 0,
                            unit.hp > 0 ? hit.ownerName : ''
                        );
                    }
                    if (unit.hp <= 0) {
                        unit.state = 'die';
                        this.host.battle.releaseTargetLock(hit.targetId);
                    }
                    this.host.onMonsterHit(
                        hit.targetId,
                        hit.amount,
                        hit.critical,
                        hit.attackerKind === 'player' && hit.attackerId === this.session.userId
                    );
                }
            }
        }
        return;
    }

    if (event.type === 'player.death') {
        this.clearOwnershipForUser(event.userId);
        if (event.userId === this.session.userId) {
            if (event.killerKind === 'player' && event.droppedItems?.length) {
                const dropX = event.x ?? this.host.battle.hero.x;
                const dropY = event.y ?? this.host.battle.hero.y;
                this.host.onRemotePlayerKilledDrops?.(
                    dropX,
                    dropY,
                    false,
                    event.droppedItems,
                    event.killerId
                );
            }
            this.pacing.reset();
            this.host.onLocalHeroKilled(
                event.killerName,
                event.killerKind,
                event.droppedItems ?? [],
                event.killerIsBoss
            );
            return;
        }
        const entry = this.remotes.get(event.userId);
        if (event.droppedItems?.length) {
            const dropX = event.x ?? entry?.renderX ?? this.host.battle.hero.x;
            const dropY = event.y ?? entry?.renderY ?? this.host.battle.hero.y;
            this.host.onRemotePlayerKilledDrops?.(
                dropX,
                dropY,
                event.killerKind === 'player' && event.killerId === this.session.userId,
                event.droppedItems,
                event.killerKind === 'player' ? event.killerId : 0
            );
        }
        if (!entry) return;
        entry.paralyzedUntil = 0;
        entry.hp = 0;
        entry.dead = true;
        entry.deathAge = 0;
        entry.liveUntil=0;
        this.playback.reset(entry);entry.targetX=entry.renderX;entry.targetY=entry.renderY;
        entry.remoteMoving = false;
        entry.pendingAttackRelease = false;
        entry.lastRelease=entry.lastWindup=undefined;
        entry.attackStartAge = 0;
        entry.swordEffects.clear();
        entry.skeleton.clearTrack(1);
        entry.animation = 'die';
        entry.skeleton.setAnimation(0, 'die', false);
        syncRemoteOverhead(entry);
        this.host.playSound('hero-die', entry.renderX, entry.renderY);

        if (this.host.battle.lockedRemotePlayer?.userId === entry.userId) {
            this.host.battle.releaseRemoteTargetLock();
        }
        this.host.onRemotePlayerStateChanged?.(entry.userId, { hp: 0, dead: true });
        this.minimapPlayers.delete(entry.userId);
        return;
    }

    if (event.type === 'player.revive') {
        if (event.userId === this.session.userId) {
            this.host.battle.hero.paralyzedUntil = 0;
            this.pacing.reset();
            this.inputs.clear(this.localMoveSeq);
            this.pendingLocalNudgeX = this.pendingLocalNudgeY = 0;
            this.host.onLocalHeroRevived(event.x, event.y, event.hp, event.maxHp);
            this.lastSentX = event.x;
            this.lastSentY = event.y;
            return;
        }
        const entry = this.remotes.get(event.userId);
        if (!entry) return;
        entry.liveUntil=0;
        this.playback.reset(entry);
        entry.targetX = event.x;
        entry.targetY = event.y;
        entry.renderX = event.x;
        entry.renderY = event.y;
        entry.hp = event.hp;
        entry.maxHp = event.maxHp;
        entry.dead = false;
        entry.deathAge = 0;
        entry.hitAge = 0;
        entry.pendingAttackRelease = false;
        entry.attackStartAge = 0;
        entry.root.active = true;
        entry.skeleton.color = Color.WHITE;
        const opacityComp = entry.root.getComponent(UIOpacity);
        if (opacityComp) opacityComp.opacity = 255;
        syncRemoteOverhead(entry);
        entry.animation = 'idle';
        entry.skeleton.setAnimation(0, 'idle', true);
        return;
    }

    if (event.type === 'player.leave') {
        this.clearOwnershipForUser(event.userId);
        if (this.host.battle.lockedRemotePlayer?.userId === event.userId) {
            this.host.battle.releaseRemoteTargetLock();
        }
        this.removeRemote(event.userId);
        this.host.onRemotePlayerLeft?.(event.userId);
        return;
    }

}

export function applyPlayerHpSync(this: FieldMultiplayerController, userId: number, hp: number, maxHp: number): void {
    if (!userId) return;
    if (userId === this.session.userId) {
        this.host.onLocalHeroHpSync(hp, maxHp);
        return;
    }
    const entry = this.remotes.get(userId);
    if (entry) {
        entry.hp = Math.max(0, hp);
        entry.maxHp = Math.max(1, maxHp);
        syncRemoteOverhead(entry);
        this.host.onRemotePlayerStateChanged?.(entry.userId, {
            hp: entry.hp,
            maxHp: entry.maxHp,
            dead: entry.hp <= 0,
        });
    }
}

export function startRemoteAttackAnimation(this: FieldMultiplayerController, 
    entry: RemoteFieldPlayerView,
    origin: { x: number; y: number },
    facing: 1 | -1,
    castSpeedBps: number,ageMs=0
): void {
    if (Number.isFinite(origin.x) && Number.isFinite(origin.y)) {
        entry.targetX = origin.x;
        entry.targetY = origin.y;
        this.playback.record(entry,origin.x,origin.y,false,this.session.frameTime);
    }
    entry.facing = facing;
    entry.remoteMoving = false;
    const animName = heroAttackName();
    entry.animation = animName;
    const track = entry.skeleton.setAnimation(0, animName, false);
    if (track) {
        track.mixDuration = 0;
        track.animationEnd = HERO_ATTACK_SECONDS;
        track.timeScale = heroAttackPlaybackRate(castSpeedBps);
        const transit=Math.min(150,Math.max(0,this.session.serverClock-this.session.frameTime));
        track.trackTime=Math.min(HERO_ATTACK_SECONDS*.6,(ageMs+transit)*track.timeScale*.001);
        entry.skeleton.addAnimation(0, 'idle', true, HERO_ATTACK_SECONDS);
    }
    this.host.playSound('swing', entry.renderX, entry.renderY);
}
