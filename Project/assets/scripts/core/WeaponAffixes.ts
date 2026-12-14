import type { AttributeRange } from './CharacterAttributes';

const STATS=['attack','defense','maxHp','criticalRateBps','criticalDamageBps','attackSpeedBps','monsterDamageBonusBps'] as const;
export type WeaponAffixStat=typeof STATS[number];
export interface WeaponAffix {stat:WeaponAffixStat;value:number}
export type EquipmentAffix=WeaponAffix|{stat:'attack';value:AttributeRange}|{stat:'defense';value:AttributeRange};
export type EquipmentBonusLine=
    | {key:'attack'|'defense';value:AttributeRange}
    | {key:Exclude<WeaponAffixStat,'attack'|'defense'>;value:number};

// Percentages use the same integer basis points as combat. Only the maximum varies by tier.
// Attack speed shares the entire critical-chance roll range, including rounding and tier caps.
type RangeKey=Exclude<WeaponAffixStat,'attackSpeedBps'>;
const rangeKey=(stat:WeaponAffixStat):RangeKey=>stat==='attackSpeedBps'?'criticalRateBps':stat;
const MINIMUM:Record<RangeKey,number>={attack:1,defense:1,maxHp:2,criticalRateBps:50,criticalDamageBps:200,monsterDamageBonusBps:50};
const STEP:Record<RangeKey,number>={attack:1,defense:1,maxHp:1,criticalRateBps:10,criticalDamageBps:100,monsterDamageBonusBps:10};
const MAXIMUM:Record<string,Record<RangeKey,number>>={
    '入门':{attack:2, defense:1, maxHp:4,   criticalRateBps:70,  criticalDamageBps:300, monsterDamageBonusBps:100},
    '成长':{attack:4, defense:2, maxHp:14,  criticalRateBps:100, criticalDamageBps:400, monsterDamageBonusBps:150},
    '进阶':{attack:8, defense:3, maxHp:30,  criticalRateBps:140, criticalDamageBps:500, monsterDamageBonusBps:200},
    '名器':{attack:12,defense:5, maxHp:55,  criticalRateBps:180, criticalDamageBps:600, monsterDamageBonusBps:300},
    '王者':{attack:16,defense:7, maxHp:85,  criticalRateBps:240, criticalDamageBps:800, monsterDamageBonusBps:400},
    '天龙':{attack:20,defense:10,maxHp:120, criticalRateBps:300, criticalDamageBps:1000,monsterDamageBonusBps:500},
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

export function weaponAffixLine({stat,value}:EquipmentAffix,currentMonsterDamage=false):EquipmentBonusLine{
    if(stat==='attack')return {key:stat,value:typeof value==='number'?[value,value]:[...value]};
    if(stat==='defense')return {key:stat,value:typeof value==='number'?[Math.ceil(value/2),value]:[...value]};
    // Historic saves retain their original validated encoding. Display and combat share this conversion.
    return {key:stat==='monsterDamageBonusBps'&&!currentMonsterDamage?'attackSpeedBps':stat,value};
}

// These limits apply to newly dropped equipment. Saved weaponAffixes retain their original contract.
type AffixBand = readonly [number,number];
export const EQUIPMENT_AFFIX_BANDS:Record<string,readonly AffixBand[]>={
    '入门':[[1,2],[1,2],[3,8],[30,60],[200,300],[50,120],[50,120]],
    '成长':[[1,3],[1,3],[6,18],[40,100],[200,400],[70,170],[70,170]],
    '进阶':[[2,5],[2,4],[15,35],[60,150],[300,500],[100,250],[100,250]],
    '名器':[[3,7],[2,6],[25,60],[90,200],[300,700],[140,340],[140,340]],
    '王者':[[4,10],[3,8],[40,90],[110,240],[400,800],[170,420],[170,420]],
    '天龙':[[5,12],[4,11],[55,120],[140,300],[500,1000],[200,500],[200,500]],
};
// Preserve the percentage floors used to validate equipment awarded before the rebalance.
const previousPercentMinimums:Record<string,Partial<Record<WeaponAffixStat,number>>>={
    '入门':{criticalRateBps:20,criticalDamageBps:100,attackSpeedBps:30,monsterDamageBonusBps:30},
    '成长':{criticalRateBps:30,criticalDamageBps:100,attackSpeedBps:40,monsterDamageBonusBps:40},
    '进阶':{criticalRateBps:50,criticalDamageBps:200,attackSpeedBps:60,monsterDamageBonusBps:60},
    '名器':{criticalRateBps:70,criticalDamageBps:200,attackSpeedBps:80,monsterDamageBonusBps:80},
    '王者':{criticalRateBps:90,criticalDamageBps:300,attackSpeedBps:100,monsterDamageBonusBps:100},
    '天龙':{criticalRateBps:110,criticalDamageBps:400,attackSpeedBps:120,monsterDamageBonusBps:120},
};
export function equipmentAffixBand(tier:string,stat:WeaponAffixStat){
    const [min,max]=EQUIPMENT_AFFIX_BANDS[tier][STATS.indexOf(stat)];
    return {min,max,step:STEP[rangeKey(stat)]};
}
export const EQUIPMENT_AFFIX_COUNT_THRESHOLDS=[.52,.89,.99] as const;

export function rollEquipmentAffixes(tier:string,random:()=>number):EquipmentAffix[]{
    const draw=random();
    const count=EQUIPMENT_AFFIX_COUNT_THRESHOLDS.filter(limit=>draw>=limit).length;
    const pool:WeaponAffixStat[]=[...STATS],lines:EquipmentAffix[]=[];
    for(let i=0;i<count;i++){
        const index=Math.floor(random()*pool.length);
        const [stat]=pool.splice(index,1);
        const {min,max,step}=equipmentAffixBand(tier,stat);
        const rollValue=()=>min+step*Math.floor(random()*((max-min)/step+1));
        const value=rollValue();
        if(stat==='attack'){
            const other=rollValue();
            lines.push({stat,value:[Math.min(value,other),Math.max(value,other)]});
        }else{
            lines.push({stat,value});
        }
    }
    return lines;
}
export function validEquipmentAffixes(value:unknown,tier:string){
    if(tier==='特戒')return Array.isArray(value)&&value.length===0;
    if(!Array.isArray(value)||value.length>3||!EQUIPMENT_AFFIX_BANDS[tier])return false;
    return value.every(line=>{
        if(!line||!STATS.includes(line.stat))return false;
        const {min,max,step}=equipmentAffixBand(tier,line.stat);
        const withinBand=(points:unknown,floor:number)=>typeof points==='number'
            &&Number.isSafeInteger(points)&&points>=floor&&points<=max&&(points-floor)%step===0;
        if(Array.isArray(line.value)){
            const [low,high]=line.value;
            return line.stat==='attack'&&line.value.length===2&&withinBand(low,min)&&withinBand(high,min)&&low<=high;
        }
        // Older scalar drops could roll an off-slot attribute from a band scaled to 60%.
        const previousMin=previousPercentMinimums[tier]?.[line.stat]??min;
        const savedMin=Math.max(step,Math.round(previousMin*.6/step)*step);
        return withinBand(line.value,savedMin);
    })&&new Set(value.map(line=>line.stat)).size===value.length;
}

/** Slot-based V2 rules, retained for equipment already in saves. */
type DropSlot='weapon'|'outfit'|'necklace'|'bracelet'|'ring'|'bloodstone';
export type DropAffixItem={tier:string;kind:DropSlot;attack:AttributeRange|null;attributes?:{attack?:AttributeRange;defense?:AttributeRange}};
type PercentAffix='criticalRateBps'|'criticalDamageBps'|'monsterDamageBonusBps'|'attackSpeedBps';
type DropAffixStat='attack'|'defense'|PercentAffix;
export type DropAffix={stat:'attack';value:AttributeRange}|{stat:'defense';value:AttributeRange}|{stat:PercentAffix;value:number};
type AffixGroup=DropAffixStat|'critical';
type DropTierCaps={range:number;criticalRateBps:number;criticalDamageBps:number;monsterDamageBonusBps:number;attackSpeedBps:number};
const dropCaps=(range:number,criticalRateBps:number,criticalDamageBps:number,combatBps:number):DropTierCaps=>
    ({range,criticalRateBps,criticalDamageBps,monsterDamageBonusBps:combatBps,attackSpeedBps:combatBps});
export const DROP_AFFIX_CAPS:Readonly<Record<string,DropTierCaps>>={
    '入门':dropCaps(1,100,260,160),
    '成长':dropCaps(2,130,340,210),
    '进阶':dropCaps(2,160,430,260),
    '名器':dropCaps(3,200,520,320),
    '王者':dropCaps(3,260,700,400),
    '天龙':dropCaps(4,300,800,500),
};
export const DROP_AFFIX_COUNT_THRESHOLDS=[.60,.84,.96] as const;
const pureDefense=(item:DropAffixItem)=>item.kind==='bracelet'
    &&!(item.attributes?.attack??item.attack)?.some(n=>n>0)&&!!item.attributes?.defense?.some(n=>n>0);
function dropAffixPool(item:DropAffixItem):AffixGroup[]{
    switch(item.kind){
    case 'weapon':case 'necklace':return ['attack','critical','monsterDamageBonusBps','attackSpeedBps'];
    case 'outfit':return ['defense','monsterDamageBonusBps','attackSpeedBps'];
    case 'bracelet':return pureDefense(item)?['defense','monsterDamageBonusBps','attackSpeedBps']:['attack','defense','attackSpeedBps'];
    case 'ring':return ['attack','defense','criticalRateBps'];
    default:return [];
    }
}
export function dropAffixBand(item:DropAffixItem,stat:DropAffixStat){
    const caps=Object.prototype.hasOwnProperty.call(DROP_AFFIX_CAPS,item.tier)?DROP_AFFIX_CAPS[item.tier]:undefined;
    if(!caps)throw new Error('装备品阶缺少掉落词条配置');
    if(stat==='attack'||stat==='defense'){
        const main=(item.kind==='weapon'&&stat==='attack')||(item.kind==='outfit'&&stat==='defense');
        return {min:0,max:main?caps.range:1,step:1};
    }
    const max=caps[stat];
    return {min:10*Math.ceil(max/20),max,step:10};
}
export function rollDropAffixes(item:DropAffixItem,random:()=>number):DropAffix[]{
    const pool=dropAffixPool(item),lines:DropAffix[]=[];
    if(!pool.length)return lines;
    const draw=random();
    const count=DROP_AFFIX_COUNT_THRESHOLDS.filter(limit=>draw>=limit).length;
    for(let n=0;n<count;n++){
        const [group]=pool.splice(Math.floor(random()*pool.length),1);
        const stat=group==='critical'?(random()<.5?'criticalRateBps':'criticalDamageBps'):group;
        const {min,max,step}=dropAffixBand(item,stat);
        lines.push(rollDropAffixLine(stat,min,max,step,random));
    }
    return lines;
}
export function validDropAffixes(value:unknown,item:DropAffixItem):value is DropAffix[]{
    if(!Array.isArray(value)||value.length>3||!Object.prototype.hasOwnProperty.call(DROP_AFFIX_CAPS,item.tier))return false;
    const pool=dropAffixPool(item),groups=new Set<AffixGroup>();
    return value.every(line=>{
        if(!line||typeof line!=='object')return false;
        const stat:DropAffixStat=line.stat;
        const group=pool.includes('critical')&&(stat==='criticalRateBps'||stat==='criticalDamageBps')?'critical':stat;
        if(!pool.includes(group)||groups.has(group))return false;
        groups.add(group);
        const {min,max,step}=dropAffixBand(item,stat);
        return validDropAffixLine(line,min,max,step);
    });
}

function rollDropAffixLine(stat:DropAffixStat,min:number,max:number,step:number,random:()=>number):DropAffix{
    if(stat==='attack'||stat==='defense'){
        const radix=max+1;
        // Uniform ordered pairs except (0,0), equivalent to two fair rolls and rerolling (0,0).
        const pair=1+Math.floor(random()*(radix*radix-1));
        const a=Math.floor(pair/radix),b=pair%radix;
        const value:AttributeRange=[Math.min(a,b),Math.max(a,b)];
        return {stat,value};
    }
    return {stat,value:min+step*Math.floor(random()*((max-min)/step+1))};
}
function validDropAffixLine(line:DropAffix,min:number,max:number,step:number){
    const inBand=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max&&(n-min)%step===0;
    if(line.stat==='attack'||line.stat==='defense'){
        return Array.isArray(line.value)&&line.value.length===2&&inBand(line.value[0])&&inBand(line.value[1])
            &&line.value[0]<=line.value[1]&&line.value[1]>0;
    }
    return inBand(line.value);
}

const SHARED_DROP_AFFIX_POOL:readonly DropAffixStat[]=[
    'attack','defense','criticalRateBps','criticalDamageBps','monsterDamageBonusBps','attackSpeedBps',
];
const SHARED_DEFENSE_CAP:Readonly<Record<string,number>>={'入门':1,'成长':2,'进阶':3,'名器':4,'王者':6,'天龙':8};
type SharedDropAffixTier=[rangeCap:number,criticalRate:[number,number],criticalDamage:[number,number],combat:[number,number]];
// Explicit approved endpoints in basis points. Combat sets both speed and monster damage.
const SHARED_DROP_AFFIX_TIERS:Readonly<Record<string,SharedDropAffixTier>>={
    '入门':[1,[50,100],[130,260],[80,160]],
    '成长':[1,[70,130],[170,340],[110,210]],
    '进阶':[2,[80,160],[220,430],[130,260]],
    '名器':[2,[100,200],[260,520],[160,320]],
    '王者':[3,[130,260],[350,700],[200,400]],
    '天龙':[4,[150,300],[400,800],[250,500]],
};
function archivedSharedDropAffixBand(tier:string,stat:DropAffixStat){
    if(!Object.prototype.hasOwnProperty.call(SHARED_DROP_AFFIX_TIERS,tier))throw new Error('装备品阶缺少掉落词条配置');
    const [cap,crit,critDamage,combat]=SHARED_DROP_AFFIX_TIERS[tier];
    if(stat==='attack'||stat==='defense')return {min:0,max:stat==='defense'?SHARED_DEFENSE_CAP[tier]:cap,step:1};
    const [min,max]=stat==='criticalRateBps'?crit:stat==='criticalDamageBps'?critDamage:combat;
    return {min,max,step:10};
}
type FieldAffixCaps=[attack:number,defense:number,criticalRate:AffixBand,criticalDamage:AffixBand,combat:AffixBand];
const FIELD_AFFIX_CAPS:Readonly<Record<string,FieldAffixCaps>>={
    '入门':[1,1,[50,100],[130,260],[80,160]],
    '成长':[1,1,[70,130],[170,330],[100,200]],
    '沃玛':[1,2,[80,150],[200,400],[130,250]],
    '祖玛':[1,2,[90,180],[230,460],[150,290]],
    '赤月':[2,3,[100,200],[270,530],[170,330]],
    '雷霆':[2,3,[120,230],[300,600],[190,370]],
    '战神':[2,4,[130,250],[340,670],[210,420]],
    '王者':[3,4,[140,280],[370,730],[230,460]],
    '天龙':[3,5,[150,300],[400,800],[250,500]],
};
// Cumulative cutoffs for one, two and three lines. Doubling the chance of
// any line preserves the 90:9:1 distribution among items with affixes.
const FIELD_AFFIX_THRESHOLDS=[.90,.99,.999] as const;
const TOMB_AFFIX_THRESHOLDS=[.80,.98,.998] as const;
export function sharedDropAffixBand(tier:string,stat:DropAffixStat){
    const caps=FIELD_AFFIX_CAPS[tier];
    if(!caps)throw new Error('装备品阶缺少附加属性配置');
    if(stat==='attack'||stat==='defense')return {min:0,max:stat==='attack'?caps[0]:caps[1],step:1};
    const [min,max]=stat==='criticalRateBps'?caps[2]:stat==='criticalDamageBps'?caps[3]:caps[4];
    return {min,max,step:10};
}
const FIELD_SAVED_RANGE_CAPS:Readonly<Record<string,Partial<Record<'attack'|'defense',number>>>>={
    '祖玛':{attack:2},
    '王者':{defense:5},
    '天龙':{defense:6},
};
export function validFieldDropAffixes(value:unknown,tier:string):value is DropAffix[]{
    if(!Array.isArray(value)||value.length>3||!Object.prototype.hasOwnProperty.call(FIELD_AFFIX_CAPS,tier))return false;
    return value.every(line=>{
        if(!line||!SHARED_DROP_AFFIX_POOL.includes(line.stat))return false;
        const {min,max,step}=sharedDropAffixBand(tier,line.stat);
        // Earlier V5 drops used higher caps. Save validation must keep those lines intact.
        const savedMax=line.stat==='attack'||line.stat==='defense'?FIELD_SAVED_RANGE_CAPS[tier]?.[line.stat]??max:max;
        return validDropAffixLine(line,min,savedMax,step);
    });
}
export function rollSharedDropAffixes(tier:string,random:()=>number,doubleAffixChance=false):DropAffix[]{
    const [one,two,three]=doubleAffixChance?TOMB_AFFIX_THRESHOLDS:FIELD_AFFIX_THRESHOLDS;
    const countRoll=random();
    if(countRoll<one)return [];
    const count=countRoll<two?1:countRoll<three?2:3;
    const lines:DropAffix[]=[];
    for(let i=0;i<count;i++){
        // Each line is independent: picking a stat does not remove it from the pool.
        const stat=SHARED_DROP_AFFIX_POOL[Math.floor(random()*SHARED_DROP_AFFIX_POOL.length)];
        const {min,max,step}=sharedDropAffixBand(tier,stat);
        lines.push(rollDropAffixLine(stat,min,max,step,random));
    }
    return lines;
}
// Stored V3 drops may predate the reduced attack/defense caps. The roll table remains strict.
const PREVIOUS_SHARED_RANGE_CAPS:Readonly<Record<string,number>>={'成长':2,'名器':3};
export function validSharedDropAffixes(value:unknown,tier:string,allowPreviousRangeCaps=false):value is DropAffix[]{
    if(!Array.isArray(value)||value.length>3||!Object.prototype.hasOwnProperty.call(SHARED_DROP_AFFIX_TIERS,tier))return false;
    return value.every(line=>{
        if(!line||typeof line!=='object'||(!SHARED_DROP_AFFIX_POOL.includes(line.stat)&&line.stat!=='monsterDamageBonusBps'))return false;
        const {min,max,step}=archivedSharedDropAffixBand(tier,line.stat);
        const savedCap=allowPreviousRangeCaps&&(line.stat==='attack'||line.stat==='defense')
            ?(PREVIOUS_SHARED_RANGE_CAPS[tier]??SHARED_DROP_AFFIX_TIERS[tier][0]):undefined;
        return validDropAffixLine(line,min,savedCap??max,step);
    });
}
