/** Warrior stats and experience progression shared by the field maps and attribute trial. */
export const WARRIOR_RULE_REVISION='warrior-formulas-trial-20261104';
export const PROGRESSION_STORAGE_KEY='attributeTrial.progression.v1';
export interface ProgressionSave {version:2;level:number;experience:number;totalExperience:number}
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
export function experienceRequired(level:number){
    const l=validLevel(level);
    return l<ORIGINAL_COSTS_RESUME_AT?levelThresholds[l]-levelThresholds[l-1]:originalLevelCost(l);
}
export function cumulativeExperience(level:number){
    const l=validLevel(level);
    return l<=ORIGINAL_COSTS_RESUME_AT?levelThresholds[l-1]:originalCumulativeExperience(l)-highLevelDiscount;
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
        if(Number.isSafeInteger(total)&&total>=0)this.setTotal(total);
    }
    get level(){return this.currentLevel;}
    get experience(){return this.currentExperience;}
    get totalExperience(){return cumulativeExperience(this.level)+this.experience;}
    get requiredExperience(){return experienceRequired(this.level);}
    get progress(){return this.experience/this.requiredExperience;}
    snapshot():ProgressionSave {return {version:2,level:this.level,experience:this.experience,totalExperience:this.totalExperience};}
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
