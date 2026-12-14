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
/** New spider uses the existing deer combat baseline; its authored bite contacts at 400 ms. */
export const STEEL_FANG_SPIDER = { unitId:610114, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610114,range:110,delayTime:400,reloadTime:800,bullets:[61011401]},
    bullet:{id:61011401,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Evil centipede retains the existing creature combat baseline; pincers contact at 400 ms. */
export const EVIL_CENTIPEDE = { unitId:610121, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610121,range:110,delayTime:400,reloadTime:800,bullets:[61012101]},
    bullet:{id:61012101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Flower spider uses the existing creature baseline; its authored bite contacts at 400 ms. */
export const FLOWER_KISS_SPIDER = { unitId:610117, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610117,range:110,delayTime:400,reloadTime:800,bullets:[61011701]},
    bullet:{id:61011701,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Giant worm retains the existing creature baseline and bites at 400 ms. */
export const GIANT_WORM = { unitId:610082, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610082,range:110,delayTime:400,reloadTime:800,bullets:[61008201]},
    bullet:{id:61008201,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Sheep keeps the existing creature baseline; its headbutt contacts at 400 ms. */
export const SHEEP = { unitId:610043, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610043,range:110,delayTime:400,reloadTime:800,bullets:[61004301]},
    bullet:{id:61004301,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature combat baseline; authored contact at 400 ms. */
export const BLACK_MAGGOT = { unitId:610074, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610074,range:110,delayTime:400,reloadTime:800,bullets:[61007401]},
    bullet:{id:61007401,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature combat baseline; authored contact at 400 ms. */
export const CENTIPEDE = { unitId:610073, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610073,range:110,delayTime:400,reloadTime:800,bullets:[61007301]},
    bullet:{id:61007301,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature combat baseline; authored contact at 400 ms. */
export const SCORPION_SNAKE = { unitId:610130, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610130,range:110,delayTime:400,reloadTime:800,bullets:[61013001]},
    bullet:{id:61013001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Current Demo boar contracts copied without rebalance. */
export const RED_BOAR = { unitId:610110, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610110,range:110,delayTime:400,reloadTime:800,bullets:[61011001]},
    bullet:{id:61011001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const BLACK_BOAR = { unitId:610111, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610111,range:110,delayTime:400,reloadTime:800,bullets:[61011101]},
    bullet:{id:61011101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const WHITE_BOAR = { unitId:610112, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610112,range:110,delayTime:400,reloadTime:800,bullets:[61011201]},
    bullet:{id:61011201,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Integration baseline only; boss balance and world placement remain unconfigured. */
export const ZUMA_LEADER = { unitId:610150, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610150,range:110,delayTime:400,reloadTime:800,bullets:[61015001]},
    bullet:{id:61015001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature integration baseline; no new boss balance or special-skill rules. */
export const MAGIC_DRAGON_LORD = { unitId:610218, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610218,range:110,delayTime:400,reloadTime:800,bullets:[61021801]},
    bullet:{id:61021801,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing integration baseline; boss balance is not newly invented. */
export const WOMA_LEADER = { unitId:610034, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610034,range:110,delayTime:400,reloadTime:800,bullets:[61003401]},
    bullet:{id:61003401,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Approved SRBB rig; retain the existing creature combat baseline. */
export const DEMON_DRAGON_BLADESMAN = { unitId:610213, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610213,range:110,delayTime:400,reloadTime:800,bullets:[61021301]},
    bullet:{id:61021301,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const MONSTERS={demonDragonBladesman:DEMON_DRAGON_BLADESMAN,womaLeader:WOMA_LEADER,magicDragonLord:MAGIC_DRAGON_LORD,zumaLeader:ZUMA_LEADER,redBoar:RED_BOAR,blackBoar:BLACK_BOAR,whiteBoar:WHITE_BOAR,blackMaggot:BLACK_MAGGOT,centipede:CENTIPEDE,scorpionSnake:SCORPION_SNAKE,chicken:CHICKEN,deer:DEER,redSnake:RED_SNAKE,steelFangSpider:STEEL_FANG_SPIDER,evilCentipede:EVIL_CENTIPEDE,flowerKissSpider:FLOWER_KISS_SPIDER,giantWorm:GIANT_WORM,sheep:SHEEP};
/** One locomotion clip per monster, shared by chase and return. */
export const MONSTER_MOVE={demonDragonBladesman:'walk',womaLeader:'move',magicDragonLord:'walk',zumaLeader:'walk',redBoar:'run',blackBoar:'run',whiteBoar:'run',blackMaggot:'walk',centipede:'walk',scorpionSnake:'run',chicken:'walk',deer:'walk',redSnake:'walk',steelFangSpider:'walk',evilCentipede:'walk',flowerKissSpider:'walk',giantWorm:'walk',sheep:'walk'} as const;
export const MONSTER_BULLETS=Object.values(MONSTERS).map(m=>m.bullet);
