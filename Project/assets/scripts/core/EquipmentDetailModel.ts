import { AttributeBonus, AttributeProfile, itemAttributeBonus, formatPercent, formatAffixPercent, formatCriticalPercent } from './CharacterAttributes';
import { EquipmentItem } from './ProjectUIState';
import type { EquipmentBonusLine } from './WeaponAffixes';
import { weaponLuckLevel } from './WeaponLuckRules';
import { PARALYSIS_RING_ID } from './ParalysisRing';

export const EQUIPMENT_DETAIL_REVISION='equipment-detail-third-installed-20261113';
export type DetailNumber=number|[number,number];
export type DetailAttributeKey=keyof AttributeBonus;
/** Presentation receipts from the equipment owner, never a second combat calculation. */
export interface DetailBreakdown {
    base:DetailNumber;
    natural:DetailNumber;
    /** Flat contribution of the original drop at every enhancement level. */
    exceptionalCurrent:DetailNumber;
}
export type DetailItem=EquipmentItem&{
    detail?:{enhancementLevel?:number;hasNaturalBonus?:boolean; showIndividualAffixes?:boolean;breakdown?:Partial<Record<DetailAttributeKey,DetailBreakdown>>;additional?:EquipmentBonusLine[]};
};
export interface DetailPart {text:string;exceptional:boolean;}
export interface DetailAttributeRow {
    key:DetailAttributeKey|'unknown';label:string;parts:DetailPart[];value:string;basicValue:string;
    total:DetailNumber|null;base:DetailNumber|null;natural:DetailNumber|null;
    reinforcement:DetailNumber|null;exceptionalCurrent:DetailNumber|null;
}
const values=(n:DetailNumber)=>Array.isArray(n)?n:[n];
const numeric=(n:DetailNumber|undefined,length:number)=>n!==undefined&&values(n).length===length&&values(n).every(v=>Number.isFinite(v)&&v>=0);
const compact=(v:number)=>String(Number(v.toFixed(3)));
const ordinary=(text:string):DetailPart=>({text,exceptional:false});

/** Values already contain natural rolls and reinforcement. Parentheses explain, never add. */
export function equipmentDetailRows(item:DetailItem,profile:AttributeProfile):DetailAttributeRow[]{
    const a=itemAttributeBonus(item,profile),rows:DetailAttributeRow[]=[];
    const add=(key:DetailAttributeKey,label:string,total:DetailNumber,format:(v:number)=>string=compact)=>{
        const raw=item.detail?.breakdown?.[key],t=values(total),count=t.length;
        const valid=raw&&numeric(raw.base,count)&&numeric(raw.natural,count)&&numeric(raw.exceptionalCurrent,count)
            &&t.every((v,i)=>values(raw.base)[i]+values(raw.natural)[i]<=v+1e-8&&values(raw.exceptionalCurrent)[i]<=v+1e-8);
        const base=valid?raw.base:total,natural:DetailNumber=valid?raw.natural:count===2?[0,0]:0;
        const increments=t.map((v,i)=>Number((v-values(base)[i]-values(natural)[i]).toFixed(6)));
        const basic=t.map((v,i)=>Number((v-values(natural)[i]).toFixed(6)));
        const basicValue=sectionValue(key,count===2?basic as [number,number]:basic[0]);
        const parts:DetailPart[]=[];
        t.forEach((v,i)=>{
            if(i)parts.push(ordinary('-'));
            parts.push(ordinary(format(v)));
            const extra=values(natural)[i];
            if(extra>0)parts.push({text:'('+format(extra).replace(/^\+/,'')+')',exceptional:true});
        });
        rows.push({key,label,parts,value:parts.map(p=>p.text).join(''),basicValue,total,base,natural,
            reinforcement:count===2?increments as [number,number]:increments[0],exceptionalCurrent:natural});
    };
    if(a.attack)add('attack','攻击',a.attack);
    if(a.defense)add('defense','防御',a.defense);
    const luck=(a.luck??0)+(item.kind==='weapon'?weaponLuckLevel(item.weaponLuck):0);
    if(luck)add('luck','幸运',luck,v=>'+'+compact(v));
    if(a.maxHp)add('maxHp','生命值',a.maxHp);
    if(a.hpRegenMilli)add('hpRegenMilli','生命回复',a.hpRegenMilli,v=>compact(v/1000)+'点/秒');
    if(a.criticalRateBps)add('criticalRateBps','暴击率',a.criticalRateBps,v=>'+'+formatCriticalPercent(v));
    if(a.criticalDamageBps)add('criticalDamageBps','暴击伤害',a.criticalDamageBps,v=>'+'+formatCriticalPercent(v));
    if(profile==='classic'&&a.classicAttackSpeedPoints)add('classicAttackSpeedPoints','攻击速度',a.classicAttackSpeedPoints,v=>(v>0?'+':'')+compact(v)+'点');
    if(a.attackSpeedBps)add('attackSpeedBps','攻击速度',a.attackSpeedBps,v=>'+'+formatAffixPercent(v));
    if(a.monsterDamageBonusBps)add('monsterDamageBonusBps','对怪增伤',a.monsterDamageBonusBps,v=>'+'+formatAffixPercent(v));
    if(a.dropRateBonusBps)add('dropRateBonusBps','装备爆率',a.dropRateBonusBps,v=>'+'+formatPercent(v));
    if(!rows.length){
        const value=item.kind==='bloodstone'?'待配置':'待确认';
        rows.push({key:'unknown',label:item.kind==='bloodstone'?'生命回复':'攻击',parts:[ordinary(value)],
            value,basicValue:value,total:null,base:null,natural:null,reinforcement:null,exceptionalCurrent:null});
    }
    return rows;
}
export function detailEnhancementLevel(item:DetailItem){const n=item.detail?.enhancementLevel;return Number.isInteger(n)&&n!>0?n!:0;}

/** Owned equipment carries an ordered line per roll, including preserved legacy bonuses. */
export function weaponAffixCount(item:DetailItem|null):number|null {
    const lines=item?.detail?.additional;
    return Array.isArray(lines)?lines.length:null;
}

export function hasExceptionalAttributes(item:DetailItem|null):boolean {
    return (weaponAffixCount(item)??0)>0||item?.detail?.hasNaturalBonus===true;
}

export function hasBasicAttribute(row:DetailAttributeRow){
    return row.base===null||values(row.base).some(n=>n>0)||row.natural===null||!values(row.natural).some(n=>n>0);
}

export interface DetailSectionRow {key:DetailAttributeRow['key']|'paralysis';label:string;value:string;reinforcementBonus?:number;}
export interface DetailSections {basic:DetailSectionRow[];additional:DetailSectionRow[];requiredLevel:number|null;}

function sectionValue(key:DetailAttributeRow['key'],value:DetailNumber,additional=false){
    const percent=['criticalRateBps','criticalDamageBps','attackSpeedBps','monsterDamageBonusBps','dropRateBonusBps'].includes(key);
    const percentText=key==='dropRateBonusBps'?formatPercent:formatAffixPercent;
    const format=(v:number)=>{
        let text=key==='hpRegenMilli'?compact(v/1000)+'点/秒':
            key==='classicAttackSpeedPoints'?compact(v)+'点':
            percent?percentText(v):compact(v);
        if(!additional&&v>0&&(key==='classicAttackSpeedPoints'||key==='luck'||percent))text='+'+text;
        return text;
    };
    return values(value).map(format).join('-');
}

/** Separate only validated current contributions; the two sections still sum to the authoritative total. */
export function equipmentDetailSections(item:DetailItem,profile:AttributeProfile,rows=equipmentDetailRows(item,profile)):DetailSections{
    const basic:DetailSectionRow[]=[],additional:DetailSectionRow[]=[];
    const individualLines:EquipmentBonusLine[]|undefined=item.kind==='weapon'||item.detail?.showIndividualAffixes?item.detail?.additional:undefined;
    const reinforcedWeapon=item.kind==='weapon'&&detailEnhancementLevel(item)>0;
    for(const row of rows){
        if(hasBasicAttribute(row)){
            const basicRow:DetailSectionRow={key:row.key,label:row.label,value:row.basicValue};
            if(reinforcedWeapon&&row.key==='attack'&&Array.isArray(row.reinforcement)&&row.reinforcement[1]>0){
                basicRow.reinforcementBonus=row.reinforcement[1];
            }
            basic.push(basicRow);
        }
        if(!individualLines&&row.natural!==null&&values(row.natural).some(v=>v>0)){
            additional.push({key:row.key,label:row.label,value:sectionValue(row.key,row.natural,true)});
        }
    }
    for(const line of individualLines??[]){
        const row=rows.find(r=>r.key===line.key);
        const value=!item.detail?.showIndividualAffixes&&line.key==='defense'&&line.value[0]===line.value[1]?line.value[0]:line.value;
        additional.push({key:line.key,label:line.key==='maxHp'?'最大生命值':row.label,value:sectionValue(line.key,value,true)});
    }
    if((item.catalogId??item.id)===PARALYSIS_RING_ID){
        basic.push({key:'paralysis',label:'概率麻痹',value:''});
    }
    const level=item.requiredLevel;
    return {basic,additional,requiredLevel:item.kind!=='bloodstone'&&Number.isInteger(level)&&level!>=0?level!:null};
}
