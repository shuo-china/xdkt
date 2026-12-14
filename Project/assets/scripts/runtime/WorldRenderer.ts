import type { DemoGame } from '../DemoGame';
import { actorPixelDensity, sceneEffectDensity } from '../DisplaySettings';
import { isLocalDevHost } from '../OnlineConfig';
import { isPkHealthState, setPkHealthFrame } from '../PkHealthFrame';
import { OnlineSaveSession } from '../OnlineSaveSession';
import { Node, Canvas, UITransform, Color, view, Sprite, Graphics, UIOpacity, sp } from 'cc';
import { Unit, Point, clamp } from '../core/Battle';
import { OutfitBackAccessory } from '../OutfitBackAccessory';
import { createOutfitSkeleton, stylePlayerFootShadow } from '../HeroAppearance';
import { MonsterOption } from '../core/MonsterRoster';
import { MONSTER_TEMPLATES } from '../core/MonsterTemplates';
import { FIRE_DRAGON_COIL_OFFSET_Y, MONSTER_MOVE, isStationaryMonster, monsterAttackPlaybackRate } from '../core/MonsterConfig';
import { HERO_ATTACK_SECONDS, heroAttackName, heroAttackPlaybackRate, isHeroAttack } from '../core/HeroBasicAttack';
import { P, REMOTE_SOUND_VIEWPORT_MARGIN, CORPSE_FADE_END, MINIMAP_SYNC_INTERVAL_SEC, BOSS_BADGE, OVERHEAD_TEXT_SCALE, HP_BAR_SCALE, getHdHealthFrames, BOSS_TARGET_RING_ANCHORS, TARGET_RING_TURN_SECONDS, REMOTE_PLAYER_TARGET_RING_FOOTPRINT, TARGET_RING_EDGE, TARGET_RING_ARCS, NON_CATALOG_NAMES, configureHeroAttack, compareDepth, ActorView } from './GameTypes';

export function createMap(this: DemoGame){
    if(this.mapDefinition.background){
        const [r,g,b]=this.mapDefinition.background;
        this.canvas.getComponent(Canvas)!.cameraComponent!.clearColor=new Color(r,g,b,255);
    }
    if(this.sharedMapScene){this.sharedMapScene.render(this.ground,this.objects);return;}
    const n=this.makeNode('GreenGround',this.ground,0,0,48*P,48*P);
    const g=n.addComponent(Graphics);g.fillColor=new Color(76,154,69);g.rect(-24*P,-24*P,48*P,48*P);g.fill();
}

export function actorDisplayScale(this: DemoGame, kind?:MonsterOption['id']|'hero'){return actorPixelDensity(kind);}

export function heroDisplayScale(this: DemoGame){return this.actorDisplayScale('hero');}

export function monsterBodyWidth(this: DemoGame, unit:Unit,actor:ActorView){
    const pixels=this.monsterPixels[unit.kind];
    return pixels?pixels.width*this.actorDisplayScale(unit.kind):actor.shadow.getComponent(UITransform)!.width;
}

export function updateTargetRing(this: DemoGame, dt=0){
    const lockedRemote=this.battle.lockedRemotePlayer;
    const remoteView=lockedRemote?this.fieldMultiplayer?.getRemoteView(lockedRemote.userId):null;
    const target=this.battle.lockedTarget,actor=!remoteView&&target?this.actors.get(target.id):null;
    if(!actor&&(!remoteView||remoteView.dead||remoteView.hp<=0||!remoteView.root.isValid)){
        if(this.targetRing)this.targetRing.root.active=false;
        return;
    }
    if(!this.targetRing){
        const root=this.makeNode('TargetLockRing',this.world);
        root.setSiblingIndex(this.objects.getSiblingIndex());
        // Rotate in ground space before the parent flattens the perspective.
        root.setScale(1,.34,1);
        const arcs=this.makeNode('Arcs',root).addComponent(Graphics);
        this.targetRing={root,arcs};
    }
    const {root,arcs}=this.targetRing;
    let footprint:number;
    if(actor&&target){
        const {x,y}=actor.root.position;
        const anchor=BOSS_TARGET_RING_ANCHORS[target.kind];
        const scale=actor.body.scale;
        root.setPosition(x+(anchor?anchor[0]*scale.x:actor.shadow.position.x),y+(anchor?anchor[1]*scale.y:0));
        footprint=actor.shadow.getComponent(UITransform)!.width;
    }else{
        const {x,y}=remoteView!.root.position;
        root.setPosition(x+remoteView!.shadow.position.x,y);
        footprint=Math.max(remoteView!.shadow.getComponent(UITransform)!.width,REMOTE_PLAYER_TARGET_RING_FOOTPRINT*this.heroDisplayScale());
    }
    arcs.node.angle=root.active?(arcs.node.angle-dt*360/TARGET_RING_TURN_SECONDS)%360:0;
    root.active=true;
    // The authored shadow measures the footprint, excluding tails and weapons.
    const radius=clamp(footprint*.78+6,22,90);
    if(radius===this.targetRingRadius)return;
    this.targetRingRadius=radius;
    arcs.clear();
    const thickness=clamp(radius*.19,9,17),center=radius-thickness/2;
    for(const arc of TARGET_RING_ARCS){
        const width=thickness*arc.width;
        this.fillTargetArc(arcs,center,arc.start,arc.end,width+4,TARGET_RING_EDGE);
        this.fillTargetArc(arcs,center,arc.start,arc.end,width,arc.body);
        this.fillTargetArc(arcs,center+width*.26,arc.start+2,arc.end-2,width*.29,arc.highlight);
    }
}

export function fillTargetArc(this: DemoGame, graphics:Graphics,radius:number,start:number,end:number,width:number,color:Color){
    const steps=30;
    const point=(step:number,side:number)=>{
        const t=step/steps,angle=(start+(end-start)*t)*Math.PI/180;
        const tapered=radius+side*width/2*Math.pow(Math.sin(Math.PI*t),.72);
        return [tapered*Math.cos(angle),tapered*Math.sin(angle)] as const;
    };
    graphics.fillColor=color;
    graphics.moveTo(...point(0,1));
    for(let step=1;step<=steps;step++)graphics.lineTo(...point(step,1));
    for(let step=steps-1;step>0;step--)graphics.lineTo(...point(step,-1));
    graphics.close();
    graphics.fill();
}

export function actorArtY(this: DemoGame, u:Unit){
    return (u.y-(u.kind==='fireDragonGod'?FIRE_DRAGON_COIL_OFFSET_Y:0))*P;
}

export function createActor(this: DemoGame, u:Unit){
    const cached=u.kind==='hero'?undefined:this.actorPool.take(u.kind);
    if(cached){
        cached.root.name=u.kind+'-'+u.id;
        cached.root.setPosition(u.x*P,this.actorArtY(u));
        cached.root.parent=this.objects;
        cached.rootOpacity.opacity=cached.lastOpacity=255;
        cached.hitAge=cached.deathAge=0;
        cached.health.active=u.hp>0;
        cached.label.node.active=u.hp>0;
        cached.root.active=true;
        cached.skeleton.timeScale=1;
        cached.skeleton.setToSetupPose();
        cached.skeleton.setAnimation(0,'idle',true);
        this.depthChanged=true;this.actors.set(u.id,cached);
        this.face(u,cached);
        return cached;
    }

    const root=this.makeNode(u.kind+'-'+u.id,this.objects,u.x*P,this.actorArtY(u));

    const generated=u.kind==='templeGuard'||u.kind==='giantScytheSpider'||u.kind==='fireLizard'||u.kind==='niumoGuard'||u.kind==='niutoumo'||u.kind==='corpseKing'||u.kind==='womaWarlord'||u.kind==='womaGuard'||u.kind==='huangquanLeader'||u.kind==='scorpion'||u.kind==='fireDragonGod'||u.kind==='demonDragonBladesman'||u.kind==='womaLeader'||u.kind==='magicDragonLord'||u.kind==='zumaLeader'||u.kind==='blackMaggot'||u.kind==='centipede'||u.kind==='sheep'||u.kind==='giantWorm'||u.kind==='flowerKissSpider'||u.kind==='evilCentipede'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='niumoKing'||u.kind==='redSnake'||u.kind==='chicken'||u.kind==='deer'||u.kind==='zumaStatue'||u.kind==='orc'||u.kind==='womaWarrior'||u.kind==='scarecrow'||u.kind==='hongmoPigGuard'||u.kind==='hongmoLeader'||u.kind==='bloodZombie'||u.kind==='demonDragonBruiser'||u.kind==='wolf'||u.kind==='redBoar'||u.kind==='zumaGuardian'||u.kind==='whiteBoar'||u.kind==='blackBoar'||u.kind==='scorpionSnake'||u.kind==='hookCat';

    const pixels=this.monsterPixels[u.kind],displayScale=this.actorDisplayScale(u.kind),ratio=sceneEffectDensity(displayScale),shadowWidth=pixels?pixels.shadowWidth*displayScale:55*ratio;

    const shadow=this.sprite('Shadow',root,u.kind==='hero'?'player-foot-shadow':'shadow',0,u.kind==='hero'?-3:0,shadowWidth,pixels?Math.min(18*ratio,shadowWidth*.14):25*ratio).node;

    if(u.kind==='hero')stylePlayerFootShadow(shadow);
    else shadow.addComponent(UIOpacity).opacity=generated?155:130;

    const body=this.makeNode('Spine',root);
    const skeleton=u.kind==='hero'?createOutfitSkeleton(body,this.skeletons.hero):body.addComponent(sp.Skeleton);
    if(u.kind!=='hero')skeleton.skeletonData=this.skeletons[u.kind];

    // Original atlases use PMA; generated monster pixels retain straight alpha.

    skeleton.premultipliedAlpha=!generated;
    if(u.kind==='hero')configureHeroAttack(skeleton);
    skeleton.setAnimation(0,'idle',true);

    if(u.kind==='hero')this.applyWeapon(skeleton);

    if(u.kind==='hero'&&this.outfitBack){

        const back=this.makeNode('OutfitBackAccessory',root);back.setSiblingIndex(body.getSiblingIndex());

        back.addComponent(OutfitBackAccessory).configure(body,skeleton,this.sprites['outfit-back'],this.outfitBack);

    }

    // Use the authored overhead HP anchor; the legacy fallback crossed the hero torso.
    const heroBarY=(skeleton.findBone('xuetiao')?.worldY||300)*displayScale+8*ratio;
    const barY=u.kind==='hero'?heroBarY:pixels?pixels.height*displayScale+14:91*ratio;
    // The body, HP bar, PK frame and name share the actor's foot-depth order.
    const health=this.makeNode('Health',root,0,barY,65,8);

    health.active=u.hp>0;

    const hdHealth=getHdHealthFrames();
    const bgSprite=this.sprite('BG',health,'hp-bg',0,0,68,9);
    if(hdHealth){
        bgSprite.spriteFrame=hdHealth.bg;
        bgSprite.type=Sprite.Type.SIMPLE;
        bgSprite.node.getComponent(UITransform)!.setContentSize(68,9);
    }else{
        bgSprite.type=Sprite.Type.SLICED;
    }
    const fillFullW=hdHealth?64*HP_BAR_SCALE:64,fillH=hdHealth?6*HP_BAR_SCALE:6;
    const bar=this.sprite('Fill',health,u.kind==='hero'?'hp':'hp-red',-32,0,fillFullW,fillH);
    if(hdHealth){
        bar.spriteFrame=u.kind==='hero'?hdHealth.green:hdHealth.red;
        bar.node.setScale(1/HP_BAR_SCALE,1/HP_BAR_SCALE,1);
    }
    bar.type=Sprite.Type.SLICED;bar.node.getComponent(UITransform)!.setContentSize(fillFullW,fillH);bar.node.getComponent(UITransform)!.anchorX=0;

    if(u.kind==='hero'){
        if(isPkHealthState(this.localPkNameColor))setPkHealthFrame(health,this.localPkNameColor,this.sprites);
        if(this.testing&&isLocalDevHost()&&!(this.cloudSession instanceof OnlineSaveSession)){
            const params=new URLSearchParams(window.location.search);
            const preview=params.get('pkFrame');
            if(isPkHealthState(preview))setPkHealthFrame(health,preview,this.sprites);
            if(params.get('pkBar')==='red'&&hdHealth)bar.spriteFrame=hdHealth.red;
        }
    }

    const catalogName=this.monsterCatalogOptions.find(option=>option.id===u.kind)?.name;
    const actorName=catalogName??NON_CATALOG_NAMES[u.kind]??u.kind;
    const category=MONSTER_TEMPLATES[u.kind]?.category;
    const isBoss=category==='boss';
    const nameSize=isBoss?17:category==='normal'?14:13;
    const nameY=barY+(isBoss?22:18);
    // Keep the shared ActorView label for damage and chat anchor lookups.
    const label=this.text('Name',root,u.kind==='hero'?'':actorName,0,nameY,nameSize*OVERHEAD_TEXT_SCALE,new Color(247,213,166),180*OVERHEAD_TEXT_SCALE);
    label.enableWrapText=false;
    label.outlineWidth=5;
    label.node.setScale(1/OVERHEAD_TEXT_SCALE,1/OVERHEAD_TEXT_SCALE,1);
    let damageAnchorY=nameY;
    if(isBoss){
        label.color=new Color(255,246,230);
        label.outlineColor=new Color(29,18,14);
        label.outlineWidth=6;
        this.sprite('BossBadge',label.node,BOSS_BADGE.art,0,BOSS_BADGE.aboveName*OVERHEAD_TEXT_SCALE,BOSS_BADGE.width*OVERHEAD_TEXT_SCALE,BOSS_BADGE.height*OVERHEAD_TEXT_SCALE);
        damageAnchorY+=BOSS_BADGE.aboveName+BOSS_BADGE.height/2;
    }

    label.node.active=u.kind!=='hero'&&u.hp>0;

    if (u.kind === 'hero') {
        const effects = this.makeNode('SwordEffects', root);
        // Draw with the hero, but keep the map origin for weapon poses and released waves.
        const alignToMap = () => effects.setPosition(-root.position.x, -root.position.y);
        alignToMap();
        root.on(Node.EventType.TRANSFORM_CHANGED, alignToMap);
        this.swordEffectLayer = effects;
    }

    const rootOpacity=root.addComponent(UIOpacity);
    const barUi=bar.node.getComponent(UITransform)!;
    const view:ActorView={kind:u.kind,root,body,shadow,skeleton,health,bar,barUi,rootOpacity,lastBarWidth:barUi.width,lastOpacity:255,hitTinted:false,label,damageAnchorY,animation:'idle',deathAge:0,hitAge:0};

    if(generated)skeleton.setMix('attack','idle',(u.kind==='bloodZombie'||u.kind==='zumaLeader'||u.kind==='huangquanLeader'||u.kind==='scarecrow'||u.kind==='deer'||u.kind==='niumoKing'||u.kind==='scorpion'||u.kind==='womaLeader'||u.kind==='centipede'||u.kind==='evilCentipede'||u.kind==='zumaGuardian')?0:.06);
    if(u.kind!=='hero'){
        if(u.kind==='zumaStatue'){skeleton.setMix('idle','move',.08);skeleton.setMix('move','idle',.08);}
    }

    this.bindAnimationListeners(view);

    this.depthChanged=true;this.actors.set(u.id,view);this.face(u,view);
    return view;

}

export function removeActor(this: DemoGame, id:number,actor:ActorView){
    this.depthChanged=true;this.actors.delete(id);
    if(this.streamFieldActors&&actor.kind!=='hero'&&this.actorPool.keep(actor.kind,actor)){
        this.paralysisAppearance.update(actor,false,false);
        actor.skeleton.clearTracks();
        actor.root.active=false;actor.root.removeFromParent();
        return;
    }
    this.disposeActor(actor);
}

export function disposeActor(this: DemoGame, actor:ActorView){
    const skeleton=actor.skeleton;
    skeleton.setStartListener(()=>{});skeleton.setCompleteListener(()=>{});skeleton.clearTracks();skeleton.skeletonData=null;
    actor.root.active=false;actor.root.removeFromParent();actor.root.destroy();
}

export function updateFieldActorWindow(this: DemoGame){
    const camera=this.canvas.getComponent(Canvas)!.cameraComponent!;
    const halfHeight=camera.orthoHeight/P,halfWidth=camera.camera?halfHeight*camera.camera.aspect:view.getVisibleSize().width/(2*P);
    // Tile streaming can hold the displayed camera short of its requested position.
    const centerX=-this.world.position.x/P,centerY=-this.world.position.y/P;
    if(this.actorViewTime<this.nextWindowScan&&Math.abs(centerX-this.windowX)<1&&Math.abs(centerY-this.windowY)<1)return;
    this.windowX=centerX;this.windowY=centerY;this.nextWindowScan=this.actorViewTime+.075;
    for(const unit of this.battle.units){
        if(unit.kind==='hero')continue;
        const actor=this.actors.get(unit.id);
        const padding=this.actorViewPadding+(actor?3:0);
        if(Math.abs(unit.x-centerX)>halfWidth+padding||Math.abs(unit.y-centerY)>halfHeight+padding){
            if(actor)this.removeActor(unit.id,actor);
            continue;
        }
        const started=this.actorActionTime.get(unit);
        const age=started===undefined?Infinity:Math.max(0,this.actorViewTime-started);
        if(unit.hp<=0&&(actor?.deathAge??age)>=(CORPSE_FADE_END[unit.kind]??1.8)){
            if(actor)this.removeActor(unit.id,actor);
            continue;
        }
        if(actor)continue;
        const mounted=this.createActor(unit);
        if(unit.hp<=0||unit.state==='attack'){
            const dying=unit.hp<=0;
            const track=this.play(unit,dying?'die':'attack',false);
            if(track&&age!==undefined&&Number.isFinite(age))track.trackTime=Math.min(track.animationEnd,age*track.timeScale);
            if(dying){mounted.deathAge=age;mounted.label.node.active=false;}
        }
        mounted.skeleton.paused=this.paused;
    }
}

export function bindAnimationListeners(this: DemoGame, view:ActorView){

    const skeleton=view.skeleton;

    skeleton.setStartListener(entry=>{if(entry.trackIndex===0)view.animation=entry.animation.name;});

    skeleton.setCompleteListener(entry=>{if(entry.trackIndex===1)skeleton.clearTrack(1);});

}

export function face(this: DemoGame, u:{kind:MonsterOption['id']|'hero';facing:number},v:ActorView){

    const forward=(u.kind==='fireLizard'||u.kind==='dragonMoth'||u.kind==='giantScytheSpider'||u.kind==='templeGuard'||u.kind==='niumoGuard'||u.kind==='niutoumo'||u.kind==='corpseKing'||u.kind==='demonDragonBruiser'||u.kind==='deer'||u.kind==='orc'||u.kind==='evilCentipede'||u.kind==='womaWarlord'||u.kind==='whiteBoar'||u.kind==='womaGuard'||u.kind==='redBoar'||u.kind==='zumaLeader'||u.kind==='huangquanLeader'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='flowerKissSpider'||u.kind==='fireDragonGod'||u.kind==='zumaStatue'||u.kind==='demonDragonBladesman'||u.kind==='magicDragonLord'||u.kind==='hero'||u.kind==='sheep'||u.kind==='redSnake'||u.kind==='zumaGuardian'||u.kind==='niumoKing')?1:-1;

    const displayScale=this.actorDisplayScale(u.kind);

    v.body.setScale(displayScale*u.facing*forward,displayScale,1);

    const pixels=this.monsterPixels[u.kind];

    if(pixels)v.shadow.setPosition(pixels.shadowX*v.body.scale.x,0);

}

export function play(this: DemoGame, u:Unit,name:string,loop:boolean){
    if(u.kind==='hero'&&name==='attack')name=heroAttackName();
    const v=this.actors.get(u.id);
    if(!v)return;
    const current=v.skeleton.getCurrent(0);
    if(loop&&current?.animation.name===name&&current.loop)return current;

    if(name==='die'){
        this.paralysisAppearance.update(v,false,false);
        v.skeleton.clearTrack(1);
    }
    const leavingIdle=current?.animation.name==='idle';
    v.animation=name;
    const entry=v.skeleton.setAnimation(0,name,loop);
    if(!entry)return;
    if(u.kind!=='hero'){
        if(leavingIdle&&u.target===this.battle.hero.id&&this.battle.hero.hp>0)entry.mixDuration=0;
        if(name==='attack'){
            // Finish chase interpolation before the first attack frame.
            v.root.setPosition(u.x*P,this.actorArtY(u));
            entry.timeScale=monsterAttackPlaybackRate(u.kind);
        }
    }

    if(u.kind==='hero'&&name==='run'&&isHeroAttack(current?.animation.name)){
        entry.mixDuration=0;
    }

    if(u.kind==='hero'&&isHeroAttack(name)){
        // Finish chase interpolation before the first attack frame so the hero never slides mid-swing.
        v.root.setPosition(u.x*P,u.y*P);
        entry.mixDuration=0;
        entry.animationEnd=HERO_ATTACK_SECONDS;
        entry.timeScale=heroAttackPlaybackRate(u.castSpeedBps);v.skeleton.addAnimation(0,'idle',true,HERO_ATTACK_SECONDS);
    }

    return entry;
}

// Hits and sounds need a fresh answer even between scheduled actor scans.
export function isWorldPointInView(this: DemoGame, worldX:number,worldY:number,margin=REMOTE_SOUND_VIEWPORT_MARGIN):boolean{
    if(!Number.isFinite(worldX)||!Number.isFinite(worldY))return false;
    const camera=this.canvas?.getComponent(Canvas)?.cameraComponent!;
    if(!camera||!this.world)return true;
    const halfHeight=camera.orthoHeight/P;
    const halfWidth=camera.camera?halfHeight*camera.camera.aspect:view.getVisibleSize().width/(2*P);
    const centerX=-this.world.position.x/P,centerY=-this.world.position.y/P;
    return Math.abs(worldX-centerX)<=halfWidth+margin&&Math.abs(worldY-centerY)<=halfHeight+margin;
}

export function updateLivingAnimation(this: DemoGame, u:Unit,v:ActorView){
    const moving=u.state==='run';
    if(u.kind==='hero'){
        if(u.state!=='attack')this.play(u,moving||this.fieldMultiplayer?.hasPendingCorrection?'run':'idle',true);
        return;
    }

    const track=v.skeleton.getCurrent(0);
    const attacking=track?.animation.name==='attack';
    if(!moving&&attacking&&track.trackTime<track.animationEnd)return;

    const hero=this.battle.hero;
    const engaged=u.target===hero.id&&hero.hp>0;
    if(isStationaryMonster(u.kind)){
        if(u.state!=='attack'&&track?.animation.name!=='idle')this.play(u,'idle',true);
        return;
    }
    if(!moving&&!engaged){
        if(track?.animation.name!=='idle')this.play(u,'idle',true);
        return;
    }
    // A completed, non-looping attack holds its recovery pose until the next action.
    if(!moving&&attacking)return;

    const move=MONSTER_MOVE[u.kind as keyof typeof MONSTER_MOVE];
    const motion=track?.animation.name===move ? track : this.play(u,move,true);
    const speed=moving?1:0;
    if(motion&&motion.timeScale!==speed)motion.timeScale=speed;
}

export function sortDepthIfNeeded(this: DemoGame){
    const children=this.objects.children;
    const town=this.townRemotePlayers?.remoteActors,field=this.fieldMultiplayer?.remoteActors;
    if(!this.depthChanged&&!this.sharedMapScene?.depthDirty&&!town?.depthChanged&&!field?.depthChanged&&children.length===this.childCount)return;
    this.depthChanged=false;this.childCount=children.length;
    if(town)town.depthChanged=false;
    if(field)field.depthChanged=false;
    const compare=compareDepth;
    let dirty=!!this.sharedMapScene?.depthDirty;
    if(this.sharedMapScene)this.sharedMapScene.depthDirty=false;
    if(!dirty)for(const v of this.actors.values()){
        const i=v.root.getSiblingIndex();
        if((i>0&&compare(children[i-1],v.root)>0)||(i+1<children.length&&compare(v.root,children[i+1])>0)){dirty=true;break;}
    }
    if(!dirty&&this.townRemotePlayers)for(const root of this.townRemotePlayers.getRoots()){
        const i=root.getSiblingIndex();
        if((i>0&&compare(children[i-1],root)>0)||(i+1<children.length&&compare(root,children[i+1])>0)){dirty=true;break;}
    }
    if(!dirty&&this.fieldMultiplayer)for(const root of this.fieldMultiplayer.getRoots()){
        const i=root.getSiblingIndex();
        if((i>0&&compare(children[i-1],root)>0)||(i+1<children.length&&compare(root,children[i+1])>0)){dirty=true;break;}
    }
    if(dirty)[...children].sort(compare).forEach((node,i)=>{if(node.getSiblingIndex()!==i)node.setSiblingIndex(i);});
}

export function cameraTarget(this: DemoGame, point:Point){
    const limitX=Math.max(0,this.map.width/2-360/P),limitY=Math.max(0,this.map.height/2-640/P);
    return {x:clamp(point.x,-limitX,limitX),y:clamp(point.y+2,-limitY,limitY)};
}

export function updateWorld(this: DemoGame, dt:number,snap=false){

    const target=this.cameraTarget(this.battle.hero);
    const tx=target.x,ty=target.y;

    const a=snap?1:1-Math.exp(-dt*8);this.cameraPos.x+=(tx-this.cameraPos.x)*a;this.cameraPos.y+=(ty-this.cameraPos.y)*a;

    if(this.sharedMapScene)this.sharedMapScene.positionCamera(this.world,this.cameraPos.x*P,this.cameraPos.y*P);
    else this.world.setPosition(-this.cameraPos.x*P,-this.cameraPos.y*P);

    if(this.streamFieldActors)this.updateFieldActorWindow();
    const fullBarW=getHdHealthFrames()?64*HP_BAR_SCALE:64;
    for(const [id,v] of this.actors){const u=this.battle.units[id];

        const pos=v.root.position,alpha=(snap||(u.kind==='hero'&&u.state==='attack'))?1:1-Math.exp(-dt*28);v.root.setPosition(pos.x+(u.x*P-pos.x)*alpha,pos.y+(this.actorArtY(u)-pos.y)*alpha);
        if(u.kind==='hero')this.npcDialogue?.updateGateVisibility(v.root.position.x,v.root.position.y);

        if((v.root as any).depth!==u.y*P){(v.root as any).depth=u.y*P;this.depthChanged=true;}
        this.face(u,v);
        const barW=fullBarW*clamp(u.maxHp>0?u.hp/u.maxHp:0,0,1);
        // A server revive can restore HP without going through the local revive button.
        if(u.kind==='hero' && v.health.active!==(u.hp>0))v.health.active=u.hp>0;
        if(barW!==v.lastBarWidth){v.barUi.width=barW;v.lastBarWidth=barW;}

        v.hitAge=Math.max(0,v.hitAge-dt);
        const shouldTint=v.hitAge>0&&(u.hp>0||u.kind!=='hero');
        const gray=this.battle.isParalyzed(u);
        this.paralysisAppearance.update(v,gray,shouldTint);

        if(u.hp<=0){
            v.deathAge+=dt;
            if(u.kind==='hero'){
                if(!v.root.active)v.root.active=true;
                if(v.lastOpacity!==255){v.rootOpacity.opacity=255;v.lastOpacity=255;}
            }else{
                const nextOp=Math.round(255*clamp(((CORPSE_FADE_END[u.kind]??1.8)-v.deathAge)/.7,0,1));
                if(nextOp!==v.lastOpacity){v.rootOpacity.opacity=nextOp;v.lastOpacity=nextOp;}
            }
        }

        else if(!gray)this.updateLivingAnimation(u,v);

    }

    this.updateTargetRing(dt);
    this.townRemotePlayers?.update(dt);
    this.fieldMultiplayer?.update(dt);
    this.overheadChat.update(dt);
    if(this.streamFieldActors)this.actorViewTime+=dt;
    this.sortDepthIfNeeded();

    const sparkFrames=this.hitSparkFrames;
    let write=0;
    for(let i=0;i<this.floats.length;i++){
        const f=this.floats[i];
        f.age+=dt;
        if(f.age>=f.duration){this.recycleFloat(f);continue;}
        if(f.hit){
            const idx=Math.min(15,Math.floor(f.age/.5*16));
            if(idx!==f.lastIdx&&sparkFrames&&f.sprite){f.sprite.spriteFrame=sparkFrames[idx];f.lastIdx=idx;}
        }else{
            const progress=f.age/f.duration;
            const scale=progress<.12?.92+.20*progress/.12:1+.12*clamp(1-(progress-.12)/.24,0,1);
            f.node.setScale(scale,scale,1);
            f.node.setPosition(f.x,f.y+44*progress*(2-progress));
            if(f.opacity)f.opacity.opacity=Math.round(255*clamp((1-progress)/.28,0,1));
        }
        this.floats[write++]=f;
    }
    this.floats.length=write;

    this.swordEffects.update(dt);
    if(this.minimap){
        this.minimapSyncTimer+=dt;
        if(snap||this.minimapSyncTimer>=MINIMAP_SYNC_INTERVAL_SEC){
            this.minimapSyncTimer=0;
            this.minimap.sync();
        }
    }

}
