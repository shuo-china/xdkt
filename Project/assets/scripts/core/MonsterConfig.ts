/** Huangquan art integration uses the existing generic combat baseline, no boss rebalance. */
export const HUANGQUAN_LEADER = { unitId:610148, hp:2400, attack:52, speed:1.55, radius:.52, hurtRadius:.56,
 skill:{id:610148,range:110,delayTime:400,reloadTime:800,bullets:[61014801]},
 bullet:{id:61014801,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Approved Demo monster timing, dimensions and attributes, copied without rebalance. */
export const RED_SNAKE = { unitId:610036, hp:150, attack:8, speed:1.55, radius:.42, hurtRadius:.46,
    skill:{id:610036,range:110,delayTime:400,reloadTime:800,bullets:[61003601]},
    bullet:{id:61003601,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const DEER = { unitId:610161, hp:60, attack:2, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610161,range:110,delayTime:400,reloadTime:800,bullets:[61016101]},
    bullet:{id:61016101,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const CHICKEN = { unitId:610160,hp:5,attack:1,speed:1/1.4,radius:.32,hurtRadius:.35,
 skill:{id:610160,range:110,delayTime:400,reloadTime:2600,bullets:[61016001]},
 bullet:{id:61016001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** New spider uses the existing deer combat baseline; its authored bite contacts at 400 ms. */
/** Current steel-fang spider; replaces retired artwork. */
export const STEEL_FANG_SPIDER_NEW = { unitId:611114, hp:220, attack:16, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:611114,range:110,delayTime:400,reloadTime:800,bullets:[61111401]},
    bullet:{id:61111401,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Evil centipede retains the existing creature combat baseline; pincers contact at 400 ms. */
export const EVIL_CENTIPEDE = { unitId:610121, hp:900, attack:34, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610121,range:110,delayTime:400,reloadTime:800,bullets:[61012101]},
    bullet:{id:61012101,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Flower spider uses the existing creature baseline; its authored bite contacts at 400 ms. */
export const FLOWER_KISS_SPIDER = { unitId:610117, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610117,range:110,delayTime:400,reloadTime:800,bullets:[61011701]},
    bullet:{id:61011701,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Giant worm retains the existing creature baseline and bites at 400 ms. */
export const GIANT_WORM = { unitId:610082, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610082,range:110,delayTime:400,reloadTime:800,bullets:[61008201]},
    bullet:{id:61008201,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Sheep keeps the existing creature baseline; its headbutt contacts at 400 ms. */
export const SHEEP = { unitId:610043, hp:60, attack:2, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610043,range:110,delayTime:400,reloadTime:800,bullets:[61004301]},
    bullet:{id:61004301,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature combat baseline; authored contact at 400 ms. */
export const BLACK_MAGGOT = { unitId:610074, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610074,range:110,delayTime:400,reloadTime:800,bullets:[61007401]},
    bullet:{id:61007401,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature combat baseline; authored contact at 400 ms. */
export const CENTIPEDE = { unitId:610073, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610073,range:110,delayTime:400,reloadTime:800,bullets:[61007301]},
    bullet:{id:61007301,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature combat baseline; authored contact at 400 ms. */
export const SCORPION_SNAKE = { unitId:610130, hp:280, attack:20, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610130,range:110,delayTime:400,reloadTime:800,bullets:[61013001]},
    bullet:{id:61013001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Current Demo boar contracts copied without rebalance. */
export const RED_BOAR = { unitId:610110, hp:260, attack:18, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610110,range:110,delayTime:400,reloadTime:800,bullets:[61011001]},
    bullet:{id:61011001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const BLACK_BOAR = { unitId:610111, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610111,range:110,delayTime:400,reloadTime:800,bullets:[61011101]},
    bullet:{id:61011101,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const WHITE_BOAR = { unitId:610112, hp:650, attack:28, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610112,range:110,delayTime:400,reloadTime:800,bullets:[61011201]},
    bullet:{id:61011201,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Integration baseline only; boss balance and world placement remain unconfigured. */
export const ZUMA_LEADER = { unitId:610150, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610150,range:110,delayTime:400,reloadTime:800,bullets:[61015001]},
    bullet:{id:61015001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing creature integration baseline; no new boss balance or special-skill rules. */
export const MAGIC_DRAGON_LORD = { unitId:610218, hp:4000, attack:70, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610218,range:110,delayTime:400,reloadTime:800,bullets:[61021801]},
    bullet:{id:61021801,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Existing integration baseline; boss balance is not newly invented. */
export const WOMA_LEADER = { unitId:610034, hp:1800, attack:45, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610034,range:110,delayTime:400,reloadTime:800,bullets:[61003401]},
    bullet:{id:61003401,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Approved SRBB rig; retain the existing creature combat baseline. */
export const DEMON_DRAGON_BLADESMAN = { unitId:610213, hp:600, attack:34, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610213,range:110,delayTime:400,reloadTime:800,bullets:[61021301]},
    bullet:{id:61021301,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Current Demo Zuma contracts, including guardian 500ms / statue 400ms contacts. */
export const ZUMA_GUARDIAN = { unitId:610062, hp:550, attack:32, speed:1.55, radius:.55, hurtRadius:.58,
    skill:{id:610062,range:110,delayTime:500,reloadTime:700,bullets:[61006201]},
    bullet:{id:61006201,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const ZUMA_STATUE = { unitId:610061, hp:450, attack:28, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610061,range:110,delayTime:400,reloadTime:800,bullets:[61006101]},
    bullet:{id:61006101,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Approved fire dragon integration; common combat baseline, map economy remains authoritative. */
// The sprite origin is at the front of the coils. Combat uses their ground centre.
export const FIRE_DRAGON_COIL_OFFSET_Y = 2;
export const FIRE_DRAGON_GOD = {unitId:610800,hp:150,attack:8,speed:1.55,radius:1.5,hurtRadius:.56,skill:{id:610800,range:170,delayTime:400,reloadTime:800,bullets:[61080001]},bullet:{id:61080001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0}} as const;

// The left flank and the front edge of the coils extend beyond the central body circle.
const FIRE_DRAGON_COILS = [
    {x:-1.90,y:-.56,radius:.83},
    {x:-.62,y:-.72,radius:1.24},
] as const;

const MONSTER_FOOTPRINTS:Record<string,{
    parts:readonly {x:number;y:number;radius:number}[];
    visualRadius:number;
}> = {
    fireDragonGod:{parts:FIRE_DRAGON_COILS,visualRadius:6.5}
};

export function monsterFootprint(kind:string,body:{x:number;y:number;radius:number}){
    const parts=[body];
    for(const part of MONSTER_FOOTPRINTS[kind]?.parts??[]){
        parts.push({x:body.x+part.x,y:body.y+part.y,radius:part.radius});
    }
    return parts;
}

export function bossSpawnRadius(kind:string,radius:number){
    const footprint=MONSTER_FOOTPRINTS[kind];
    let extent=Math.max(radius+.5,footprint?.visualRadius??0);
    for(const part of footprint?.parts??[])extent=Math.max(extent,Math.hypot(part.x,part.y)+part.radius+.5);
    return extent;
}

export function fireDragonCoilObstacles(dragon:{x:number;y:number},playerRadius:number){
    return FIRE_DRAGON_COILS.map(coil=>({x:dragon.x+coil.x,y:dragon.y+coil.y,
        radius:(coil.radius+playerRadius)*.82-playerRadius}));
}

/** Combat contact is closer than the clearance reserved for a new map arrival. */
export function monsterMovementObstacles(m:{kind:string;x:number;y:number;radius:number},playerRadius:number){
    const bodies=[{x:m.x,y:m.y,radius:(m.radius+playerRadius)*.82-playerRadius}];
    if(m.kind==='fireDragonGod')bodies.push(...fireDragonCoilObstacles(m,playerRadius));
    return bodies;
}

/** Keep a basic attack usable from the expanded movement boundary. */
export function fireDragonMeleeReach(dragon:{x:number;y:number},hero:{x:number;y:number;radius:number},baseReach:number){
    const dx=hero.x-dragon.x,dy=hero.y-dragon.y,d=Math.hypot(dx,dy);
    if(d<1e-6)return baseReach;
    let reach=baseReach;
    for(const coil of FIRE_DRAGON_COILS){
        const along=(coil.x*dx+coil.y*dy)/d;
        const across=(coil.x*dy-coil.y*dx)/d;
        const contact=(coil.radius+hero.radius)*.82;
        const chord=contact*contact-across*across;
        if(chord>=0)reach=Math.max(reach,along+Math.sqrt(chord)+.12);
    }
    return reach;
}
/** Current Demo contracts; wolf retains the original 60020 data contract. */
export const HOOK_CAT = { unitId:610025, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610025,range:110,delayTime:400,reloadTime:800,bullets:[61002501]},
    bullet:{id:61002501,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const ORC = { unitId:610100, hp:150, attack:12, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610100,range:110,delayTime:400,reloadTime:800,bullets:[61010001]},
    bullet:{id:61010001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const SCARECROW = { unitId:610027, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610027,range:110,delayTime:400,reloadTime:800,bullets:[61002701]},
    bullet:{id:61002701,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const WOMA_WARRIOR = { unitId:610030, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610030,range:110,delayTime:400,reloadTime:800,bullets:[61003001]},
    bullet:{id:61003001,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const NIUMO_KING = { unitId:610207, hp:3000, attack:58, speed:1.55, radius:.65, hurtRadius:.68,
    skill:{id:610207,range:110,delayTime:400,reloadTime:800,bullets:[61020701]},
    bullet:{id:61020701,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const BLOOD_ZOMBIE = { unitId:610116, hp:350, attack:22, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610116,range:110,delayTime:400,reloadTime:800,bullets:[61011601]},
    bullet:{id:61011601,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const DEMON_DRAGON_BRUISER = { unitId:610211, hp:750, attack:40, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610211,range:110,delayTime:400,reloadTime:800,bullets:[61021101]},
    bullet:{id:61021101,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
export const HONGMO_PIG_GUARD = { unitId:610103, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610103,range:110,delayTime:400,reloadTime:800,bullets:[61010301]},
    bullet:{id:61010301,dmg:10000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Provisional Project-only scorpion baseline copied from DEER. Not Mir scorpion stats. Local IDs are not WZL appearance IDs. */
export const SCORPION={...DEER,hp:180,attack:14,unitId:619083,skill:{...DEER.skill,id:619083,bullets:[61908301]},bullet:{...DEER.bullet,id:61908301}} as const;
/** Independent Woma Guard; generic integration balance, not Woma Warrior. */
export const WOMA_GUARD={...DEER,hp:320,attack:22,unitId:619151,skill:{...DEER.skill,id:619151,bullets:[61915101]},bullet:{...DEER.bullet,id:61915101}} as const;
export const WOMA_WARLORD={...DEER,hp:420,attack:26,unitId:619033,skill:{...DEER.skill,id:619033,bullets:[61903301]},bullet:{...DEER.bullet,id:61903301}} as const;
/** Independent black-jaw art integration, generic combat baseline; not original Mir statistics. */
export const BLACK_JAW_SPIDER={...STEEL_FANG_SPIDER_NEW,hp:260,attack:18,unitId:619118,skill:{...STEEL_FANG_SPIDER_NEW.skill,id:619118,bullets:[61911801]},bullet:{...STEEL_FANG_SPIDER_NEW.bullet,id:61911801}} as const;
/** Corpse king art integration uses the generic combat baseline, not new balance. */
export const CORPSE_KING={...BLOOD_ZOMBIE,hp:1200,attack:38,unitId:619152,skill:{...BLOOD_ZOMBIE.skill,id:619152,bullets:[61915201]},bullet:{...BLOOD_ZOMBIE.bullet,id:61915201}} as const;
/** Render-test integration baseline only. Not allocated to any live map. */
export const NIUTOUMO={...DEER,unitId:619200,skill:{...DEER.skill,id:619200,bullets:[61920001]},bullet:{...DEER.bullet,id:61920001}} as const;
export const MONSTERS={niutoumo:NIUTOUMO,corpseKing:CORPSE_KING,blackJawSpider:BLACK_JAW_SPIDER,womaWarlord:WOMA_WARLORD,womaGuard:WOMA_GUARD,huangquanLeader:HUANGQUAN_LEADER,scorpion:SCORPION,hookCat:HOOK_CAT,orc:ORC,scarecrow:SCARECROW,womaWarrior:WOMA_WARRIOR,niumoKing:NIUMO_KING,bloodZombie:BLOOD_ZOMBIE,demonDragonBruiser:DEMON_DRAGON_BRUISER,hongmoPigGuard:HONGMO_PIG_GUARD,fireDragonGod:FIRE_DRAGON_GOD,zumaGuardian:ZUMA_GUARDIAN,zumaStatue:ZUMA_STATUE,demonDragonBladesman:DEMON_DRAGON_BLADESMAN,womaLeader:WOMA_LEADER,magicDragonLord:MAGIC_DRAGON_LORD,zumaLeader:ZUMA_LEADER,redBoar:RED_BOAR,blackBoar:BLACK_BOAR,whiteBoar:WHITE_BOAR,blackMaggot:BLACK_MAGGOT,centipede:CENTIPEDE,scorpionSnake:SCORPION_SNAKE,chicken:CHICKEN,deer:DEER,redSnake:RED_SNAKE,steelFangSpiderNew:STEEL_FANG_SPIDER_NEW,evilCentipede:EVIL_CENTIPEDE,flowerKissSpider:FLOWER_KISS_SPIDER,giantWorm:GIANT_WORM,sheep:SHEEP};
/** Locomotion clip used while pursuing a target. */
export const MONSTER_ACTIONS=['idle','move','attack','die'] as const;
export function isStationaryMonster(kind:string){return kind==='fireDragonGod';}
export function monsterActionsFor(kind:string){
    return isStationaryMonster(kind)?MONSTER_ACTIONS.filter(action=>action!=='move'):MONSTER_ACTIONS;
}
export const MONSTER_MOVE={templeGuard:'move',giantScytheSpider:'move',fireLizard:'move',dragonMoth:'move',niumoGuard:'move',niutoumo:'move',corpseKing:'move',blackJawSpider:'move',womaWarlord:'move',womaGuard:'move',huangquanLeader:'move',scorpion:'move',wolf:'move',hookCat:'move',orc:'move',scarecrow:'move',womaWarrior:'move',niumoKing:'move',bloodZombie:'move',demonDragonBruiser:'move',hongmoPigGuard:'move',fireDragonGod:'idle',zumaGuardian:'move',zumaStatue:'move',demonDragonBladesman:'move',womaLeader:'move',magicDragonLord:'move',zumaLeader:'move',redBoar:'move',blackBoar:'move',whiteBoar:'move',blackMaggot:'walk',centipede:'move',scorpionSnake:'move',chicken:'move',deer:'move',redSnake:'move',steelFangSpiderNew:'move',evilCentipede:'move',flowerKissSpider:'move',giantWorm:'move',sheep:'move'} as const;
export const MONSTER_BULLETS=Object.values(MONSTERS).map(m=>m.bullet);

// Authored Spine attack lengths in seconds. Battle also needs them for offscreen monsters.
const ATTACK_CLIP_SECONDS:Record<keyof typeof MONSTER_MOVE,number>={
    blackBoar:1.333333, blackJawSpider:.8, blackMaggot:.8, bloodZombie:.8, dragonMoth:1.84, fireLizard:1.21,
    centipede:.6, chicken:.5, corpseKing:1.2, deer:.8, demonDragonBladesman:1.03,
    demonDragonBruiser:.8, evilCentipede:.8, fireDragonGod:1.36, flowerKissSpider:1.2,
    giantScytheSpider:1.24, giantWorm:.8, hongmoPigGuard:1.333333, hookCat:.933333, huangquanLeader:1,
    magicDragonLord:.944, niumoGuard:1, niumoKing:.98, niutoumo:1.2, orc:1, redBoar:1.333,
    redSnake:.766667, scarecrow:.6, scorpion:.6, scorpionSnake:1, sheep:.8,
    steelFangSpiderNew:.8, templeGuard:1.1, whiteBoar:.98, wolf:1.066667, womaGuard:1, womaLeader:1,
    womaWarlord:1.1, womaWarrior:1.333333, zumaGuardian:.9, zumaLeader:1, zumaStatue:1,
};
// Playback rates align each authored contact pose with its combat hit event.
type MonsterKind=keyof typeof MONSTER_MOVE|'hongmoLeader';
const ATTACK_PLAYBACK_RATE:Partial<Record<MonsterKind,number>>={
    redBoar:4/3, blackBoar:4/3, zumaGuardian:467/500, corpseKing:1.25,
    hongmoPigGuard:4/3, hongmoLeader:13/6, womaWarrior:4/3, scorpionSnake:1.5,
    fireDragonGod:2, magicDragonLord:1.18, chicken:.75, hookCat:17/12,
    templeGuard:56/55, giantScytheSpider:29/30,
};
export function monsterAttackPlaybackRate(kind:MonsterKind){return ATTACK_PLAYBACK_RATE[kind]??1;}
export function monsterAttackDurationMs(kind:MonsterKind,fallbackMs:number){
    const seconds=ATTACK_CLIP_SECONDS[kind];
    return seconds===undefined?fallbackMs:seconds*1000/monsterAttackPlaybackRate(kind);
}
