import type { MonsterReward } from './MonsterRewards';
import { FIRE_DRAGON_REWARDS, MONSTER_REWARDS } from './MonsterRewards';
/** Final effective combat values. speed is world units/second; timings are milliseconds. */
export interface MonsterTemplate {id:string;name:string;enabled:boolean;category:'normal'|'boss';status:'field'|'preview'|'disabled';unitId:number;hp:number;attackRange:[number,number];rollAttack:boolean;attackIntervalMs:number;speed:number;radius:number;hurtRadius:number;skill:{id:number;range:number;delayTime:number;bullets:number[]};bullet:any;reward?:MonsterReward|null}
export const MONSTER_TEMPLATES:Record<string,MonsterTemplate>={
  "corpseKing": {
    "id": "corpseKing",
    "name": "尸王",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 619152,
    "hp": 500,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 619152,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61915201
      ]
    },
    "bullet": {
      "id": 61915201,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      18,
      38
    ],
    "rollAttack": true,
    "attackIntervalMs": 2800
  },
  "blackJawSpider": {
    "id": "blackJawSpider",
    "name": "黑锷蜘蛛",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 619118,
    "hp": 400,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 619118,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61911801
      ]
    },
    "bullet": {
      "id": 61911801,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      12,
      32
    ],
    "rollAttack": true,
    "attackIntervalMs": 1500
  },
  "womaWarlord": {
    "id": "womaWarlord",
    "name": "沃玛战将",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 619033,
    "hp": 420,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 619033,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61903301
      ]
    },
    "bullet": {
      "id": 61903301,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      26,
      26
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "womaGuard": {
    "id": "womaGuard",
    "name": "沃玛卫士",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 619151,
    "hp": 1000,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 619151,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61915101
      ]
    },
    "bullet": {
      "id": 61915101,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      22,
      42
    ],
    "rollAttack": true,
    "attackIntervalMs": 1500
  },
  "huangquanLeader": {
    "id": "huangquanLeader",
    "name": "黄泉教主",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 610148,
    "hp": 6500,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610148,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61014801
      ]
    },
    "bullet": {
      "id": 61014801,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      45,
      85
    ],
    "rollAttack": true,
    "attackIntervalMs": 1800
  },
  "scorpion": {
    "id": "scorpion",
    "name": "蝎子",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 619083,
    "hp": 45,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 619083,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61908301
      ]
    },
    "bullet": {
      "id": 61908301,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      7,
      16
    ],
    "rollAttack": true,
    "attackIntervalMs": 2500
  },
  "hookCat": {
    "id": "hookCat",
    "name": "多钩猫",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610025,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610025,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61002501
      ]
    },
    "bullet": {
      "id": 61002501,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "orc": {
    "id": "orc",
    "name": "半兽人",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610100,
    "hp": 30,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610100,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61010001
      ]
    },
    "bullet": {
      "id": 61010001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      4,
      9
    ],
    "rollAttack": true,
    "attackIntervalMs": 2500
  },
  "scarecrow": {
    "id": "scarecrow",
    "name": "稻草人",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610027,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610027,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61002701
      ]
    },
    "bullet": {
      "id": 61002701,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "womaWarrior": {
    "id": "womaWarrior",
    "name": "沃玛战士",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610030,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610030,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61003001
      ]
    },
    "bullet": {
      "id": 61003001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "niumoKing": {
    "id": "niumoKing",
    "name": "牛魔王",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 610207,
    "hp": 3000,
    "speed": 1.55,
    "radius": 0.65,
    "hurtRadius": 0.68,
    "skill": {
      "id": 610207,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61020701
      ]
    },
    "bullet": {
      "id": 61020701,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      32,
      64
    ],
    "rollAttack": true,
    "attackIntervalMs": 2000
  },
  "bloodZombie": {
    "id": "bloodZombie",
    "name": "血僵尸",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610116,
    "hp": 350,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610116,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61011601
      ]
    },
    "bullet": {
      "id": 61011601,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      22,
      22
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "demonDragonBruiser": {
    "id": "demonDragonBruiser",
    "name": "魔龙力士",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610211,
    "hp": 750,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610211,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61021101
      ]
    },
    "bullet": {
      "id": 61021101,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      40,
      40
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "hongmoPigGuard": {
    "id": "hongmoPigGuard",
    "name": "虹魔猪卫",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610103,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610103,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61010301
      ]
    },
    "bullet": {
      "id": 61010301,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "fireDragonGod": {
    "id": "fireDragonGod",
    "name": "火龙神",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 610800,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610800,
      "range": 140,
      "delayTime": 400,
      "bullets": [
        61080001
      ]
    },
    "bullet": {
      "id": 61080001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "zumaGuardian": {
    "id": "zumaGuardian",
    "name": "祖玛卫士",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610062,
    "hp": 1100,
    "speed": 1.55,
    "radius": 0.55,
    "hurtRadius": 0.58,
    "skill": {
      "id": 610062,
      "range": 110,
      "delayTime": 500,
      "bullets": [
        61006201
      ]
    },
    "bullet": {
      "id": 61006201,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      27,
      44
    ],
    "rollAttack": true,
    "attackIntervalMs": 2000
  },
  "zumaStatue": {
    "id": "zumaStatue",
    "name": "祖玛雕像",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610061,
    "hp": 1000,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610061,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61006101
      ]
    },
    "bullet": {
      "id": 61006101,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      22,
      28
    ],
    "rollAttack": true,
    "attackIntervalMs": 2000
  },
  "demonDragonBladesman": {
    "id": "demonDragonBladesman",
    "name": "魔龙刀兵",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610213,
    "hp": 600,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610213,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61021301
      ]
    },
    "bullet": {
      "id": 61021301,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      34,
      34
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "womaLeader": {
    "id": "womaLeader",
    "name": "沃玛教主",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 610034,
    "hp": 4500,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610034,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61003401
      ]
    },
    "bullet": {
      "id": 61003401,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      35,
      90
    ],
    "rollAttack": true,
    "attackIntervalMs": 2500
  },
  "magicDragonLord": {
    "id": "magicDragonLord",
    "name": "魔龙教主",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 610218,
    "hp": 9000,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610218,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61021801
      ]
    },
    "bullet": {
      "id": 61021801,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [60,120],
    "rollAttack": true,
    "attackIntervalMs": 1200
  },
  "zumaLeader": {
    "id": "zumaLeader",
    "name": "祖玛教主",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610150,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610150,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61015001
      ]
    },
    "bullet": {
      "id": 61015001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "redBoar": {
    "id": "redBoar",
    "name": "红野猪",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610110,
    "hp": 300,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610110,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61011001
      ]
    },
    "bullet": {
      "id": 61011001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      18,
      25
    ],
    "rollAttack": true,
    "attackIntervalMs": 2000
  },
  "blackBoar": {
    "id": "blackBoar",
    "name": "黑野猪",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610111,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610111,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61011101
      ]
    },
    "bullet": {
      "id": 61011101,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "whiteBoar": {
    "id": "whiteBoar",
    "name": "白野猪",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610112,
    "hp": 1400,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610112,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61011201
      ]
    },
    "bullet": {
      "id": 61011201,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      30,
      55
    ],
    "rollAttack": true,
    "attackIntervalMs": 1800
  },
  "blackMaggot": {
    "id": "blackMaggot",
    "name": "blackMaggot",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610074,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610074,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61007401
      ]
    },
    "bullet": {
      "id": 61007401,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "centipede": {
    "id": "centipede",
    "name": "蜈蚣",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610073,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610073,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61007301
      ]
    },
    "bullet": {
      "id": 61007301,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "scorpionSnake": {
    "id": "scorpionSnake",
    "name": "蝎蛇",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610130,
    "hp": 330,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610130,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61013001
      ]
    },
    "bullet": {
      "id": 61013001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      22,
      28
    ],
    "rollAttack": true,
    "attackIntervalMs": 2000
  },
  "chicken": {
    "id": "chicken",
    "name": "鸡",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610160,
    "hp": 5,
    "speed": 0.7142857142857143,
    "radius": 0.32,
    "hurtRadius": 0.35,
    "skill": {
      "id": 610160,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61016001
      ]
    },
    "bullet": {
      "id": 61016001,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      1,
      1
    ],
    "rollAttack": false,
    "attackIntervalMs": 3000
  },
  "deer": {
    "id": "deer",
    "name": "鹿",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610161,
    "hp": 25,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610161,
      "range": 24,
      "delayTime": 400,
      "bullets": [
        61016101
      ]
    },
    "bullet": {
      "id": 61016101,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      2,
      4
    ],
    "rollAttack": true,
    "attackIntervalMs": 3500
  },
  "redSnake": {
    "id": "redSnake",
    "name": "红蛇",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610036,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.42,
    "hurtRadius": 0.46,
    "skill": {
      "id": 610036,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61003601
      ]
    },
    "bullet": {
      "id": 61003601,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "steelFangSpiderNew": {
    "id": "steelFangSpiderNew",
    "name": "钢牙蜘蛛",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 611114,
    "hp": 300,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 611114,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61111401
      ]
    },
    "bullet": {
      "id": 61111401,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      12,
      32
    ],
    "rollAttack": true,
    "attackIntervalMs": 1500
  },
  "evilCentipede": {
    "id": "evilCentipede",
    "name": "邪恶钳虫",
    "enabled": true,
    "category": "boss",
    "status": "field",
    "unitId": 610121,
    "hp": 2000,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610121,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61012101
      ]
    },
    "bullet": {
      "id": 61012101,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      22,
      50
    ],
    "rollAttack": true,
    "attackIntervalMs": 1800
  },
  "flowerKissSpider": {
    "id": "flowerKissSpider",
    "name": "花吻蜘蛛",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610117,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610117,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61011701
      ]
    },
    "bullet": {
      "id": 61011701,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "giantWorm": {
    "id": "giantWorm",
    "name": "巨型蠕虫",
    "enabled": false,
    "category": "normal",
    "status": "disabled",
    "unitId": 610082,
    "hp": 150,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610082,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61008201
      ]
    },
    "bullet": {
      "id": 61008201,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      8,
      8
    ],
    "rollAttack": false,
    "attackIntervalMs": 1200
  },
  "sheep": {
    "id": "sheep",
    "name": "羊",
    "enabled": true,
    "category": "normal",
    "status": "field",
    "unitId": 610043,
    "hp": 20,
    "speed": 1.55,
    "radius": 0.52,
    "hurtRadius": 0.56,
    "skill": {
      "id": 610043,
      "range": 110,
      "delayTime": 400,
      "bullets": [
        61004301
      ]
    },
    "bullet": {
      "id": 61004301,
      "dmg": 10000,
      "decType": 1,
      "decTime": 0,
      "decOnCreation": 0,
      "decLimit": 1,
      "lifeTime": 0
    },
    "attackRange": [
      1,
      3
    ],
    "rollAttack": true,
    "attackIntervalMs": 3000
  }
};

// Use the temple fighters' melee reach and collision body, with contact timed to each clip.
function womaBull(id: string, name: string, unitId: number, hp: number,
                  attackRange: [number, number], attackIntervalMs: number, contactMs: number): MonsterTemplate {
    const fighter = MONSTER_TEMPLATES.womaWarlord;
    const bulletId = unitId * 100 + 1;
    return {
        ...fighter, id, name, unitId, hp, attackRange, attackIntervalMs, rollAttack: true,
        skill: {...fighter.skill, id: unitId, delayTime: contactMs, bullets: [bulletId]},
        bullet: {...fighter.bullet, id: bulletId},
    };
}
MONSTER_TEMPLATES.niutoumo = womaBull('niutoumo', '牛头魔', 619200, 805, [23, 33], 2160, 700);
MONSTER_TEMPLATES.niumoGuard = womaBull('niumoGuard', '牛魔侍卫', 619043, 845, [24, 34], 2170, 400);

for(const template of Object.values(MONSTER_TEMPLATES))template.reward=template.enabled?MONSTER_REWARDS[template.id]||null:null;

type FieldCombat = [hp: number, minAttack: number, maxAttack: number, intervalMs?: number];

function fieldTemplates(stats: Record<string, FieldCombat>, rewards: Record<string, MonsterReward> = {}): Record<string, MonsterTemplate> {
    const templates: Record<string, MonsterTemplate> = {};
    for (const [kind, [hp, minAttack, maxAttack, intervalMs]] of Object.entries(stats)) {
        const base = MONSTER_TEMPLATES[kind];
        templates[kind] = {
            ...base, hp, attackRange: [minAttack, maxAttack], rollAttack: true,
            attackIntervalMs: intervalMs ?? base.attackIntervalMs, reward: rewards[kind] ?? base.reward,
        };
    }
    return templates;
}

// Field HP and attack cadence are tuned together against a fixed warrior loadout.
// Sustained DPS increases more between maps than between ordinary species in one map.
// Most field bosses share the strongest ordinary monster’s attack interval.
const FIELD_TEMPLATES: Record<string, Record<string, MonsterTemplate>> = {
    squareForest: fieldTemplates({
        sheep: [24, 5, 7, 2550],
        deer: [28, 5, 7, 2300],
        orc: [70, 5, 8, 2250],
        evilCentipede: [700, 8, 14, 2250],
    }),
    centipedeCave: fieldTemplates({
        scorpion: [145, 8, 13, 2525],
        steelFangSpiderNew: [260, 9, 13, 2275],
        blackJawSpider: [390, 10, 14, 2280],
        corpseKing: [2550, 13, 24, 2280],
    }),
    lostDesert: fieldTemplates({
        redBoar: [550, 13, 20, 2290],
        scorpionSnake: [740, 14, 20, 2150],
        whiteBoar: [970, 17, 23, 2260],
        niumoKing: [5700, 22, 36, 2260],
    }),
    womaForestTemple: fieldTemplates({
        womaWarlord: [1200, 20, 29, 2155],
        niutoumo: [1450, 21, 31, 2160],
        niumoGuard: [1650, 23, 32, 2170],
        womaGuard: [1850, 24, 34, 2180],
        womaLeader: [13000, 33, 53, 2180],
    }),
    womaTemple: fieldTemplates({
        bloodZombie: [2800, 33, 48, 2360],
        zumaStatue: [4050, 36, 50, 2315],
        zumaGuardian: [5500, 37, 53, 2175],
        huangquanLeader: [37500, 47, 75, 2175],
    }),
    demonDragonWasteland: fieldTemplates({
        demonDragonBladesman: [11500, 56, 78, 2320],
        demonDragonBruiser: [14000, 63, 87, 2255],
        magicDragonLord: [110000, 72, 108, 2255],
    }),
    scorchingCanyon: fieldTemplates({
        demonDragonBladesman: [18000, 79, 103, 2250],
        demonDragonBruiser: [23000, 90, 116, 2250],
        fireDragonGod: [150000, 81, 105, 1950],
    }, FIRE_DRAGON_REWARDS),
};

export function monsterTemplateForMap(mapId: string | undefined, kind: string) {
    return FIELD_TEMPLATES[mapId ?? '']?.[kind] ?? MONSTER_TEMPLATES[kind];
}
export function validateMonsterTemplates(templates:Record<string,MonsterTemplate>=MONSTER_TEMPLATES){
 for(const [id,t] of Object.entries(templates)){
  const positive=(n:number)=>Number.isFinite(n)&&n>0;
  if(t.id!==id||!['normal','boss'].includes(t.category)||!['field','preview','disabled'].includes(t.status)||typeof t.enabled!=='boolean'||t.enabled!==(t.status==='field')||!positive(t.hp)||!Array.isArray(t.attackRange)||t.attackRange.length!==2||t.attackRange.some(n=>!Number.isFinite(n)||n<0)||t.attackRange[1]<t.attackRange[0]||typeof t.rollAttack!=='boolean'||!positive(t.attackIntervalMs)||!Number.isFinite(t.skill?.delayTime)||t.skill.delayTime<0||t.attackIntervalMs<t.skill.delayTime||!positive(t.speed)||!positive(t.radius)||!positive(t.hurtRadius))throw new Error('Invalid monster template: '+id);
 }
}
validateMonsterTemplates();
for (const templates of Object.values(FIELD_TEMPLATES)) validateMonsterTemplates(templates);
