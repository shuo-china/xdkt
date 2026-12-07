import { FIELD_BALANCE } from './FieldBalance';
/** Default per-monster rewards. Spawn overrides replace only explicitly supplied fields. */
export interface MonsterReward {experience:number;goldMin:number;goldMax:number;yuanbaoMin:number;yuanbaoMax:number;yuanbaoChanceBps?:number;lootTableId:string}
export const MONSTER_REWARDS:Record<string,MonsterReward>=Object.fromEntries(
    Object.entries(FIELD_BALANCE).map(([id,field])=>[id,field.reward]));
export const FIRE_DRAGON_REWARDS:Record<string,MonsterReward>=Object.fromEntries(
    Object.entries(FIELD_BALANCE).filter(([,field])=>field.mapId==='scorchingCanyon').map(([id,field])=>[id,field.reward]));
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
