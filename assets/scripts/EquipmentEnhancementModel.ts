import type { AttributeProfile } from './CharacterAttributes';
import type { EquipmentItem } from './ProjectUIState';
import { detailEnhancementLevel, equipmentDetailRows, equipmentDetailSections, hasBasicAttribute } from './EquipmentDetailModel';
import type { EconomyStore } from './EconomyStore';

export const ENHANCEMENT_REVISION='weapon-enhancement-20261202';

/** Read-only selection and quotes; EconomyStore owns all mutations. */
export class EquipmentEnhancementModel {
    items:EquipmentItem[]=[];
    selectedId:string|null=null;
    setItems(items:readonly EquipmentItem[]){
        const seen=new Set<string>();
        this.items=items.filter(item=>{
            if(item.kind!=='weapon'||seen.has(item.id))return false;
            seen.add(item.id);return true;
        }).sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
        if(!this.items.some(item=>item.id===this.selectedId))this.selectedId=null;
    }
    get selected(){return this.items.find(item=>item.id===this.selectedId)||null;}
    select(id:string){
        if(!this.items.some(item=>item.id===id))return false;
        this.selectedId=id;return true;
    }
    back(){this.selectedId=null;}
    preview(profile:AttributeProfile,economy?:EconomyStore){
        const item=this.selected;if(!item)return null;
        let q:ReturnType<EconomyStore['enhancementQuote']>|null=null,error='';if(economy)try{q=economy.enhancementQuote(item.id);}catch(e){error=e.message;}
        const rows=equipmentDetailRows(item,profile);
        return {itemId:item.id,name:item.name,kind:item.kind,currentLevel:detailEnhancementLevel(item),
            current:rows.filter(hasBasicAttribute).map(row=>({key:row.key,label:row.label,value:row.value,basicValue:row.basicValue,total:row.total})),
            additional:equipmentDetailSections(item,profile,rows).additional,
            nextLevel:q?.toLevel??null,nextAttributes:q?equipmentDetailRows(q.next,profile):null,goldCost:q?.gold??null,yuanbaoCost:q?.yuanbao??null,
            failureLevel:q?.failureLevel??null,successChance:q?.successChance??null,configured:!!economy,error};
    }
}
