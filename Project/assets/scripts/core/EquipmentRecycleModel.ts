import type { EquipmentItem } from './ProjectUIState';
import { detailEnhancementLevel } from './EquipmentDetailModel';

/** Existing Project tiers; no new rarity, price, inventory or currency rules. */
export const RECYCLE_TIERS=['入门','成长','沃玛','祖玛','赤月','雷霆','战神','王者','天龙'] as const;
export type RecycleTier=typeof RECYCLE_TIERS[number];
// Older saves and clients omit keepExceptional. Only an explicit false opts out.
export interface AutoRecycleSettings { enabled:boolean; tiers:RecycleTier[]; keepExceptional?:boolean }
export function defaultAutoRecycleSettings(saved?:AutoRecycleSettings):Required<AutoRecycleSettings> {
    return {enabled:saved?.enabled??false,tiers:saved?[...saved.tiers]:['入门','成长'],keepExceptional:saved?.keepExceptional??true};
}
export function validAutoRecycleSettings(value:AutoRecycleSettings):boolean {
    return !!value && typeof value.enabled==='boolean' && Array.isArray(value.tiers)
        && (value.keepExceptional===undefined||typeof value.keepExceptional==='boolean')
        && value.tiers.every(tier=>RECYCLE_TIERS.includes(tier)) && new Set(value.tiers).size===value.tiers.length;
}
export type RecycleCheck='empty'|'checked'|'partial';

/** Selection belongs to the open panel. Tier selections include white and affixed gear, but exclude enhanced gear. */
export class EquipmentRecycleModel {
    items:EquipmentItem[]=[];
    private selected=new Map<string,'manual'|'tier'>();
    private pendingTiers=new Set<RecycleTier>();
    setItems(items:readonly EquipmentItem[],equippedIds:readonly string[]=[]){
        const worn=new Set(equippedIds),seen=new Set<string>();
        this.items=items.filter(item=>{
            if(item.kind==='bloodstone'||item.stored||worn.has(item.id)||seen.has(item.id)||item.locked)return false;
            seen.add(item.id);return true;
        }).slice().sort((a,b)=>RECYCLE_TIERS.indexOf(a.tier as RecycleTier)-RECYCLE_TIERS.indexOf(b.tier as RecycleTier)||a.rank-b.rank||a.id.localeCompare(b.id));
        const available=new Map(this.items.map(item=>[item.id,item]));
        for(const [id,source] of this.selected){
            const item=available.get(id);
            if(!item||(source==='tier'&&!this.tierEligible(item)))this.selected.delete(id);
        }
        // Apply an empty-tier choice once the first eligible gear becomes available.
        for(const tier of this.pendingTiers){
            const eligible=this.tierItems(tier);
            if(!eligible.length)continue;
            for(const item of eligible)this.selected.set(item.id,'tier');
            this.pendingTiers.delete(tier);
        }
    }
    get selectedIds(){return this.items.filter(i=>this.selected.has(i.id)).map(i=>i.id);}
    get count(){return this.selected.size;}
    has(id:string){return this.selected.has(id);}
    toggle(id:string){
        if(!this.items.some(item=>item.id===id))return;
        if(this.selected.has(id))this.selected.delete(id);else this.selected.set(id,'manual');
    }
    private tierEligible(item:EquipmentItem){return detailEnhancementLevel(item)===0&&!(item.weaponLuck>0);}
    private tierItems(tier:RecycleTier){
        return this.items.filter(item=>item.tier===tier&&this.tierEligible(item));
    }
    tierState(tier:RecycleTier):RecycleCheck{
        const items=this.tierItems(tier);
        if(!items.length)return this.pendingTiers.has(tier)?'checked':'empty';
        const count=items.filter(i=>this.selected.has(i.id)).length;
        return !count?'empty':count===items.length?'checked':'partial';
    }
    batchCheck(tier:RecycleTier):RecycleCheck {
        const state=this.tierState(tier);
        // Individual picks show their round check on the item. A mixed batch keeps its dash.
        if(state==='partial'&&!this.tierItems(tier).some(item=>this.selected.get(item.id)==='tier'))return 'empty';
        return state;
    }
    toggleTier(tier:RecycleTier){
        const items=this.tierItems(tier);
        if(!items.length){
            if(!this.pendingTiers.delete(tier))this.pendingTiers.add(tier);
            return;
        }
        const remove=items.every(item=>this.selected.has(item.id));
        for(const item of items){
            if(remove)this.selected.delete(item.id);
            else if(!this.selected.has(item.id))this.selected.set(item.id,'tier');
        }
    }
    clear(){this.selected.clear();this.pendingTiers.clear();}
    snapshot(){return {selectedIds:this.selectedIds,selectedCount:this.count,total:this.items.length,
        tiers:RECYCLE_TIERS.map(tier=>({tier,state:this.tierState(tier),count:this.items.filter(i=>i.tier===tier).length})),
        configured:false,expectedYuanbao:null,expectedGold:null};}
}
