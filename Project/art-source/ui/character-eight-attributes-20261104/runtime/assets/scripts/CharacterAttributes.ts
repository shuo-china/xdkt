/** Project rules, not official Mir parameters. Rates are integer basis points. */
export const ATTRIBUTE_REVISION='character-eight-attributes-20261104';
export type AttributeProfile='legacy'|'classic';
export type AttributeRange=[number,number];
export interface AttributeBonus {
    maxHp?:number; hpRegenMilli?:number; attack?:AttributeRange; defense?:AttributeRange;
    attackSpeedBps?:number; classicAttackSpeedPoints?:number;
    criticalRateBps?:number; criticalDamageBps?:number; dropRateBonusBps?:number;
}
export interface CharacterAttributes {
    maxHp:number; hpRegenMilli:number; attackRange:AttributeRange; defenseRange:AttributeRange;
    attackSpeedBps:number; criticalRateBps:number; criticalDamageBps:number; dropRateBonusBps:number;
}
export interface AttributeItem {id?:string; kind?:string; attack?:AttributeRange|null; attributes?:AttributeBonus}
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
    if(profile==='legacy')return {attack:item.attack||undefined};
    return {...INITIAL_ITEM_BONUSES[item.id||''],...item.attributes,attack:item.attributes?.attack??item.attack??undefined};
}
export function resolveAttributes(items:AttributeItem[],profile:AttributeProfile='classic'):CharacterAttributes {
    const r:CharacterAttributes={maxHp:profile==='classic'?19:200,hpRegenMilli:0,
        attackRange:profile==='classic'?[1,1]:[30,30],defenseRange:[0,0],attackSpeedBps:10000,
        criticalRateBps:0,criticalDamageBps:15000,dropRateBonusBps:0};
    for(const item of items){
        if(!item)continue;const a=itemAttributeBonus(item,profile);
        for(const key of ['maxHp','hpRegenMilli','criticalRateBps','criticalDamageBps','dropRateBonusBps'] as const)r[key]+=finite(a[key]);
        r.attackSpeedBps+=finite(a.attackSpeedBps)+finite(a.classicAttackSpeedPoints)*500;
        for(const [source,target] of [['attack','attackRange'],['defense','defenseRange']] as const){
            const v=a[source];if(v){r[target][0]+=finite(v[0]);r[target][1]+=finite(v[1]);}
        }
    }
    for(const key of ['attackRange','defenseRange'] as const){const [a,b]=r[key];r[key]=[Math.max(0,Math.min(a,b)),Math.max(0,Math.max(a,b))];}
    r.maxHp=Math.max(1,r.maxHp);r.hpRegenMilli=Math.max(0,r.hpRegenMilli);
    r.attackSpeedBps=bound(r.attackSpeedBps,1000,20000);r.criticalRateBps=bound(r.criticalRateBps,0,10000);
    r.criticalDamageBps=Math.max(10000,r.criticalDamageBps);r.dropRateBonusBps=Math.max(0,r.dropRateBonusBps);
    return r;
}
export function physicalDamage(attack:number,defense:AttributeRange,multiplierBps:number,criticalRateBps:number,criticalDamageBps:number,roll:()=>number){
    const d=defense[0]+Math.floor(roll()*(defense[1]-defense[0]+1));
    const critical=roll()*10000<bound(criticalRateBps,0,10000);
    return {amount:Math.max(1,Math.floor((attack*multiplierBps/10000-d)*(critical?criticalDamageBps/10000:1))),critical};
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
    const speed=finite(a.attackSpeedBps)+finite(a.classicAttackSpeedPoints)*500;
    if(speed)lines.push('攻击速度 +'+formatPercent(speed));
    if(a.criticalRateBps)lines.push('暴击率 +'+formatPercent(a.criticalRateBps));
    if(a.criticalDamageBps)lines.push('暴击伤害 +'+formatPercent(a.criticalDamageBps));
    if(a.dropRateBonusBps)lines.push('装备爆率 +'+formatPercent(a.dropRateBonusBps));
    return lines;
}
