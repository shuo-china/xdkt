import { displayMultiplier } from './DisplaySettings';
import type { EquipmentItem } from './ProjectUIState';

/** Shared by inventory, worn slots and details; offsets remain in source pixels. */
export function equipmentIconLayout(item:EquipmentItem,base:{baseWidth:number;baseHeight:number},size=112){
    // Every catalog icon shares a centered 76% canvas: 12% safe margin on all sides.
    const inset=item.iconCanvasSize?0.76:1;
    const scale=Math.min(size/(item.iconCanvasSize??base.baseWidth),size/(item.iconCanvasSize??base.baseHeight))*displayMultiplier('equipmentIcons')*inset;
    const offset=item.displayOffset??[0,0];
    return {width:item.width*scale,height:item.height*scale,x:offset[0]*scale,y:(inset<1?0:-2)+offset[1]*scale,rotation:item.displayRotation||0};
}
export const EQUIPMENT_FRAME_ART_SIZE=192;
type RGB=readonly [number,number,number];
type TierPresentation={frame:string;atlas:readonly [number,number];color:RGB;rim:RGB;effect:boolean};

// Enamel and bevel samples from the approved color-only design.
export const EQUIPMENT_TIERS={
    '入门':{frame:'ice',atlas:[202,2],color:[176,210,229],rim:[235,243,249],effect:false},
    '成长':{frame:'iron',atlas:[2,2],color:[119,132,145],rim:[221,224,226],effect:false},
    '沃玛':{frame:'leaf',atlas:[402,2],color:[109,173,60],rim:[216,238,190],effect:false},
    '祖玛':{frame:'teal',atlas:[2,202],color:[5,187,194],rim:[177,245,247],effect:false},
    '赤月':{frame:'sapphire',atlas:[202,202],color:[34,128,226],rim:[190,226,254],effect:true},
    '雷霆':{frame:'violet',atlas:[402,402],color:[146,86,210],rim:[224,199,250],effect:true},
    '战神':{frame:'copper',atlas:[2,602],color:[231,125,43],rim:[253,216,170],effect:true},
    '王者':{frame:'gold',atlas:[202,602],color:[249,179,17],rim:[254,240,170],effect:true},
    '天龙':{frame:'red',atlas:[402,602],color:[157,59,47],rim:[250,178,158],effect:true},
} as const satisfies Readonly<Record<string,TierPresentation>>;

export function equipmentTier(item:Pick<EquipmentItem,'tier'>):TierPresentation{
    const tier=item.tier;
    return Object.prototype.hasOwnProperty.call(EQUIPMENT_TIERS,tier)?EQUIPMENT_TIERS[tier]:EQUIPMENT_TIERS['入门'];
}

export function mixEquipmentColor(from:RGB,to:RGB,amount:number):[number,number,number]{
    const blend=(index:number)=>Math.round(from[index]+(to[index]-from[index])*amount);
    return [blend(0),blend(1),blend(2)];
}

export function equipmentTierInk(color:RGB){
    return mixEquipmentColor(color,[33,29,26],.60);
}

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
