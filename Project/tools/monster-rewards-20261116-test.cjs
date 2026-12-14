const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const cfg={...require('../assets/resources/data/economy-config.json'),...require('./monster-config-fixture.cjs')},cat=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
// Check the unmodified base rewards before exercising the VIP multiplier below.
cfg.initialGrant={...cfg.initialGrant,vip:0};
// xp, gold min/max, yuanbao chance in basis points, yuanbao min/max, boss cooldown minutes
const expected={};
for(const [id,m] of Object.entries(require('../assets/scripts/FieldBalance.ts').FIELD_BALANCE)){
    const r=m.reward;
    (expected[m.mapId]??={})[id]=[r.experience,r.goldMin,r.goldMax,r.yuanbaoChanceBps,r.yuanbaoMin,r.yuanbaoMax,r.lootTableId.startsWith('boss:')?m.respawnMs/60000:0];
}
let raw=null,now=Date.parse('2026-11-16T02:00:00Z');const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v}},make=(config=cfg)=>new EconomyStore(config,cat,stones,storage,{},ECONOMY_KEY,()=>now);
for(const [map,rows] of Object.entries(expected))for(const [kind,[xp,min,max,chance,ymin,ymax,minutes]] of Object.entries(rows)){
 const row=make().rewardPlan(map,kind).reward;assert.equal(row.yuanbaoChanceBps??10000,chance,kind);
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
 }else{raw=null;const e=make();e.transaction(s=>{s.bossCount=24});e.random=()=>0;const r=e.claimKill('limit',0,map,kind);assert.equal(r.gold,min,kind);assert.equal(r.yuanbao,ymin,kind);assert.equal(r.experience,xp,kind);const drop=e.rewardPlan(map,kind).drop,items=Object.keys(drop.weights).map(tier=>e.monsterLoot.groups[tier][0]);if(kind==='fireDragonGod'||kind==='magicDragonLord')items.push('ring-paralysis');assert.deepEqual(r.items,items,kind);}
}
for(const invalid of [-1,10001,1.5]){raw=null;const row=require('../assets/scripts/FieldBalance.ts').FIELD_BALANCE.deer.reward,old=row.yuanbaoChanceBps;try{row.yuanbaoChanceBps=invalid;assert.throws(()=>make(),/Invalid monster reward/);}finally{row.yuanbaoChanceBps=old;}}
raw=null;let e=make();e.transaction(s=>{s.vip=1;s.bossCount=24});e.random=()=>0;for(let i=0;i<10;i++)assert.equal(e.claimKill('vip'+i,0,'squareForest','deer').yuanbao,1);
const vipDeerExperience=10*expected.squareForest.deer[0]*1.1;
assert.equal(e.totalExperience,Math.round(vipDeerExperience));assert.equal(make().totalExperience,Math.round(vipDeerExperience));
console.log('PASS all 29 map/species rewards, probability boundaries and amounts, legacy cap ignored, cooldown, persisted wallets and VIP XP');
