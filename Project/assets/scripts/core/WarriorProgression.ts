/** Warrior stats and experience progression shared by the field maps and attribute trial. */
export const WARRIOR_RULE_REVISION='warrior-formulas-trial-20261104';
export const PROGRESSION_STORAGE_KEY='attributeTrial.progression.v1';
export const EXPERIENCE_CURVE='R15';
type ExperienceCurve='R7'|'R8'|'R9'|'R10'|'R11'|'R12'|'R13'|'R14'|typeof EXPERIENCE_CURVE;
export interface ProgressionSave {version:2;curve?:ExperienceCurve;level:number;experience:number;totalExperience:number}
export interface WalletExperience {experienceCurve?:ExperienceCurve;experienceMilli:number;experienceBase?:number}
export interface ProgressionChange {amount:number;previousLevel:number;level:number;levelsGained:number;experience:number;requiredExperience:number}

export function roundEven(value:number):number {
    const lower=Math.floor(value),fraction=value-lower;
    return fraction<.5?lower:fraction>.5?lower+1:lower%2===0?lower:lower+1;
}
export function validLevel(value:number):number {return Number.isSafeInteger(value)&&value>0?value:1;}
export function warriorBaseStats(level:number){
    const l=validLevel(level),n=Math.floor(l/5);
    return {maxHp:Math.min(65535,14+roundEven((3*l*l+45*l)/10)),
        attack:[Math.max(1,n-1),Math.max(1,n)] as [number,number],
        defense:[0,Math.floor(l/7)] as [number,number]};
}
/** Crystal Shared/BaseStats.cs default warrior configuration (C# float arithmetic). */
export function crystalWarriorBaseStats(level:number){
    const l=validLevel(level),f=Math.fround,lv=f(l);
    const gain=f(f(f(lv/4)+f(4.5))+f(lv/20));
    const attack=Math.trunc(l/5);
    return {maxHp:Math.min(2147483647,Math.trunc(f(14+f(gain*lv)))),
        attack:[attack,attack] as [number,number],defense:[0,Math.trunc(l/7)] as [number,number]};
}
export function normalAttackIntervalMs(level:number,speedPoints:number){
    const points=Number.isFinite(speedPoints)?Math.trunc(speedPoints):0;
    return Math.max(0,1400-Math.min(800,Math.min(370,14*validLevel(level))+60*points));
}
/** Crystal Client/UserObject and Server/HumanObject attack interval, in milliseconds. */
export function crystalAttackIntervalMs(level:number,speedPoints:number){
    const points=Number.isFinite(speedPoints)?Math.trunc(speedPoints):0;
    return Math.max(550,1400-Math.min(370,14*validLevel(level))-60*points);
}
function originalLevelCost(level:number){return 100*level+100*Math.max(0,level-5)**2;}
function originalCumulativeExperience(l:number){
    const m=Math.max(0,l-6);
    return 50*l*(l-1)+100*(m*(m+1)*(2*m+1)/6);
}
const ORIGINAL_COSTS_RESUME_AT=50;
// Each entry pays for the next level. The first fourteen steps total 5,700 XP.
const startingLevelCosts=[100,200,300,320,340,370,400,430,460,480,510,550,600,640];
const levelThresholds=[0]; // Index 0 is the total needed to reach level 1.
for(let level=1;level<ORIGINAL_COSTS_RESUME_AT;level++){
    const earlyCost=startingLevelCosts[level-1]??(660+80*(level-15));
    let cost=earlyCost;
    if(level>30){
        // Blend back to the original high-level costs without a sudden jump at 30 or 50.
        const t=(level-30)/(ORIGINAL_COSTS_RESUME_AT-30);
        const weight=t*t*(3-2*t);
        cost=10*Math.round((earlyCost+(originalLevelCost(level)-earlyCost)*weight)/10);
    }
    levelThresholds.push(levelThresholds[level-1]+cost);
}
const highLevelDiscount=originalCumulativeExperience(ORIGINAL_COSTS_RESUME_AT)-levelThresholds[ORIGINAL_COSTS_RESUME_AT-1];
function previousLevelCost(level:number){
    const l=validLevel(level);
    return l<ORIGINAL_COSTS_RESUME_AT?levelThresholds[l]-levelThresholds[l-1]:originalLevelCost(l);
}
function previousCumulativeExperience(level:number){
    const l=validLevel(level);
    return l<=ORIGINAL_COSTS_RESUME_AT?levelThresholds[l-1]:originalCumulativeExperience(l)-highLevelDiscount;
}
// R7: each entry buys the next level, from 1→2 through 99→100.
const r8Costs=[
    256,346,778,1062,2226,3235,3801,4584,5591,9807,
    9813,14911,16971,18644,44698,49067,52835,61296,72036,143797,
    145201,156543,175522,190735,279795,269102,296172,354091,340781,427154,
    561998,809033,996577,1496651,2025066,2463802,2925083,3459099,4134538,4802656,
    5883185,7080704,8042187,9100061,10389917,12015836,14632549,17023426,18494513,19653146,
    22716283,25253987,27558990,29323869,30379657,33111667,35350135,38762409,44273350,54215043,
    58107367,61522010,65539014,73256334,77614917,80259076,82477413,88170684,96278555,99956976,
    103184403,105600879,107990329,110418212,113431377,115902508,118758367,121360529,123789948,126822271,
    129340121,131825806,134281357,136656749,139728750,142248778,144765425,147269073,149704115,152788331,
    155276415,157792273,160328697,162811149,165948401,168431637,170936678,173451965,175992318,
];
const r9Costs=[
    463,489,661,681,1219,1358,1372,1464,1705,2872,
    2924,2402,2428,2438,3909,3929,4402,4642,5112,23680,
    24255,25743,26396,27233,49862,56601,59612,60249,60936,80189,
    83736,84560,87177,99850,158617,160389,162445,156427,172909,449359,
    475528,482684,492409,504074,804257,921964,933540,966780,993616,1260907,
    1438259,1519826,1546029,1564685,1827422,1850139,1868115,1707137,1911644,2516829,
    2553518,2589324,2631017,2640616,3123387,3141805,3157873,3291853,3629020,4193098,
    4189166,4232111,4235572,4260328,4847459,4856792,4863711,4925134,5139510,6214959,
    6224267,6223870,6258425,6250981,6982587,6985957,6999243,7003221,7018118,7733374,
    7691632,7682290,7699372,7706365,8431540,8411804,8403094,8412357,8389558,
];
function fieldCurve(costs:readonly number[],tailIncrease?:number){
    const thresholds=[0];
    for(const cost of costs)thresholds.push(thresholds[thresholds.length-1]+cost);
    const n=costs.length,last=costs[n-1],increase=tailIncrease??Math.round((last-costs[n-11])/10);
    const cost=(level:number)=>costs[level-1]??(last+(level-n)*increase);
    const total=(level:number)=>{
        if(level<=n+1)return thresholds[level-1];
        const extra=level-(n+1);
        return thresholds[n]+extra*last+extra*(extra+1)/2*increase;
    };
    return {cost,total};
}
// R10 changes only the nine level-ups from 1 to 10. Keep the shipped R9
// table intact so existing saves retain their level and current XP progress.
const starterCosts=[145,175,215,265,320,365,420,495,600];
const r10Costs=[...starterCosts,...r9Costs.slice(starterCosts.length)];
// R11 adjusts 10 to 15 and 20 to 30. All other steps retain their R10 costs.
const tenToFifteen=[1100,1250,1400,1550,1700];
const r8=fieldCurve(r8Costs),r9=fieldCurve(r9Costs),r10=fieldCurve(r10Costs);
const r11TwentyToTwentyFive=[10000,11000,12000,13000,14000];
const twentyFiveToThirty=[24000,32000,40000,48000,56000];
const r11Costs=[...starterCosts,...tenToFifteen,...r10Costs.slice(14,19),
    ...r11TwentyToTwentyFive,...twentyFiveToThirty,...r10Costs.slice(29)];
const r11=fieldCurve(r11Costs);
// R12 raises the five costs between levels 20 and 25 only.
const r12Costs=[...r11Costs.slice(0,19),12000,13000,14000,15000,16000,...r11Costs.slice(24)];
const r12=fieldCurve(r12Costs);
// R13 lowers only the five level-ups from 20 through 25, to 55,000 XP total.
const r13Costs=[...r12Costs.slice(0,19),9500,10200,11000,11800,12500,...r12Costs.slice(24)];
const r13=fieldCurve(r13Costs);
// R14 lowers the agreed five-level budgets from 10 to 60. Keep the
// 20–25 steps from R13 and all individual costs outside the tuned range.
const r14Costs=[
    ...r13Costs.slice(0,9),
    900,1050,1200,1350,1500,                  // 10–15: 6,000
    3200,3400,3700,3900,4300,                 // 15–20: 18,500
    ...r13Costs.slice(19,24),                 // 20–25: 55,000
    19200,25600,32000,38400,44800,            // 25–30: 160,000
    64000,69000,74000,79000,84000,            // 30–35: 370,000
    135000,140000,145000,150000,160000,       // 35–40: 730,000
    350000,380000,410000,440000,470000,       // 40–45: 2,050,000
    680000,730000,780000,830000,880000,       // 45–50: 3,900,000
    1080000,1160000,1240000,1320000,1400000,  // 50–55: 6,200,000
    1600000,1700000,1800000,1900000,2000000,  // 55–60: 9,000,000
    ...r13Costs.slice(59),
];
const r14=fieldCurve(r14Costs);
// R15 eases levels 40–55 and smooths the middle of levels 60–100.
// Keep both endpoint stages (60–65 and 95–100), and the post-100 formula.
const field=fieldCurve([
    ...r14Costs.slice(0,39),
    240000,270000,300000,330000,360000,         // 40–45: 1,500,000
    500000,550000,600000,650000,700000,         // 45–50: 3,000,000
    1040000,1120000,1200000,1280000,1360000,   // 50–55: 6,000,000
    ...r14Costs.slice(54,64),
    3147230,3302230,3457230,3612230,3767231,   // 65–70
    4005181,4160181,4315181,4470181,4625185,   // 70–75
    4850115,5005115,5160115,5315115,5470117,   // 75–80
    5682031,5837031,5992031,6147031,6302032,   // 80–85
    6500928,6655928,6810928,6965928,7120932,   // 85–90
    7306808,7461808,7616808,7771808,7926811,   // 90–95
    ...r14Costs.slice(94),
],r14.cost(100)-r14.cost(99));
export function experienceRequired(level:number){return field.cost(validLevel(level));}
export function cumulativeExperience(level:number){return field.total(validLevel(level));}
function r7LevelCost(l:number){return r8Costs[l-1]??originalLevelCost(l);}
function r7Cumulative(l:number){
    return l<=100?r8.total(l):r8.total(100)+(originalCumulativeExperience(l)-originalCumulativeExperience(100));
}
const hasBigInt=typeof BigInt==='function';
function translateExperience(amount:number|bigint,unitsPerXp:1|1000,fromTotal:(l:number)=>number,fromCost:(l:number)=>number,
    toTotal:(l:number)=>number,toCost:(l:number)=>number){
    if((typeof amount==='number'&&!Number.isSafeInteger(amount))||amount<0)throw new RangeError('Invalid saved experience');
    if(!hasBigInt){
        const num=Number(amount);
        const level=levelAt(Math.floor(num/unitsPerXp),fromTotal);
        const remainder=num-unitsPerXp*fromTotal(level);
        return unitsPerXp*toTotal(level)+Math.floor((remainder*toCost(level))/fromCost(level));
    }
    const units=BigInt(unitsPerXp);
    const level=levelAt(Number(BigInt(amount)/units),fromTotal);
    const remainder=BigInt(amount)-units*BigInt(fromTotal(level));
    return units*BigInt(toTotal(level))+remainder*BigInt(toCost(level))/BigInt(fromCost(level));
}
/** Kept for readers of archived pre-R7 and R7 saves. */
export function previousExperienceToR7(amount:number,unitsPerXp:1|1000=1000){
    return Math.min(Number.MAX_SAFE_INTEGER,Number(translateExperience(amount,unitsPerXp,previousCumulativeExperience,previousLevelCost,r7Cumulative,r7LevelCost)));
}
function currentExperience(amount:number|bigint,units:1|1000,curve?:ExperienceCurve){
    if(curve===EXPERIENCE_CURVE)return hasBigInt?BigInt(amount):Number(amount);
    if(curve==='R14')return translateExperience(amount,units,r14.total,r14.cost,cumulativeExperience,experienceRequired);
    if(curve==='R13')return translateExperience(amount,units,r13.total,r13.cost,cumulativeExperience,experienceRequired);
    if(curve==='R12')return translateExperience(amount,units,r12.total,r12.cost,cumulativeExperience,experienceRequired);
    if(curve==='R11')return translateExperience(amount,units,r11.total,r11.cost,cumulativeExperience,experienceRequired);
    if(curve==='R10')return translateExperience(amount,units,r10.total,r10.cost,cumulativeExperience,experienceRequired);
    if(curve==='R9')return translateExperience(amount,units,r9.total,r9.cost,cumulativeExperience,experienceRequired);
    if(curve==='R8')return translateExperience(amount,units,r8.total,r8.cost,cumulativeExperience,experienceRequired);
    return curve==='R7'
        ?translateExperience(amount,units,r7Cumulative,r7LevelCost,cumulativeExperience,experienceRequired)
        :translateExperience(amount,units,previousCumulativeExperience,previousLevelCost,cumulativeExperience,experienceRequired);
}
const maxSafe=hasBigInt?BigInt(Number.MAX_SAFE_INTEGER):null;
const milliPerXp=hasBigInt?BigInt(1000):null;
// Keep the existing numeric save format for ordinary totals. Above its precision limit,
// store whole XP and the fractional thousandths separately so a high-level save retains its level.
function packMilli(value:bigint|number):WalletExperience{
    if(!hasBigInt||typeof value==='number'){
        const clamped=Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(Number(value))));
        return {experienceMilli:clamped};
    }
    if(value<=maxSafe!)return {experienceMilli:Number(value)};
    const milli=value>maxSafe!*milliPerXp!?maxSafe!*milliPerXp!:value;
    return {experienceBase:Number(milli/milliPerXp!),experienceMilli:Number(milli%milliPerXp!)};
}
export function restoredWalletExperience(s:WalletExperience):WalletExperience{
    if(s.experienceCurve===EXPERIENCE_CURVE)return s;
    if(!hasBigInt){
        const total=(s.experienceBase??0)*1000+s.experienceMilli;
        return packMilli(currentExperience(total,1000,s.experienceCurve));
    }
    return packMilli(currentExperience(BigInt(s.experienceBase??0)*milliPerXp!+BigInt(s.experienceMilli),1000,s.experienceCurve));
}
export function wholeWalletExperience(s:WalletExperience){return (s.experienceBase??0)+Math.floor(s.experienceMilli/1000);}
export function grantWalletExperience(s:WalletExperience,amountMilli:number){
    if(s.experienceBase===undefined&&amountMilli<=Number.MAX_SAFE_INTEGER-s.experienceMilli){
        s.experienceMilli+=amountMilli;
    }else if(!hasBigInt){
        const base=(s.experienceBase??0)+Math.floor((s.experienceMilli+amountMilli)/1000);
        const rem=(s.experienceMilli+amountMilli)%1000;
        if(base>Number.MAX_SAFE_INTEGER)Object.assign(s,{experienceBase:Number.MAX_SAFE_INTEGER,experienceMilli:0});
        else Object.assign(s,{experienceBase:base,experienceMilli:rem});
    }else{
        Object.assign(s,packMilli(BigInt(s.experienceBase??0)*milliPerXp!+BigInt(s.experienceMilli)+BigInt(amountMilli)));
    }
}
function levelAt(total:number,threshold:(level:number)=>number){
    let low=1,high=2;
    while(threshold(high)<=total)high*=2;
    while(high-low>1){const middle=Math.floor((low+high)/2);if(threshold(middle)<=total)low=middle;else high=middle;}
    return low;
}
export function originalLevelAtExperience(total:number){return levelAt(total,originalCumulativeExperience);}
/** Rand(0)=0 without advancing the stream; every positive-bound call is independent. */
export function randomInt(bound:number,roll:()=>number){return bound>0?Math.floor(roll()*bound):0;}
export function rollWarriorAttack(range:readonly number[],roll:()=>number){
    const value=range[0]+randomInt(Math.max(0,range[1]-range[0])+1,roll);
    return randomInt(10,roll)===0?range[0]:value;
}
export function rollPhysicalDefense(range:readonly number[],roll:()=>number){
    const a=range[0],r=a+randomInt(Math.abs(range[1]-a)+1,roll);
    return r>0?a+randomInt(r,roll):a;
}

/** Engine/storage-independent progression. No gameplay level cap is introduced at level 50. */
export class WarriorProgression {
    private currentLevel=1;
    private currentExperience=0;
    constructor(saved?:unknown){
        const s=saved as ProgressionSave|{version:1;level:number;experience:number};
        let total:number;
        if(s?.version===2){
            total=s.totalExperience;
        }else if(s?.version===1&&Number.isSafeInteger(s.level)&&s.level>=1&&Number.isSafeInteger(s.experience)&&s.experience>=0){
            // Older trial saves only recorded level and the XP earned within that level.
            total=originalCumulativeExperience(s.level)+s.experience;
        }else return;
        if(Number.isSafeInteger(total)&&total>=0){
            this.setTotal(Number(currentExperience(total,1,s.version===2?s.curve:undefined)));
        }
    }
    get level(){return this.currentLevel;}
    get experience(){return this.currentExperience;}
    get totalExperience(){return cumulativeExperience(this.level)+this.experience;}
    get requiredExperience(){return experienceRequired(this.level);}
    get progress(){return this.experience/this.requiredExperience;}
    snapshot():ProgressionSave {return {version:2,curve:EXPERIENCE_CURVE,level:this.level,experience:this.experience,totalExperience:this.totalExperience};}
    grant(amount:number):ProgressionChange|null {
        if(!Number.isSafeInteger(amount)||amount<=0)return null;
        const previousLevel=this.level,before=this.totalExperience;
        const total=Math.min(Number.MAX_SAFE_INTEGER,before+amount);
        this.setTotal(total);
        return {amount:total-before,previousLevel,level:this.level,levelsGained:this.level-previousLevel,
            experience:this.experience,requiredExperience:this.requiredExperience};
    }
    setTotal(total:number){
        if(!Number.isSafeInteger(total)||total<0)throw new RangeError('Invalid total experience');
        const low=levelAt(total,cumulativeExperience);
        this.currentLevel=low;this.currentExperience=total-cumulativeExperience(low);
    }
}
