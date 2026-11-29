import type { EquipmentItem } from './ProjectUIState';
import { detailEnhancementLevel } from './EquipmentDetailModel';

/** Existing Project tiers; no new rarity, price, inventory or currency rules. */
export const RECYCLE_TIERS=['入门','成长','进阶','名器','王者','天龙'] as const;
export type RecycleTier=typeof RECYCLE_TIERS[number];
export type RecycleCheck='empty'|'checked'|'partial';

/** Selection belongs to the open panel. Tier selections only apply to unenhanced gear. */
export class EquipmentRecycleModel {
    items:EquipmentItem[]=[];
    private selected=new Map<string,'manual'|'tier'>();
    setItems(items:readonly EquipmentItem[],equippedIds:readonly string[]=[]){
        const worn=new Set(equippedIds),seen=new Set<string>();
        this.items=items.filter(item=>{
            if(item.kind==='bloodstone'||worn.has(item.id)||seen.has(item.id)||item.locked)return false;
            seen.add(item.id);return true;
        }).slice().sort((a,b)=>RECYCLE_TIERS.indexOf(a.tier as RecycleTier)-RECYCLE_TIERS.indexOf(b.tier as RecycleTier)||a.rank-b.rank||a.id.localeCompare(b.id));
        const available=new Map(this.items.map(item=>[item.id,item]));
        for(const [id,source] of this.selected){
            const item=available.get(id);
            if(!item||(source==='tier'&&detailEnhancementLevel(item)>0))this.selected.delete(id);
        }
    }
    get selectedIds(){return this.items.filter(i=>this.selected.has(i.id)).map(i=>i.id);}
    get count(){return this.selected.size;}
    has(id:string){return this.selected.has(id);}
    toggle(id:string){
        if(!this.items.some(item=>item.id===id))return;
        if(this.selected.has(id))this.selected.delete(id);else this.selected.set(id,'manual');
    }
    private tierItems(tier:RecycleTier){
        return this.items.filter(item=>item.tier===tier&&detailEnhancementLevel(item)===0);
    }
    tierState(tier:RecycleTier):RecycleCheck{
        const items=this.tierItems(tier),count=items.filter(i=>this.selected.has(i.id)).length;
        return !count?'empty':count===items.length?'checked':'partial';
    }
    toggleTier(tier:RecycleTier){
        const items=this.tierItems(tier),remove=items.every(item=>this.selected.has(item.id));
        for(const item of items){
            if(remove)this.selected.delete(item.id);
            else if(!this.selected.has(item.id))this.selected.set(item.id,'tier');
        }
    }
    clear(){this.selected.clear();}
    snapshot(){return {selectedIds:this.selectedIds,selectedCount:this.count,total:this.items.length,
        tiers:RECYCLE_TIERS.map(tier=>({tier,state:this.tierState(tier),count:this.items.filter(i=>i.tier===tier).length})),
        configured:false,expectedYuanbao:null,expectedGold:null};}
}
