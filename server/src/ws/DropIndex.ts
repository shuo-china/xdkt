import {WorldIndex} from './worldIndex';
import {ServerGroundDrop as Drop,ServerPlayerState as Viewer,toGroundDropSnapshot} from './fieldModel';
import {wsHub} from './wsHub';

// Keep claimed objects pinned until their transaction finishes. The expiry pass sleeps
// until the earliest unclaimed deadline instead of walking every item at 20 Hz.
export class DropIndex extends Map<string,Drop>{
    private readonly space=new WorldIndex<Drop>();
    private readonly seen=new WeakMap<Viewer,Set<string>>();
    private due=Infinity;
    override set(key:string,drop:Drop){
        this.space.remove(this.get(key));this.space.update(drop);
        this.due=Math.min(this.due,drop.expiresAtMs);
        return super.set(key,drop);
    }
    override delete(key:string){this.space.remove(this.get(key));return super.delete(key);}
    override clear(){this.space.clear();this.due=Infinity;super.clear();}
    expire(now:number){
        if(now<this.due)return;
        const removed:string[]=[];this.due=Infinity;
        for(const [id,d] of this){
            if(now>=d.expiresAtMs&&!d.claiming){this.delete(id);removed.push(id);}
            else this.due=Math.min(this.due,d.claiming?now+250:d.expiresAtMs);
        }
        return removed;
    }
    nearby(viewer:Viewer,now:number){
        const ids=this.seen.get(viewer)??new Set<string>();
        this.seen.set(viewer,ids);
        for(const id of ids)if(!this.has(id))ids.delete(id);
        const result:ReturnType<typeof toGroundDropSnapshot>[]=[];
        for(const d of this.space.near(viewer.x,viewer.y,24)){
            if(ids.has(d.dropId)||now>=d.expiresAtMs||Math.abs(d.x-viewer.x)>24||Math.abs(d.y-viewer.y)>24)continue;
            ids.add(d.dropId);result.push(toGroundDropSnapshot(d));
        }
        return result;
    }
    reveal(viewer:Viewer,mapId:string){
        if(!this.size)return;
        const drops=this.nearby(viewer,Date.now());
        if(drops.length)wsHub.sendToUser(viewer.userId,{type:'field.drops.spawn',mapId,drops});
    }
}
