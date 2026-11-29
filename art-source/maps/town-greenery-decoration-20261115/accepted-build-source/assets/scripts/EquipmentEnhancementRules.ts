/** Unbounded progression formulas. Currency and projected attributes stay exact integers. */
export interface EnhancementRules {
    version:2;maxLevel:null;attributeBonusBpsPerLevel:number;
    successBaseWeight:number;successLevelWeight:number;
    goldGrowthOffset:number;goldRoundingUnit:number;yuanbaoFreeTargetLevels:number;yuanbaoGoldScale:number;
    failureLevelLoss:1;minimumLevel:0;failureConsumesCost:true;
    baseCosts:{tier:string;kind:string;gold:number}[];
}
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
function safe(n:bigint){
    if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('强化数值超出可保存范围');
    return Number(n);
}
const ceilDivide=(n:bigint,d:bigint)=>(n+d-BigInt(1))/d;
export function validateEnhancementRules(r:EnhancementRules){
    if(!r||r.version!==2||r.maxLevel!==null||r.failureLevelLoss!==1||r.minimumLevel!==0||r.failureConsumesCost!==true
        ||![r.attributeBonusBpsPerLevel,r.successBaseWeight,r.successLevelWeight,r.goldGrowthOffset,r.goldRoundingUnit,r.yuanbaoFreeTargetLevels,r.yuanbaoGoldScale].every(positive)
        ||!Array.isArray(r.baseCosts)||!r.baseCosts.length||r.baseCosts.some(v=>!positive(v.gold)))throw new Error('强化规则配置无效');
    if(new Set(r.baseCosts.map(v=>v.tier+'|'+v.kind)).size!==r.baseCosts.length)throw new Error('强化基础费用重复');
}
export function enhancedAttribute(base:number,level:number,r:EnhancementRules){
    if(!whole(base)||!whole(level))throw new Error('装备属性或强化等级无效');
    // Integer division is floor: always derive from the original base, never from a rounded prior level.
    return safe(BigInt(base)*(BigInt(10000)+BigInt(r.attributeBonusBpsPerLevel)*BigInt(level))/BigInt(10000));
}
export function enhancementTerms(r:EnhancementRules,tier:string,kind:string,level:number){
    if(!whole(level)||!Number.isSafeInteger(level+1))throw new Error('强化等级超出可保存范围');
    const base=r.baseCosts.find(v=>v.tier===tier&&v.kind===kind);if(!base)throw new Error('强化基础费用未配置');
    const l=BigInt(level),offset=BigInt(r.goldGrowthOffset),unit=BigInt(r.goldRoundingUnit),gold=BigInt(base.gold);
    const yuanLevel=BigInt(Math.max(0,level+1-r.yuanbaoFreeTargetLevels));
    return {fromLevel:level,toLevel:level+1,failureLevel:Math.max(0,level-r.failureLevelLoss),
        gold:safe(ceilDivide(gold*(offset+l)*(offset+l),offset*offset*unit)*unit),
        yuanbao:safe(ceilDivide(gold*yuanLevel*yuanLevel,BigInt(r.yuanbaoGoldScale))),
        successChance:r.successBaseWeight/(r.successBaseWeight+r.successLevelWeight*level),
        attributeBonusBpsPerLevel:r.attributeBonusBpsPerLevel};
}
export function successChanceText(chance:number){
    const percent=chance*100;
    if(percent<0.01)return '<0.01%';
    return Number(percent.toFixed(2))+'%';
}
