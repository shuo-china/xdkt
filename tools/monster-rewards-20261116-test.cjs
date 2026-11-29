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
        sheep: [5, 24, 36, 200, 1, 1],
        deer: [8, 34, 52, 285, 1, 1],
        orc: [12, 52, 78, 420, 1, 1],
        evilCentipede: [50, 375, 560, 10000, 5, 8, 5],
    },
    centipedeCave: {
        scorpion: [13, 84, 126, 450, 1, 1],
        steelFangSpiderNew: [19, 126, 187, 500, 1, 2],
        blackJawSpider: [28, 164, 245, 580, 1, 2],
        corpseKing: [145, 1650, 2480, 10000, 12, 19, 10],
    },
    lostDesert: {
        redBoar: [32, 209, 314, 620, 1, 2],
        scorpionSnake: [43, 263, 393, 670, 1, 2],
        whiteBoar: [60, 343, 513, 720, 1, 2],
        niumoKing: [280, 3470, 5210, 10000, 23, 36, 15],
    },
    womaForestTemple: {
        womaWarlord: [90, 380, 571, 800, 1, 2],
        niutoumo: [108, 402, 604, 830, 1, 2],
        niumoGuard: [128, 427, 642, 870, 1, 2],
        womaGuard: [150, 447, 671, 900, 1, 2],
        womaLeader: [700, 7560, 11340, 10000, 32, 48, 20],
    },
    womaTemple: {
        bloodZombie: [300, 522, 782, 900, 1, 3],
        zumaStatue: [425, 647, 970, 1000, 1, 3],
        zumaGuardian: [595, 772, 1160, 1100, 1, 3],
        huangquanLeader: [2200, 15810, 23710, 10000, 45, 70, 25],
    },
    demonDragonWasteland: {
        demonDragonBladesman: [1100, 893, 1340, 1200, 1, 3],
        demonDragonBruiser: [1550, 1090, 1640, 1200, 2, 3],
        magicDragonLord: [8000, 38350, 57530, 10000, 80, 120, 22],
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
 }else{raw=null;const e=make();e.transaction(s=>{s.bossCount=24});e.random=()=>0;const r=e.claimKill('limit',0,map,kind);assert.equal(r.gold,min,kind);assert.equal(r.yuanbao,ymin,kind);assert.equal(r.experience,xp,kind);assert.equal(r.items.length,1,kind);}
}
for(const invalid of [-1,10001,1.5]){raw=null;const row=require('../assets/scripts/MonsterTemplates.ts').MONSTER_TEMPLATES.deer.reward,old=row.yuanbaoChanceBps;try{row.yuanbaoChanceBps=invalid;assert.throws(()=>make(),/Invalid monster reward/);}finally{row.yuanbaoChanceBps=old;}}
raw=null;let e=make();e.transaction(s=>{s.vip=1;s.bossCount=24});e.random=()=>0;for(let i=0;i<10;i++)assert.equal(e.claimKill('vip'+i,0,'squareForest','deer').yuanbao,1);assert.equal(e.totalExperience,88);assert.equal(make().totalExperience,88);
console.log('PASS all 24 map/species rewards, probability boundaries and amounts, legacy cap ignored, cooldown, persisted wallets and VIP XP');
