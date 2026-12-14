import { bound } from './CharacterAttributes';
export interface EquipmentLootEntry {itemId:string;probabilityBps:number}
export function equipmentDropProbability(baseBps:number,bonusBps:number){
    return Math.min(1,bound(baseBps,0,10000)/10000*(1+Math.max(0,bonusBps)/10000));
}
/** Separate stream: drop rolls never advance combat RNG. */
export class EquipmentLoot {
    private state=1;private seen=new Set<number>();
    constructor(private seed:number){this.reset();}
    reset(){this.state=(this.seed^0x4c4f4f54)>>>0||1;this.seen.clear();}
    private random(){let x=this.state;x^=x<<13;x^=x>>>17;x^=x<<5;this.state=x>>>0;return this.state/4294967296;}
    spawned(id:number){this.seen.delete(id);}
    died(id:number,table:readonly EquipmentLootEntry[],bonusBps:number,allowed:ReadonlySet<string>):string[]{
        if(this.seen.has(id))return [];this.seen.add(id);
        return table.filter(e=>allowed.has(e.itemId)&&this.random()<equipmentDropProbability(e.probabilityBps,bonusBps)).map(e=>e.itemId);
    }
}
