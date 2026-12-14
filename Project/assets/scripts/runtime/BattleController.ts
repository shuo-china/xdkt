import type { DemoGame } from '../DemoGame';
import { canAttackPlayer, PK_MODE_HINT, PK_SWITCH_HINT } from '../core/PkRules';
import { isNavigationPage } from '../BottomNavigation';
import { UITransform, Color, Vec3, UIOpacity, KeyCode } from 'cc';
import { BattleEvent, Unit, Point } from '../core/Battle';
import { RemoteFieldPlayerView } from '../FieldMultiplayerController';
import { FieldCombatStatsPayload } from '../core/FieldPresenceTypes';
import { HERO_COLLISION_RADIUS } from '../core/MapTerrain';
import { BOSS_HOME_ID } from '../core/BossHome';
import { stepTombMovement } from './TombMovement';
import { MONSTER_TEMPLATES } from '../core/MonsterTemplates';
import { P, FIELD_ACTOR_THRESHOLD, replacePageUrl, HP_BAR_SCALE, getHdHealthFrames } from './GameTypes';

export function buildLocalFieldCombatStats(this: DemoGame): FieldCombatStatsPayload {
    const attrs = this.battle.characterAttributes;
    return {
        maxHp: Math.max(1, Math.floor(this.battle.hero?.maxHp || attrs.maxHp || 60)),
        hpRegenMilli: Math.max(0, Math.floor(attrs.hpRegenMilli || 0)),
        attackRange: [
            Math.max(0, Math.floor(attrs.attackRange[0])),
            Math.max(0, Math.floor(attrs.attackRange[1])),
        ],
        defenseRange: [
            Math.max(0, Math.floor(attrs.defenseRange[0])),
            Math.max(0, Math.floor(attrs.defenseRange[1])),
        ],
        attackLuck: Math.max(0, Math.floor(this.economy?.equippedAttackLuck ?? 0)),
        attackIntervalMs: Math.max(220, Math.round(attrs.attackIntervalMs || 900)),
        criticalRateBps: Math.max(0, Math.floor(attrs.criticalRateBps || 0)),
        criticalDamageBps: Math.max(10000, Math.floor(attrs.criticalDamageBps || 20000)),
        monsterDamageBonusBps: Math.max(0, Math.floor(attrs.monsterDamageBonusBps || 0)),
        skills: {
            gongsha: this.battle.gongshaEnabled ? (this.economy?.level('gongsha') ?? 1) : 0,
            cisha: this.battle.cishaEnabled ? (this.economy?.level('cisha') ?? 1) : 0,
            liehuo: this.battle.enabled.liehuo ? (this.economy?.level('liehuo') ?? 1) : 0,
            kaitian: this.battle.enabled.kaitian ? (this.economy?.level('kaitian') ?? 1) : 0,
            zhuri: this.battle.enabled.zhuri ? (this.economy?.level('zhuri') ?? 1) : 0,
        },
    };
}

function playHeroSwing(game: DemoGame, u: Unit, e: BattleEvent) {
    game.play(u,'attack',false);
    game.sound('swing');
    if(!e.origin||!e.direction)return;
    if(e.ability==='liehuo')game.spawnLiehuoFx(e.origin,e.direction);
    else if(e.ability==='kaitian'||e.ability==='zhuri')game.spawnSwordFx(e.ability,e.origin,e.direction);
    else if(e.gongshaEnabled||e.cishaEnabled)game.spawnGongshaFx(e.origin,e.direction,!!e.gongshaEnabled,!!e.cishaEnabled);
    if(u.castPhase==='reload')game.lockReleasedSwordFx();
}

export function consumeEvents(this: DemoGame){
    let fieldSpawn=false;
    for(const e of this.battle.events)if(e.type==='spawn'){
        this.equipmentDrops?.enemySpawned(e.unit);
        const old=this.actors.get(e.unit);
        if(old)this.removeActor(e.unit,old);
        if(this.streamFieldActors)fieldSpawn=true;
        else this.createActor(this.battle.units[e.unit]);
    }
    if(fieldSpawn)this.nextWindowScan=0;


    for(const e of this.battle.events){const u=this.battle.units[e.unit],v=this.actors.get(e.unit);
        if(this.streamFieldActors&&(e.type==='attack'||e.type==='death'))this.actorActionTime.set(u,this.actorViewTime);

        if(e.type==='experience')this.equipmentDrops?.feed.notifyRewards('trial-experience-'+this.experienceSerial++,[{kind:'experience',amount:e.amount??0}]);

        if(e.type==='attack'){
            if(u.kind!=='hero')this.play(u,'attack',false);
            else if(this.fieldMultiplayer && e.remoteTargetUserId!==undefined){
                // Keep the original release deadline. Only present a PK swing accepted by the room.
                this.play(u,'idle',true);
                this.fieldMultiplayer.notifyLocalAttackStart(e,()=>playHeroSwing(this,u,e));
            }else{
                playHeroSwing(this,u,e);
                this.fieldMultiplayer?.notifyLocalAttackStart(e);
            }
        }

        if(e.type==='attack-release'&&u.kind==='hero'){
            this.lockReleasedSwordFx();
            this.fieldMultiplayer?.notifyLocalAttackRelease(e);
        }

        if(e.type==='attack-cancel'&&u.kind==='hero'){
            this.fieldMultiplayer?.cancelPkWindup();
            this.swordEffects.clear();
        }

        if(e.type==='hit'&&e.target!==undefined&&e.amount!==undefined){

            const target=this.battle.units[e.target],tv=this.actors.get(e.target);
            if(u.kind==='hero'&&e.amount>0&&MONSTER_TEMPLATES[target.kind]?.category==='boss')
                this.lastHitBoss=target;
            if(tv){tv.hitAge=.12;this.floatingDamage(target,e.amount,!!e.critical);this.hitFx(target);}
            this.sound('hit');

        }

        if(e.type==='death'){
            if(u.kind!=='hero'){
                if(this.economy){if(e.reward){
                    const recycled=e.reward.autoRecycled;
                    this.equipmentDrops?.spawnRewards(e.reward.items,{x:u.x*P,y:u.y*P},recycled?.items,
                        recycled?()=>this.messages?.showRecycleReward(this.equipmentDrops,recycled):undefined);
                    this.equipmentDrops?.feed.notifyRewards('economy-'+e.reward.eventId,[
                        {kind:'gold',amount:e.reward.gold-(recycled?.gold??0)},
                        {kind:'yuanbao',amount:e.reward.yuanbao-(recycled?.yuanbao??0)}].filter(r=>r.amount>0) as any);
                }}else this.equipmentDrops?.enemyDied(u.id,{x:u.x*P,y:u.y*P});
            }
            if(v){
                if(u.kind==='hero'){
                    v.deathAge=0;
                    v.hitAge=0;
                    v.root.active=true;
                    v.root.getComponent(UIOpacity)!.opacity=255;
                    v.skeleton.color=Color.WHITE;
                }
                this.play(u,'die',false);v.health.active=false;v.label.node.active=false;
            }
            this.sound(u.kind==='hero'?'hero-die':'wolf-die');if(u.kind==='hero'){this.swordEffects.clear();}
        }

        if(e.type==='end'){this.finishedAge=.001;this.keys.clear();this.resetPointer();}

    }

    this.battle.events.length=0;

}

export async function reviveInPlace(this: DemoGame){
    if(this.economy?.isServerAuthoritative){
        const revived=await this.economy.performOnlineAction<{x:number;y:number;hp:number;maxHp:number}>('revive');
        if(this.cleanedUp||!this.isValid||!this.battle?.hero)return;
        this.battle.applyServerRevive(revived.x,revived.y,revived.hp,revived.maxHp);
    }else{
        this.battle.reviveInPlace();
    }
    this.localDeathHandled=false;
    if(this.defeatFieldUrl){replacePageUrl(this.defeatFieldUrl);this.defeatFieldUrl=null;}
    const hero=this.battle.hero,actor=this.actors.get(hero.id);
    if(actor?.root?.isValid){
        actor.root.active=true;
        actor.deathAge=actor.hitAge=0;
        actor.skeleton.color=Color.WHITE;
        actor.root.getComponent(UIOpacity)!.opacity=255;
        actor.health.active=true;
        actor.bar.node.getComponent(UITransform)!.width=getHdHealthFrames()?64*HP_BAR_SCALE:64;
    }
    if(this.battle)this.battle.lastDefeatKiller=null;
    this.play(hero,'idle',true);
    this.hideDeathRecovery();
}

export function restart(this: DemoGame, arrival?:Point,spawnSeed?:number){
    this.localDeathHandled=false;
    this.randomTeleport?.stop();
    this.worldMap?.close();this.npcDialogue?.close();this.levelRanking?.close();
    this.hideDeathRecovery();
    this.lastHitBoss=null;this.topHud?.setBossHealth(null);

    if(!this.battle)return;this.equipmentDrops?.clear();this.battle.restart(arrival,spawnSeed);this.minimap?.reset();this.accumulator=0;this.finishedAge=0;this.tipTime=0;this.keys.clear();this.resetPointer();

    for(const [id,actor] of this.actors)this.removeActor(id,actor);
    this.actorPool.drain(v=>this.disposeActor(v));
    this.nextWindowScan=0;
    this.streamFieldActors=this.mapDefinition.mode==='field'&&this.monsterId==='mixed'&&this.battle.units.length-1>FIELD_ACTOR_THRESHOLD;
    if(this.streamFieldActors){
        const extents=Object.values(this.monsterPixels).map(pixels=>Math.max(pixels.height,...pixels.previewBounds.map(Math.abs)));
        // Include the largest authored combat pose, the nameplate and some movement before the edge.
        this.actorViewPadding=Math.max(0,...extents)*this.actorDisplayScale()/P+2;
    }

    for(const f of this.floats)this.recycleFloat(f);this.floats.length=0;

    this.swordEffects.clear();



    for(const u of this.battle.units){
        if(this.streamFieldActors&&u.kind!=='hero')continue;
        const v=this.createActor(u);
        if(u.hp<=0){v.deathAge=10;v.root.getComponent(UIOpacity)!.opacity=0;v.health.active=false;v.label.node.active=false;}
    }
    if(this.localPkNameColor!=='white')this.applyLocalPkNameColor(this.localPkNameColor);

    this.cameraPos=this.cameraTarget(this.battle.hero);this.updateWorld(0,true);

    if(this.testing&&(window as any).__demo)(window as any).__demo.battle=this.battle;
    if(this.pauseController?.active)this.pauseController.refresh();

}

export function canUseFieldControls(this: DemoGame){
    return this.economyReady&&!this.paused&&!this.pauseController.inputBlocked&&!this.switchingMap&&this.battle.result==='playing';
}

export function updateRuntime(this: DemoGame, dt:number){
    if(!this.economyReady)return;
    this.randomTeleport?.update(Math.min(dt,.1));
    const fieldInput=this.canUseFieldControls();
    const fieldControls=fieldInput||!!this.randomScroll?.purchaseOpen||this.randomTeleportPending;
    if(this.minimap){
        const keepExpanded=this.minimap.isExpanded&&(this.switchingMap||isNavigationPage(this.popups.state.page));
        this.minimap.setVisible(fieldControls||keepExpanded,fieldInput);
    }
    const lockedRemoteUserId=this.battle?.lockedRemotePlayer?.userId??null;
    if(!this.battle||this.battle.result==='defeat'||(this.battle.hero&&this.battle.hero.hp<=0)){
        this.attackerListModel.clear();
    }else if(this.attackerListModel.entries.length>0){
        this.attackerListModel.pruneExpired(Date.now(),lockedRemoteUserId);
    }
    this.attackerListHud?.sync(
        this.attackerListModel.entries,
        lockedRemoteUserId,
        fieldControls&&(this.isMultiplayerField||this.attackerListModel.entries.length>0)
    );
    this.updateBossHealth(fieldControls);
    const pauseDrops=this.paused&&!(this.isServerField&&this.deathRecovery?.root.active);
    this.equipmentDrops?.update(Math.min(dt,.1),pauseDrops,!!this.popups?.root.active);

    if(!this.battle||!this.actors.size)return;
    if(this.paused){
        if(this.isServerField&&this.deathRecovery?.root.active){
            const d=Math.min(dt,.1);
            const hero=this.battle.hero,hv=hero?this.actors.get(hero.id):undefined;
            if(hv&&hero.hp<=0){
                hv.deathAge+=d;
                hv.hitAge=0;
                if(!hv.root.active)hv.root.active=true;
                hv.root.getComponent(UIOpacity)!.opacity=255;
                hv.skeleton.color=Color.WHITE;
            }
            this.fieldMultiplayer?.update(d);
            this.sortDepthIfNeeded();
        }
        return;
    }

    dt=Math.min(dt,.1);

    if(this.sharedMapScene?.waitingForView){this.updateWorld(dt);return;}
    this.sharedMapScene?.updateAnimations(dt);

    const localInput=!this.testing||!(window as any).__demo?.externalInput;
    let x=0,y=0;
    if(localInput){
        x=(this.keys.has(KeyCode.KEY_D)||this.keys.has(KeyCode.ARROW_RIGHT)?1:0)-(this.keys.has(KeyCode.KEY_A)||this.keys.has(KeyCode.ARROW_LEFT)?1:0);
        y=(this.keys.has(KeyCode.KEY_W)||this.keys.has(KeyCode.ARROW_UP)?1:0)-(this.keys.has(KeyCode.KEY_S)||this.keys.has(KeyCode.ARROW_DOWN)?1:0);
        if(this.pointer){x=this.stick.x;y=this.stick.y;}
    }
    // Re-evaluate the wall at each simulation position, even on a slow frame.
    const manualTomb=this.map.id===BOSS_HOME_ID&&Math.hypot(x,y)>.05;
    if(localInput&&!manualTomb)this.battle.setInput(x,y);
    this.accumulator+=dt*1000;
    while(this.accumulator>=this.battle.stepMs){
        if(manualTomb)stepTombMovement(this.battle,x,y);
        else this.battle.step();
        this.consumeEvents();
        this.accumulator-=this.battle.stepMs;
    }
    if(this.economy){this.topHud.setSaveError(!!this.battle.economyError);}

    this.updateWorld(dt);
    // Online deaths carry the killer and equipment receipt in a separate server event.
    if(this.battle.result==='defeat'&&!this.isServerField)this.showDeathRecovery();



}

export function fieldUiContains(this: DemoGame, p:Point){
    return this.minimap?.contains(p)||this.attackerListHud?.contains(p)||this.bottomNavigation?.contains(p)||this.topHud?.contains(p)
        ||this.chatHud?.contains(p)
        ||this.returnToTown?.contains(p)||this.autoBattleButton?.contains(p)
        ||this.randomScroll?.contains(p)
        ||this.npcDialogue?.ownsPoint(p)||this.worldMap?.ownsPoint(p)||this.levelRanking?.ownsPoint(p);
}

export function monsterAt(this: DemoGame, p:Point){
    const point=this.objects.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x,p.y));
    let picked:Unit|null=null,frontmost=-1;
    for(const [id,actor] of this.actors){
        const unit=this.battle.units[id];
        if(unit.kind==='hero'||unit.hp<=0||!actor.root.activeInHierarchy)continue;
        const dx=point.x-actor.root.position.x,dy=point.y-actor.root.position.y;
        const barY=actor.health.position.y;
        const overBody=Math.abs(dx-actor.shadow.position.x)<=this.monsterBodyWidth(unit,actor)/2+6
            &&dy>=-10&&dy<=barY;
        const overName=Math.abs(dx)<=34&&dy>=barY-5
            &&dy<=actor.label.node.position.y+actor.label.fontSize*actor.label.node.scale.y/2;
        if(!overBody&&!overName)continue;
        const order=actor.root.getSiblingIndex();
        if(order>frontmost){frontmost=order;picked=unit;}
    }
    return picked;
}

export function lockOrToggleRemotePlayerById(this: DemoGame, userId:number){
    if(!this.canUseFieldControls())return;
    const remotePlayer=this.fieldMultiplayer?.getRemoteView(userId)??null;
    if(!remotePlayer||remotePlayer.dead||remotePlayer.hp<=0){
        this.attackerListModel.removePlayer(userId);
        return;
    }
    this.lockOrToggleRemotePlayer(remotePlayer);
}

export function lockOrToggleRemotePlayer(this: DemoGame, remotePlayer:RemoteFieldPlayerView){
    const mode=this.topHud?.pkMode??'peace';
    const alreadyLockedSame=this.battle.lockedRemotePlayer?.userId===remotePlayer.userId;
    if(!canAttackPlayer(mode,remotePlayer.nameColor)){
        this.battle.lockRemotePlayer({
            userId:remotePlayer.userId,
            x:remotePlayer.renderX,
            y:remotePlayer.renderY,
            hp:remotePlayer.hp,
            maxHp:remotePlayer.maxHp,
            dead:remotePlayer.dead,
            radius:HERO_COLLISION_RADIUS,
            hurtRadius:0.45,
            engageEnabled:false,
            inspectOnly:mode==='justice',
        });
        this.messages.show(this,mode==='justice'?PK_MODE_HINT.justice:PK_SWITCH_HINT,{icon:'warning'});
    }else if(!alreadyLockedSame||!this.battle.lockedRemotePlayer?.engageEnabled){
        this.messages.dismiss(this);
        this.battle.lockRemotePlayer({
            userId:remotePlayer.userId,
            x:remotePlayer.renderX,
            y:remotePlayer.renderY,
            hp:remotePlayer.hp,
            maxHp:remotePlayer.maxHp,
            dead:remotePlayer.dead,
            radius:HERO_COLLISION_RADIUS,
            hurtRadius:0.45,
            engageEnabled:true,
        });
    }else{
        this.battle.releaseRemoteTargetLock();
    }
    this.updateTargetRing();
    this.updateBossHealth(true);
}
