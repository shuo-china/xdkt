/** Lets Go Legends AlarmDropItem: five slots, newest below, diminishing older rows. */
export const PICKUP_FEED = { slots:5, pendingLimit:64, interval:.12, lifetime:1.25,
    fadeIn:.05, fadeOut:.85, fadeEnd:1.116667, scales:[.9,.85,.8,.75,.7] } as const;
export type PickupReward = {kind:'equipment';itemId:string;amount:number}
    | {kind:'experience'|'gold'|'yuanbao';amount:number};
export interface PickupEntry {serial:number;reward:PickupReward;born:number}

/** Presentation only: callers supply awarded amounts. Never computes or credits rewards. */
export class PickupFeedModel {
    readonly visible:PickupEntry[]=[];
    readonly pending:PickupReward[]=[];
    time=0;
    private nextAt=0;
    private serial=0;
    private seen=new Set<string>();

    enqueue(eventId:string,rewards:readonly PickupReward[]) {
        if(!eventId||this.seen.has(eventId))return false;
        const valid=rewards.filter(r=>r&&['equipment','experience','gold','yuanbao'].includes(r.kind)
            &&Number.isSafeInteger(r.amount)&&r.amount>0&&(r.kind!=='equipment'||!!r.itemId));
        if(!valid.length)return false;
        this.seen.add(eventId);
        if(this.seen.size>256)this.seen.delete(this.seen.values().next().value);
        if(!this.pending.length)this.nextAt=this.time;
        for(const reward of valid)this.pending.push({...reward});
        if(this.pending.length>PICKUP_FEED.pendingLimit)this.pending.splice(0,this.pending.length-PICKUP_FEED.pendingLimit);
        return true;
    }
    update(dt:number) {
        if(!Number.isFinite(dt)||dt<0)return;
        this.time+=dt;
        while(this.pending.length&&this.nextAt<=this.time+1e-9){
            this.visible.unshift({serial:++this.serial,reward:this.pending.shift()!,born:this.nextAt});
            if(this.visible.length>PICKUP_FEED.slots)this.visible.pop();
            this.nextAt+=PICKUP_FEED.interval;
        }
        for(let i=this.visible.length-1;i>=0;i--)if(this.time-this.visible[i].born>=PICKUP_FEED.lifetime)this.visible.splice(i,1);
    }
    clear(){this.visible.length=0;this.pending.length=0;this.seen.clear();this.time=this.nextAt=this.serial=0;}
}

export function pickupOpacity(age:number) {
    const smooth=(v:number)=>{const u=Math.max(0,Math.min(1,v));return u*u*(3-2*u);};
    return smooth(age/PICKUP_FEED.fadeIn)*(1-smooth((age-PICKUP_FEED.fadeOut)/(PICKUP_FEED.fadeEnd-PICKUP_FEED.fadeOut)));
}
export function pickupQuantity(amount:number) {
    return '+'+String(amount).replace(/\B(?=(\d{3})+(?!\d))/g,',');
}
