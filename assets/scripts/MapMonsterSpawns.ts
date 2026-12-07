import { FIELD_BALANCE } from './FieldBalance';
import { MONSTER_TEMPLATES } from './MonsterTemplates';
import { populateField } from './FieldPopulation';
import type { MonsterReward } from './MonsterRewards';
import type { MapConfig } from './Battle';
export interface MapMonsterSpawn {spawnId:string;mapId:string;monsterId:string;location:{x:number;y:number};count:1;populationMode?:'fixed'|'supplemental';populationSpacing?:'clearanceOnly';rewardOverride?:Partial<MonsterReward>;respawn:{mode:'afterDeath';delayMs:number;jitterMs:0;persist:true}}
/** Authored placements and species weights. Their original IDs are also persistent save keys.
 * Tied shares follow species order. In the trial field, the twelfth ordinary slot goes to an orc. */
export const MAP_MONSTER_SPAWNS:Record<string,MapMonsterSpawn[]>={
  "squareForest": [
    {
      "spawnId": "squareForest|deer|10.125|3.375",
      "mapId": "squareForest",
      "monsterId": "deer",
      "location": {
        "x": 10.125,
        "y": 3.375
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.deer.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|deer|-12.375|4.875",
      "mapId": "squareForest",
      "monsterId": "deer",
      "location": {
        "x": -12.375,
        "y": 4.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.deer.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|deer|-3.375|-14.625",
      "mapId": "squareForest",
      "monsterId": "deer",
      "location": {
        "x": -3.375,
        "y": -14.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.deer.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|orc|-9.375|15.375",
      "mapId": "squareForest",
      "monsterId": "orc",
      "location": {
        "x": -9.375,
        "y": 15.375
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.orc.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|sheep|5.625|12.375",
      "mapId": "squareForest",
      "monsterId": "sheep",
      "location": {
        "x": 5.625,
        "y": 12.375
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.sheep.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|sheep|-18.375|-2.625",
      "mapId": "squareForest",
      "monsterId": "sheep",
      "location": {
        "x": -9.625,
        "y": -8.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.sheep.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|sheep|7.125|-16.125",
      "mapId": "squareForest",
      "monsterId": "sheep",
      "location": {
        "x": -3.625,
        "y": -5.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.sheep.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|orc|-18.375|-16.125",
      "mapId": "squareForest",
      "monsterId": "orc",
      "location": {
        "x": -18.375,
        "y": -16.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.orc.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|orc|17.625|-8.625",
      "mapId": "squareForest",
      "monsterId": "orc",
      "location": {
        "x": 17.625,
        "y": -8.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.orc.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|deer|0.875|5.875",
      "mapId": "squareForest",
      "monsterId": "deer",
      "location": {
        "x": 13.625,
        "y": 0.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.deer.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|corpseKing|23.875|21.125",
      "mapId": "squareForest",
      "monsterId": "evilCentipede",
      "location": {
        "x": -2.625,
        "y": 6.375
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.evilCentipede.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|corpseKing|-23.375|-23.125",
      "mapId": "squareForest",
      "monsterId": "evilCentipede",
      "location": {
        "x": -23.375,
        "y": -23.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.evilCentipede.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "squareForest|deer|starter-extra",
      "mapId": "squareForest",
      "monsterId": "deer",
      "location": {"x": -10.25, "y": -4.25},
      "count": 1,
      "populationMode": "fixed",
      "respawn": {"mode": "afterDeath", "delayMs": FIELD_BALANCE.deer.respawnMs, "jitterMs": 0, "persist": true}
    },
    {
      "spawnId": "squareForest|sheep|starter-extra",
      "mapId": "squareForest",
      "monsterId": "sheep",
      "location": {"x": 5.75, "y": -4.25},
      "count": 1,
      "populationMode": "fixed",
      "respawn": {"mode": "afterDeath", "delayMs": FIELD_BALANCE.sheep.respawnMs, "jitterMs": 0, "persist": true}
    }
  ],
  "centipedeCave": [
    {
      "spawnId": "centipedeCave|evilCentipede|25.625|22.375",
      "mapId": "centipedeCave",
      "monsterId": "corpseKing",
      "location": {
        "x": 25.625,
        "y": 22.375
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.corpseKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|steelFangSpiderNew|19.625|-31.625",
      "mapId": "centipedeCave",
      "monsterId": "steelFangSpiderNew",
      "location": {
        "x": 19.625,
        "y": -31.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.steelFangSpiderNew.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|steelFangSpiderNew|-11.875|-25.625",
      "mapId": "centipedeCave",
      "monsterId": "steelFangSpiderNew",
      "location": {
        "x": 0.875,
        "y": -12.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.steelFangSpiderNew.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|steelFangSpiderNew|-7.375|-40.625",
      "mapId": "centipedeCave",
      "monsterId": "steelFangSpiderNew",
      "location": {
        "x": -7.375,
        "y": -40.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.steelFangSpiderNew.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|blackJawSpider|16.625|-12.125",
      "mapId": "centipedeCave",
      "monsterId": "blackJawSpider",
      "location": {
        "x": 16.625,
        "y": -12.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.blackJawSpider.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|blackJawSpider|-26.875|-39.125",
      "mapId": "centipedeCave",
      "monsterId": "blackJawSpider",
      "location": {
        "x": -26.875,
        "y": -39.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.blackJawSpider.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|blackJawSpider|22.625|-42.125",
      "mapId": "centipedeCave",
      "monsterId": "blackJawSpider",
      "location": {
        "x": 22.625,
        "y": -42.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.blackJawSpider.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|scorpion|-5.875|1.375",
      "mapId": "centipedeCave",
      "monsterId": "scorpion",
      "location": {
        "x": -5.875,
        "y": 1.375
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpion.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|scorpion|-32.875|-40.625",
      "mapId": "centipedeCave",
      "monsterId": "scorpion",
      "location": {
        "x": -8.375,
        "y": 13.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpion.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|scorpion|37.625|-40.625",
      "mapId": "centipedeCave",
      "monsterId": "scorpion",
      "location": {
        "x": 37.625,
        "y": -40.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpion.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|scorpion|5.875|-4.875",
      "mapId": "centipedeCave",
      "monsterId": "scorpion",
      "location": {
        "x": 5.875,
        "y": -4.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpion.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|evilCentipede|6.875|21.125",
      "mapId": "centipedeCave",
      "monsterId": "corpseKing",
      "location": {
        "x": 6.875,
        "y": 21.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.corpseKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "centipedeCave|corpseKing|-27.375|-13.125",
      "mapId": "centipedeCave",
      "monsterId": "corpseKing",
      "location": {
        "x": -27.375,
        "y": -13.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.corpseKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    }
  ],
  "lostDesert": [
    {
      "spawnId": "lostDesert|redBoar|-24.375|-47.625",
      "mapId": "lostDesert",
      "monsterId": "redBoar",
      "location": {
        "x": -24.375,
        "y": -47.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.redBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|redBoar|-55.875|-43.125",
      "mapId": "lostDesert",
      "monsterId": "redBoar",
      "location": {
        "x": -55.875,
        "y": -43.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.redBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|redBoar|-43.875|-70.125",
      "mapId": "lostDesert",
      "monsterId": "redBoar",
      "location": {
        "x": -43.875,
        "y": -70.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.redBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|whiteBoar|-27.375|-28.125",
      "mapId": "lostDesert",
      "monsterId": "whiteBoar",
      "location": {
        "x": -27.375,
        "y": -28.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.whiteBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|whiteBoar|-70.875|-55.125",
      "mapId": "lostDesert",
      "monsterId": "whiteBoar",
      "location": {
        "x": -70.875,
        "y": -55.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.whiteBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|whiteBoar|-25.875|-70.125",
      "mapId": "lostDesert",
      "monsterId": "whiteBoar",
      "location": {
        "x": -25.875,
        "y": -70.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.whiteBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|corpseKing|-40.875|10.875",
      "mapId": "lostDesert",
      "monsterId": "niumoKing",
      "location": {
        "x": -40.875,
        "y": 10.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niumoKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|scorpionSnake|-46.875|-16.125",
      "mapId": "lostDesert",
      "monsterId": "scorpionSnake",
      "location": {
        "x": -46.875,
        "y": -16.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpionSnake.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|scorpionSnake|-70.875|-70.125",
      "mapId": "lostDesert",
      "monsterId": "scorpionSnake",
      "location": {
        "x": -70.875,
        "y": -70.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpionSnake.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|scorpionSnake|-3.375|-67.125",
      "mapId": "lostDesert",
      "monsterId": "scorpionSnake",
      "location": {
        "x": -3.375,
        "y": -67.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.scorpionSnake.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|redBoar|-17.875|-16.875",
      "mapId": "lostDesert",
      "monsterId": "redBoar",
      "location": {
        "x": -17.875,
        "y": -16.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.redBoar.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|corpseKing|-21.875|8.875",
      "mapId": "lostDesert",
      "monsterId": "niumoKing",
      "location": {
        "x": -21.875,
        "y": 8.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niumoKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "lostDesert|niumoKing|46.875|50.125",
      "mapId": "lostDesert",
      "monsterId": "niumoKing",
      "location": {
        "x": 46.875,
        "y": 50.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niumoKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "lostDesert|niumoKing|35.875|-37.125",
      "mapId": "lostDesert",
      "monsterId": "niumoKing",
      "location": {
        "x": 35.875,
        "y": -37.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niumoKing.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    }
  ],
  "scorchingCanyon": [
    {"spawnId": "scorchingCanyon|fireLizard|-115.25|3.25","mapId": "scorchingCanyon","monsterId": "fireLizard","location": {"x": -115.25,"y": 3.25},"count": 1,"respawn": {"mode": "afterDeath","delayMs": FIELD_BALANCE.fireLizard.respawnMs,"jitterMs": 0,"persist": true},"populationMode": "supplemental"},
    {"spawnId": "scorchingCanyon|fireLizard|-106.25|-5.25","mapId": "scorchingCanyon","monsterId": "fireLizard","location": {"x": -106.25,"y": -5.25},"count": 1,"respawn": {"mode": "afterDeath","delayMs": FIELD_BALANCE.fireLizard.respawnMs,"jitterMs": 0,"persist": true},"populationMode": "supplemental"},
    {"spawnId": "scorchingCanyon|fireLizard|-84.25|-40.25","mapId": "scorchingCanyon","monsterId": "fireLizard","location": {"x": -84.25,"y": -40.25},"count": 1,"respawn": {"mode": "afterDeath","delayMs": FIELD_BALANCE.fireLizard.respawnMs,"jitterMs": 0,"persist": true},"populationMode": "supplemental"},
    {
      "spawnId": "scorchingCanyon|templeGuard|-119.75|15.25",
      "mapId": "scorchingCanyon",
      "monsterId": "templeGuard",
      "location": {
        "x": -119.75,
        "y": 15.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.templeGuard.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "scorchingCanyon|giantScytheSpider|-103.75|3.25",
      "mapId": "scorchingCanyon",
      "monsterId": "giantScytheSpider",
      "location": {
        "x": -103.75,
        "y": 3.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.giantScytheSpider.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "scorchingCanyon|fireDragonGod|-88.25|-45.25",
      "mapId": "scorchingCanyon",
      "monsterId": "fireDragonGod",
      "location": {
        "x": -88.25,
        "y": -45.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.fireDragonGod.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "scorchingCanyon|fireDragonGod|-24.5|48.5",
      "mapId": "scorchingCanyon",
      "monsterId": "fireDragonGod",
      "location": {
        "x": -24.5,
        "y": 48.5
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.fireDragonGod.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "scorchingCanyon|fireDragonGod|85.5|-5.5",
      "mapId": "scorchingCanyon",
      "monsterId": "fireDragonGod",
      "location": {
        "x": 85.5,
        "y": -5.5
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.fireDragonGod.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "scorchingCanyon|fireDragonGod|-79.5|33.5",
      "mapId": "scorchingCanyon",
      "monsterId": "fireDragonGod",
      "location": {
        "x": -79.5,
        "y": 33.5
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.fireDragonGod.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    }
  ],
  "demonDragonWasteland": [
    {
      "spawnId": "demonDragonWasteland|demonDragonBladesman|-77.75|-45.75",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBladesman",
      "location": {
        "x": -77.75,
        "y": -45.75
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBladesman.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|demonDragonBladesman|-125.75|-27.75",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBladesman",
      "location": {
        "x": -125.75,
        "y": -27.75
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBladesman.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|demonDragonBladesman|-95.75|-77.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBladesman",
      "location": {
        "x": -95.75,
        "y": -77.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBladesman.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|magicDragonLord|-136.25|-2.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "magicDragonLord",
      "location": {
        "x": -136.25,
        "y": -2.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.magicDragonLord.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|demonDragonBruiser|-89.75|-23.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBruiser",
      "location": {
        "x": -89.75,
        "y": -23.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBruiser.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|demonDragonBruiser|-112.25|-59.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBruiser",
      "location": {
        "x": -112.25,
        "y": -59.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBruiser.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|demonDragonBruiser|-64.25|-77.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBruiser",
      "location": {
        "x": -64.25,
        "y": -77.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBruiser.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|demonDragonBladesman|-60.25|-26.75",
      "mapId": "demonDragonWasteland",
      "monsterId": "demonDragonBladesman",
      "location": {
        "x": -60.25,
        "y": -26.75
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.demonDragonBladesman.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|magicDragonLord|-117.25|11.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "magicDragonLord",
      "location": {
        "x": -117.25,
        "y": 11.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.magicDragonLord.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "demonDragonWasteland|magicDragonLord|51.75|72.75",
      "mapId": "demonDragonWasteland",
      "monsterId": "magicDragonLord",
      "location": {
        "x": 51.75,
        "y": 72.75
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.magicDragonLord.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "demonDragonWasteland|magicDragonLord|133.75|0.25",
      "mapId": "demonDragonWasteland",
      "monsterId": "magicDragonLord",
      "location": {
        "x": 133.75,
        "y": 0.25
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.magicDragonLord.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "demonDragonWasteland|magicDragonLord|66.75|-62.75",
      "mapId": "demonDragonWasteland",
      "monsterId": "magicDragonLord",
      "location": {
        "x": 66.75,
        "y": -62.75
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.magicDragonLord.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    }
  ],
  // Preserve these IDs from existing saves: old Huangquan slots now spawn Zuma Leader.
  "womaTemple": [
    {
      "spawnId": "womaTemple|huangquanLeader|31.125|1.875",
      "mapId": "womaTemple",
      "monsterId": "zumaLeader",
      "location": {
        "x": 31.125,
        "y": 1.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|zumaStatue|-6.375|-26.625",
      "mapId": "womaTemple",
      "monsterId": "zumaStatue",
      "location": {
        "x": -6.375,
        "y": -26.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaStatue.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|zumaStatue|-37.875|-22.125",
      "mapId": "womaTemple",
      "monsterId": "zumaStatue",
      "location": {
        "x": -37.875,
        "y": -22.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaStatue.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|zumaStatue|-25.875|-52.125",
      "mapId": "womaTemple",
      "monsterId": "zumaStatue",
      "location": {
        "x": -25.875,
        "y": -52.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaStatue.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|zumaGuardian|-9.375|-8.625",
      "mapId": "womaTemple",
      "monsterId": "zumaGuardian",
      "location": {
        "x": -9.375,
        "y": -8.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaGuardian.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|zumaGuardian|-51.375|-34.125",
      "mapId": "womaTemple",
      "monsterId": "zumaGuardian",
      "location": {
        "x": -51.375,
        "y": -34.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaGuardian.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|zumaGuardian|-7.875|-58.125",
      "mapId": "womaTemple",
      "monsterId": "zumaGuardian",
      "location": {
        "x": -7.875,
        "y": -58.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaGuardian.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|bloodZombie|-30.375|4.875",
      "mapId": "womaTemple",
      "monsterId": "bloodZombie",
      "location": {
        "x": -30.375,
        "y": 4.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.bloodZombie.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|bloodZombie|-52.875|-59.625",
      "mapId": "womaTemple",
      "monsterId": "bloodZombie",
      "location": {
        "x": -52.875,
        "y": -59.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.bloodZombie.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|bloodZombie|14.625|-46.125",
      "mapId": "womaTemple",
      "monsterId": "bloodZombie",
      "location": {
        "x": 14.625,
        "y": -46.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.bloodZombie.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|bloodZombie|0.875|4.125",
      "mapId": "womaTemple",
      "monsterId": "bloodZombie",
      "location": {
        "x": 0.875,
        "y": 4.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.bloodZombie.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|huangquanLeader|44.875|16.125",
      "mapId": "womaTemple",
      "monsterId": "zumaLeader",
      "location": {
        "x": 44.875,
        "y": 16.125
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaTemple|huangquanLeader|-19.375|82.625",
      "mapId": "womaTemple",
      "monsterId": "zumaLeader",
      "location": {
        "x": -19.375,
        "y": 82.625
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "womaTemple|huangquanLeader|-86.125|6.875",
      "mapId": "womaTemple",
      "monsterId": "zumaLeader",
      "location": {
        "x": -86.125,
        "y": 6.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "womaTemple|huangquanLeader|-67.375|-70.875",
      "mapId": "womaTemple",
      "monsterId": "zumaLeader",
      "location": {
        "x": -67.375,
        "y": -70.875
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.zumaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    }
  ],
  "womaForestTemple": [
    {
      "spawnId": "womaForestTemple|womaLeader|40.650718|-21.358852",
      "mapId": "womaForestTemple",
      "monsterId": "womaLeader",
      "location": {
        "x": 40.650718,
        "y": -21.358852
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaGuard|-5.971292|-27.789474",
      "mapId": "womaForestTemple",
      "monsterId": "womaGuard",
      "location": {
        "x": -5.971292,
        "y": -27.789474
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaGuard.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaGuard|-54.200957|-8.497608",
      "mapId": "womaForestTemple",
      "monsterId": "womaGuard",
      "location": {
        "x": -54.200957,
        "y": -8.497608
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaGuard.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaGuard|-26.870813|-63.157895",
      "mapId": "womaForestTemple",
      "monsterId": "womaGuard",
      "location": {
        "x": -26.870813,
        "y": -63.157895
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaGuard.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaWarlord|-18.832536|-5.282297",
      "mapId": "womaForestTemple",
      "monsterId": "womaWarlord",
      "location": {
        "x": -18.832536,
        "y": -5.282297
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaWarlord.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaWarlord|-39.732057|-40.650718",
      "mapId": "womaForestTemple",
      "monsterId": "womaWarlord",
      "location": {
        "x": -39.732057,
        "y": -40.650718
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaWarlord.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaWarlord|8.497608|-58.334928",
      "mapId": "womaForestTemple",
      "monsterId": "womaWarlord",
      "location": {
        "x": 8.497608,
        "y": -58.334928
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaWarlord.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaWarlord|-2.985646|-10.105263",
      "mapId": "womaForestTemple",
      "monsterId": "womaWarlord",
      "location": {
        "x": -2.985646,
        "y": -10.105263
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaWarlord.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|niutoumo|-18.832536|-24.114833",
      "mapId": "womaForestTemple",
      "monsterId": "niutoumo",
      "location": {
        "x": -18.832536,
        "y": -24.114833
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niutoumo.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|niutoumo|20.669856|53.971292",
      "mapId": "womaForestTemple",
      "monsterId": "niutoumo",
      "location": {
        "x": 20.669856,
        "y": 53.971292
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niutoumo.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|niumoGuard|-12.631579|-37.205742",
      "mapId": "womaForestTemple",
      "monsterId": "niumoGuard",
      "location": {
        "x": -12.631579,
        "y": -37.205742
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niumoGuard.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|niumoGuard|38.583732|13.320574",
      "mapId": "womaForestTemple",
      "monsterId": "niumoGuard",
      "location": {
        "x": 38.583732,
        "y": 13.320574
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.niumoGuard.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaLeader|28.019139|-8.038278",
      "mapId": "womaForestTemple",
      "monsterId": "womaLeader",
      "location": {
        "x": 28.019139,
        "y": -8.038278
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      }
    },
    {
      "spawnId": "womaForestTemple|womaLeader|-46.392344|37.205742",
      "mapId": "womaForestTemple",
      "monsterId": "womaLeader",
      "location": {
        "x": -46.392344,
        "y": 37.205742
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    },
    {
      "spawnId": "womaForestTemple|womaLeader|-45.933014|-34.909091",
      "mapId": "womaForestTemple",
      "monsterId": "womaLeader",
      "location": {
        "x": -45.933014,
        "y": -34.909091
      },
      "count": 1,
      "respawn": {
        "mode": "afterDeath",
        "delayMs": FIELD_BALANCE.womaLeader.respawnMs,
        "jitterMs": 0,
        "persist": true
      },
      "populationSpacing": "clearanceOnly"
    }
  ]
};
// Keep the historical moth IDs for old cooldowns. Their slots now spawn across the map.
MAP_MONSTER_SPAWNS.demonDragonWasteland.push(...[
  {
    "spawnId": "demonDragonWasteland|dragonMoth|fixed|0",
    "mapId": "demonDragonWasteland",
    "monsterId": "dragonMoth",
    "location": {
      "x": -106.75,
      "y": -52.25
    },
    "count": 1,
    "populationMode": "supplemental",
    "respawn": {
      "mode": "afterDeath",
      "delayMs": FIELD_BALANCE.dragonMoth.respawnMs,
      "jitterMs": 0,
      "persist": true
    }
  },
  {
    "spawnId": "demonDragonWasteland|dragonMoth|fixed|1",
    "mapId": "demonDragonWasteland",
    "monsterId": "dragonMoth",
    "location": {
      "x": -82.25,
      "y": -53.25
    },
    "count": 1,
    "populationMode": "supplemental",
    "respawn": {
      "mode": "afterDeath",
      "delayMs": FIELD_BALANCE.dragonMoth.respawnMs,
      "jitterMs": 0,
      "persist": true
    }
  },
  {
    "spawnId": "demonDragonWasteland|dragonMoth|fixed|2",
    "mapId": "demonDragonWasteland",
    "monsterId": "dragonMoth",
    "location": {
      "x": -95.75,
      "y": -39.25
    },
    "count": 1,
    "populationMode": "supplemental",
    "respawn": {
      "mode": "afterDeath",
      "delayMs": FIELD_BALANCE.dragonMoth.respawnMs,
      "jitterMs": 0,
      "persist": true
    }
  }
] as MapMonsterSpawn[]);

export function applyConfiguredMonsterSpawns(map:MapConfig, monsterSpawnSeed=map.seed):MapConfig {
 validateMapMonsterSpawns();
 const rows=MAP_MONSTER_SPAWNS[map.id];if(!rows)return map;const result={...map,monsterSpawnSeed};
 delete result.areaSpawnKinds;
 delete result.fieldSpawnGround;
 for(const key of Object.keys(result))if(key.endsWith('Spawns')&&Array.isArray(result[key]))result[key]=[];
 for(const row of rows){const key=row.monsterId+'Spawns';(result[key]||(result[key]=[])).push({...row.location,spawnId:row.spawnId});}
 const balanced=map.id==='scorchingCanyon'||map.id==='demonDragonWasteland';
 populateField(result,rows.filter(row=>row.populationMode!=='fixed'),balanced);
 // A fixed normal camp is an extra slot, not part of the automatic density quota.
 for(const row of rows.filter(row=>row.populationMode==='fixed')){
    const spawns=(result[row.monsterId+'Spawns']??=[]) as Array<{x:number;y:number;spawnId?:string}>;
    if(!spawns.some(point=>point.spawnId===row.spawnId))spawns.push({...row.location,spawnId:row.spawnId});
 }
 return result;
}

export function getSpawnRule(mapId:string,kind:string,spawnId?:string){
 const rows=MAP_MONSTER_SPAWNS[mapId];
 const exact=spawnId && rows?.find(row=>row.monsterId===kind&&row.spawnId===spawnId);
 if(exact)return exact;
 const standard=rows?.find(row=>row.monsterId===kind);
 // Area slots use the species' map respawn interval. Reward overrides belong to individual anchors.
 if(standard && spawnId?.startsWith(mapId+'|'+kind+'|area|'))return {...standard,rewardOverride:undefined};
 return standard;
}
export function validateMapMonsterSpawns(maps:Record<string,MapMonsterSpawn[]>=MAP_MONSTER_SPAWNS){
 const ids=new Set<string>();
 for(const [mapId,rows] of Object.entries(maps)){
  if(!Array.isArray(rows))throw new Error('Invalid spawn rows: '+mapId);
  for(const row of rows){const t=MONSTER_TEMPLATES[row.monsterId],p=row.location,r=row.respawn;
   if(row.mapId!==mapId||!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||typeof row.spawnId!=='string'||!row.spawnId.trim()||ids.has(row.spawnId)||row.count!==1||!r||r.mode!=='afterDeath'||!Number.isSafeInteger(r.delayMs)||r.delayMs<=0||r.jitterMs!==0||r.persist!==true||!t?.enabled||t.status!=='field')throw new Error('Invalid monster spawn: '+row.spawnId);
   ids.add(row.spawnId);
  }
 }
}
validateMapMonsterSpawns();
