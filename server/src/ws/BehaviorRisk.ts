type Signal='earlyAttacks'|'excessMoves'|'invalidFrame'|'rateLimit'|'staleMove';
interface Window {since:number;last:number;logged:number;count:number;until:number}
// Session-independent, bounded windows. Never infer misconduct from play duration,
// normal latency, collision corrections, disconnects or use of built-in auto-battle.
export class BehaviorRisk {
    private readonly windows=new Map<string,Window>();
    private nextSweep=0;
    private messages=0;
    readonly counts={earlyAttacks:0,excessMoves:0,invalidFrame:0,rateLimit:0,staleMove:0};
    observe(userId:number,reason:Signal,now=Date.now(),mapId=''){
        this.counts[reason]++;
        if(now>=this.nextSweep){
            this.nextSweep=now+60000;this.messages=0;
            for(const [k,v] of this.windows)if(now-v.last>120000)this.windows.delete(k);
        }
        const key=userId+'/'+reason;
        let v=this.windows.get(key);
        if(!v||now-v.since>10000||now<v.since){
            v={since:now,last:now,logged:v?.logged??-Infinity,count:0,until:v?.until??0};
            if(this.windows.size>=4096)this.windows.delete(this.windows.keys().next().value!);
            this.windows.set(key,v);
        }
        v.last=now;
        if(++v.count>=10&&now-v.since>=1000){
            if(now-v.logged>60000&&this.messages<16){
                this.messages++;v.logged=now;
                console.warn('Repeated rejected game inputs',{userId,mapId,reason,count:v.count,elapsed:now-v.since});
            }
            if(reason==='rateLimit')v.until=now+1000;
        }
        return v.until>now;
    }
    rateLimited(userId:number,now:number){return (this.windows.get(userId+'/rateLimit')?.until??0)>now;}
}
export const behaviorRisk=new BehaviorRisk();
