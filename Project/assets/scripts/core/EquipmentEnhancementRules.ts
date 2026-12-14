export interface EnhancementRules {
    version:3;maxLevel:null;attributeBonusBpsPerLevel:number;
    goldAtPlusOne:number;goldPerLevel:number;diamondsPerLevel:number;
    /** Indexed by the current level. The last entry also applies above the table. */
    successChanceBps:number[];
    failureLevelLoss:1;minimumLevel:0;failureConsumesCost:true;
}

const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const WEAPON_ATTACK_MAX_PER_LEVEL=1;
const hasBigInt=typeof BigInt==='function';
function safe(n:bigint){
    if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('强化数值超出可保存范围');
    return Number(n);
}
function safeNumber(n:number){
    if(!Number.isSafeInteger(n)||n<0)throw new Error('强化数值超出可保存范围');
    return n;
}
export function validateEnhancementRules(r:EnhancementRules){
    if(!r||r.version!==3||r.maxLevel!==null||r.failureLevelLoss!==1||r.minimumLevel!==0||r.failureConsumesCost!==true
        ||![r.attributeBonusBpsPerLevel,r.goldAtPlusOne,r.goldPerLevel,r.diamondsPerLevel].every(positive))
        throw new Error('强化规则配置无效');
    const rates=r.successChanceBps;
    if(!Array.isArray(rates)||!rates.length||rates[0]!==10000||rates.some((bps,i)=>!positive(bps)||(i>0&&bps>rates[i-1])))
        throw new Error('强化成功率配置无效');
}
function validateAttributeInputs(base:number,level:number,flatBonus:number){
    if(!whole(base)||!whole(level)||!whole(flatBonus))throw new Error('装备属性或强化等级无效');
}
/** Project the percentage bonus on non-weapon equipment enhanced in older saves. */
export function enhancedAttribute(base:number,level:number,r:EnhancementRules,flatBonus=0){
    validateAttributeInputs(base,level,flatBonus);
    if(!hasBigInt){
        const growthPerLevel=Math.floor((base*r.attributeBonusBpsPerLevel+9999)/10000);
        return safeNumber(base+growthPerLevel*level+flatBonus);
    }
    const point=BigInt(10000);
    const scaledPerLevel=BigInt(base)*BigInt(r.attributeBonusBpsPerLevel);
    const growthPerLevel=(scaledPerLevel+point-BigInt(1))/point;
    return safe(BigInt(base)+growthPerLevel*BigInt(level)+BigInt(flatBonus));
}
export function enhancedWeaponAttackMaximum(base:number,level:number,flatBonus=0){
    validateAttributeInputs(base,level,flatBonus);
    if(!hasBigInt)return safeNumber(base+level*WEAPON_ATTACK_MAX_PER_LEVEL+flatBonus);
    return safe(BigInt(base)+BigInt(level)*BigInt(WEAPON_ATTACK_MAX_PER_LEVEL)+BigInt(flatBonus));
}
export function enhancementTerms(r:EnhancementRules,level:number){
    if(!whole(level)||!Number.isSafeInteger(level+1))throw new Error('强化等级超出可保存范围');
    if(!hasBigInt){
        return {
            fromLevel:level,toLevel:level+1,failureLevel:Math.max(r.minimumLevel,level-r.failureLevelLoss),
            gold:safeNumber(r.goldAtPlusOne+r.goldPerLevel*level),
            yuanbao:safeNumber(r.diamondsPerLevel*level),
            successChance:r.successChanceBps[Math.min(level,r.successChanceBps.length-1)]/10000,
            attackMaxPerLevel:WEAPON_ATTACK_MAX_PER_LEVEL,
        };
    }
    const current=BigInt(level);
    return {
        fromLevel:level,toLevel:level+1,failureLevel:Math.max(r.minimumLevel,level-r.failureLevelLoss),
        gold:safe(BigInt(r.goldAtPlusOne)+BigInt(r.goldPerLevel)*current),
        yuanbao:safe(BigInt(r.diamondsPerLevel)*current),
        successChance:r.successChanceBps[Math.min(level,r.successChanceBps.length-1)]/10000,
        attackMaxPerLevel:WEAPON_ATTACK_MAX_PER_LEVEL,
    };
}
export function successChanceText(chance:number){
    return Math.round(chance*10000)/100+'%';
}
