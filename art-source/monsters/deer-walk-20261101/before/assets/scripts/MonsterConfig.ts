/** Approved Demo monster timing, dimensions and attributes, copied without rebalance. */
export const RED_SNAKE = { unitId:610036, hp:150, attack:8, speed:1.55, radius:.42, hurtRadius:.46,
    skill:{id:610036,range:110,delayTime:400,reloadTime:800,bullets:[61003601]},
    bullet:{id:61003601,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const DEER = { unitId:610161, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610161,range:110,delayTime:400,reloadTime:800,bullets:[61016101]},
    bullet:{id:61016101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const CHICKEN = { unitId:610160,hp:5,attack:1,speed:1/1.4,radius:.32,hurtRadius:.35,
 skill:{id:610160,range:110,delayTime:400,reloadTime:2600,bullets:[61016001]},
 bullet:{id:61016001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const MONSTERS={chicken:CHICKEN,deer:DEER,redSnake:RED_SNAKE};
/** One locomotion clip per monster, shared by chase and return. */
export const MONSTER_MOVE={chicken:'walk',deer:'run',redSnake:'walk'} as const;
export const MONSTER_BULLETS=Object.values(MONSTERS).map(m=>m.bullet);
