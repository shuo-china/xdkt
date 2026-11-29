import { displayMultiplier } from './DisplaySettings';
import { EquipmentItem } from './ProjectUIState';

/** Shared by inventory, worn slots and details; offsets remain in source pixels. */
export function equipmentIconLayout(item:EquipmentItem,base:{baseWidth:number;baseHeight:number},size=112){
    // Every catalog icon shares a centered 76% canvas: 12% safe margin on all sides.
    const inset=item.iconCanvasSize?0.76:1;
    const scale=Math.min(size/(item.iconCanvasSize??base.baseWidth),size/(item.iconCanvasSize??base.baseHeight))*displayMultiplier('equipmentIcons')*inset;
    const offset=item.displayOffset??[0,0];
    return {width:item.width*scale,height:item.height*scale,x:offset[0]*scale,y:(inset<1?0:-2)+offset[1]*scale,rotation:item.displayRotation||0};
}
export const EQUIPMENT_TIERS={
    '入门':{frame:'brown',color:[197,151,103],effect:null},
    '成长':{frame:'green',color:[120,239,91],effect:null},
    '进阶':{frame:'blue',color:[107,180,255],effect:null},
    '名器':{frame:'purple',color:[217,126,255],effect:'purple'},
    '王者':{frame:'gold',color:[255,219,103],effect:'gold'},
    '天龙':{frame:'gold',color:[255,219,103],effect:'gold'},
} as const;
export function equipmentTier(item:Pick<EquipmentItem,'tier'>){return EQUIPMENT_TIERS[item.tier]??EQUIPMENT_TIERS['入门'];}

/** Deterministic presentation sequence. Spawn clears death deduplication for reused unit IDs. */
export class EquipmentDropSequence {
    private seen=new Set<number>();
    private serial=0;
    constructor(private items:EquipmentItem[]){}
    spawned(id:number){this.seen.delete(id);}
    died(id:number){
        if(this.seen.has(id))return null;
        this.seen.add(id);
        const kinds=['weapon','outfit','bracelet','ring','necklace'].filter(kind=>this.items.some(i=>i.kind===kind));
        if(!kinds.length)return null;
        const serial=this.serial++,kind=kinds[serial%kinds.length];
        const choices=this.items.filter(i=>i.kind===kind);
        return choices[Math.floor(serial/kinds.length)%choices.length]??null;
    }
    clear(){this.seen.clear();this.serial=0;}
}
