import type { MonsterReward } from './MonsterRewards';

export interface FieldMonsterBalance {
    mapId:string; level:number; hp:number; attack:[number,number]; defense:[number,number];
    attackIntervalMs:number; regenPerSecond:number; respawnMs:number;
    /** Probability per kill for each permitted tier, before the VIP multiplier. */
    paralysisRingChanceBps?:number;
    tierRates:Record<string,number>; reward:MonsterReward;
}
export const FIELD_BALANCE:Record<string,FieldMonsterBalance>={
    sheep: { // 羊
        mapId:'squareForest',level:1,hp:10,attack:[1,2],defense:[0,0],
        attackIntervalMs:2550,regenPerSecond:0,respawnMs:13000,
        tierRates:{入门:0.18},
        reward:{experience:14,goldMin:2,goldMax:5,yuanbaoChanceBps:400,yuanbaoMin:1,yuanbaoMax:1,lootTableId:'normal:squareForest'},
    },
    deer: { // 鹿
        mapId:'squareForest',level:5,hp:32,attack:[2,4],defense:[0,1],
        attackIntervalMs:2500,regenPerSecond:0,respawnMs:18000,
        tierRates:{入门:0.21},
        reward:{experience:22,goldMin:4,goldMax:6,yuanbaoChanceBps:450,yuanbaoMin:1,yuanbaoMax:1,lootTableId:'normal:squareForest:deer'},
    },
    orc: { // 半兽人
        mapId:'squareForest',level:9,hp:54,attack:[3,6],defense:[0,2],
        attackIntervalMs:2450,regenPerSecond:0,respawnMs:22000,
        tierRates:{入门:0.27},
        reward:{experience:33,goldMin:5,goldMax:8,yuanbaoChanceBps:500,yuanbaoMin:1,yuanbaoMax:1,lootTableId:'normal:squareForest:orc'},
    },
    evilCentipede: { // 邪恶钳虫
        mapId:'squareForest',level:9,hp:190,attack:[8,12],defense:[1,3],
        attackIntervalMs:2450,regenPerSecond:1,respawnMs:210000,
        tierRates:{入门:0.66, 成长:0.05},
        reward:{experience:106,goldMin:100,goldMax:100,yuanbaoChanceBps:10000,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'boss:squareForest:evilCentipede'},
    },
    scorpion: { // 蝎子
        mapId:'centipedeCave',level:12,hp:115,attack:[7,11],defense:[2,4],
        attackIntervalMs:2300,regenPerSecond:1,respawnMs:19000,
        tierRates:{入门:0.08, 成长:0.016},
        reward:{experience:45,goldMin:7,goldMax:11,yuanbaoChanceBps:650,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'normal:centipedeCave'},
    },
    steelFangSpiderNew: { // 钢牙蜘蛛
        mapId:'centipedeCave',level:16,hp:152,attack:[9,13],defense:[2,5],
        attackIntervalMs:2230,regenPerSecond:2,respawnMs:21000,
        tierRates:{入门:0.07, 成长:0.022},
        reward:{experience:55,goldMin:8,goldMax:12,yuanbaoChanceBps:700,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'normal:centipedeCave:spiders'},
    },
    blackJawSpider: { // 黑锷蜘蛛
        mapId:'centipedeCave',level:20,hp:192,attack:[10,15],defense:[3,6],
        attackIntervalMs:2200,regenPerSecond:2,respawnMs:24000,
        tierRates:{入门:0.065, 成长:0.029},
        reward:{experience:66,goldMin:10,goldMax:14,yuanbaoChanceBps:750,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'normal:centipedeCave:blackJawSpider'},
    },
    corpseKing: { // 尸王
        mapId:'centipedeCave',level:20,hp:690,attack:[15,23],defense:[3,7],
        attackIntervalMs:2350,regenPerSecond:3,respawnMs:300000,
        tierRates:{入门:0.33, 成长:0.25, 沃玛:0.025},
        reward:{experience:214,goldMin:200,goldMax:200,yuanbaoChanceBps:10000,yuanbaoMin:2,yuanbaoMax:4,lootTableId:'boss:centipedeCave:corpseKing'},
    },
    redBoar: { // 红野猪
        mapId:'lostDesert',level:22,hp:290,attack:[12,18],defense:[3,6],
        attackIntervalMs:2120,regenPerSecond:3,respawnMs:22000,
        tierRates:{入门:0.042, 成长:0.028, 沃玛:0.0032},
        reward:{experience:86,goldMin:12,goldMax:17,yuanbaoChanceBps:800,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'normal:lostDesert'},
    },
    scorpionSnake: { // 蝎蛇
        mapId:'lostDesert',level:25,hp:342,attack:[14,20],defense:[4,7],
        attackIntervalMs:2060,regenPerSecond:3,respawnMs:24000,
        tierRates:{入门:0.039, 成长:0.031, 沃玛:0.004},
        reward:{experience:98,goldMin:13,goldMax:19,yuanbaoChanceBps:850,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'normal:lostDesert:scorpionSnake'},
    },
    whiteBoar: { // 白野猪
        mapId:'lostDesert',level:28,hp:398,attack:[15,22],defense:[5,9],
        attackIntervalMs:2040,regenPerSecond:4,respawnMs:26000,
        tierRates:{成长:0.052, 沃玛:0.007},
        reward:{experience:112,goldMin:16,goldMax:23,yuanbaoChanceBps:900,yuanbaoMin:1,yuanbaoMax:2,lootTableId:'normal:lostDesert:whiteBoar'},
    },
    niumoKing: { // 牛魔王
        mapId:'lostDesert',level:29,hp:1320,attack:[25,35],defense:[5,10],
        attackIntervalMs:2320,regenPerSecond:4,respawnMs:420000,
        tierRates:{成长:0.33, 沃玛:0.09, 祖玛:0.015},
        reward:{experience:360,goldMin:400,goldMax:400,yuanbaoChanceBps:10000,yuanbaoMin:3,yuanbaoMax:6,lootTableId:'boss:lostDesert:niumoKing'},
    },
    womaWarlord: { // 沃玛战将
        mapId:'womaForestTemple',level:29,hp:518,attack:[19,27],defense:[5,9],
        attackIntervalMs:2020,regenPerSecond:4,respawnMs:25000,
        tierRates:{成长:0.039, 沃玛:0.016, 祖玛:0.0022},
        reward:{experience:139,goldMin:20,goldMax:29,yuanbaoChanceBps:950,yuanbaoMin:1,yuanbaoMax:3,lootTableId:'normal:womaForestTemple'},
    },
    niutoumo: { // 牛头魔
        mapId:'womaForestTemple',level:31,hp:575,attack:[20,28],defense:[4,9],
        attackIntervalMs:2030,regenPerSecond:5,respawnMs:26000,
        tierRates:{成长:0.037, 沃玛:0.017, 祖玛:0.0026},
        reward:{experience:152,goldMin:23,goldMax:31,yuanbaoChanceBps:1000,yuanbaoMin:1,yuanbaoMax:3,lootTableId:'normal:womaForestTemple:niutoumo'},
    },
    niumoGuard: { // 牛魔侍卫
        mapId:'womaForestTemple',level:33,hp:668,attack:[21,30],defense:[7,12],
        attackIntervalMs:1990,regenPerSecond:4,respawnMs:28000,
        tierRates:{成长:0.036, 沃玛:0.019, 祖玛:0.003},
        reward:{experience:166,goldMin:24,goldMax:34,yuanbaoChanceBps:1000,yuanbaoMin:1,yuanbaoMax:3,lootTableId:'normal:womaForestTemple:niumoGuard'},
    },
    womaGuard: { // 沃玛卫士
        mapId:'womaForestTemple',level:35,hp:745,attack:[23,31],defense:[7,13],
        attackIntervalMs:2000,regenPerSecond:6,respawnMs:30000,
        tierRates:{成长:0.034, 沃玛:0.022, 祖玛:0.0035},
        reward:{experience:183,goldMin:26,goldMax:37,yuanbaoChanceBps:1050,yuanbaoMin:1,yuanbaoMax:3,lootTableId:'normal:womaForestTemple:womaGuard'},
    },
    womaLeader: { // 沃玛教主
        mapId:'womaForestTemple',level:36,hp:2640,attack:[34,44],defense:[8,14],
        attackIntervalMs:2280,regenPerSecond:7,respawnMs:540000,
        tierRates:{成长:0.25, 沃玛:0.16, 祖玛:0.05, 赤月:0.015},
        reward:{experience:558,goldMin:700,goldMax:700,yuanbaoChanceBps:10000,yuanbaoMin:5,yuanbaoMax:9,lootTableId:'boss:womaForestTemple:womaLeader'},
    },
    bloodZombie: { // 血僵尸
        mapId:'womaTemple',level:38,hp:970,attack:[26,36],defense:[7,12],
        attackIntervalMs:1930,regenPerSecond:8,respawnMs:27000,
        tierRates:{沃玛:0.036, 祖玛:0.012, 赤月:0.002},
        reward:{experience:213,goldMin:34,goldMax:46,yuanbaoChanceBps:1150,yuanbaoMin:2,yuanbaoMax:3,lootTableId:'normal:womaTemple'},
    },
    zumaStatue: { // 祖玛雕像
        mapId:'womaTemple',level:42,hp:1130,attack:[28,38],defense:[9,16],
        attackIntervalMs:1960,regenPerSecond:6,respawnMs:30000,
        tierRates:{沃玛:0.035, 祖玛:0.013, 赤月:0.003},
        reward:{experience:242,goldMin:36,goldMax:50,yuanbaoChanceBps:1200,yuanbaoMin:2,yuanbaoMax:3,lootTableId:'normal:womaTemple:guardians'},
    },
    zumaGuardian: { // 祖玛卫士
        mapId:'womaTemple',level:46,hp:1260,attack:[29,40],defense:[8,15],
        attackIntervalMs:1910,regenPerSecond:9,respawnMs:32000,
        tierRates:{沃玛:0.034, 祖玛:0.015, 赤月:0.004, 雷霆:0.002},
        reward:{experience:273,goldMin:41,goldMax:56,yuanbaoChanceBps:1250,yuanbaoMin:2,yuanbaoMax:4,lootTableId:'normal:womaTemple:zumaGuardian'},
    },
    zumaLeader: { // 祖玛教主
        mapId:'womaTemple',level:46,hp:5050,attack:[43,56],defense:[10,18],
        attackIntervalMs:2190,regenPerSecond:10,respawnMs:660000,
        tierRates:{沃玛:0.22, 祖玛:0.16, 赤月:0.06, 雷霆:0.015},
        reward:{experience:882,goldMin:1200,goldMax:1200,yuanbaoChanceBps:10000,yuanbaoMin:8,yuanbaoMax:13,lootTableId:'boss:womaTemple:huangquanLeader'},
    },
    dragonMoth: { // 魔龙巨蛾
        mapId:'demonDragonWasteland',level:49,hp:1840,attack:[36,48],defense:[9,16],
        attackIntervalMs:1940,regenPerSecond:11,respawnMs:30000,
        tierRates:{赤月:0.012, 雷霆:0.00686068111455108, 战神:0.00231, 王者:0.0001194633795},
        reward:{experience:345,goldMin:60,goldMax:83,yuanbaoChanceBps:1300,yuanbaoMin:2,yuanbaoMax:4,lootTableId:'normal:demonDragonWasteland:dragonMoth'},
    },
    demonDragonBladesman: { // 魔龙刀兵
        mapId:'demonDragonWasteland',level:51,hp:2120,attack:[39,51],defense:[10,17],
        attackIntervalMs:1880,regenPerSecond:12,respawnMs:33000,
        tierRates:{赤月:0.013, 雷霆:0.00743034055727554, 战神:0.0025, 王者:0.0001378423605},
        reward:{experience:381,goldMin:66,goldMax:92,yuanbaoChanceBps:1400,yuanbaoMin:2,yuanbaoMax:4,lootTableId:'normal:demonDragonWasteland'},
    },
    demonDragonBruiser: { // 魔龙力士
        mapId:'demonDragonWasteland',level:53,hp:2390,attack:[41,53],defense:[12,20],
        attackIntervalMs:1900,regenPerSecond:10,respawnMs:36000,
        tierRates:{赤月:0.014, 雷霆:0.008, 战神:0.00269, 王者:0.00015622134},
        reward:{experience:420,goldMin:72,goldMax:101,yuanbaoChanceBps:1500,yuanbaoMin:2,yuanbaoMax:5,lootTableId:'normal:demonDragonWasteland:demonDragonBruiser'},
    },
    magicDragonLord: { // 魔龙教主
        paralysisRingChanceBps:5,
        mapId:'demonDragonWasteland',level:53,hp:10000,attack:[57,72],defense:[13,23],
        attackIntervalMs:2190,regenPerSecond:14,respawnMs:900000,
        tierRates:{赤月:0.13, 雷霆:0.06, 战神:0.025, 王者:0.008, 天龙:0.0015},
        reward:{experience:1380,goldMin:1800,goldMax:1800,yuanbaoChanceBps:10000,yuanbaoMin:13,yuanbaoMax:22,lootTableId:'boss:demonDragonWasteland:magicDragonLord'},
    },
    fireLizard: { // 火蜥蜴
        mapId:'scorchingCanyon',level:55,hp:2400,attack:[49,61],defense:[12,20],
        attackIntervalMs:1880,regenPerSecond:14,respawnMs:34000,
        tierRates:{雷霆:0.0171517027863777, 战神:0.006468, 王者:0.000675, 天龙:0.00018},
        reward:{experience:528,goldMin:96,goldMax:130,yuanbaoChanceBps:1550,yuanbaoMin:3,yuanbaoMax:5,lootTableId:'normal:scorchingCanyon:fireLizard'},
    },
    templeGuard: { // 圣殿卫士
        mapId:'scorchingCanyon',level:58,hp:2650,attack:[50,63],defense:[14,23],
        attackIntervalMs:1860,regenPerSecond:12,respawnMs:37000,
        tierRates:{雷霆:0.0185758513931889, 战神:0.007, 王者:0.0007875, 天龙:0.00021},
        reward:{experience:580,goldMin:104,goldMax:142,yuanbaoChanceBps:1600,yuanbaoMin:3,yuanbaoMax:5,lootTableId:'normal:scorchingCanyon:templeGuard'},
    },
    giantScytheSpider: { // 巨镰蜘蛛
        mapId:'scorchingCanyon',level:62,hp:2950,attack:[53,65],defense:[12,21],
        attackIntervalMs:1830,regenPerSecond:16,respawnMs:40000,
        tierRates:{雷霆:0.02, 战神:0.007532, 王者:0.0009, 天龙:0.00024},
        reward:{experience:633,goldMin:114,goldMax:154,yuanbaoChanceBps:1700,yuanbaoMin:3,yuanbaoMax:6,lootTableId:'normal:scorchingCanyon:giantScytheSpider'},
    },
    fireDragonGod: { // 火龙神
        paralysisRingChanceBps:15,
        mapId:'scorchingCanyon',level:58,hp:29000,attack:[72,85],defense:[16,25],
        attackIntervalMs:2120,regenPerSecond:19,respawnMs:1200000,
        tierRates:{雷霆:0.15, 战神:0.07, 王者:0.03, 天龙:0.008},
        reward:{experience:2196,goldMin:2500,goldMax:2500,yuanbaoChanceBps:10000,yuanbaoMin:14,yuanbaoMax:22,lootTableId:'boss:scorchingCanyon:fireDragonGod'},
    },
};

// A field-equivalent baseline, without registering a new spawn on an existing wild map.
const dragon=FIELD_BALANCE.magicDragonLord;
const huangquanDropFactor=.90;
export const HUANGQUAN_BALANCE:Omit<FieldMonsterBalance,'mapId'>={
    // Round defense up so both bounds stay above Zuma's 10–18.
    level:50,hp:8000,attack:[46,58],defense:[11,19],
    attackIntervalMs:dragon.attackIntervalMs,regenPerSecond:11,respawnMs:840_000,
    tierRates:Object.fromEntries(Object.entries(dragon.tierRates).map(([tier,p])=>[tier,p*huangquanDropFactor])),
    paralysisRingChanceBps:(dragon.paralysisRingChanceBps??0)*huangquanDropFactor,
    reward:{
        ...dragon.reward,experience:1104,lootTableId:'boss:bossHomeTomb:huangquanLeader',
        goldChanceBps:(dragon.reward.goldChanceBps??10000)*huangquanDropFactor,
        yuanbaoChanceBps:(dragon.reward.yuanbaoChanceBps??10000)*huangquanDropFactor,
    },
};
