import type { FieldMultiplayerController } from '../FieldMultiplayerController';
import { Color, Node, Sprite, UIOpacity, UITransform } from 'cc';
import { PIXELS_PER_UNIT } from '../render/PlayerViews';
import type { Unit } from '../core/Battle';
import { REMOTE_NAME_GAP } from '../render/RemoteActorManager';
import type { FieldPlayerSnapshot } from '../core/FieldPresenceTypes';
import { pkNameColorRgb, resolvePkNameColor } from '../core/PkRules';
import { isPkHealthState, setPkHealthFrame } from '../PkHealthFrame';
import { PLAYER_COLLISION_DIAMETER } from '../core/MapTerrain';
import { SwordEffectRenderer } from '../SwordEffectRenderer';
import { HP_BAR_SCALE, type RemoteFieldPlayerView } from './FieldTypes';

export function syncRemoteOverhead(entry: RemoteFieldPlayerView): void {
    const visible = !entry.dead && entry.hp > 0;
    if (entry.health.active !== visible) entry.health.active = visible;
    if (entry.label.node.active !== visible) entry.label.node.active = visible;
}

export function stepRemotePlayers(this: FieldMultiplayerController, dt: number): void {
    const now = Date.now();
    const displayScale = this.host.heroDisplayScale();
    const safeDt = dt > 0 ? Math.min(dt, 0.1) : 0;
    const fullBarW = this.host.hdHealthFrames ? 64 * HP_BAR_SCALE : 64;
    const lockedRemote = this.host.battle.lockedRemotePlayer;
    if (lockedRemote?.engageEnabled && !this.canAttackRemote(lockedRemote.userId)) {
        this.host.battle.setRemoteEngageEnabled(false);
    }

    const hero = this.host.battle.hero;
    const heroX = hero ? hero.x : 0;
    const heroY = hero ? hero.y : 0;
    const clock = this.session.serverClock;

    for (const entry of this.remotes.values()) {
        const inView=this.stepAvatar(entry,heroX,heroY,displayScale,safeDt,now,clock,lockedRemote?.userId===entry.userId);
        if (lockedRemote?.userId===entry.userId) {
            this.host.battle.syncRemotePlayerTarget({
                x:entry.renderX,y:entry.renderY,hp:entry.hp,maxHp:entry.maxHp,dead:entry.dead,
            });
        }
        entry.hitAge = Math.max(0, entry.hitAge - dt);
        if (entry.pendingAttackRelease) {
            entry.attackStartAge += dt;
            if (entry.attackStartAge >= 0.85) {
                entry.pendingAttackRelease = false;
                entry.attackStartAge = 0;
            }
        }
        if (entry.dead || entry.hp <= 0) {
            entry.deathAge += dt;
        }

        if (!inView) {
            if(!entry.culled)entry.swordEffects.clear();
            entry.culled=true;
            continue;
        }
        entry.culled=false;

        const ratio = entry.maxHp > 0 ? Math.max(0, Math.min(1, entry.hp / entry.maxHp)) : 0;
        const nextBarW = fullBarW * ratio;
        if (nextBarW !== entry.lastBarWidth) {
            entry.barUi.width = nextBarW;
            entry.lastBarWidth = nextBarW;
        }

        syncRemoteOverhead(entry);
        if (entry.dead || entry.hp <= 0) {
            if (!entry.root.active) {
                entry.root.active = true;
            }
            if (entry.rootOpacity && entry.rootOpacity.opacity !== 255) {
                entry.rootOpacity.opacity = 255;
            }
            this.host.paralysisAppearance.update(entry, false, false);
        } else {
            if (!entry.root.active) {
                entry.root.active = true;
            }
            if (entry.rootOpacity && entry.rootOpacity.opacity !== 255) {
                entry.rootOpacity.opacity = 255;
            }
            const shouldTint = entry.hitAge > 0;
            const gray = (entry.paralyzedUntil ?? 0) > now;
            this.host.paralysisAppearance.update(entry, gray, shouldTint);

            if(!gray)this.locomotion(entry);
        }
        entry.swordEffects.update(dt);
    }
}

export function applyInitialNonOverlappingPlacement(this: FieldMultiplayerController, selfPos: {
    x: number;
    y: number;
    adjusted?: boolean;
}, resume = false): void {
    const hero = this.host.battle.hero;
    const overlapsRemote = (x: number, y: number) => {
        for (const entry of this.remotes.values()) {
            if (entry.dead || entry.hp <= 0) continue;
            if (
                Math.hypot(x - entry.renderX, y - entry.renderY) <
                PLAYER_COLLISION_DIAMETER - 1e-3
            ) {
                return true;
            }
        }
        return false;
    };

    const localOverlaps = overlapsRemote(hero.x, hero.y);
    if (!selfPos.adjusted && !localOverlaps && Math.hypot(hero.x - selfPos.x, hero.y - selfPos.y) < 0.05) {
        return;
    }

    const preferred = { x: selfPos.x, y: selfPos.y };
    const resolved = overlapsRemote(preferred.x, preferred.y)
        ? this.host.battle.resolveHeroMovement(preferred, preferred)
        : preferred;

    // A same-field resync can arrive before the last stop was acknowledged.
    // Walk nearby corrections, keeping initial placement and distant spawns immediate.
    if (resume && hero.hp > 0 && Math.hypot(resolved.x - hero.x, resolved.y - hero.y) <= hero.speed) {
        this.lastSentX = hero.x;
        this.lastSentY = hero.y;
        this.queueLocalCorrection(resolved);
        return;
    }

    this.host.relocateLocalHero(resolved.x, resolved.y, hero.state !== 'run');
    this.lastSentX = resolved.x;
    this.lastSentY = resolved.y;

    if (Math.hypot(resolved.x - selfPos.x, resolved.y - selfPos.y) > 0.01) {
        this.session.sendFieldMove({
            x: resolved.x,
            y: resolved.y,
            facing: hero.facing < 0 ? -1 : 1,
            moving: false,
        });
    }
}

export function upsertRemote(this: FieldMultiplayerController, player: FieldPlayerSnapshot, snapPosition: boolean): void {
    const existing = this.remotes.get(player.userId);
    if (existing) {
        const wasDead = existing.dead || existing.hp <= 0;
        existing.paralyzedUntil = Date.now() + (player.paralysisRemainingMs ?? 0);
        existing.nickname = player.nickname || existing.nickname;
        existing.level = Math.max(1, Math.floor(player.level || 1));
        existing.pkMode = player.pkMode;
        existing.hp = Math.max(0, player.hp);
        existing.maxHp = Math.max(1, player.maxHp);
        existing.dead = Boolean(player.dead) || existing.hp <= 0;
        syncRemoteOverhead(existing);
        if (existing.dead) {
            existing.root.active = true;
            existing.skeleton.color = Color.WHITE;
            const opacityComp = existing.root.getComponent(UIOpacity);
            if (opacityComp) opacityComp.opacity = 255;
            if (!wasDead) {
                existing.deathAge = 0;
                existing.animation = 'die';
                const track = existing.skeleton.setAnimation(0, 'die', false);
                if (track) track.trackTime = track.animationEnd;
            }
        } else if (wasDead) {
            existing.deathAge = 0;
            existing.root.active = true;
            existing.skeleton.color = Color.WHITE;
            const opacityComp = existing.root.getComponent(UIOpacity);
            if (opacityComp) opacityComp.opacity = 255;
        }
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
            setPkHealthFrame(existing.health, isPkHealthState(nextColor) ? nextColor : null, this.host.sprites);
        }
        existing.lastRelease=existing.lastWindup=undefined;
        existing.pendingAttackRelease=false;
        this.resetPose(existing,player,snapPosition);
        return;
    }

    const avatar=this.createAvatar(player,this.host.sprites['player-foot-shadow'],true,player.dead||player.hp<=0);
    if(!avatar)return;
    const {root}=avatar;
    root.addComponent(UIOpacity).opacity=255;
    // Overhead HD red health bar + Lv.X Nickname label
    const barY = avatar.nameY - REMOTE_NAME_GAP;
    const health = this.makeNode('Health', root, 0, barY, 65, 8);

    const hdHealth = this.host.hdHealthFrames;
    const bgNode = this.makeNode('BG', health, 0, 0, 68, 9);
    const bgSprite = bgNode.addComponent(Sprite);
    bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    if (hdHealth) {
        bgSprite.spriteFrame = hdHealth.bg;
        bgSprite.type = Sprite.Type.SIMPLE;
        bgNode.getComponent(UITransform)?.setContentSize(68, 9);
    } else {
        bgSprite.spriteFrame = this.host.sprites['hp-bg'];
        bgSprite.type = Sprite.Type.SLICED;
    }

    const fillFullW = hdHealth ? 64 * HP_BAR_SCALE : 64;
    const fillH = hdHealth ? 6 * HP_BAR_SCALE : 6;
    const barNode = this.makeNode('Fill', health, -32, 0, fillFullW, fillH);
    const barSprite = barNode.addComponent(Sprite);
    barSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    barSprite.spriteFrame = hdHealth ? hdHealth.red : this.host.sprites['hp-red'];
    if (hdHealth) {
        barNode.setScale(1 / HP_BAR_SCALE, 1 / HP_BAR_SCALE, 1);
    }
    barSprite.type = Sprite.Type.SLICED;
    const barUi = barNode.getComponent(UITransform)!;
    barUi.setContentSize(fillFullW, fillH);
    barUi.anchorX = 0;

    setPkHealthFrame(health,isPkHealthState(avatar.nameColor)?avatar.nameColor:null,this.host.sprites);

    const swordEffectLayer = this.makeNode('SwordEffects', root);
    const alignEffectsToMap = () =>
        swordEffectLayer.setPosition(-root.position.x, -root.position.y);
    alignEffectsToMap();
    root.on(Node.EventType.TRANSFORM_CHANGED, alignEffectsToMap);

    let entryRef: RemoteFieldPlayerView;
    const swordEffects = new SwordEffectRenderer(
        {
            hero: () =>
                ({
                    ...this.host.battle.hero,
                    x: entryRef.renderX,
                    y: entryRef.renderY,
                    facing: entryRef.facing,
                } as Unit),
            actor: () => ({
                root: entryRef.root,
                body: entryRef.body,
                skeleton: entryRef.skeleton,
            }),
            weaponId: () => entryRef.appliedWeaponId,
            displayScale: () => this.host.heroDisplayScale(),
            createNode: (name, x, y, width, height) =>
                this.makeNode(name, swordEffectLayer, x, y, width, height),
        },
        PIXELS_PER_UNIT
    );
    if (this.host.swordPalette) {
        swordEffects.prepare(this.host.sprites, this.host.swordPalette);
    }

    const entry: RemoteFieldPlayerView = {
        ...avatar,
        pkMode:player.pkMode,
        hp:Math.max(0,player.hp),
        maxHp:Math.max(1,player.maxHp),
        deathAge:avatar.dead?10:0,hitAge:0,
        pendingAttackRelease:false,attackStartAge:0,
        barY,health,bar:barSprite,barUi,
        rootOpacity: root.getComponent(UIOpacity),
        lastBarWidth: barSprite.node.getComponent(UITransform)!.width,
        hitTinted: false,
        paralyzedUntil: Date.now() + (player.paralysisRemainingMs ?? 0),
        culled: false,
        swordEffectLayer,
        swordEffects,
    };
    entryRef=entry;
    syncRemoteOverhead(entry);
    this.attachAvatar(entry,player);
}
