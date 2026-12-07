/** Default per-monster rewards. Spawn overrides replace only explicitly supplied fields. */
export interface MonsterReward {experience:number;goldMin:number;goldMax:number;yuanbaoMin:number;yuanbaoMax:number;yuanbaoChanceBps?:number;lootTableId:string}
export const MONSTER_REWARDS:Record<string,MonsterReward>={
  "sheep": {
    "experience": 5,
    "goldMin": 24,
    "goldMax": 36,
    "yuanbaoChanceBps": 200,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:squareForest"
  },
  "deer": {
    "experience": 8,
    "goldMin": 34,
    "goldMax": 52,
    "yuanbaoChanceBps": 285,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:squareForest:deer"
  },
  "orc": {
    "experience": 12,
    "goldMin": 52,
    "goldMax": 78,
    "yuanbaoChanceBps": 420,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:squareForest:orc"
  },
  "scorpion": {
    "experience": 13,
    "goldMin": 84,
    "goldMax": 126,
    "yuanbaoChanceBps": 450,
    "yuanbaoMin": 1,
    "yuanbaoMax": 1,
    "lootTableId": "normal:centipedeCave"
  },
  "steelFangSpiderNew": {
    "experience": 19,
    "goldMin": 126,
    "goldMax": 187,
    "yuanbaoChanceBps": 500,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:centipedeCave:spiders"
  },
  "blackJawSpider": {
    "experience": 28,
    "goldMin": 164,
    "goldMax": 245,
    "yuanbaoChanceBps": 580,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:centipedeCave:blackJawSpider"
  },
  "corpseKing": {
    "experience": 145,
    "goldMin": 1650,
    "goldMax": 2480,
    "yuanbaoMin": 12,
    "yuanbaoMax": 19,
    "lootTableId": "boss:centipedeCave:corpseKing"
  },
  "redBoar": {
    "experience": 32,
    "goldMin": 209,
    "goldMax": 314,
    "yuanbaoChanceBps": 620,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:lostDesert"
  },
  "scorpionSnake": {
    "experience": 43,
    "goldMin": 263,
    "goldMax": 393,
    "yuanbaoChanceBps": 670,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:lostDesert:scorpionSnake"
  },
  "whiteBoar": {
    "experience": 60,
    "goldMin": 343,
    "goldMax": 513,
    "yuanbaoChanceBps": 720,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:lostDesert:whiteBoar"
  },
  "evilCentipede": {
    "experience": 50,
    "goldMin": 375,
    "goldMax": 560,
    "yuanbaoMin": 5,
    "yuanbaoMax": 8,
    "lootTableId": "boss:squareForest:evilCentipede"
  },
  "womaGuard": {
    "experience": 150,
    "goldMin": 447,
    "goldMax": 671,
    "yuanbaoChanceBps": 900,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple:womaGuard"
  },
  "womaWarlord": {
    "experience": 90,
    "goldMin": 380,
    "goldMax": 571,
    "yuanbaoChanceBps": 800,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple"
  },
  "niutoumo": {
    "experience": 108,
    "goldMin": 402,
    "goldMax": 604,
    "yuanbaoChanceBps": 830,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple:niutoumo"
  },
  "niumoGuard": {
    "experience": 128,
    "goldMin": 427,
    "goldMax": 642,
    "yuanbaoChanceBps": 870,
    "yuanbaoMin": 1,
    "yuanbaoMax": 2,
    "lootTableId": "normal:womaForestTemple:niumoGuard"
  },
  "womaLeader": {
    "experience": 700,
    "goldMin": 7560,
    "goldMax": 11340,
    "yuanbaoMin": 32,
    "yuanbaoMax": 48,
    "lootTableId": "boss:womaForestTemple:womaLeader"
  },
  "bloodZombie": {
    "experience": 300,
    "goldMin": 522,
    "goldMax": 782,
    "yuanbaoChanceBps": 900,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:womaTemple"
  },
  "zumaStatue": {
    "experience": 425,
    "goldMin": 647,
    "goldMax": 970,
    "yuanbaoChanceBps": 1000,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:womaTemple:guardians"
  },
  "zumaGuardian": {
    "experience": 595,
    "goldMin": 772,
    "goldMax": 1160,
    "yuanbaoChanceBps": 1100,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:womaTemple:zumaGuardian"
  },
  "huangquanLeader": {
    "experience": 2200,
    "goldMin": 15810,
    "goldMax": 23710,
    "yuanbaoMin": 45,
    "yuanbaoMax": 70,
    "lootTableId": "boss:womaTemple:huangquanLeader"
  },
  "niumoKing": {
    "experience": 280,
    "goldMin": 3470,
    "goldMax": 5210,
    "yuanbaoMin": 23,
    "yuanbaoMax": 36,
    "lootTableId": "boss:lostDesert:niumoKing"
  },
  "demonDragonBladesman": {
    "experience": 1100,
    "goldMin": 893,
    "goldMax": 1340,
    "yuanbaoChanceBps": 1200,
    "yuanbaoMin": 1,
    "yuanbaoMax": 3,
    "lootTableId": "normal:demonDragonWasteland"
  },
  "demonDragonBruiser": {
    "experience": 1550,
    "goldMin": 1090,
    "goldMax": 1640,
    "yuanbaoChanceBps": 1200,
    "yuanbaoMin": 2,
    "yuanbaoMax": 3,
    "lootTableId": "normal:demonDragonWasteland:demonDragonBruiser"
  },
  "magicDragonLord": {
    "experience": 8000,
    "goldMin": 38350,
    "goldMax": 57530,
    "yuanbaoMin": 80,
    "yuanbaoMax": 120,
    "lootTableId": "boss:demonDragonWasteland:magicDragonLord"
  }
};
// Placeholder monsters share their art with the wasteland, but the canyon has its own rewards.
export const FIRE_DRAGON_REWARDS: Record<string, MonsterReward> = {
    demonDragonBladesman: {
        experience: 1800, goldMin: 1300, goldMax: 1950,
        yuanbaoMin: 2, yuanbaoMax: 3, yuanbaoChanceBps: 1250,
        lootTableId: 'normal:scorchingCanyon:demonDragonBladesman',
    },
    demonDragonBruiser: {
        experience: 2300, goldMin: 1600, goldMax: 2400,
        yuanbaoMin: 2, yuanbaoMax: 4, yuanbaoChanceBps: 1400,
        lootTableId: 'normal:scorchingCanyon:demonDragonBruiser',
    },
    fireDragonGod: {
        experience: 10000, goldMin: 45000, goldMax: 67500,
        yuanbaoMin: 100, yuanbaoMax: 140,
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
