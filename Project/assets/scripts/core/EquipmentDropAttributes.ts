import { AttributeBonus, AttributeRange, baseItemAttributes, roundCriticalBps } from './CharacterAttributes';
import type { EquipmentInstance } from './EconomyStore';
import type { DetailBreakdown } from './EquipmentDetailModel';
import { enhancedAttribute, enhancedWeaponAttackMaximum, EnhancementRules } from './EquipmentEnhancementRules';
import type { EquipmentItem, ItemKind } from './ProjectUIState';
import { EquipmentAffix, EquipmentBonusLine, weaponAffixLine } from './WeaponAffixes';

export const MAX_DROP_BONUS_PERCENT=50;
export type EquipmentDropBonus=Pick<AttributeBonus,'attack'|'defense'|'maxHp'>;
const rangeStats=['attack','defense'] as const;

export function dropBonusPoints(base:number,percent:number){
    return Math.floor(base*Math.min(MAX_DROP_BONUS_PERCENT,Math.max(0,percent))/100);
}

/** Each existing stat rolls a percentage once, shared by its lower and upper endpoints. */
export function rollDropBonus(base:AttributeBonus,nextPercent:()=>number):EquipmentDropBonus|undefined{
    const bonus:EquipmentDropBonus={};
    for(const key of rangeStats){
        const range=base[key];
        if(!range)continue;
        const percent=nextPercent();
        const points:AttributeRange=[dropBonusPoints(range[0],percent),dropBonusPoints(range[1],percent)];
        if(points[0]||points[1])bonus[key]=points;
    }
    if(base.maxHp){
        const points=dropBonusPoints(base.maxHp,nextPercent());
        if(points)bonus.maxHp=points;
    }
    return bonus.attack||bonus.defense||bonus.maxHp?bonus:undefined;
}

export function validDropBonus(value:unknown):boolean{
    if(!value||typeof value!=='object'||Array.isArray(value))return false;
    const entries=Object.entries(value);
    const whole=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
    return entries.length>0&&entries.every(([key,points])=>{
        if(key==='maxHp')return whole(points)&&points>0;
        return (key==='attack'||key==='defense')&&Array.isArray(points)&&points.length===2
            &&points.every(whole)&&points.some(n=>n>0);
    });
}

export function savedEquipmentAffixes(item:EquipmentInstance) {
    return item.dropAffixesV5??item.dropAffixesV4??item.dropAffixesV3??item.dropAffixesV2??item.equipmentAffixes??item.weaponAffixes;
}

function legacyDropBonusLines(base:AttributeBonus,rolled:EquipmentDropBonus|undefined){
    const additional:EquipmentBonusLine[]=[];
    // A later catalog rebalance may lower the cap on points already present in a save.
    const capped=(points:number|undefined,original:number)=>Math.min(points??0,dropBonusPoints(original,MAX_DROP_BONUS_PERCENT));
    for(const key of rangeStats){
        const range=base[key];if(!range||!rolled?.[key])continue;
        const high=capped(rolled?.[key]?.[1],range[1]);
        const low=Math.min(capped(rolled?.[key]?.[0],range[0]),range[1]+high-range[0]);
        if(low||high)additional.push({key,value:[low,high]});
    }
    const hp=capped(rolled?.maxHp,base.maxHp??0);
    if(hp)additional.push({key:'maxHp',value:hp});
    return additional;
}

export function hasEquipmentInstanceBonus(item:EquipmentInstance,catalogItem:EquipmentItem):boolean {
    return !!savedEquipmentAffixes(item)?.length
        || (!!item.naturalBonus&&legacyDropBonusLines(baseItemAttributes(catalogItem,'classic'),item.naturalBonus).length>0);
}

/** Reuse each instance's original points at every enhancement level, including previews. */
export function projectDropAttributes(base:AttributeBonus,rolled:EquipmentDropBonus|undefined,level:number,rules:EnhancementRules,affixes:readonly EquipmentAffix[]=[],kind?:ItemKind,currentMonsterDamage=false){
    const attributes={...base},breakdown:Partial<Record<keyof AttributeBonus,DetailBreakdown>>={};
    const legacyLevel=kind==='weapon'?0:level;
    const additional=legacyDropBonusLines(base,rolled);
    additional.push(...affixes.map(affix=>weaponAffixLine(affix,currentMonsterDamage)));

    const totals:AttributeBonus={};
    for(const line of additional){
        if(line.key==='attack'||line.key==='defense'){
            const range=totals[line.key]??[0,0];
            totals[line.key]=[range[0]+line.value[0],range[1]+line.value[1]];
        }else if(typeof line.value==='number'){
            totals[line.key]=(totals[line.key]??0)+line.value;
        }
    }
    for(const key of rangeStats){
        if(!base[key]&&!totals[key])continue;
        const range=base[key]??[0,0],natural:AttributeRange=totals[key]??[0,0];
        const upper=kind==='weapon'&&key==='attack'
            ?enhancedWeaponAttackMaximum(range[1],level,natural[1])
            :enhancedAttribute(range[1],legacyLevel,rules,natural[1]);
        attributes[key]=[enhancedAttribute(range[0],legacyLevel,rules,natural[0]),upper];
        breakdown[key]={base:[...range],natural,exceptionalCurrent:natural};
    }
    for(const key of ['maxHp','criticalRateBps','criticalDamageBps','attackSpeedBps','monsterDamageBonusBps'] as const){
        if(base[key]===undefined&&totals[key]===undefined)continue;
        const original=base[key]??0,natural=totals[key]??0;
        let current=original+natural;
        if(key==='maxHp')current=enhancedAttribute(original,legacyLevel,rules,natural);
        if(key==='criticalRateBps'||key==='criticalDamageBps')current=roundCriticalBps(current);
        attributes[key]=current;
        breakdown[key]={base:original,natural,exceptionalCurrent:natural};
    }
    return {attributes,breakdown,additional};
}
