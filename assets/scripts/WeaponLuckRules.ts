import { payableQuote } from './CurrencyFormat';

/** The same fee applies at every eligible luck level. */
export const WEAPON_LUCK_COST=payableQuote({gold:500,yuanbao:5} as const);
export const WEAPON_LUCK_MAX=7;
export function weaponLuckLevel(value:unknown):number {
    return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=WEAPON_LUCK_MAX?value:0;
}
/** Fixed OpenMir-style N=1; 5% drop, clamped at zero, without curse. */
export function rollWeaponLuck(current:number,random:()=>number):number {
    if(current>=WEAPON_LUCK_MAX)return WEAPON_LUCK_MAX;
    if(random()<.05)return Math.max(0,current-1);
    if(current===0)return 1;
    if((current===1||current===2)&&random()<1/7)return current+1;
    return random()<1/40?current+1:current;
}
/** Zero luck preserves the previous uniform economic-combat roll and RNG consumption. */
export function rollLuckAttack(range:readonly number[],luck:number,random:()=>number):number {
    const [lo,hi]=range;
    if(luck>0&&lo!==hi&&random()<1/(10-Math.min(9,Math.trunc(luck))))return hi;
    return lo+Math.floor(random()*(hi-lo+1));
}
