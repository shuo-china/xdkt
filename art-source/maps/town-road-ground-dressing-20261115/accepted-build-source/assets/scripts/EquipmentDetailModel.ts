import { AttributeBonus, AttributeProfile, itemAttributeBonus, formatPercent } from './CharacterAttributes';
import { EquipmentItem } from './ProjectUIState';

export const EQUIPMENT_DETAIL_REVISION='equipment-detail-third-installed-20261113';
export type DetailNumber=number|[number,number];
export type DetailAttributeKey=keyof AttributeBonus;
/** Presentation receipts from the equipment owner, never a second combat calculation. */
export interface DetailBreakdown {
    base:DetailNumber;
    natural:DetailNumber;
    /** Current contribution of the natural roll, including its reinforcement. */
    exceptionalCurrent:DetailNumber;
}
export type DetailItem=EquipmentItem&{
    /** Display metadata only. Missing catalog values never become a new equip restriction. */
    requiredLevel?:number;
    detail?:{enhancementLevel?:number;breakdown?:Partial<Record<DetailAttributeKey,DetailBreakdown>>};
};
export interface DetailPart {text:string;exceptional:boolean;}
export interface DetailAttributeRow {
    key:DetailAttributeKey|'unknown';label:string;parts:DetailPart[];value:string;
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
        const exceptional:DetailNumber=valid?raw.exceptionalCurrent:count===2?[0,0]:0;
        const increments=t.map((v,i)=>Number((v-values(base)[i]-values(natural)[i]).toFixed(6)));
        const parts:DetailPart[]=[];
        t.forEach((v,i)=>{
            if(i)parts.push(ordinary('-'));
            parts.push(ordinary(format(v)));
            const extra=values(exceptional)[i];
            if(extra>0)parts.push({text:'(+'+format(extra).replace(/^\+/,'')+')',exceptional:true});
        });
        rows.push({key,label,parts,value:parts.map(p=>p.text).join(''),total,base,natural,
            reinforcement:count===2?increments as [number,number]:increments[0],exceptionalCurrent:exceptional});
    };
    if(a.attack)add('attack','攻击',a.attack);
    if(a.defense)add('defense','防御',a.defense);
    if(a.maxHp)add('maxHp','生命值',a.maxHp);
    if(a.hpRegenMilli)add('hpRegenMilli','生命回复',a.hpRegenMilli,v=>compact(v/1000)+'点/秒');
    if(profile==='classic'&&a.classicAttackSpeedPoints)add('classicAttackSpeedPoints','攻击速度',a.classicAttackSpeedPoints,v=>(v>0?'+':'')+compact(v)+'点');
    if(profile==='legacy'&&a.attackSpeedBps)add('attackSpeedBps','攻击速度',a.attackSpeedBps,v=>'+'+formatPercent(v));
    if(a.criticalRateBps)add('criticalRateBps','暴击率',a.criticalRateBps,formatPercent);
    if(a.criticalDamageBps)add('criticalDamageBps','暴击伤害',a.criticalDamageBps,formatPercent);
    if(a.dropRateBonusBps)add('dropRateBonusBps','装备爆率',a.dropRateBonusBps,v=>'+'+formatPercent(v));
    if(!rows.length)rows.push({key:'unknown',label:item.kind==='bloodstone'?'生命回复':'攻击',parts:[ordinary(item.kind==='bloodstone'?'待配置':'待确认')],
        value:item.kind==='bloodstone'?'待配置':'待确认',total:null,base:null,natural:null,reinforcement:null,exceptionalCurrent:null});
    return rows;
}
export function detailEnhancementLevel(item:DetailItem){const n=item.detail?.enhancementLevel;return Number.isInteger(n)&&n!>0?n!:0;}

export interface DetailSectionRow {key:DetailAttributeRow['key'];label:string;value:string;}
export interface DetailSections {basic:DetailSectionRow[];additional:DetailSectionRow[];requiredLevel:number|null;}

function sectionValue(key:DetailAttributeRow['key'],value:DetailNumber,profile:AttributeProfile,positive=false){
    const format=(v:number)=>{
        let text=key==='hpRegenMilli'?compact(v/1000)+'点/秒':
            key==='classicAttackSpeedPoints'?compact(v)+'点':
            ['attackSpeedBps','criticalRateBps','criticalDamageBps','dropRateBonusBps'].includes(key)?formatPercent(v):compact(v);
        if(v>0&&(positive||key==='classicAttackSpeedPoints'||key==='attackSpeedBps'||key==='dropRateBonusBps'))text='+'+text;
        return text;
    };
    return values(value).map(format).join('-');
}

/** Separate only validated current contributions; the two sections still sum to the authoritative total. */
export function equipmentDetailSections(item:DetailItem,profile:AttributeProfile):DetailSections{
    const basic:DetailSectionRow[]=[],additional:DetailSectionRow[]=[];
    for(const row of equipmentDetailRows(item,profile)){
        if(row.total===null){basic.push({key:row.key,label:row.label,value:row.value});continue;}
        const total=values(row.total),extra=values(row.exceptionalCurrent!),hasExtra=extra.some(v=>v>0);
        const ordinaryTotal=total.map((v,i)=>Number((v-(hasExtra?extra[i]:0)).toFixed(6)));
        const amount:DetailNumber=ordinaryTotal.length===2?ordinaryTotal as [number,number]:ordinaryTotal[0];
        basic.push({key:row.key,label:row.label,value:sectionValue(row.key,amount,profile)});
        if(hasExtra)additional.push({key:row.key,label:row.label,value:sectionValue(row.key,row.exceptionalCurrent!,profile,true)});
    }
    const level=item.requiredLevel;
    return {basic,additional,requiredLevel:Number.isInteger(level)&&level!>=0?level!:null};
}
