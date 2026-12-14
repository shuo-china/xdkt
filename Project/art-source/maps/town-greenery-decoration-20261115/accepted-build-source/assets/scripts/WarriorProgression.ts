/** Approved Project trial rules; the references are fixed open-source versions, not official-server claims. */
export const WARRIOR_RULE_REVISION='warrior-formulas-trial-20261104';
export const PROGRESSION_STORAGE_KEY='attributeTrial.progression.v1';
export interface ProgressionSave {version:1;level:number;experience:number}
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
export function normalAttackIntervalMs(level:number,speedPoints:number){
    const points=Number.isFinite(speedPoints)?Math.trunc(speedPoints):0;
    return Math.max(0,1400-Math.min(800,Math.min(370,14*validLevel(level))+60*points));
}
export function experienceRequired(level:number){const l=validLevel(level);return 100*l+100*Math.pow(Math.max(0,l-5),2);}
export function cumulativeExperience(level:number){
    const l=validLevel(level),m=Math.max(0,l-6);
    return 50*l*(l-1)+100*(m*(m+1)*(2*m+1)/6);
}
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
        const s=saved as ProgressionSave;
        if(s?.version!==1||!Number.isSafeInteger(s.level)||s.level<1||!Number.isSafeInteger(s.experience)||s.experience<0)return;
        const total=cumulativeExperience(s.level)+s.experience;
        if(Number.isSafeInteger(total)&&total>=0)this.setTotal(total);
    }
    get level(){return this.currentLevel;}
    get experience(){return this.currentExperience;}
    get requiredExperience(){return experienceRequired(this.level);}
    get progress(){return this.experience/this.requiredExperience;}
    snapshot():ProgressionSave {return {version:1,level:this.level,experience:this.experience};}
    grant(amount:number):ProgressionChange|null {
        if(!Number.isSafeInteger(amount)||amount<=0)return null;
        const previousLevel=this.level,before=cumulativeExperience(this.level)+this.experience;
        const total=Math.min(Number.MAX_SAFE_INTEGER,before+amount);
        this.setTotal(total);
        return {amount:total-before,previousLevel,level:this.level,levelsGained:this.level-previousLevel,
            experience:this.experience,requiredExperience:this.requiredExperience};
    }
    private setTotal(total:number){
        let low=1,high=2;
        while(cumulativeExperience(high)<=total)high*=2;
        while(high-low>1){const middle=Math.floor((low+high)/2);if(cumulativeExperience(middle)<=total)low=middle;else high=middle;}
        this.currentLevel=low;this.currentExperience=total-cumulativeExperience(low);
    }
}
