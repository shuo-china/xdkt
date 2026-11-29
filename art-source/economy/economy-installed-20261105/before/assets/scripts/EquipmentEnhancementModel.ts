import type { AttributeProfile } from './CharacterAttributes';
import type { EquipmentItem, ItemKind } from './ProjectUIState';
import { detailEnhancementLevel, equipmentDetailRows } from './EquipmentDetailModel';

export const ENHANCEMENT_REVISION='equipment-enhancement-panel-20261105';
export const ENHANCEMENT_KINDS=['weapon','outfit','bracelet','ring','necklace'] as const;
export type EnhancementCategory='all'|typeof ENHANCEMENT_KINDS[number];
export const enhancementAllowed=(item:EquipmentItem)=>ENHANCEMENT_KINDS.includes(item.kind as any);

/** Catalog selection only. No inventory, attribute, currency or persistence mutations. */
export class EquipmentEnhancementModel {
    items:EquipmentItem[]=[];
    category:EnhancementCategory='all';
    selectedId:string|null=null;
    setItems(items:readonly EquipmentItem[]){
        const seen=new Set<string>();
        this.items=items.filter(item=>{
            if(!enhancementAllowed(item)||seen.has(item.id))return false;
            seen.add(item.id);return true;
        }).slice().sort((a,b)=>a.rank-b.rank||ENHANCEMENT_KINDS.indexOf(a.kind as any)-ENHANCEMENT_KINDS.indexOf(b.kind as any)||a.id.localeCompare(b.id));
        if(!this.items.some(item=>item.id===this.selectedId))this.selectedId=null;
    }
    get visible(){return this.items.filter(item=>this.category==='all'||item.kind===this.category);}
    get selected(){return this.items.find(item=>item.id===this.selectedId)||null;}
    setCategory(kind:EnhancementCategory){
        if(kind!=='all'&&!ENHANCEMENT_KINDS.includes(kind))return false;
        this.category=kind;this.selectedId=null;return true;
    }
    select(id:string){
        if(!this.visible.some(item=>item.id===id))return false;
        this.selectedId=id;return true;
    }
    back(){this.selectedId=null;}
    reset(){this.category='all';this.selectedId=null;}
    preview(profile:AttributeProfile){
        const item=this.selected;if(!item)return null;
        return {itemId:item.id,name:item.name,kind:item.kind,currentLevel:detailEnhancementLevel(item),
            current:equipmentDetailRows(item,profile).map(row=>({key:row.key,label:row.label,value:row.value,total:row.total})),
            nextLevel:null,nextAttributes:null,goldCost:null,yuanbaoCost:null,configured:false};
    }
}
