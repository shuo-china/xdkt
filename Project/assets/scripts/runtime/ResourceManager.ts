import type { DemoGame } from '../DemoGame';
import { acquireMonster, MonsterLease, monsterLeaseSnapshot } from '../MonsterAssetLeases';
import { Asset, sp } from 'cc';
import { MapConfig } from '../core/Battle';
import { MonsterOption } from '../core/MonsterRoster';

export function load<T extends Asset>(this: DemoGame, path:string,type:new(...args:any[])=>T):Promise<T>{return this.sceneArt.load(path,type);}

export function loadMonster(this: DemoGame, source:string):Promise<sp.SkeletonData>{return this.load(source+'Pixels',sp.SkeletonData);}

export function acquireMonsterPreview(this: DemoGame, option:MonsterOption):MonsterLease {
    if(!option.skeleton)throw new Error('Missing monster skeleton: '+option.id);
    return acquireMonster(option.skeleton+'Pixels');
}

export function monsterMemoryOwners(this: DemoGame){return monsterLeaseSnapshot();}

export function acquireMapMonsters(this: DemoGame, map:MapConfig){
    const assets:Record<string,sp.SkeletonData>={};
    const options=this.monsterCatalogOptions.filter(m=>{
        if(!m.skeleton)return false;
        // Huangquan is exclusive to the tomb and has no ordinary field spawn key.
        if(map.id==='bossHomeTomb'&&m.id==='huangquanLeader')return !!map.huangquanLeaderSpawns?.length;
        if(m.previewOnly||!m.spawnKey)return false;
        const positions=map[m.spawnKey as keyof MapConfig];
        return Array.isArray(positions)&&positions.length>0;
    });
    const leases=options.map(m=>this.acquireMonsterPreview(m));
    const ready=Promise.all(leases.map((l,i)=>l.ready.then(asset=>{assets[options[i].id]=asset;})));
    return {leases,ready,assets};
}

export function trimResources(this:DemoGame){
    if(this.cleanedUp)return;
    this.actorPool.drain(v=>this.disposeActor(v));
    this.equipmentDrops?.trim();
    for(const pool of [this.damagePool,this.impactPool]){
        for(const fx of pool)if(fx.node.isValid)fx.node.destroy();
        pool.length=0;
    }
    for(const kind of ['weapon','outfit'] as const){
        const cache=this.appearanceArt[kind];
        for(const [id,entry] of cache){
            if(id===(kind==='weapon'?this.weaponId:this.outfitId)||id===this.defaultOutfitId||
               this.townRemotePlayers?.isAppearanceInUse(kind,id)||this.fieldMultiplayer?.isAppearanceInUse(kind,id)||
               !this.appearanceLoaded(kind,id))continue;
            cache.delete(id);
            if(kind==='weapon')delete this.weaponTextures[id];
            else {delete this.outfitSkeletons[id];delete this.outfitBackFrames[id];}
            entry.owner.close();
        }
    }
}
