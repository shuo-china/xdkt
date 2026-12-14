
/** Sample actual rendered frame times. Use hysteresis so a single load spike cannot toggle quality. */
export class FrameBudget {
    private readonly ms = new Uint16Array(120);
    private cursor=0;
    private slow=0;
    private fast=0;
    p95=0;
    reduced=false;

    sample(seconds:number) {
        if(seconds<=0||seconds>.5)return;
        this.ms[this.cursor++]=Math.round(seconds*1000);
        if(this.cursor<this.ms.length)return;
        this.cursor=0;
        this.ms.sort();
        this.p95=this.ms[113];
        this.slow=this.p95>24?this.slow+1:0;
        this.fast=this.p95<=19?this.fast+1:0;
        if(this.slow>=2)this.reduced=true;
        if(this.fast>=3)this.reduced=false;
    }
    showEffect(dx:number,dy:number) {
        return !this.reduced||dx*dx+dy*dy<=64;
    }
}

export class ViewPool<K,T> {
    private readonly bins=new Map<K,T[]>();
    private size=0;
    constructor(private readonly max:number,private readonly perType:number){}
    take(key:K){
        const bin=this.bins.get(key);
        if(!bin?.length)return;
        this.size--;
        return bin.pop();
    }
    keep(key:K,view:T){
        if(this.size>=this.max)return false;
        let bin=this.bins.get(key);
        if(!bin)this.bins.set(key,bin=[]);
        if(bin.length>=this.perType)return false;
        this.size++;bin.push(view);
        return true;
    }
    drain(dispose:(v:T)=>void) {
        for(const bin of this.bins.values())for(const v of bin)dispose(v);
        this.size=0;this.bins.clear();
    }
}
