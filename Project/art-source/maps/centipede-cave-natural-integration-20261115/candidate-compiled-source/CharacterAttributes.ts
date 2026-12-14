import { WARRIOR_RULE_REVISION, warriorBaseStats, normalAttackIntervalMs, rollPhysicalDefense } from './WarriorProgression';
/** Project rules, not official Mir parameters. Rates are integer basis points. */
export const ATTRIBUTE_REVISION=WARRIOR_RULE_REVISION;
export type AttributeProfile='legacy'|'classic';
export type AttributeRange=[number,number];
export interface AttributeBonus {
    maxHp?:number; hpRegenMilli?:number; attack?:AttributeRange; defense?:AttributeRange;
    attackSpeedBps?:number; classicAttackSpeedPoints?:number;
    criticalRateBps?:number; criticalDamageBps?:number; dropRateBonusBps?:number;
}
export interface CharacterAttributes {
    maxHp:number; hpRegenMilli:number; attackRange:AttributeRange; defenseRange:AttributeRange;
    attackSpeedBps:number; attackSpeedPoints:number; attackIntervalMs:number;
    criticalRateBps:number; criticalDamageBps:number; dropRateBonusBps:number;
}
export interface AttributeItem {id?:string; kind?:string; attack?:AttributeRange|null; attributes?:AttributeBonus;economyItem?:boolean}
export const ATTRIBUTE_KEYS=['maxHp','hpRegen','attackSpeed','attack','defense','critical','criticalDamage','dropRate'] as const;
const INITIAL_ITEM_BONUSES:Record<string,AttributeBonus>={
    'outfit-cloth-male-items-8x-20261030':{defense:[2,2]},
    'recovery-stone-tier-01-20261104':{hpRegenMilli:200},
};
const finite=(n:number|undefined)=>Number.isFinite(n)?Math.trunc(n!):0;
export const bound=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export const formatRange=(v:AttributeRange)=>v.join('–');
export const formatPercent=(bps:number)=>Number((bps/100).toFixed(2))+'%';
export function itemAttributeBonus(item:AttributeItem,profile:AttributeProfile):AttributeBonus {
    if(profile==='legacy'&&!item.economyItem)return {attack:item.attack||undefined};
    return {...INITIAL_ITEM_BONUSES[item.id||''],...item.attributes,attack:item.attributes?.attack??item.attack??undefined};
}
export function resolveAttributes(items:AttributeItem[],profile:AttributeProfile='classic',level=1):CharacterAttributes {
    const base=warriorBaseStats(level);
    const r:CharacterAttributes={maxHp:profile==='classic'?base.maxHp:200,hpRegenMilli:0,
        attackRange:profile==='classic'?base.attack:[30,30],defenseRange:profile==='classic'?base.defense:[0,0],attackSpeedBps:10000,
        attackSpeedPoints:0,attackIntervalMs:1000,
        criticalRateBps:0,criticalDamageBps:15000,dropRateBonusBps:0};
    for(const item of items){
        if(!item)continue;const a=itemAttributeBonus(item,profile);
        for(const key of ['maxHp','hpRegenMilli','criticalRateBps','criticalDamageBps','dropRateBonusBps'] as const)r[key]+=finite(a[key]);
        r.attackSpeedPoints+=finite(a.classicAttackSpeedPoints);
        if(profile==='legacy')r.attackSpeedBps+=finite(a.attackSpeedBps);
        for(const [source,target] of [['attack','attackRange'],['defense','defenseRange']] as const){
            const v=a[source];if(v){r[target][0]+=item.economyItem?v[0]:finite(v[0]);r[target][1]+=item.economyItem?v[1]:finite(v[1]);}
        }
    }
    const cap=profile==='classic'?255:Infinity;
    for(const key of ['attackRange','defenseRange'] as const){const [a,b]=r[key];r[key]=[bound(Math.min(a,b),0,cap),bound(Math.max(a,b),0,cap)];}
    r.maxHp=bound(r.maxHp,1,profile==='classic'?65535:Infinity);r.hpRegenMilli=Math.max(0,r.hpRegenMilli);
    if(profile==='classic'){
        r.attackIntervalMs=normalAttackIntervalMs(level,r.attackSpeedPoints);
        // Compatibility projection for animation only; the authoritative combat gate remains milliseconds.
        r.attackSpeedBps=10000000/r.attackIntervalMs;
    }else r.attackSpeedBps=bound(r.attackSpeedBps,1000,20000);
    r.criticalRateBps=bound(r.criticalRateBps,0,10000);
    r.criticalDamageBps=Math.max(10000,r.criticalDamageBps);r.dropRateBonusBps=Math.max(0,r.dropRateBonusBps);
    return r;
}
export function physicalDamage(attack:number,defense:AttributeRange,multiplierBps:number,criticalRateBps:number,criticalDamageBps:number,roll:()=>number){
    const d=rollPhysicalDefense(defense,roll);
    const critical=roll()*10000<bound(criticalRateBps,0,10000);
    return {amount:Math.floor(Math.max(0,attack*multiplierBps/10000-d)*(critical?criticalDamageBps/10000:1)),critical};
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
    if(a.defense)lines.push('防御 '+formatRange(a.defense));
    if(a.maxHp)lines.push('生命值 +'+a.maxHp);
    if(a.hpRegenMilli)lines.push('生命回复 +'+a.hpRegenMilli/1000+'点/秒');
    const points=finite(a.classicAttackSpeedPoints);
    if(profile==='classic'&&points)lines.push('攻击速度 '+(points>0?'+':'')+points+'点');
    if(profile==='legacy'&&a.attackSpeedBps)lines.push('攻击速度 +'+formatPercent(a.attackSpeedBps));
    if(a.criticalRateBps)lines.push('暴击率 +'+formatPercent(a.criticalRateBps));
    if(a.criticalDamageBps)lines.push('暴击伤害 +'+formatPercent(a.criticalDamageBps));
    if(a.dropRateBonusBps)lines.push('装备爆率 +'+formatPercent(a.dropRateBonusBps));
    return lines;
}
