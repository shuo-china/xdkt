type Peer={userId:number;x:number;y:number;hp:number;dead:boolean};
export class Radar {
    private last=new Map<number,number>();
    private keyframe=0;
    sample(players:Iterable<Peer>,now:number) {
        const full=now>=this.keyframe;
        const next=new Map<number,number>();
        const updates:number[]=[],remove:number[]=[];
        for(const p of players){
            if(p.dead||p.hp<=0)continue;
            const x=Math.round(p.x*2),y=Math.round(p.y*2),fingerprint=x*65536+y;
            next.set(p.userId,fingerprint);
            if(full||this.last.get(p.userId)!==fingerprint)updates.push(p.userId,x,y);
        }
        if(!full)for(const id of this.last.keys())if(!next.has(id))remove.push(id);
        this.last=next;
        if(full)this.keyframe=now+30000;
        return full||updates.length||remove.length?{full,updates,remove}:null;
    }
}
