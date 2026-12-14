type Point={x:number;y:number};
export class WorldIndex<T extends Point> {
    private readonly bins=new Map<number,Set<T>>();
    private readonly cells=new Map<T,number>();
    constructor(private readonly cellSize=8){}
    private cell(n:number){return Math.floor(n/this.cellSize);}
    private key(x:number,y:number){return x*65536+y;}
    update(entity:T) {
        const k=this.key(this.cell(entity.x),this.cell(entity.y));
        if(this.cells.get(entity)===k)return;
        this.remove(entity);
        let bin=this.bins.get(k);
        if(!bin)this.bins.set(k,bin=new Set<T>());
        bin.add(entity);this.cells.set(entity,k);
    }
    remove(entity:T|undefined) {
        if(!entity)return;
        const k=this.cells.get(entity);if(k===undefined)return;
        const bin=this.bins.get(k)!;bin.delete(entity);if(!bin.size)this.bins.delete(k);
        this.cells.delete(entity);
    }
    clear(){this.bins.clear();this.cells.clear();}
    *near(x:number,y:number,r:number):Generator<T> {
        const x1=this.cell(x+r),y1=this.cell(y+r);
        for(let i=this.cell(x-r);i<=x1;i++) for(let j=this.cell(y-r);j<=y1;j++){
            const bin=this.bins.get(this.key(i,j));if(bin)yield* bin;
        }
    }
}
export function visibleCandidates<T extends Point & {userId:number;visiblePeers:Set<number>}>(
    index:WorldIndex<T>,players:Map<number,T>,mover:T
):Iterable<T> {
    if(players.size<12)return players.values();
    const set=new Set(index.near(mover.x,mover.y,21));
    for(const id of mover.visiblePeers){const p=players.get(id);if(p)set.add(p);}
    return set;
}

// The live index cannot find a monster by an old minimap coordinate. Keep the
// last point sent to each viewer, including distant points used by auto-hunt.
type MonsterPoint = Point & { id: number };
export class MonsterView {
    private readonly points: MonsterPoint[] = [];
    private readonly index = new WorldIndex<MonsterPoint>(16);

    remember(id: number, x: number, y: number) {
        const point = this.points[id] ??= { id, x, y };
        point.x = x;
        point.y = y;
        this.index.update(point);
    }

    near(viewer: Point, radius: number) {
        return this.index.near(viewer.x, viewer.y, radius);
    }
}

export class RoomSlots {
    private next=1;
    private free:number[]=[];
    allocate(){return this.free.pop()??(this.next<=65535?this.next++:0);}
    release(slot:number|undefined){if(slot)this.free.push(slot);}
    reset(){this.next=1;this.free.length=0;}
}
