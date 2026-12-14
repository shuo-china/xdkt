import {Color,Label,Node,Sprite,SpriteFrame,Texture2D,UITransform,sp} from 'cc';
import {stylePlayerFootShadow,bindOutfitWeapon,createOutfitSkeleton,replaceOutfitSkeleton} from '../HeroAppearance';
import {BackAccessoryConfig,OutfitBackAccessory} from '../OutfitBackAccessory';
import {sceneEffectDensity} from '../DisplaySettings';
import {UI_FONT} from '../UiTypography';
import {PkNameColor,pkNameColorRgb,resolvePkNameColor} from '../core/PkRules';
import {HERO_ATTACK_ANIMATIONS,HERO_ATTACK_MIX_SECONDS,isHeroAttack} from '../core/HeroBasicAttack';
import {actorPriority,newerMovement,NEAR_ACTOR_HOLD_MS} from '../core/ActorSync';
import type {TownPlayerSnapshot,TownMovePayload} from '../core/TownPresenceTypes';
import type {OnlineSaveSession} from '../OnlineSaveSession';
import {RemoteActorManager, remoteNameY} from './RemoteActorManager';
import {RemoteMotion,InputHistory} from '../network/Motion';
import {ActorPacing} from '../network/ActorPacing';

export const PIXELS_PER_UNIT = 1280 / 26;
const NAME_OUTLINE = new Color(24,28,36,235);
const NAME_SUPERSAMPLE=3;

export function formatPlayerName(level: number, nickname: string): string {
    const clean = (nickname || '').trim() || '少侠';
    return `Lv.${Math.max(1, Math.floor(level || 1))} ${clean}`;
}

export function createPlayerNameLabel(node: Node, text: string, color: PkNameColor): Label {
    node.getComponent(UITransform)!.setContentSize(260 * NAME_SUPERSAMPLE, 40 * NAME_SUPERSAMPLE);
    node.setScale(1 / NAME_SUPERSAMPLE, 1 / NAME_SUPERSAMPLE, 1);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = 15 * NAME_SUPERSAMPLE;
    label.lineHeight = 20 * NAME_SUPERSAMPLE;
    label.fontFamily = UI_FONT;
    label.color = new Color(...pkNameColorRgb(color));
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.enableWrapText = false;
    label.isBold = true;
    label.enableOutline = true;
    label.outlineColor = NAME_OUTLINE;
    label.outlineWidth = 5;
    return label;
}

export interface AvatarHost {
    readonly objectsLayer:Node;
    readonly defaultOutfitId:string;
    heroDisplayScale():number;
    hasOutfit(id: string): boolean;
    hasWeapon(id: string): boolean;
    getOutfitAssets(id: string): {
        skeleton?: sp.SkeletonData;
        backFrame?: SpriteFrame | null;
        backConfig?: BackAccessoryConfig;
    };
    getFallbackSkeleton(): sp.SkeletonData | undefined;
    getWeaponTexture(id: string): Texture2D | undefined;
    prepareAppearance(kind: 'outfit' | 'weapon', id: string): Promise<void>;
    resolveSafeLocalPosition(preferred: { x: number; y: number }): {
        x: number;
        y: number;
        adjusted: boolean;
    };
    relocateLocalHero(x: number, y: number, snapCamera: boolean): void;
}

export interface Avatar {
    userId: number;
    nickname: string;
    level: number;
    nameColor: PkNameColor;
    desiredOutfitId: string;
    appliedOutfitId: string;
    desiredWeaponId: string;
    appliedWeaponId: string;
    outfitTicket: number;
    weaponTicket: number;
    targetX: number;
    targetY: number;
    renderX: number;
    renderY: number;
    facing: 1 | -1;
    remoteMoving: boolean;
    lastSeq: number;
    animation:string;
    dead:boolean;
    liveUntil:number;
    shadow:Node;
    root: Node;
    body: Node;
    skeleton: sp.Skeleton;
    nameY:number;
    label: Label;
}

function configureRemoteHeroAttack(skeleton: sp.Skeleton): void {
    if (skeleton.findAnimation('face_blink')) {
        skeleton.setAnimation(2, 'face_blink', true);
    }
    skeleton.setMix('run', 'idle', 0.12);
    for (const name of HERO_ATTACK_ANIMATIONS) {
        if (skeleton.findAnimation(name)) {
            skeleton.setMix(name, 'idle', HERO_ATTACK_MIX_SECONDS);
            skeleton.setMix('run', name, 0);
            skeleton.setMix(name, 'run', 0);
        }
    }
}


interface Move {x:number;y:number;seq:number;facing:1|-1;moving:boolean;snap?:boolean}

/** One owner for remote player nodes, movement history and asynchronous appearance work.
 * A scene contributes its local state and optional combat attachments. */
export abstract class PlayerViews<V extends Avatar,H extends AvatarHost> {
    readonly remoteActors=new RemoteActorManager();
    readonly remotes=new Map<number,V>();
    readonly playback=new RemoteMotion();
    readonly pacing=new ActorPacing();
    readonly inputs=new InputHistory();
    destroyed=false;
    moveSendTimer=0;
    localMoveSeq=0;
    pendingLocalNudgeX=0;
    pendingLocalNudgeY=0;
    lastSentX=Number.NaN;
    lastSentY=Number.NaN;
    lastSentFacing:1|-1=1;
    lastSentMoving=false;

    constructor(readonly session:OnlineSaveSession,readonly host:H){}
    protected abstract sendMove(move:TownMovePayload):boolean;

    sendPosition(dt:number,x:number,y:number,facing:1|-1,moving:boolean,locked=false,now=Date.now()) {
        this.moveSendTimer+=dt;
        const dx=x-this.lastSentX,dy=y-this.lastSentY;
        const turned=facing!==this.lastSentFacing;
        const interval=this.pacing.period(now,locked,moving,dx,dy,turned,this.remotes.size>0);
        if(moving===this.lastSentMoving && (this.moveSendTimer+1e-6<interval ||
            (!turned && dx*dx+dy*dy<.0025)))return;
        const seq=(this.localMoveSeq+1)>>>0 || 1;
        if(!this.sendMove({x:Math.round(x*100)/100,y:Math.round(y*100)/100,facing,moving,cseq:seq}))return;
        this.localMoveSeq=seq;
        this.inputs.remember(seq,x,y);
        this.pacing.sent(dx,dy,moving);
        this.moveSendTimer=0;
        this.lastSentX=x;this.lastSentY=y;
        this.lastSentFacing=facing;this.lastSentMoving=moving;
    }

    smoothCorrection(x:number,y:number,dt:number) {
        const blend=dt>0?Math.min(1,dt*14):1;
        const sx=this.pendingLocalNudgeX*blend,sy=this.pendingLocalNudgeY*blend;
        this.pendingLocalNudgeX-=sx;this.pendingLocalNudgeY-=sy;
        this.host.relocateLocalHero(x+sx,y+sy,false);
    }

    receiveMove(e:V,m:Move) {
        if(!m.snap&&!newerMovement(m.seq,e.lastSeq))return false;
        if(m.snap)e.liveUntil=0;
        e.lastSeq=m.seq;
        this.playback.record(e,m.x,m.y,m.moving,this.session.frameTime,m.snap);
        e.targetX=m.x;e.targetY=m.y;e.facing=m.facing;e.remoteMoving=m.moving;
        return true;
    }

    stepAvatar(e:V,x:number,y:number,scale:number,dt:number,now:number,clock:number,locked=false) {
        const dx=e.targetX-x,dy=e.targetY-y;
        const level=actorPriority(dx*dx+dy*dy,this.remotes.size,locked);
        if(!e.dead&&level<2){
            e.liveUntil=Math.max(e.liveUntil,now+NEAR_ACTOR_HOLD_MS);
            this.pacing.nearUntil=now+NEAR_ACTOR_HOLD_MS;
        }
        const live=locked||e.liveUntil>now;
        this.playback.render(e,clock,dt,4.6,live);
        const visible=Math.abs(e.renderX-x)<=18&&Math.abs(e.renderY-y)<=18;
        if(e.root.active!==visible)e.root.active=visible;
        if(!visible)return false;
        this.remoteActors.position(e.root,e.renderX*PIXELS_PER_UNIT,e.renderY*PIXELS_PER_UNIT);
        if(e.body.scale.x!==scale*e.facing || e.body.scale.y!==scale)e.body.setScale(scale*e.facing,scale,1);
        return true;
    }

    locomotion(e:V) {
        const current=e.skeleton.getCurrent(0);
        const attack=current && isHeroAttack(current.animation.name);
        if(attack && !e.remoteMoving && current.trackTime<current.animationEnd)return;
        const moving=e.remoteMoving||Math.hypot(e.targetX-e.renderX,e.targetY-e.renderY)>.06;
        const anim=moving?'run':'idle';
        if(current?.loop&&current.animation.name===anim)return;
        e.animation=anim;
        const next=e.skeleton.setAnimation(0,anim,true);
        if(next&&attack&&moving)next.mixDuration=0;
    }

    resetPose(e:V,p:TownPlayerSnapshot,snap:boolean) {
        this.playback.reset(e);
        e.lastSeq=e.liveUntil=0;
        e.targetX=p.x;e.targetY=p.y;e.facing=p.facing;e.remoteMoving=!!p.moving;
        if(snap){
            e.renderX=p.x;e.renderY=p.y;
            this.remoteActors.position(e.root,p.x*PIXELS_PER_UNIT,p.y*PIXELS_PER_UNIT);
        }
        this.syncRemoteOutfit(e,p.outfitId);
        this.syncRemoteWeapon(e,p.weaponId);
    }

    formatName(level: number, nickname: string): string {
        return formatPlayerName(level, nickname);
    }

    resolveOutfitId(rawId: string): string {
        if (rawId && this.host.hasOutfit(rawId)) return rawId;
        return this.host.defaultOutfitId;
    }

    resolveWeaponId(rawId: string): string {
        if (rawId && this.host.hasWeapon(rawId)) return rawId;
        return '';
    }

    makeNode(name: string, parent: Node, x = 0, y = 0, w = 0, h = 0): Node {
        const node = new Node(name);
        node.layer = parent.layer;
        parent.addChild(node);
        node.setPosition(x, y);
        const transform = node.addComponent(UITransform);
        if (w || h) transform.setContentSize(w, h);
        return node;
    }

    createAvatar(player:TownPlayerSnapshot,shadowFrame:SpriteFrame,field:boolean,dead:boolean):Avatar|undefined {
        const displayScale = this.host.heroDisplayScale();
        const ratio = sceneEffectDensity(displayScale);
        const root = this.makeNode(
            `${field?"field-":""}remote-player-${player.userId}`,
            this.host.objectsLayer,
            player.x * PIXELS_PER_UNIT,
            player.y * PIXELS_PER_UNIT
        );
        this.remoteActors.position(root,player.x*PIXELS_PER_UNIT,player.y*PIXELS_PER_UNIT);

        const shadowWidth = 55 * ratio;
        const shadowHeight = 25 * ratio;
        const shadowNode = this.makeNode('Shadow', root, 0, -3, shadowWidth, shadowHeight);
        const shadowSprite = shadowNode.addComponent(Sprite);
        shadowSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        shadowSprite.spriteFrame = shadowFrame;
        shadowNode.getComponent(UITransform)?.setContentSize(shadowWidth, shadowHeight);
        stylePlayerFootShadow(shadowNode);

        const desiredOutfit = this.resolveOutfitId(player.outfitId);
        const desiredAssets = this.host.getOutfitAssets(desiredOutfit);
        const fallbackAssets = this.host.getOutfitAssets(this.host.defaultOutfitId);
        const initialOutfitId = desiredAssets.skeleton
            ? desiredOutfit
            : fallbackAssets.skeleton
            ? this.host.defaultOutfitId
            : '';
        const initialSkeleton =
            desiredAssets.skeleton || fallbackAssets.skeleton || this.host.getFallbackSkeleton();
        const initialAssets = desiredAssets.skeleton ? desiredAssets : fallbackAssets;
        if (!initialSkeleton) {
            root.destroy();
            return;
        }

        const body = this.makeNode('Spine', root);
        const skeleton = createOutfitSkeleton(body, initialSkeleton);
        configureRemoteHeroAttack(skeleton);
        const initialAnim=dead?'die':player.moving?'run':'idle';
        const track=skeleton.setAnimation(0,initialAnim,!dead);
        if(dead&&track)track.trackTime=track.animationEnd;
        body.setScale(displayScale * (player.facing < 0 ? -1 : 1), displayScale, 1);

        if (initialAssets.backConfig && initialAssets.backFrame) {
            const back = this.makeNode('OutfitBackAccessory', root);
            back.setSiblingIndex(body.getSiblingIndex());
            back.addComponent(OutfitBackAccessory).configure(
                body,
                skeleton,
                initialAssets.backFrame,
                initialAssets.backConfig
            );
        }

        const anchor = (skeleton.findBone('xuetiao')?.worldY || 300) * displayScale;
        const nameY = remoteNameY(anchor, ratio, field);
        const nameNode = this.makeNode('Name', root, 0, nameY);
        const resolvedNameColor: PkNameColor =
            player.nameColor ??
            (player.pkPoints !== undefined
                ? resolvePkNameColor(player.pkPoints, 0, Date.now())
                : 'white');
        const label = createPlayerNameLabel(nameNode, this.formatName(player.level, player.nickname), resolvedNameColor);

        return {
            shadow:shadowNode,liveUntil:0,dead,
            userId: player.userId,
            nickname: player.nickname,
            level: Math.max(1, Math.floor(player.level || 1)),
            nameColor: resolvedNameColor,
            desiredOutfitId: desiredOutfit,
            appliedOutfitId: initialOutfitId,
            desiredWeaponId: '',
            appliedWeaponId: '',
            outfitTicket: 0,
            weaponTicket: 0,
            targetX: player.x,
            targetY: player.y,
            renderX: player.x,
            renderY: player.y,
            facing: player.facing < 0 ? -1 : 1,
            remoteMoving: Boolean(player.moving),
            lastSeq: 0,
            animation: initialAnim,
            root,
            body,
            skeleton,
            nameY,label,
        };

    }

    attachAvatar(entry:V,player:TownPlayerSnapshot){
        this.remotes.set(player.userId,entry);

        if (entry.desiredOutfitId!==entry.appliedOutfitId)this.syncRemoteOutfit(entry,entry.desiredOutfitId);
        this.syncRemoteWeapon(entry, player.weaponId);
    }

    syncRemoteOutfit(entry: V, rawOutfitId: string): void {
        const resolved = this.resolveOutfitId(rawOutfitId);
        if (entry.desiredOutfitId!==resolved)entry.outfitTicket++;
        entry.desiredOutfitId = resolved;
        if (resolved === entry.appliedOutfitId) return;

        const ticket = ++entry.outfitTicket;
        const loaded = this.host.getOutfitAssets(resolved);
        if (loaded.skeleton) {
            this.applyRemoteOutfit(entry, resolved);
            return;
        }

        void this.host
            .prepareAppearance('outfit', resolved)
            .then(() => {
                if (this.destroyed || entry.outfitTicket !== ticket || this.remotes.get(entry.userId)!==entry || !entry.root.isValid) {
                    return;
                }
                this.applyRemoteOutfit(entry, resolved);
            })
            .catch(() => {
                // Keep fallback outfit if asset fails to load.
            });
    }

    applyRemoteOutfit(entry: V, outfitId: string): void {
        const assets = this.host.getOutfitAssets(outfitId);
        if (!assets.skeleton || !entry.root.isValid) return;

        for (const child of [...entry.root.children]) {
            if (child.name === 'OutfitBackAccessory') {
                child.active = false;
                child.removeFromParent();
                child.destroy();
            }
        }

        const track=entry.skeleton.getCurrent(0);
        const clip=track?.animation?.name,age=track?.trackTime??0;
        const speed=track?.timeScale??1,end=track?.animationEnd??0;
        entry.skeleton.clearTracks();
        entry.skeleton=replaceOutfitSkeleton(entry.skeleton,assets.skeleton);
        entry.body=entry.skeleton.node;
        configureRemoteHeroAttack(entry.skeleton);
        const resume=!entry.dead && !entry.remoteMoving && clip && isHeroAttack(clip) && age<end && entry.skeleton.findAnimation(clip);
        const anim=entry.dead?'die':resume&&clip?clip:entry.remoteMoving?'run':'idle';
        entry.animation=anim;
        const next=entry.skeleton.setAnimation(0,anim,!entry.dead&&!resume);
        if(next&&resume){
            next.timeScale=speed;next.animationEnd=end;next.trackTime=age;
            entry.skeleton.addAnimation(0,'idle',true,end);
        }else if(next&&entry.dead)next.trackTime=next.animationEnd;
        entry.appliedOutfitId = outfitId;

        if (assets.backConfig && assets.backFrame) {
            const back = this.makeNode('OutfitBackAccessory', entry.root);
            back.setSiblingIndex(entry.body.getSiblingIndex());
            back.addComponent(OutfitBackAccessory).configure(
                entry.body,
                entry.skeleton,
                assets.backFrame,
                assets.backConfig
            );
        }

        const displayScale = this.host.heroDisplayScale();
        const ratio = sceneEffectDensity(displayScale);
        const anchor=(entry.skeleton.findBone('xuetiao')?.worldY||300)*displayScale;
        entry.nameY=this.outfitAnchor(entry,anchor,ratio);
        entry.label.node.setPosition(0,entry.nameY);
        entry.appliedWeaponId = '';
        this.syncRemoteWeapon(entry, entry.desiredWeaponId);
    }

    syncRemoteWeapon(entry: V, rawWeaponId: string): void {
        const resolved = this.resolveWeaponId(rawWeaponId);
        if (entry.desiredWeaponId!==resolved)entry.weaponTicket++;
        entry.desiredWeaponId = resolved;

        if (!resolved) {
            entry.weaponTicket++;
            entry.appliedWeaponId = '';
            bindOutfitWeapon(entry.skeleton, undefined);
            return;
        }

        if (resolved === entry.appliedWeaponId) return;

        const ticket = ++entry.weaponTicket;
        const texture = this.host.getWeaponTexture(resolved);
        if (texture) {
            bindOutfitWeapon(entry.skeleton, texture);
            entry.appliedWeaponId = resolved;
            return;
        }

        entry.appliedWeaponId = '';
        bindOutfitWeapon(entry.skeleton, undefined);
        void this.host
            .prepareAppearance('weapon', resolved)
            .then(() => {
                if (this.destroyed || entry.weaponTicket !== ticket || this.remotes.get(entry.userId)!==entry || !entry.root.isValid) {
                    return;
                }
                const loadedTex = this.host.getWeaponTexture(resolved);
                if (loadedTex) {
                    bindOutfitWeapon(entry.skeleton, loadedTex);
                    entry.appliedWeaponId = resolved;
                }
            })
            .catch(() => {
                // Keep unarmed if weapon texture fails to load.
            });
    }

    protected outfitAnchor(_entry:V,anchor:number,ratio:number) {return remoteNameY(anchor,ratio,false);}
    protected releaseAvatar(_entry:V) {}
    removeRemote(userId: number): void {
        const entry = this.remotes.get(userId);
        if (!entry) return;
        this.remotes.delete(userId);
        this.playback.reset(entry);
        this.releaseAvatar(entry);
        try {
            entry.skeleton.clearTracks();
            entry.skeleton.skeletonData = null;
        } catch {
            // Ignore cleanup errors on already-invalidated nodes.
        }
        if (entry.root.isValid) {
            entry.root.active = false;
            entry.root.removeFromParent();
            entry.root.destroy();
        }
    }

    clearAllRemotes(): void {
        this.remoteActors.clear();
        for (const userId of this.remotes.keys()) {
            this.removeRemote(userId);
        }
    }

}
