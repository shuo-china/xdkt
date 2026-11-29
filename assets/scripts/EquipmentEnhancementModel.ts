import type { AttributeProfile } from './CharacterAttributes';
import type { EquipmentItem, ItemKind } from './ProjectUIState';
import { detailEnhancementLevel, equipmentDetailRows, hasBasicAttribute } from './EquipmentDetailModel';
import type { EconomyStore } from './EconomyStore';

export const ENHANCEMENT_REVISION='enhancement-unlimited-20261105';
export const ENHANCEMENT_KINDS=['weapon','outfit','bracelet','ring','necklace'] as const;
export type EnhancementCategory=typeof ENHANCEMENT_KINDS[number];
export const enhancementAllowed=(item:EquipmentItem)=>ENHANCEMENT_KINDS.includes(item.kind as any);

/** Read-only selection and quotes; EconomyStore owns all mutations. */
export class EquipmentEnhancementModel {
    items:EquipmentItem[]=[];
    category:EnhancementCategory='weapon';
    selectedId:string|null=null;
    setItems(items:readonly EquipmentItem[]){
        const seen=new Set<string>();
        this.items=items.filter(item=>{
            if(!enhancementAllowed(item)||seen.has(item.id))return false;
            seen.add(item.id);return true;
        }).slice().sort((a,b)=>a.rank-b.rank||ENHANCEMENT_KINDS.indexOf(a.kind as any)-ENHANCEMENT_KINDS.indexOf(b.kind as any)||a.id.localeCompare(b.id));
        if(!this.items.some(item=>item.id===this.selectedId))this.selectedId=null;
    }
    get visible(){return this.items.filter(item=>item.kind===this.category);}
    get selected(){return this.items.find(item=>item.id===this.selectedId)||null;}
    setCategory(kind:EnhancementCategory){
        if(!ENHANCEMENT_KINDS.includes(kind))return false;
        this.category=kind;this.selectedId=null;return true;
    }
    select(id:string){
        if(!this.visible.some(item=>item.id===id))return false;
        this.selectedId=id;return true;
    }
    back(){this.selectedId=null;}
    reset(){this.category='weapon';this.selectedId=null;}
    preview(profile:AttributeProfile,economy?:EconomyStore){
        const item=this.selected;if(!item)return null;
        let q:any=null,error='';if(economy)try{q=economy.enhancementQuote(item.id);}catch(e){error=e.message;}
        return {itemId:item.id,name:item.name,kind:item.kind,currentLevel:detailEnhancementLevel(item),
            current:equipmentDetailRows(item,profile).filter(hasBasicAttribute).map(row=>({key:row.key,label:row.label,value:row.value,basicValue:row.basicValue,total:row.total})),
            nextLevel:q?.toLevel??null,nextAttributes:q?equipmentDetailRows(q.next,profile):null,goldCost:q?.gold??null,yuanbaoCost:q?.yuanbao??null,
            failureLevel:q?.failureLevel??null,successChance:q?.successChance??null,attributeBonusBpsPerLevel:q?.attributeBonusBpsPerLevel??null,configured:!!economy,requirement:q?.requirement??'',error};
    }
}
