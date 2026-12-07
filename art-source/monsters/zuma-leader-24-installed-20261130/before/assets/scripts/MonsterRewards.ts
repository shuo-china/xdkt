/** Default per-monster rewards. Spawn overrides replace only explicitly supplied fields. */
export interface MonsterReward {experience:number;goldMin:number;goldMax:number;yuanbaoMin:number;yuanbaoMax:number;yuanbaoChanceBps?:number;lootTableId:string}
export const MONSTER_REWARDS:Record<string,MonsterReward>={
  "sheep": {
    "experience": 5,
    "goldMin": 32,
    "goldMax": 49,
    "yuanbaoChanceBps": 400,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:squareForest"
  },
  "deer": {
    "experience": 8,
    "goldMin": 46,
    "goldMax": 70,
    "yuanbaoChanceBps": 570,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:squareForest:deer"
  },
  "orc": {
    "experience": 12,
    "goldMin": 82,
    "goldMax": 123,
    "yuanbaoChanceBps": 840,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:squareForest:orc"
  },
  "scorpion": {
    "experience": 13,
    "goldMin": 113,
    "goldMax": 170,
    "yuanbaoChanceBps": 1050,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:centipedeCave"
  },
  "steelFangSpiderNew": {
    "experience": 19,
    "goldMin": 170,
    "goldMax": 252,
    "yuanbaoChanceBps": 1200,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:centipedeCave:spiders"
  },
  "blackJawSpider": {
    "experience": 28,
    "goldMin": 221,
    "goldMax": 331,
    "yuanbaoChanceBps": 1380,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:centipedeCave:blackJawSpider"
  },
  "corpseKing": {
    "experience": 145,
    "goldMin": 1320,
    "goldMax": 1984,
    "yuanbaoMin": 12,
    "yuanbaoMax": 19,
    "lootTableId": "boss:centipedeCave:corpseKing"
  },
  "redBoar": {
    "experience": 32,
    "goldMin": 282,
    "goldMax": 424,
    "yuanbaoChanceBps": 1550,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:lostDesert"
  },
  "scorpionSnake": {
    "experience": 43,
    "goldMin": 355,
    "goldMax": 531,
    "yuanbaoChanceBps": 1876,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:lostDesert:scorpionSnake"
  },
  "whiteBoar": {
    "experience": 60,
    "goldMin": 463,
    "goldMax": 693,
    "yuanbaoChanceBps": 2016,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:lostDesert:whiteBoar"
  },
  "evilCentipede": {
    "experience": 50,
    "goldMin": 300,
    "goldMax": 448,
    "yuanbaoMin": 5,
    "yuanbaoMax": 8,
    "lootTableId": "boss:squareForest:evilCentipede"
  },
  "womaGuard": {
    "experience": 156,
    "goldMin": 603,
    "goldMax": 906,
    "yuanbaoChanceBps": 2520,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple:womaGuard"
  },
  "womaWarlord": {
    "experience": 95,
    "goldMin": 513,
    "goldMax": 771,
    "yuanbaoChanceBps": 2240,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple"
  },
  "niutoumo": {
    "experience": 118,
    "goldMin": 543,
    "goldMax": 815,
    "yuanbaoChanceBps": 2324,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple:niutoumo"
  },
  "niumoGuard": {
    "experience": 136,
    "goldMin": 576,
    "goldMax": 867,
    "yuanbaoChanceBps": 2436,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple:niumoGuard"
  },
  "womaLeader": {
    "experience": 700,
    "goldMin": 6048,
    "goldMax": 9072,
    "yuanbaoMin": 36,
    "yuanbaoMax": 54,
    "lootTableId": "boss:womaForestTemple:womaLeader"
  },
  "bloodZombie": {
    "experience": 265,
    "goldMin": 705,
    "goldMax": 1056,
    "yuanbaoChanceBps": 4000,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:womaTemple"
  },
  "zumaStatue": {
    "experience": 425,
    "goldMin": 873,
    "goldMax": 1310,
    "yuanbaoChanceBps": 4650,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:womaTemple:guardians"
  },
  "zumaGuardian": {
    "experience": 595,
    "goldMin": 1042,
    "goldMax": 1566,
    "yuanbaoChanceBps": 5200,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:womaTemple:zumaGuardian"
  },
  "huangquanLeader": {
    "experience": 2200,
    "goldMin": 12648,
    "goldMax": 18968,
    "yuanbaoMin": 66,
    "yuanbaoMax": 100,
    "lootTableId": "boss:womaTemple:huangquanLeader"
  },
  "niumoKing": {
    "experience": 280,
    "goldMin": 2776,
    "goldMax": 4168,
    "yuanbaoMin": 23,
    "yuanbaoMax": 36,
    "lootTableId": "boss:lostDesert:niumoKing"
  },
  "demonDragonBladesman": {
    "experience": 1100,
    "goldMin": 1206,
    "goldMax": 1809,
    "yuanbaoChanceBps": 5600,
    "yuanbaoMin": 3,
    "yuanbaoMax": 6,
    "lootTableId": "normal:demonDragonWasteland"
  },
  "demonDragonBruiser": {
    "experience": 1550,
    "goldMin": 1472,
    "goldMax": 2214,
    "yuanbaoChanceBps": 5700,
    "yuanbaoMin": 4,
    "yuanbaoMax": 7,
    "lootTableId": "normal:demonDragonWasteland:demonDragonBruiser"
  },
  "magicDragonLord": {
    "experience": 8000,
    "goldMin": 30680,
    "goldMax": 46024,
    "yuanbaoMin": 110,
    "yuanbaoMax": 155,
    "lootTableId": "boss:demonDragonWasteland:magicDragonLord"
  }
};
const CANYON_NORMAL_REWARD: MonsterReward = {
    experience: 1800, goldMin: 1780, goldMax: 2670,
    yuanbaoMin: 6, yuanbaoMax: 9, yuanbaoChanceBps: 5600,
    lootTableId: 'normal:scorchingCanyon:templeGuard',
};
export const FIRE_DRAGON_REWARDS: Record<string, MonsterReward> = {
    fireLizard: CANYON_NORMAL_REWARD,
    templeGuard: CANYON_NORMAL_REWARD,
    giantScytheSpider: {
        experience: 2300, goldMin: 2150, goldMax: 3225,
        yuanbaoMin: 7, yuanbaoMax: 10, yuanbaoChanceBps: 6000,
        lootTableId: 'normal:scorchingCanyon:giantScytheSpider',
    },
    fireDragonGod: {
        experience: 10000, goldMin: 65000, goldMax: 95000,
        yuanbaoMin: 200, yuanbaoMax: 270,
        lootTableId: 'boss:scorchingCanyon:fireDragonGod',
    },
};
/** Legacy non-deployed/test map compatibility. Current field monsters use template rewards and spawn cooldowns. */
export const LEGACY_MONSTER_ECONOMY={
  "normalMonsterRewards": [
    {
      "id": "forest",
      "name": "新手森林",
      "mapId": "noviceCamp",
      "goldMin": 180,
      "goldMax": 260,
      "yuanbao": 0,
      "equipmentChanceBps": 800,
      "equipmentTierWeights": [
        85,
        15,
        0,
        0,
        0,
        0
      ],
      "proposedRespawnMs": 8000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "cave",
      "name": "蜈蚣洞",
      "mapId": "centipedeCave",
      "goldMin": 450,
      "goldMax": 650,
      "yuanbao": 0,
      "equipmentChanceBps": 1000,
      "equipmentTierWeights": [
        20,
        65,
        15,
        0,
        0,
        0
      ],
      "proposedRespawnMs": 10000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "desert",
      "name": "迷失沙漠",
      "mapId": "lostDesert",
      "goldMin": 800,
      "goldMax": 1200,
      "yuanbao": 0,
      "equipmentChanceBps": 1000,
      "equipmentTierWeights": [
        0,
        55,
        42,
        3,
        0,
        0
      ],
      "proposedRespawnMs": 12000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "woma",
      "name": "沃玛寺庙（普通怪经济待配）",
      "mapId": "womaTemple",
      "goldMin": 900,
      "goldMax": 1300,
      "yuanbao": 0,
      "equipmentChanceBps": 1100,
      "equipmentTierWeights": [
        0,
        40,
        55,
        5,
        0,
        0
      ],
      "proposedRespawnMs": 15000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "plague",
      "name": "瘟疫之地（后续开放）",
      "mapId": "plagueLand",
      "goldMin": 1100,
      "goldMax": 1500,
      "yuanbao": 0,
      "equipmentChanceBps": 1100,
      "equipmentTierWeights": [
        0,
        25,
        67,
        8,
        0,
        0
      ],
      "proposedRespawnMs": 15000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "dragon",
      "name": "魔龙荒原（后续开放）",
      "mapId": "demonDragonWasteland",
      "goldMin": 1400,
      "goldMax": 1800,
      "yuanbao": 0,
      "equipmentChanceBps": 1200,
      "equipmentTierWeights": [
        0,
        15,
        70,
        14,
        1,
        0
      ],
      "proposedRespawnMs": 18000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "fire",
      "name": "火龙峡谷（普通怪经济待配）",
      "mapId": "scorchingCanyon",
      "goldMin": 1700,
      "goldMax": 2300,
      "yuanbao": 0,
      "equipmentChanceBps": 1200,
      "equipmentTierWeights": [
        0,
        10,
        65,
        23,
        2,
        0
      ],
      "proposedRespawnMs": 20000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "forest-actual",
      "name": "森林",
      "mapId": "squareForest",
      "goldMin": 180,
      "goldMax": 260,
      "yuanbao": 0,
      "equipmentChanceBps": 800,
      "equipmentTierWeights": [
        85,
        15,
        0,
        0,
        0,
        0
      ],
      "proposedRespawnMs": 8000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    },
    {
      "id": "woma-actual",
      "name": "沃玛寺庙",
      "mapId": "womaForestTemple",
      "goldMin": 900,
      "goldMax": 1300,
      "yuanbao": 0,
      "equipmentChanceBps": 1100,
      "equipmentTierWeights": [
        0,
        40,
        55,
        5,
        0,
        0
      ],
      "proposedRespawnMs": 15000,
      "enabled": false,
      "expectedKillSecondsRange": [
        5,
        12
      ]
    }
  ],
  "bosses": [
    {
      "id": "B1",
      "name": "白野猪/邪恶钳虫的独立精英版",
      "respawnMinutes": 10,
      "gold": 8000,
      "yuanbaoMin": 20,
      "yuanbaoMax": 30,
      "equipmentTierWeights": [
        0,
        80,
        20,
        0,
        0,
        0
      ],
      "extraEquipmentChanceBps": 0,
      "targetKillSeconds": [
        20,
        40
      ],
      "enabled": false,
      "existingResourceId": null,
      "currentDeployedMapId": null
    },
    {
      "id": "B2",
      "name": "沃玛教主",
      "respawnMinutes": 30,
      "gold": 30000,
      "yuanbaoMin": 80,
      "yuanbaoMax": 120,
      "equipmentTierWeights": [
        0,
        30,
        65,
        5,
        0,
        0
      ],
      "extraEquipmentChanceBps": 1500,
      "targetKillSeconds": [
        40,
        75
      ],
      "enabled": true,
      "existingResourceId": "womaLeader",
      "currentDeployedMapId": "womaForestTemple"
    },
    {
      "id": "B3",
      "name": "祖玛教主",
      "respawnMinutes": 45,
      "gold": 60000,
      "yuanbaoMin": 180,
      "yuanbaoMax": 220,
      "equipmentTierWeights": [
        0,
        0,
        80,
        19,
        1,
        0
      ],
      "extraEquipmentChanceBps": 2500,
      "targetKillSeconds": [
        60,
        90
      ],
      "enabled": true,
      "existingResourceId": "zumaLeader",
      "currentDeployedMapId": "plagueLand"
    },
    {
      "id": "B4",
      "name": "瘟疫领主（暂定名，待制作）",
      "respawnMinutes": 60,
      "gold": 120000,
      "yuanbaoMin": 350,
      "yuanbaoMax": 450,
      "equipmentTierWeights": [
        0,
        0,
        55,
        42,
        3,
        0
      ],
      "extraEquipmentChanceBps": 3500,
      "targetKillSeconds": [
        90,
        120
      ],
      "enabled": false,
      "existingResourceId": null,
      "currentDeployedMapId": null
    },
    {
      "id": "B5",
      "name": "魔龙教主",
      "respawnMinutes": 90,
      "gold": 240000,
      "yuanbaoMin": 650,
      "yuanbaoMax": 750,
      "equipmentTierWeights": [
        0,
        0,
        20,
        72,
        7.8,
        0.2
      ],
      "extraEquipmentChanceBps": 0,
      "targetKillSeconds": [
        90,
        150
      ],
      "enabled": true,
      "existingResourceId": "magicDragonLord",
      "currentDeployedMapId": "demonDragonWasteland"
    },
    {
      "id": "B6",
      "name": "火龙（待制作）",
      "respawnMinutes": 120,
      "gold": 400000,
      "yuanbaoMin": 1000,
      "yuanbaoMax": 1200,
      "equipmentTierWeights": [
        0,
        0,
        0,
        88,
        11,
        1
      ],
      "extraEquipmentChanceBps": 2500,
      "targetKillSeconds": [
        120,
        180
      ],
      "enabled": false,
      "existingResourceId": null,
      "currentDeployedMapId": null
    }
  ],
  "bossBindings": {
    "womaLeader": "B2",
    "zumaLeader": "B3",
    "magicDragonLord": "B5"
  },
  "baseExperience": {
    "normal": 5,
    "boss": 20
  }
};
