import type { AttributeRange } from './CharacterAttributes';

const STATS=['attack','defense','maxHp','criticalRateBps','criticalDamageBps','attackSpeedBps'] as const;
export type WeaponAffixStat=typeof STATS[number];
export interface WeaponAffix {stat:WeaponAffixStat;value:number}
export type EquipmentBonusLine=
    | {key:'attack'|'defense';value:AttributeRange}
    | {key:Exclude<WeaponAffixStat,'attack'|'defense'>;value:number};

// Percentages use the same integer basis points as combat. Only the maximum varies by tier.
// Attack speed shares the entire critical-chance roll range, including rounding and tier caps.
type RangeKey=Exclude<WeaponAffixStat,'attackSpeedBps'>;
const rangeKey=(stat:WeaponAffixStat):RangeKey=>stat==='attackSpeedBps'?'criticalRateBps':stat;
const MINIMUM:Record<RangeKey,number>={attack:1,defense:1,maxHp:2,criticalRateBps:50,criticalDamageBps:200};
const STEP:Record<RangeKey,number>={attack:1,defense:1,maxHp:1,criticalRateBps:10,criticalDamageBps:100};
const MAXIMUM:Record<string,Record<RangeKey,number>>={
    '入门':{attack:1, defense:1, maxHp:4,   criticalRateBps:70,  criticalDamageBps:300},
    '成长':{attack:2, defense:2, maxHp:14,  criticalRateBps:100, criticalDamageBps:400},
    '进阶':{attack:4, defense:3, maxHp:30,  criticalRateBps:140, criticalDamageBps:500},
    '名器':{attack:7, defense:5, maxHp:55,  criticalRateBps:180, criticalDamageBps:600},
    '王者':{attack:11,defense:7, maxHp:85,  criticalRateBps:240, criticalDamageBps:800},
    '天龙':{attack:16,defense:10,maxHp:120, criticalRateBps:300, criticalDamageBps:1000},
};

export function rollWeaponAffixes(tier:string,random:()=>number,existingLines=0):WeaponAffix[]{
    const maximum=MAXIMUM[tier];
    if(!maximum)throw new Error('武器品阶缺少附加属性配置');
    const roll=random();
    const count=roll<0.4?0:roll<0.7?1:roll<0.9?2:3;
    const affixes:WeaponAffix[]=[];
    // An existing legacy bonus occupies its own line even if the new count roll is zero.
    for(let i=existingLines;i<count;i++){
        const stat=STATS[Math.floor(random()*STATS.length)];
        const key=rangeKey(stat);
        const steps=(maximum[key]-MINIMUM[key])/STEP[key];
        const value=MINIMUM[key]+STEP[key]*Math.floor(random()*(steps+1));
        affixes.push({stat,value});
    }
    return affixes;
}

export function validWeaponAffixes(value:unknown,tier:string,existingLines:number):boolean{
    const maximum=MAXIMUM[tier];
    return !!maximum&&Array.isArray(value)&&value.length+existingLines<=3&&value.every(line=>{
        if(!line||!STATS.includes(line.stat))return false;
        const key=rangeKey(line.stat);
        return Number.isSafeInteger(line.value)&&line.value>=MINIMUM[key]&&line.value<=maximum[key]
            &&(line.value-MINIMUM[key])%STEP[key]===0;
    });
}

export function weaponAffixLine({stat,value}:WeaponAffix):EquipmentBonusLine{
    if(stat==='attack')return {key:stat,value:[value,value]};
    if(stat==='defense')return {key:stat,value:[Math.ceil(value/2),value]};
    return {key:stat,value};
}
