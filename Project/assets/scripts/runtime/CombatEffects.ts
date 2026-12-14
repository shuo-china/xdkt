import type { DemoGame } from '../DemoGame';
import { sceneEffectDensity } from '../DisplaySettings';
import { Node, UITransform, Size, SpriteFrame, Sprite, Label, UIOpacity, Rect } from 'cc';
import { Unit, Point, PreparedSwordAbility } from '../core/Battle';
import { P, INCOMING_DAMAGE_TINT, OUTGOING_DAMAGE_TINT, CRIT_DAMAGE_TINT, DAMAGE_POOL_LIMIT, IMPACT_POOL_LIMIT, Floating } from './GameTypes';

export function floatingDamage(this: DemoGame, u:Unit,amount:number,crit:boolean){
    const actor=this.actors.get(u.id);
    if(!actor)return;
    const incoming=u.kind==='hero';
    const overhead=actor.label.node.active?actor.damageAnchorY:actor.health.position.y;
    this.spawnFloatingNumberAt(u.x*P,this.actorArtY(u),overhead,amount,crit,incoming);
}

export function ensureHitSparkFrames(this: DemoGame):SpriteFrame[]|null{
    if(this.hitSparkFrames)return this.hitSparkFrames;
    const src=this.sprites.hit;
    if(!src)return null;
    const frames:SpriteFrame[]=[];
    for(let idx=0;idx<16;idx++){
        const f=src.clone();
        f.rect=new Rect((idx%4)*128,Math.floor(idx/4)*128,128,128);
        f.originalSize=new Size(128,128);
        frames.push(f);
    }
    this.hitSparkFrames=frames;
    return frames;
}

export function recycleFloat(this: DemoGame, f:Floating){
    if(!f.node||!f.node.isValid)return;
    f.node.active=false;
    if(f.hit&&f.sprite){
        if(this.impactPool.length<IMPACT_POOL_LIMIT)this.impactPool.push({node:f.node,sprite:f.sprite});
        else f.node.destroy();
    }else if(f.label&&f.opacity){
        if(this.damagePool.length<DAMAGE_POOL_LIMIT)this.damagePool.push({node:f.node,label:f.label,opacity:f.opacity});
        else f.node.destroy();
    }else{
        f.node.destroy();
    }
}

export function spawnFloatingNumberAt(this: DemoGame, pixelX:number,pixelY:number,overhead:number,amount:number,crit:boolean,incoming:boolean){
    const miss=amount===0;
    const size=miss?18:crit?26:incoming?17:28;
    const x=pixelX+(Math.random()-.5)*18;
    const y=pixelY+overhead+size*.52+6;
    let pooled=this.damagePool.pop();
    while(pooled&&!pooled.node.isValid)pooled=this.damagePool.pop();
    let node:Node,label:Label,opacity:UIOpacity;
    if(pooled){
        ({node,label,opacity}=pooled);
        node.setPosition(x,y);
        node.active=true;
        opacity.opacity=255;
    }else{
        node=this.makeNode('Damage',this.overlay,x,y);
        label=node.addComponent(Label);
        label.font=this.combatFont;
        label.enableWrapText=false;
        label.overflow=Label.Overflow.NONE;
        label.horizontalAlign=Label.HorizontalAlign.CENTER;
        label.verticalAlign=Label.VerticalAlign.CENTER;
        opacity=node.addComponent(UIOpacity);
    }
    if(label.fontSize!==size){label.fontSize=size;label.lineHeight=size;}
    label.color=incoming?INCOMING_DAMAGE_TINT:crit&&!miss?CRIT_DAMAGE_TINT:OUTGOING_DAMAGE_TINT;
    label.string=miss?'MISS':String(amount);
    node.setScale(.92,.92,1);
    this.floats.push({node,label,opacity,age:0,duration:miss?.66:crit?.85:.74,x,y});
}

export function spawnImpactAt(this: DemoGame, pixelX:number,pixelY:number){
    const frames=this.ensureHitSparkFrames();
    if(!frames)return;
    let pooled=this.impactPool.pop();
    while(pooled&&!pooled.node.isValid)pooled=this.impactPool.pop();
    let n:Node,s:Sprite;
    if(pooled){
        n=pooled.node;s=pooled.sprite;
        n.setPosition(pixelX,pixelY);
        n.active=true;
    }else{
        n=this.makeNode('Impact',this.overlay,pixelX,pixelY,70,70);
        s=n.addComponent(Sprite);s.sizeMode=Sprite.SizeMode.CUSTOM;
        n.getComponent(UITransform)!.setContentSize(70,70);
    }
    s.spriteFrame=frames[0];
    const factor=sceneEffectDensity();n.setScale(factor,factor,1);
    this.floats.push({node:n,age:0,duration:.5,x:pixelX,y:pixelY,sprite:s,hit:true,lastIdx:0});
}

export function spawnHeroHitSparkAt(this: DemoGame, worldX:number,worldY:number){
    const offsetScale=sceneEffectDensity(this.actorDisplayScale('hero'));
    this.spawnImpactAt(worldX*P,worldY*P+26*offsetScale);
}

export function hitFx(this: DemoGame, u:Unit){
    const offsetScale=sceneEffectDensity(this.actorDisplayScale(u.kind));
    const yOff=(u.kind==='fireDragonGod'?500:u.kind==='demonDragonBladesman'?240:u.kind==='womaLeader'?245:u.kind==='magicDragonLord'?350:u.kind==='zumaLeader'?240:u.kind==='blackMaggot'?45:u.kind==='centipede'?120:u.kind==='scorpionSnake'?95:u.kind==='giantWorm'?65:u.kind==='flowerKissSpider'?110:u.kind==='evilCentipede'?210:u.kind==='blackJawSpider'?85:u.kind==='steelFangSpiderNew'?90:u.kind==='deer'?65:u.kind==='zumaStatue'?155:u.kind==='womaWarlord'?230:u.kind==='womaGuard'?250:u.kind==='niutoumo'||u.kind==='niumoGuard'?135:u.kind==='womaWarrior'?150:u.kind==='hongmoPigGuard'?75:u.kind==='hongmoLeader'?170:u.kind==='corpseKing'?164.0:u.kind==='bloodZombie'?85:u.kind==='redBoar'?42:u.kind==='zumaGuardian'?50:u.kind==='whiteBoar'?50:u.kind==='blackBoar'?50:26)*offsetScale;
    this.spawnImpactAt(u.x*P,this.actorArtY(u)+yOff);
}

export function captureWeaponFxPose(this: DemoGame, refreshBones=false) { return this.swordEffects.captureWeaponFxPose(refreshBones); }

export function lockReleasedSwordFx(this: DemoGame) { return this.swordEffects.lockReleasedSwordFx(); }

export function syncWeaponLights(this: DemoGame) { return this.swordEffects.syncWeaponLights(); }

export function syncKaitianBlade(this: DemoGame) { return this.swordEffects.syncKaitianBlade(); }

export function syncGongshaFx(this: DemoGame) { return this.swordEffects.syncGongshaFx(); }

export function spawnGongshaFx(this: DemoGame, origin:Point,direction:Point,gongsha:boolean,cisha:boolean) { return this.swordEffects.spawnGongshaFx(origin, direction, gongsha, cisha); }

export function updateGongshaFx(this: DemoGame, dt:number) { return this.swordEffects.updateGongshaFx(dt); }

export function clearGongshaFx(this: DemoGame) { return this.swordEffects.clearGongshaFx(); }

export function spawnLiehuoFx(this: DemoGame, origin:Point,direction:Point) { return this.swordEffects.spawnLiehuoFx(origin, direction); }

export function updateLiehuoFx(this: DemoGame, dt:number) { return this.swordEffects.updateLiehuoFx(dt); }

export function clearLiehuoFx(this: DemoGame) { return this.swordEffects.clearLiehuoFx(); }

export function spawnSwordFx(this: DemoGame, ability:PreparedSwordAbility,origin:Point,direction:Point) { return this.swordEffects.spawnSwordFx(ability, origin, direction); }

export function updateSwordFx(this: DemoGame, dt:number) { return this.swordEffects.updateSwordFx(dt); }

export function clearSwordFx(this: DemoGame) { return this.swordEffects.clearSwordFx(); }
