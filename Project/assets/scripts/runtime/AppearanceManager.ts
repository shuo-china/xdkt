import type { DemoGame } from '../DemoGame';
import { AssetScope } from '../AssetScope';
import { miniGameHost } from '../MiniGameHost';
import { SpriteFrame, sp, Texture2D } from 'cc';
import { Battle, Unit } from '../core/Battle';
import { OutfitBackAccessory } from '../OutfitBackAccessory';
import { bindOutfitWeapon, replaceOutfitSkeleton } from '../HeroAppearance';
import { mapForMonster } from '../core/MonsterRoster';
import { HERO_ATTACK_SECONDS, isHeroAttack } from '../core/HeroBasicAttack';
import { replacePageUrl, configureHeroAttack } from './GameTypes';

export function prepareAppearance(this: DemoGame, kind:'outfit'|'weapon',id:string):Promise<void>{
    const cache=this.appearanceArt[kind],previous=cache.get(id);
    if(previous)return previous.ready;
    const owner=new AssetScope();
    const ready=this.loadAppearance(kind,id,owner).then(()=>{
        if(this.cleanedUp||this.testing)return;
        const current=kind==='weapon'?this.weaponId:this.outfitId;
        const loaded=Array.from(cache.keys()).filter(key=>this.appearanceLoaded(kind,key));
        const evictable=loaded.filter(key=>key!==current&&key!==id&&!this.townRemotePlayers?.isAppearanceInUse(kind,key)&&!this.fieldMultiplayer?.isAppearanceInUse(kind,key));
        for(const old of evictable.slice(0,Math.max(0,evictable.length-2))){
            cache.get(old)?.owner.close();
            cache.delete(old);
            if(kind==='weapon')delete this.weaponTextures[old];
            else {delete this.outfitSkeletons[old];delete this.outfitBackFrames[old];}
        }
    }).catch(error=>{owner.close();cache.delete(id);throw error;});
    cache.set(id,{owner,ready});
    return ready;
}

export async function loadAppearance(this: DemoGame, kind:'outfit'|'weapon',id:string,owner:AssetScope){
    if(kind==='weapon'){
        const weapon=this.weapons.find(option=>option.id===id);
        if(!weapon)throw new Error('未知武器 '+id);
        const texture=await owner.load(weapon.texture+'/texture',Texture2D);
        if(!this.cleanedUp)this.weaponTextures[id]=texture;
    }else{
        const outfit=this.outfits.find(option=>option.id===id);
        if(!outfit)throw new Error('未知外观 '+id);
        const [skeleton,back]=await Promise.all([owner.load(outfit.skeleton,sp.SkeletonData),
            outfit.backAccessory?owner.load(outfit.backAccessory.texture+'/spriteFrame',SpriteFrame):Promise.resolve(null)]);
        if(!this.cleanedUp){this.outfitSkeletons[id]=skeleton;this.outfitBackFrames[id]=back;}
    }
}

export function appearanceLoaded(this: DemoGame, kind:'weapon'|'outfit',id:string){return !!(kind==='weapon'?this.weaponTextures[id]:this.outfitSkeletons[id]);}

export function setOutfit(this: DemoGame, id:string,updateUrl=true):boolean|Promise<boolean>{

    const index=this.outfits.findIndex(o=>o.id===id),option=this.outfits[index];if(!option)return false;
    const ticket=++this.appearanceRequest.outfit;
    if(!this.outfitSkeletons[id])return this.prepareAppearance('outfit',id).then(()=>!this.cleanedUp&&ticket===this.appearanceRequest.outfit&&this.setOutfit(id,updateUrl));

    this.outfitPage=Math.floor(index/this.outfitPageSize);

    if(id===this.outfitId){return true;}

    this.outfitId=id;this.skeletons.hero=this.outfitSkeletons[id];this.outfitBack=option.backAccessory;

    const accessory=this.outfitBackFrames[id];
    if(accessory)this.sprites['outfit-back']=accessory;else delete this.sprites['outfit-back'];

    const v=this.actors.get(0);

    if(v){

        const old=v.skeleton.getCurrent(0);

        const outgoing=old?.mixingFrom;
        const recovery=old?.animation.name==='idle'&&isHeroAttack(outgoing?.animation.name)&&old.mixTime<old.mixDuration
            ?{name:outgoing.animation.name,time:outgoing.trackTime,end:outgoing.animationEnd,speed:outgoing.timeScale,mixTime:old.mixTime,mixDuration:old.mixDuration}:null;
        const pose=old?{name:old.animation.name,time:old.trackTime,loop:old.loop,end:old.animationEnd,nextDelay:old.next?.delay,trackSpeed:old.timeScale,recovery}:null;

        const paused=v.skeleton.paused;

        v.skeleton.setStartListener(()=>{});v.skeleton.setCompleteListener(()=>{});

        v.skeleton.clearTracks();

        for(const child of [...v.root.children])if(child.name==='OutfitBackAccessory'){

            child.active=false;child.removeFromParent();child.destroy();

        }

        v.skeleton=replaceOutfitSkeleton(v.skeleton,this.skeletons.hero);
        v.body=v.skeleton.node;

        configureHeroAttack(v.skeleton);

        if(pose){

            if(pose.recovery){
                const from=v.skeleton.setAnimation(0,pose.recovery.name,false);if(!from)throw Error('Invalid recovery animation');
                from.trackTime=pose.recovery.time;from.animationEnd=pose.recovery.end;from.timeScale=pose.recovery.speed;
                v.skeleton.updateAnimation(0);
            }
            const entry=v.skeleton.setAnimation(0,pose.name,pose.loop);if(!entry)throw Error('Invalid outfit animation');entry.trackTime=pose.time;entry.animationEnd=pose.end;entry.timeScale=pose.trackSpeed;
            if(pose.recovery){entry.mixDuration=pose.recovery.mixDuration;entry.mixTime=pose.recovery.mixTime;}

            if(isHeroAttack(pose.name))v.skeleton.addAnimation(0,'idle',true,pose.nextDelay??HERO_ATTACK_SECONDS);

            v.animation=pose.name;

        }else {v.skeleton.setAnimation(0,'idle',true);v.animation='idle';}

        v.skeleton.updateAnimation(0);
        v.skeleton.paused=paused;

        this.bindAnimationListeners(v);

        this.applyWeapon(v.skeleton);

        if(this.outfitBack){

            const back=this.makeNode('OutfitBackAccessory',v.root);back.setSiblingIndex(v.body.getSiblingIndex());

            back.addComponent(OutfitBackAccessory).configure(v.body,v.skeleton,this.sprites['outfit-back'],this.outfitBack);

        }
        if(v.grayTinted){
            v.grayTinted=false;
            this.paralysisAppearance.update(v,true,v.hitTinted);
        }

    }

    

    if(updateUrl&&!miniGameHost()&&typeof window!=='undefined'){

        const url=new URL(window.location.href);url.searchParams.set('outfit',id);replacePageUrl(url,null);

    }

    this.townRemotePlayers?.syncLocalState();
    this.fieldMultiplayer?.syncLocalState();

    return true;

}

export function setWeapon(this: DemoGame, id:string,remember=true):boolean|Promise<boolean>{

    const index=this.weapons.findIndex(weapon=>weapon.id===id);

    if(id&&index<0)return false;
    const ticket=++this.appearanceRequest.weapon;
    if(id&&!this.weaponTextures[id])return this.prepareAppearance('weapon',id).then(()=>!this.cleanedUp&&ticket===this.appearanceRequest.weapon&&this.setWeapon(id,remember));

    if(id!==this.weaponId){

        this.weaponId=id;

        const hero=this.actors.get(0);if(hero)this.applyWeapon(hero.skeleton);

        this.townRemotePlayers?.syncLocalState();
        this.fieldMultiplayer?.syncLocalState();

    }

    if(index>=0)this.weaponPage=Math.floor(index/this.weaponPageSize);

    

    if(remember){

        if(!miniGameHost()){
            const url=new URL(window.location.href);if(id)url.searchParams.set('weapon',id);else url.searchParams.delete('weapon');
            replacePageUrl(url,null);
        }

        try{this.saveStorage.setItem(this.map?.id==='attributeTrial'?'project.attributeTrial.weapon':'project.weapon',id);}catch{/* The URL still preserves selection. */}

        

    }

    return true;

}

export function applyWeapon(this: DemoGame, skeleton:sp.Skeleton){
    bindOutfitWeapon(skeleton,this.weaponTextures[this.weaponId]);
}

export async function restoreMonsterChoice(this: DemoGame, requested:string|null){
    if(this.mapDefinition.mode==='safe'||this.map.id==='monsterShowcase'){this.monsterId='mixed';return;}

    const params=miniGameHost()?null:new URLSearchParams(window.location.search);let saved:string|null=null,tab:string|null=null;

    try{saved=this.saveStorage.getItem('project.monster');tab=this.saveStorage.getItem('project.catalogTab');}catch{/* URL selection still works. */}

    this.itemMenuMode=params?.get('spawn')==='all'?'monster':tab==='monster'||tab==='outfit'?tab:'weapon';

    const option=this.monsters.find(m=>m.id===requested)||(this.mapDefinition.mode==='arena'?this.monsters.find(m=>m.id===saved):null)||this.monsters.find(m=>m.id==='mixed');
    if(!option)throw Error('Missing monster selection');
    this.map=mapForMonster(this.baseMap,option);this.monsterId=option.id;this.monsterSpawnMode='all';
    this.monsterPage=Math.max(0,Math.floor(this.monsters.findIndex(m=>m.id===this.monsterId)/this.monsterPageSize));

}

export async function setMonster(this: DemoGame, id:string,remember=true):Promise<boolean>{
    if(this.map.id==='attributeTrial'||this.map.id==='monsterShowcase')return false;
    if(this.mapDefinition.mode==='safe')return false;

    const option=this.monsters.find(m=>m.id===id);if(!option)return false;

    const request=++this.monsterRequest;this.monsterPending=id;this.monsterError=false;
    this.pendingMapLeases.forEach(l=>l.release());
    const nextMap=mapForMonster(this.baseMap,option),pending=this.acquireMapMonsters(nextMap);
    this.pendingMapLeases=pending.leases;let committed=false;

    

    try{

        await pending.ready;
        if(request!==this.monsterRequest||this.monsterDisposed)return false;
        const map=nextMap,battle=new Battle(this.combatData,map);
        const oldLeases=this.mapLeases;
        Object.assign(this.skeletons,pending.assets);
        this.map=map;this.battle=battle;this.monsterId=id;this.monsterSpawnMode='all';
        if(this.economy){battle.attachEconomy(this.economy,this.baseMap,this.mapDefinition.mode==='field'&&!this.mapDefinition.previewOnly&&id==='mixed'&&(Boolean(miniGameHost())||!new URLSearchParams(window.location.search).has('loot')));this.equipmentStore?.sync();this.combatSettings?.sync();}

        this.monsterPage=Math.floor(this.monsters.findIndex(m=>m.id===id)/this.monsterPageSize);

        this.restart();
        this.mapLeases=pending.leases;this.pendingMapLeases=[];committed=true;
        for(const key of Object.keys(this.skeletons))if(key!=='hero'&&!pending.assets[key])delete this.skeletons[key];
        oldLeases.forEach(l=>l.release());

        if(remember){

            const url=new URL(window.location.href);url.searchParams.set('monster',id);url.searchParams.set('spawn','all');

            replacePageUrl(url,null);

            try{this.saveStorage.setItem('project.monster',id);}catch{/* The URL retains selection. */}

        }

        return true;

    }catch(error){

        if(request===this.monsterRequest){this.monsterError=true;console.error('Monster generation failed',error);}

        return false;

    }finally{

        if(!committed)pending.leases.forEach(l=>l.release());
        if(request===this.monsterRequest){this.monsterPending='';this.pendingMapLeases=[];}

    }

}

export function frameMonsterPreview(this: DemoGame, u:Unit){

    const v=this.actors.get(u.id),bounds=this.monsterPixels[u.kind]?.previewBounds;if(!v||!bounds)return;

    const scale=this.actorDisplayScale(u.kind),width=(bounds[2]-bounds[0])*scale,height=(bounds[3]-bounds[1])*scale;

    const zoom=Math.min(1,600/width,950/height);

    const x=v.root.position.x+(bounds[0]+bounds[2])*.5*v.body.scale.x;

    const y=v.root.position.y+(bounds[1]+bounds[3])*.5*scale;

    this.world.setScale(zoom,zoom,1);this.world.setPosition(-x*zoom,-y*zoom);

}
