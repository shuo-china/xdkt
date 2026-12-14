export const SWORD_SKILL_PRIORITY=['kaitian','zhuri','liehuo'] as const;
export const ACTIVE_SKILLS={kaitian:{cooldownMs:20000,multiplier:24600,range:4},zhuri:{cooldownMs:8000,multiplier:16900,range:4},liehuo:{cooldownMs:8000,multiplier:14000,range:.6}};
const GONGSHA_ATTACK_BONUS=[0,3,6,9,12] as const;
export function gongshaAttackBonus(level:number){
    return GONGSHA_ATTACK_BONUS[level]??0;
}
