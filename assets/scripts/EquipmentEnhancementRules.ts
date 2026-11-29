/** Unbounded progression formulas. Currency and projected attributes stay exact integers. */
export interface EnhancementRules {
    version:2;maxLevel:null;attributeBonusBpsPerLevel:number;
    successBaseWeight:number;successLevelWeight:number;successFloorBps?:number;
    highLevel?:{firstTargetLevel:number;successChanceBps:number[];extraDiamondCoefficient:number;firstCostTarget?:number;extraGold?:number[];extraDiamonds?:number[];extraGoldGrowth?:number;extraGoldCoefficient?:number;extraDiamondGrowth?:number};
    goldGrowthOffset:number;goldRoundingUnit:number;yuanbaoFreeTargetLevels:number;yuanbaoGoldScale:number;
    failureLevelLoss:1;minimumLevel:0;failureConsumesCost:true;
    baseCosts:{tier:string;kind:string;gold:number}[];
}
// Old version-2 configurations retain the approved floor without a save migration.
export const DEFAULT_ENHANCEMENT_SUCCESS_FLOOR_BPS=5000;
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
function safe(n:bigint){
    if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('强化数值超出可保存范围');
    return Number(n);
}
const ceilDivide=(n:bigint,d:bigint)=>(n+d-BigInt(1))/d;
function baseSuccessChance(r:EnhancementRules,level:number){
    return Math.max((r.successFloorBps??DEFAULT_ENHANCEMENT_SUCCESS_FLOOR_BPS)/10000,
        r.successBaseWeight/(r.successBaseWeight+r.successLevelWeight*level));
}
export function validateEnhancementRules(r:EnhancementRules){
    if(!r||r.version!==2||r.maxLevel!==null||r.failureLevelLoss!==1||r.minimumLevel!==0||r.failureConsumesCost!==true
        ||![r.attributeBonusBpsPerLevel,r.successBaseWeight,r.successLevelWeight,r.goldGrowthOffset,r.goldRoundingUnit,r.yuanbaoFreeTargetLevels,r.yuanbaoGoldScale].every(positive)
        ||!Array.isArray(r.baseCosts)||!r.baseCosts.length||r.baseCosts.some(v=>!positive(v.gold)))throw new Error('强化规则配置无效');
    const floor=r.successFloorBps??DEFAULT_ENHANCEMENT_SUCCESS_FLOOR_BPS;
    if(!Number.isSafeInteger(floor)||floor<5000||floor>10000)throw new Error('强化成功率下限无效');
    const high=r.highLevel;
    if(high!==undefined){
        if(!high||!positive(high.firstTargetLevel)||high.firstTargetLevel<2||!whole(high.extraDiamondCoefficient)
            ||!Array.isArray(high.successChanceBps)||!high.successChanceBps.length)throw new Error('高阶强化配置无效');
        if(high.extraGold!==undefined||high.extraDiamonds!==undefined){
            const start=high.firstCostTarget??high.firstTargetLevel;
            if(!positive(start)||start>high.firstTargetLevel
                ||![high.extraGoldGrowth??0,high.extraGoldCoefficient??0,high.extraDiamondGrowth??0].every(whole)
                ||!Array.isArray(high.extraGold)||!high.extraGold.length||!Array.isArray(high.extraDiamonds)
                ||high.extraGold.length!==high.extraDiamonds.length||start+high.extraGold.length>high.firstTargetLevel+high.successChanceBps.length
                ||!high.extraGold.every(whole)||!high.extraDiamonds.every(whole))throw new Error('高阶强化费用无效');
        }
        let previous=baseSuccessChance(r,high.firstTargetLevel-2);
        for(const bps of high.successChanceBps){
            if(!positive(bps)||bps/10000>previous)throw new Error('高阶强化成功率无效');
            previous=bps/10000;
        }
    }
    if(new Set(r.baseCosts.map(v=>v.tier+'|'+v.kind)).size!==r.baseCosts.length)throw new Error('强化基础费用重复');
}
function proportionalGain(base:number,level:number,r:EnhancementRules){
    if(!whole(base)||!whole(level))throw new Error('装备属性或强化等级无效');
    return BigInt(base)*BigInt(r.attributeBonusBpsPerLevel)*BigInt(level)/BigInt(10000);
}
export function enhancedAttribute(base:number,level:number,r:EnhancementRules,flatBonus=0){
    if(!whole(flatBonus))throw new Error('装备属性或强化等级无效');
    const percentageGain=proportionalGain(base,level,r);
    const levels=BigInt(level);
    // Positive attack, defense and health gain at least one point per level before flat drop bonuses.
    const gain=base>0 && percentageGain<levels ? levels : percentageGain;
    return safe(BigInt(base)+gain+BigInt(flatBonus));
}
export function enhancementTerms(r:EnhancementRules,tier:string,kind:string,level:number){
    if(!whole(level)||!Number.isSafeInteger(level+1))throw new Error('强化等级超出可保存范围');
    const base=r.baseCosts.find(v=>v.tier===tier&&v.kind===kind);if(!base)throw new Error('强化基础费用未配置');
    const l=BigInt(level),offset=BigInt(r.goldGrowthOffset),unit=BigInt(r.goldRoundingUnit),gold=BigInt(base.gold);
    const toLevel=level+1,high=r.highLevel;
    const yuanLevel=BigInt(Math.max(0,toLevel-r.yuanbaoFreeTargetLevels));
    let diamonds=ceilDivide(gold*yuanLevel*yuanLevel,BigInt(r.yuanbaoGoldScale));
    let extraGold=BigInt(0);
    let successChance=baseSuccessChance(r,level);
    if(high){
        const index=toLevel-high.firstTargetLevel;
        if(index>=0)successChance=high.successChanceBps[Math.min(index,high.successChanceBps.length-1)]/10000;
        const costIndex=toLevel-(high.firstCostTarget??high.firstTargetLevel);
        if(high.extraGold&&costIndex>=0){
            const last=high.extraGold.length-1,band=Math.min(costIndex,last);
            const beyond=BigInt(Math.max(0,costIndex-last));
            extraGold=BigInt(high.extraGold[band])+BigInt(high.extraGoldGrowth??0)*beyond+BigInt(high.extraGoldCoefficient??0)*beyond*beyond;
            diamonds+=BigInt(high.extraDiamonds[band])+BigInt(high.extraDiamondGrowth??0)*beyond+BigInt(high.extraDiamondCoefficient)*beyond*beyond;
        }else if(!high.extraGold&&index>=0){
            const step=BigInt(index+1);
            diamonds+=BigInt(high.extraDiamondCoefficient)*step*step;
        }
    }
    return {fromLevel:level,toLevel,failureLevel:Math.max(0,level-r.failureLevelLoss),
        gold:safe(ceilDivide(gold*(offset+l)*(offset+l),offset*offset*unit)*unit+extraGold),
        yuanbao:safe(diamonds),successChance,attributeBonusBpsPerLevel:r.attributeBonusBpsPerLevel};
}
export function successChanceText(chance:number){
    return Math.round(chance*100)+'%';
}
