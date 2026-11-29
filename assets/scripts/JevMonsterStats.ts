/** Jev Server.MirDB, Crystal.Database a19f6dca8f5e238d4ed79801820777abbf0a9ca4.
 * Normal monsters only; no invented mapping for unresolved variants. HP/DC/cadence, not special AI or armor. */
export const JEV_MONSTER_STATS:Record<string,{name:string;hp:number;attack:[number,number];intervalMs:number}>={
  "deer": {
    "name": "Deer",
    "hp": 25,
    "attack": [
      2,
      4
    ],
    "intervalMs": 3000
  },
  "sheep": {
    "name": "Sheep",
    "hp": 20,
    "attack": [
      1,
      3
    ],
    "intervalMs": 3000
  },
  "orc": {
    "name": "Oma",
    "hp": 30,
    "attack": [
      4,
      9
    ],
    "intervalMs": 2500
  },
  "scorpion": {
    "name": "Scorpion",
    "hp": 45,
    "attack": [
      7,
      16
    ],
    "intervalMs": 2500
  },
  "evilCentipede": {
    "name": "EvilTongs",
    "hp": 2000,
    "attack": [
      22,
      50
    ],
    "intervalMs": 1800
  },
  "redBoar": {
    "name": "RedBoar",
    "hp": 300,
    "attack": [
      18,
      25
    ],
    "intervalMs": 2000
  },
  "whiteBoar": {
    "name": "WhiteBoar",
    "hp": 2000,
    "attack": [
      30,
      55
    ],
    "intervalMs": 1800
  },
  "scorpionSnake": {
    "name": "SnakeScorpion",
    "hp": 330,
    "attack": [
      22,
      28
    ],
    "intervalMs": 2000
  },
  "zumaStatue": {
    "name": "ZumaStatue",
    "hp": 1000,
    "attack": [
      22,
      28
    ],
    "intervalMs": 2000
  },
  "zumaGuardian": {
    "name": "ZumaGuardian",
    "hp": 1100,
    "attack": [
      27,
      44
    ],
    "intervalMs": 2000
  },
  "womaGuard": {
    "name": "WoomaGuardian",
    "hp": 1000,
    "attack": [
      22,
      42
    ],
    "intervalMs": 1500
  },
  "womaLeader": {
    "name": "WoomaTaurus",
    "hp": 3000,
    "attack": [
      35,
      90
    ],
    "intervalMs": 2500
  },
  "steelFangSpiderNew": {
    "name": "GangSpider",
    "hp": 300,
    "attack": [
      12,
      32
    ],
    "intervalMs": 1500
  },
  "blackJawSpider": {
    "name": "GreatSpider",
    "hp": 400,
    "attack": [
      12,
      32
    ],
    "intervalMs": 1500
  },
  "corpseKing": {
    "name": "Ghoul",
    "hp": 500,
    "attack": [
      18,
      38
    ],
    "intervalMs": 2800
  },
  "niumoKing": {
    "name": "MinotaurKing",
    "hp": 15000,
    "attack": [
      40,
      100
    ],
    "intervalMs": 1000
  },
  "huangquanLeader": {
    "name": "BoneLord",
    "hp": 10000,
    "attack": [
      45,
      85
    ],
    "intervalMs": 1200
  }
};
