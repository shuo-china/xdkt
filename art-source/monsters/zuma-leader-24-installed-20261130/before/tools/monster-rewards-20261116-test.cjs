const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const cfg={...require('../assets/resources/data/economy-config.json'),...require('./monster-config-fixture.cjs')},cat=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
// Check the unmodified base rewards before exercising the VIP multiplier below.
cfg.initialGrant={...cfg.initialGrant,vip:0};
// xp, gold min/max, yuanbao chance in basis points, yuanbao min/max, boss cooldown minutes
const expected = {
    squareForest: {
        sheep: [5, 32, 49, 400, 1, 1],
        deer: [8, 46, 70, 570, 1, 1],
        orc: [12, 82, 123, 840, 1, 1],
        evilCentipede: [50, 300, 448, 10000, 5, 8, 5],
    },
    centipedeCave: {
        scorpion: [13, 113, 170, 1050, 1, 1],
        steelFangSpiderNew: [19, 170, 252, 1200, 1, 2],
        blackJawSpider: [28, 221, 331, 1380, 1, 2],
        corpseKing: [145, 1320, 1984, 10000, 12, 19, 10],
    },
    lostDesert: {
        redBoar: [32, 282, 424, 1550, 1, 2],
        scorpionSnake: [43, 355, 531, 1876, 1, 2],
        whiteBoar: [60, 463, 693, 2016, 1, 2],
        niumoKing: [280, 2776, 4168, 10000, 23, 36, 15],
    },
    womaForestTemple: {
        womaWarlord: [95, 513, 771, 2240, 1, 2],
        niutoumo: [118, 543, 815, 2324, 1, 2],
        niumoGuard: [136, 576, 867, 2436, 1, 2],
        womaGuard: [156, 603, 906, 2520, 1, 2],
        womaLeader: [700, 6048, 9072, 10000, 36, 54, 20],
    },
    womaTemple: {
        bloodZombie: [265, 705, 1056, 4000, 1, 3],
        zumaStatue: [425, 873, 1310, 4650, 1, 3],
        zumaGuardian: [595, 1042, 1566, 5200, 1, 3],
        huangquanLeader: [2200, 12648, 18968, 10000, 66, 100, 25],
    },
    demonDragonWasteland: {
        demonDragonBladesman: [1100, 1206, 1809, 5600, 3, 6],
        demonDragonBruiser: [1550, 1472, 2214, 5700, 4, 7],
        magicDragonLord: [8000, 30680, 46024, 10000, 110, 155, 22],
    },
};
let raw=null,now=Date.parse('2026-11-16T02:00:00Z');const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v}},make=(config=cfg)=>new EconomyStore(config,cat,stones,storage,{},ECONOMY_KEY,()=>now);
for(const [map,rows] of Object.entries(expected))for(const [kind,[xp,min,max,chance,ymin,ymax,minutes]] of Object.entries(rows)){
 const row=cfg.monsterRewards20261116[map][kind];assert.equal(row.yuanbaoChanceBps??10000,chance,kind);
 for(const [roll,gold,yuanbao] of [[0,min,ymin],[.999999,max,minutes?ymax:0]]){
  raw=null;const e=make();e.random=()=>roll;const before=e.wallet,receipt=e.claimKill('spawn',0,map,kind);
  assert.equal(receipt.experience,xp,kind);assert.equal(receipt.gold,gold,kind);assert.equal(receipt.yuanbao,yuanbao,kind);assert.equal(receipt.boss,!!minutes,kind);
  if(minutes)assert.equal(receipt.respawnMs,minutes*60000,kind);
  assert.equal(e.wallet.gold,before.gold+gold);assert.equal(e.wallet.yuanbao,before.yuanbao+yuanbao);assert.equal(e.totalExperience,xp);
  const restored=make();assert.equal(restored.totalExperience,xp);assert.deepEqual(restored.wallet,e.wallet);assert.equal(restored.claimKill('spawn',1,map,kind),null);
 }
 if(!minutes){
  for(const [chanceRoll,amountRoll,expectedAmount] of [[chance/10000-1e-8,0,ymin],[chance/10000-1e-8,.999999,ymax],[chance/10000,0,0]]){
   raw=null;const e=make(),rolls=[0,chanceRoll,amountRoll];e.random=()=>rolls.length?rolls.shift():.999999;
   assert.equal(e.claimKill('boundary',0,map,kind).yuanbao,expectedAmount,kind);
  }
 }else{raw=null;const e=make();e.transaction(s=>{s.bossCount=24});e.random=()=>0;const r=e.claimKill('limit',0,map,kind);assert.equal(r.gold,min,kind);assert.equal(r.yuanbao,ymin,kind);assert.equal(r.experience,xp,kind);const drop=e.rewardPlan(map,kind).drop,items=Object.keys(drop.weights).flatMap(band=>e.monsterLoot.groups[band]);if(drop.lowerBand)items.push(e.monsterLoot.groups[drop.lowerBand.group][0]);assert.deepEqual(r.items,items,kind);}
}
for(const invalid of [-1,10001,1.5]){raw=null;const row=require('../assets/scripts/MonsterTemplates.ts').MONSTER_TEMPLATES.deer.reward,old=row.yuanbaoChanceBps;try{row.yuanbaoChanceBps=invalid;assert.throws(()=>make(),/Invalid monster reward/);}finally{row.yuanbaoChanceBps=old;}}
raw=null;let e=make();e.transaction(s=>{s.vip=1;s.bossCount=24});e.random=()=>0;for(let i=0;i<10;i++)assert.equal(e.claimKill('vip'+i,0,'squareForest','deer').yuanbao,1);assert.equal(e.totalExperience,88);assert.equal(make().totalExperience,88);
console.log('PASS all 24 map/species rewards, probability boundaries and amounts, legacy cap ignored, cooldown, persisted wallets and VIP XP');
