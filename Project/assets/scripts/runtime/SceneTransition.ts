import { DemoGame } from '../DemoGame';
import { AssetScope } from '../AssetScope';
import { OnlineSaveSession } from '../OnlineSaveSession';
import { miniGameHost, type GameAbortSignal } from '../MiniGameHost';
import { director, JsonAsset } from 'cc';
import { Battle, Point, MapConfig, clamp } from '../core/Battle';
import { SharedMapScene } from '../SharedMapScene';
import { loadConfiguredMap, resolveMap, mapUrl } from '../MapCatalog';
import { RANDOM_TELEPORT_DEPARTURE_MS } from '../RandomTeleportEffect';
import { RANK_STATUE } from '../LevelRankingPopup';
import { encodeSavedFieldMapId } from '../core/FieldPresenceTypes';
import { approvedDisplayMap } from '../core/MonsterRoster';
import { P, TOWN_MAP_READ_TIMEOUT_MS, TELEPORT_SOUND_VOLUME } from './GameTypes';

export function persistedMapLocationId(this: DemoGame): string {
    return encodeSavedFieldMapId(this.map.id!, this.isMultiplayerField);
}

export async function prepareMapScene(this: DemoGame, map:MapConfig,arrival=map.heroSpawn){
    if(!map.scene)return null;
    const pins=new Set<string>();
    if(map.id==='mengzhong'){
        pins.add('mengzhong-center-teleport-stone');
        pins.add(RANK_STATUE);
        const catalog=await this.load('data/mengzhong-npcs',JsonAsset);
        for(const npc of catalog.json!.npcs){
            if(this.isTownNpcVisible(map,npc.assetId))pins.add(npc.assetId);
        }
    }
    const scene=new SharedMapScene(map.scene,pins);
    const x=clamp(arrival.x,-Math.max(0,map.width/2-360/P),Math.max(0,map.width/2-360/P));
    const y=clamp(arrival.y+2,-Math.max(0,map.height/2-640/P),Math.max(0,map.height/2-640/P));
    try{await scene.load(x*P,y*P);return scene;}catch(error){scene.destroy();throw error;}
}

export async function returnToMengzhong(this: DemoGame){
    if(this.map.id==='mengzhong'||this.switchingMap)return;
    this.battle.assertHeroCanTeleport('town');
    await this.switchMap('mengzhong');
}

export function setScrollPurchase(this: DemoGame, open:boolean){
    if(this.cleanedUp)return;
    this.pauseController.setModal('random-scroll-purchase',open);
    if(open){
        this.keys.clear();
        this.resetPointer();
        this.battle.setInput(0,0);
    }
    (window as any).__project?.setPopupVisible(open);
    if(!open)document.getElementById('GameCanvas')?.focus?.();
}

export async function useRandomScroll(this: DemoGame){
    if(!this.canUseFieldControls())return;
    const reason=this.randomScrollBlockReason;
    if(reason)throw new Error(reason);
    if(this.economy?.isServerAuthoritative){
        this.battle.assertHeroCanTeleport('random');
        if(!this.economy.randomScrolls)throw new Error('随机卷轴不足');
        this.randomTeleportPending=true;
        this.pauseController.set('random-scroll-travel',true);
        let prepared:Awaited<ReturnType<SharedMapScene['prepareView']>>|undefined;
        try{
            const {destination}=await this.economy.performOnlineAction<{destination:Point}>('use_random_scroll');
            if(this.cleanedUp)return;
            const origin=this.actors.get(this.battle.hero.id)!.root.position;
            this.randomTeleport.play(origin.x,origin.y,'departure');
            this.sound('teleport-departure',TELEPORT_SOUND_VOLUME);
            const departure=new Promise<void>(resolve=>setTimeout(resolve,RANDOM_TELEPORT_DEPARTURE_MS));
            const camera=this.cameraTarget(destination);
            try{
                prepared=await this.sharedMapScene?.prepareView(camera.x*P,camera.y*P);
            }catch{
                // Server has already consumed the scroll and relocated the role; proceed with relocation.
                prepared=undefined;
            }
            await departure;
            if(this.cleanedUp)return;
            this.battle.setInput(0,0);
            this.battle.releaseTargetLock();
            this.battle.releaseRemoteTargetLock();
            this.battle.relocateHero(destination);
            prepared?.show();
            this.consumeEvents();
            this.updateWorld(0,true);
            this.randomTeleport.play(destination.x*P,destination.y*P,'arrival');
            this.sound('teleport-arrival',TELEPORT_SOUND_VOLUME);
        }catch(error){
            if(this.cleanedUp)return;
            this.randomTeleport.stop();
            throw error;
        }finally{
            prepared?.release();
            this.randomTeleportPending=false;
            if(!this.cleanedUp)this.pauseController.set('random-scroll-travel',false);
        }
        return;
    }
    const {destination,commit}=this.battle.prepareRandomScroll();
    const origin=this.actors.get(this.battle.hero.id)!.root.position;
    this.randomTeleportPending=true;
    this.pauseController.set('random-scroll-travel',true);
    this.randomTeleport.play(origin.x,origin.y,'departure');
    this.sound('teleport-departure',TELEPORT_SOUND_VOLUME);
    const departure=new Promise<void>(resolve=>setTimeout(resolve,RANDOM_TELEPORT_DEPARTURE_MS));
    let prepared:Awaited<ReturnType<SharedMapScene['prepareView']>>|undefined;
    try{
        const camera=this.cameraTarget(destination);
        prepared=await this.sharedMapScene?.prepareView(camera.x*P,camera.y*P);
        await departure;
        if(this.cleanedUp)return;
        commit();
        this.fieldMultiplayer?.notifyLocalTeleport(destination.x,destination.y,this.battle.hero.facing<0?-1:1);
        prepared?.show();
        this.consumeEvents();
        this.updateWorld(0,true);
        this.randomTeleport.play(destination.x*P,destination.y*P,'arrival');
        this.sound('teleport-arrival',TELEPORT_SOUND_VOLUME);
    }catch(error){
        if(this.cleanedUp)return;
        this.randomTeleport.stop();
        throw error;
    }finally{
        prepared?.release();
        this.randomTeleportPending=false;
        if(!this.cleanedUp)this.pauseController.set('random-scroll-travel',false);
    }
}

export async function readTownMap(this: DemoGame, resource:string,ticket:object,showProgress:boolean):Promise<MapConfig>{
    for(let attempt=0;;attempt++){
        const owner=new AssetScope();
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{
            const timeout=new Promise<never>((_,reject)=>{
                timer=setTimeout(()=>reject(new Error('回城读取地图超时')),TOWN_MAP_READ_TIMEOUT_MS);
            });
            const asset=await Promise.race([owner.load(resource,JsonAsset),timeout]);
            return asset.json as MapConfig;
        }catch(error){
            if(attempt>0||this.cleanedUp||this.mapSwitch!==ticket)throw error;
            if(showProgress)this.loadingProgress(0,'正在重试回城…');
        }finally{
            clearTimeout(timer);
            owner.close();
        }
    }
}

export async function switchMap(this: DemoGame, target:string,cost?:{gold:number;yuanbao:number},randomArrival=false,signal?:GameAbortSignal,destinationName?:string,travelMode:'solo'|'multi'='solo'){
    if(signal?.aborted)return;
    if(this.switchingMap)throw new Error('正在切换地图');
    const wantMulti=travelMode==='multi'&&target!=='mengzhong';
    if(wantMulti&&!(this.cloudSession instanceof OnlineSaveSession)){
        throw new Error('多人地图需连接联机服务器后进入');
    }
    const ticket={};
    let travelVisible=false;
    this.mapSwitch=ticket;
    this.pauseController.set('map-switch',true);
    const release=()=>{
        if(this.mapSwitch!==ticket)return;
        this.mapSwitch=null;
        if(travelVisible)window.gameLoading?.ready();
        if(!this.cleanedUp)this.pauseController.set('map-switch',false);
    };
    signal?.addEventListener('abort',release,{once:true});
    let scene:SharedMapScene|null=null,monsters:ReturnType<DemoGame['acquireMapMonsters']>|null=null;
    try{
        const nextUrlObj=miniGameHost()?null:new URL(mapUrl(this.mapCatalog,target,window.location.href));
        if(wantMulti)nextUrlObj?.searchParams.set('multi','1');
        else nextUrlObj?.searchParams.delete('multi');
        const url=nextUrlObj?.toString()??'';
        if(cost){
            if(!this.economy)throw new Error('经济存档尚未就绪');
            if(this.economy.wallet.gold<cost.gold)throw new Error('金币不足');
            if(this.economy.wallet.yuanbao<cost.yuanbao)throw new Error('钻石不足');
        }
        // Validate and warm the target before charging or leaving the current scene.
        const baseLabel=destinationName??resolveMap(this.mapCatalog,target).name;
        const showTravel=()=>{
            window.gameLoading?.travel(wantMulti?`${baseLabel}（多人）`:baseLabel);
            travelVisible=true;
        };
        const awaitingTownApproval=target==='mengzhong'&&this.economy?.isServerAuthoritative;
        if(!awaitingTownApproval)showTravel();
        const selected=await loadConfiguredMap(this.mapCatalog,target,async resource=>target==='mengzhong'
            ? this.readTownMap(resource,ticket,travelVisible) : (await this.load(resource,JsonAsset)).json as MapConfig);
        if(signal?.aborted||this.cleanedUp)return;
        if(travelVisible)this.loadingProgress(12,'正在载入地图…');
        const map=approvedDisplayMap(selected.map);
        let arrival=randomArrival&&selected.definition.mode==='field'&&!this.economy?.isServerAuthoritative
            ? new Battle(this.combatData,map).randomArrivalPoint(Math.random,this.economy)
            : undefined;
        scene=await this.prepareMapScene(map,arrival);
        if(signal?.aborted||this.cleanedUp)return;
        if(travelVisible)this.loadingProgress(42,'正在准备地图角色…');
        monsters=this.acquireMapMonsters(map);await monsters.ready;
        if(signal?.aborted||this.cleanedUp)return;
        if(travelVisible)this.loadingProgress(60,'正在开启传送门…');
        await new Promise<void>((resolve,reject)=>director.preloadScene('Forest',error=>error?reject(error):resolve()));
        if(signal?.aborted||this.cleanedUp||!this.isValid)return;
        let pendingLocalCost=cost;
        if(this.economy?.isServerAuthoritative){
            const travelAuth=await this.economy.performOnlineAction<{arrival:Point;cost:{gold:number;yuanbao:number};mode:'solo'|'multi'}>('travel',{
                targetMapId:target,
                mode:wantMulti?'multi':'solo',
            });
            arrival=randomArrival&&selected.definition.mode==='field'?travelAuth.arrival:undefined;
            pendingLocalCost=undefined;
            if(this.cleanedUp||!this.isValid)return;
            if(awaitingTownApproval)showTravel();
            if(scene&&arrival){
                const x=clamp(arrival.x,-Math.max(0,map.width/2-360/P),Math.max(0,map.width/2-360/P));
                const y=clamp(arrival.y+2,-Math.max(0,map.height/2-640/P),Math.max(0,map.height/2-640/P));
                try{
                    const prepared=await scene.prepareView(x*P,y*P);
                    if(this.cleanedUp||!this.isValid){prepared.release();return;}
                    prepared.show();
                }catch{
                    // Server has already charged and moved the role; continue into the target map
                    // and let SharedMapScene.positionCamera stream tiles around the arrival point.
                }
            }
        }
        if(this.cleanedUp||!this.isValid)return;
        signal?.removeEventListener('abort',release);
        travelVisible=false;
        this.keys.clear();this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
        // Tear down UI subscriptions while their nodes are still alive; scene destruction
        // otherwise destroys child nodes before this component's onDestroy runs.
        DemoGame.incoming={id:target,multi:wantMulti,url,cost:pendingLocalCost,map:selected.map,scene,monsters,arrival};scene=null;monsters=null;
        this.onDestroy();
        (window as any).__demoReady=false;
        const launched=director.loadScene('Forest',error=>{if(error)window.gameLoading?.fail('H5-SCENE');});
        if(!launched)window.gameLoading?.fail('H5-SCENE');
    }finally{
        signal?.removeEventListener('abort',release);
        scene?.destroy();monsters?.leases.forEach(l=>l.release());release();
    }
}
