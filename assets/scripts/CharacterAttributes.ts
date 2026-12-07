import { WARRIOR_RULE_REVISION, warriorBaseStats, crystalWarriorBaseStats, normalAttackIntervalMs, rollPhysicalDefense } from './WarriorProgression';
/** Project rules, not official Mir parameters. Rates are integer basis points. */
export const ATTRIBUTE_REVISION=WARRIOR_RULE_REVISION;
export type AttributeProfile='legacy'|'classic';
export type AttributeRange=[number,number];
export interface AttributeBonus {
    maxHp?:number; hpRegenMilli?:number; luck?:number; attack?:AttributeRange; defense?:AttributeRange;
    attackSpeedBps?:number; classicAttackSpeedPoints?:number;
    /** Equipment contributes percentage points to the character's chance and multiplier. */
    criticalRateBps?:number; criticalDamageBps?:number;
    monsterDamageBonusBps?:number; dropRateBonusBps?:number;
}
export interface CharacterAttributes {
    maxHp:number; hpRegenMilli:number; attackRange:AttributeRange; defenseRange:AttributeRange;
    attackSpeedBps:number; attackSpeedBonusBps:number; attackSpeedPoints:number; attackIntervalMs:number;
    criticalRateBps:number; criticalDamageBps:number;
    monsterDamageBonusBps:number; moveSpeedBonusBps:number; dropRateBonusBps:number;
}
export interface AttributeItem {id?:string; kind?:string; attack?:AttributeRange|null; attributes?:AttributeBonus;economyItem?:boolean}
export const ATTRIBUTE_KEYS=['maxHp','hpRegen','attack','defense','critical','criticalDamage','attackSpeed','moveSpeed','monsterDamage','dropRate'] as const;
const BASE_CRITICAL_DAMAGE_BPS=20000;
const INITIAL_ITEM_BONUSES:Record<string,AttributeBonus>={
    'outfit-cloth-male-items-8x-20261030':{defense:[0,2]},
    'recovery-stone-tier-01-20261104':{hpRegenMilli:1000},
};
const finite=(n:number|undefined)=>Number.isFinite(n)?Math.trunc(n!):0;
export const bound=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export const formatRange=(v:AttributeRange)=>v.join('–');
export const formatPercent=(bps:number)=>Number((bps/100).toFixed(2))+'%';
// One tenth of a percentage point is ten basis points.
export const roundCriticalBps=(bps:number)=>Math.round(finite(bps)/10)*10;
export const formatAffixPercent=(bps:number)=>(roundCriticalBps(bps)/100).toFixed(1)+'%';
export const formatCriticalPercent=formatAffixPercent;
export function baseItemAttributes(item:AttributeItem,profile:AttributeProfile):AttributeBonus {
    return profile==='legacy'&&!item.economyItem
        ? {attack:item.attack||undefined,defense:item.attributes?.defense,
            criticalRateBps:item.attributes?.criticalRateBps,criticalDamageBps:item.attributes?.criticalDamageBps}
        : {...INITIAL_ITEM_BONUSES[item.id||''],...item.attributes,attack:item.attributes?.attack??item.attack??undefined};
}
export function itemAttributeBonus(item:AttributeItem,profile:AttributeProfile):AttributeBonus {
    const bonus=baseItemAttributes(item,profile);
    // Classic catalog templates use speed points. Rolled instances also carry percentage bonuses.
    if(profile==='classic'&&!item.economyItem)delete bonus.attackSpeedBps;
    if(bonus.criticalRateBps!==undefined)bonus.criticalRateBps=roundCriticalBps(bonus.criticalRateBps);
    if(bonus.criticalDamageBps!==undefined)bonus.criticalDamageBps=roundCriticalBps(bonus.criticalDamageBps);
    return bonus;
}
export function resolveAttributes(items:AttributeItem[],profile:AttributeProfile='classic',level=1,crystalBase=false,membershipSpeedBps=0):CharacterAttributes {
    const base=crystalBase?crystalWarriorBaseStats(level):warriorBaseStats(level);
    const useBase=profile==='classic'||crystalBase;
    const r:CharacterAttributes={maxHp:useBase?base.maxHp:200,hpRegenMilli:0,
        attackRange:useBase?base.attack:[30,30],defenseRange:useBase?base.defense:[0,0],attackSpeedBps:10000,
        attackSpeedBonusBps:0,attackSpeedPoints:0,attackIntervalMs:1000,
        criticalRateBps:0,criticalDamageBps:BASE_CRITICAL_DAMAGE_BPS,monsterDamageBonusBps:0,moveSpeedBonusBps:0,dropRateBonusBps:0};
    for(const item of items){
        if(!item)continue;const a=itemAttributeBonus(item,profile);
        r.maxHp+=Number.isFinite(a.maxHp)?a.maxHp:0;
        for(const key of ['hpRegenMilli','criticalRateBps','criticalDamageBps','dropRateBonusBps','monsterDamageBonusBps'] as const)r[key]+=finite(a[key]);
        r.attackSpeedPoints+=finite(a.classicAttackSpeedPoints);
        r.attackSpeedBps+=finite(a.attackSpeedBps);
        for(const [source,target] of [['attack','attackRange'],['defense','defenseRange']] as const){
            const v=a[source];if(v){r[target][0]+=item.economyItem?v[0]:finite(v[0]);r[target][1]+=item.economyItem?v[1]:finite(v[1]);}
        }
    }
    const wholeStat=(value:number)=>Math.floor(Math.round(value*10000)/10000);
    const cap=profile==='classic'?255:Infinity;
    for(const key of ['attackRange','defenseRange'] as const){const [a,b]=r[key];r[key]=[bound(wholeStat(Math.min(a,b)),0,cap),bound(wholeStat(Math.max(a,b)),0,cap)];}
    r.maxHp=bound(wholeStat(r.maxHp),1,profile==='classic'?65535:Infinity);r.hpRegenMilli=Math.max(0,r.hpRegenMilli);
    r.criticalRateBps=bound(r.criticalRateBps,0,10000);
    r.attackSpeedBps=Math.min(20000,bound(r.attackSpeedBps,1000,20000)+membershipSpeedBps);
    // Keep the capped percentage before the animation projection replaces attackSpeedBps.
    r.attackSpeedBonusBps=r.attackSpeedBps-10000;
    if(profile==='classic'){
        r.attackIntervalMs=normalAttackIntervalMs(level,r.attackSpeedPoints)*10000/r.attackSpeedBps;
        // Compatibility projection for animation only; the authoritative combat gate remains milliseconds.
        r.attackSpeedBps=10000000/r.attackIntervalMs;
    }
    r.dropRateBonusBps=Math.max(0,r.dropRateBonusBps);
    return r;
}
/** Crystal MapObject.GetDefencePower + Attacked: uniform AC, subtract after attack multiplier, zero is valid. */
export function crystalPhysicalDamage(attack:number,defense:AttributeRange,multiplierBps:number,roll:()=>number){
    const min=Math.max(0,Math.trunc(defense[0])),max=Math.max(min,Math.trunc(defense[1]));
    const armour=min+Math.floor(roll()*(max-min+1));
    return {amount:Math.max(0,Math.floor(attack*multiplierBps/10000)-armour),critical:false};
}
export function physicalDamage(attack:number,defense:AttributeRange,multiplierBps:number,roll:()=>number){
    const d=rollPhysicalDefense(defense,roll);
    return {amount:Math.floor(Math.max(0,attack*multiplierBps/10000-d)),critical:false};
}
/** Milli-HP times milliseconds: 1,000,000 units produce one whole HP. */
export class HealthRecovery {
    private remainder=0;
    reset(){this.remainder=0;}
    update(hp:number,maxHp:number,rateMilli:number,dtMs:number){
        if(hp<=0||hp>=maxHp){this.reset();return hp;}
        this.remainder+=Math.max(0,finite(rateMilli))*Math.max(0,finite(dtMs));
        const whole=Math.floor(this.remainder/1000000);this.remainder-=whole*1000000;
        const next=Math.min(maxHp,hp+whole);if(next===maxHp)this.reset();return next;
    }
}
export function itemAttributeLines(item:AttributeItem,profile:AttributeProfile){
    const a=itemAttributeBonus(item,profile),lines:string[]=[];
    if(a.attack)lines.push('攻击 '+formatRange(a.attack));
    if(a.luck)lines.push('幸运 +'+a.luck);
    if(a.defense)lines.push('防御 '+formatRange(a.defense));
    if(a.criticalRateBps)lines.push('暴击率 +'+formatCriticalPercent(a.criticalRateBps));
    if(a.criticalDamageBps)lines.push('暴击伤害 +'+formatCriticalPercent(a.criticalDamageBps));
    if(a.maxHp)lines.push('生命值 +'+a.maxHp);
    if(a.hpRegenMilli)lines.push('生命回复 +'+a.hpRegenMilli/1000+'点/秒');
    const points=finite(a.classicAttackSpeedPoints);
    if(profile==='classic'&&points)lines.push('攻击速度 '+(points>0?'+':'')+points+'点');
    if(a.attackSpeedBps)lines.push('攻击速度 +'+formatAffixPercent(a.attackSpeedBps));
    if(a.monsterDamageBonusBps)lines.push('对怪增伤 +'+formatAffixPercent(a.monsterDamageBonusBps));
    if(a.dropRateBonusBps)lines.push('装备爆率 +'+formatPercent(a.dropRateBonusBps));
    return lines;
}
