const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts'),{enhancedAttribute,enhancementTerms,successChanceText,validateEnhancementRules}=require('../assets/scripts/EquipmentEnhancementRules.ts');
const config=require('../assets/resources/data/economy-config.json'),rules=config.enhancement,catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const out=path.resolve(__dirname,'../../outputs/field-maturity-150h');fs.mkdirSync(out,{recursive:true});
function fixture(level=0,seed=1,edit=()=>{}){
 let raw=null,fail=false;const storage={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v;}};
 const create=()=>new EconomyStore(config,catalog,stones,storage,{},'qa',()=>1793850000000);
 let e=create(),s=e.snapshot;s.activePlayMs=150*3600000;s.experienceMilli=12566680*1000;s.gold=1e12;s.yuanbao=1e12;s.instances[0].enhancement=level;s.enhancementRng=seed;edit(s);raw=JSON.stringify(s);e=create();
 return {e,reload:create,raw:()=>raw,fail:v=>fail=v};
}
function roll(seed){let x=seed;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0||1)/4294967296;}
const failSeed=Array.from({length:100000},(_,i)=>i+1).find(n=>roll(n)>.999);
assert.ok(failSeed);assert.equal(rules.maxLevel,null);
const baseOneLevels0Through6=Array.from({length:7},(_,n)=>enhancedAttribute(1,n,rules));
assert.deepEqual(baseOneLevels0Through6,[1,2,3,4,5,6,7]);
assert.equal(enhancedAttribute(5,10,rules),15);
assert.equal(enhancedAttribute(6,13,rules),20);
assert.equal(enhancedAttribute(1,Number.MAX_SAFE_INTEGER-1,rules),Number.MAX_SAFE_INTEGER);
assert.throws(()=>enhancedAttribute(1,Number.MAX_SAFE_INTEGER,rules),/可保存范围/);
assert.equal(enhancedAttribute(25,5,rules),47);assert.equal(enhancedAttribute(22,10,rules),61);assert.equal(enhancedAttribute(0,1000,rules),0);
const legacyRules={...rules,highLevel:undefined};
const highRates=[.55,.5,.43,.4,.37,.34,.3,.23,.16,.1,.06,.03,.02,.01];
const currentChance=level=>level<7?10/(10+level):highRates[Math.min(level-7,highRates.length-1)];
const samples=[[0,500,0],[1,700,0],[2,800,0],[3,1900,2],[4,5500,6],[5,14200,15],[6,32300,36],[7,66500,73],[8,119700,129],[9,196900,210],[10,362000,377],[11,712300,729],[12,1422500,1450],[13,2842700,2893],[14,5682900,5775],[15,8525800,8697],[16,11373800,11700],[17,14227100,14783],[18,17085600,17946],[19,19949300,21189]];
for(const [level,gold,yuanbao] of samples){const q=enhancementTerms(rules,'入门','weapon',level);assert.equal(q.gold,gold);assert.equal(q.yuanbao,yuanbao);assert.equal(q.successChance,currentChance(level));assert.equal(q.toLevel,level+1);}
for(const base of rules.baseCosts){let previous=enhancementTerms(rules,base.tier,base.kind,0);for(let n=1;n<=1000;n++){
 const q=enhancementTerms(rules,base.tier,base.kind,n);assert.ok(q.gold>=previous.gold);assert.ok(q.yuanbao>=previous.yuanbao);
 assert.equal(q.successChance,currentChance(n));assert.ok(q.successChance<=previous.successChance);
 if(n<3)assert.deepEqual(q,enhancementTerms(legacyRules,base.tier,base.kind,n));previous=q;
}}
assert.equal(enhancementTerms(rules,'入门','weapon',1000000).toLevel,1000001);assert.equal(successChanceText(.5),'50%');
for(const [chance,text] of [[1,'100%'],[2/3,'67%'],[5/8,'63%'],[5/7,'71%']])assert.equal(successChanceText(chance),text);
assert.equal(enhancementTerms({...legacyRules,successFloorBps:undefined},rules.baseCosts[0].tier,'weapon',1000).successChance,.5);
for(const floor of [4999,10001,NaN,5000.1])assert.throws(()=>validateEnhancementRules({...rules,successFloorBps:floor}));
validateEnhancementRules({...rules,successFloorBps:5000});
validateEnhancementRules(legacyRules);
for(const bad of [{firstTargetLevel:1},{firstTargetLevel:12.5},{extraDiamondCoefficient:-1},
 {successChanceBps:[]},{successChanceBps:[5001]},{successChanceBps:[500,501]},{successChanceBps:[.5]},{successChanceBps:[0]}]){
 assert.throws(()=>validateEnhancementRules({...rules,highLevel:{...rules.highLevel,...bad}}),/高阶强化/);
}
// Success/failure at old cap and well above it; identical quote and deduction on both branches.
const attempts=[];
for(const level of [0,1,5,10,11,12,13,14,15,16,17,20,1000])for(const seed of [1,failSeed]){
 const f=fixture(level,seed),e=f.e,id=e.ownedItems[0].id,before=e.snapshot,q=e.enhancementQuote(id),result=e.enhance(id,level);
 const success=roll(seed)<q.successChance;assert.equal(result.success,success);assert.equal(result.toLevel,success?level+1:Math.max(0,level-1));
 assert.equal(e.wallet.gold,before.gold-q.gold);assert.equal(e.wallet.yuanbao,before.yuanbao-q.yuanbao);assert.equal(e.snapshot.rng,before.rng,'drop RNG must be independent');
 assert.notEqual(e.snapshot.enhancementRng,before.enhancementRng);assert.equal(e.snapshot.revision,before.revision+1);assert.deepEqual(f.reload().snapshot,e.snapshot);
 const saved=e.snapshot;assert.throws(()=>e.enhance(id,level),/已变更/);assert.deepEqual(e.snapshot,saved);
 attempts.push({level,seed,success,toLevel:result.toLevel,gold:q.gold,yuanbao:q.yuanbao});
}
// UI preview consumes the identical quote; reads never mutate saved equipment or RNG.
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
for(const level of [0,5,10,11,13,14,15,20,1000]){
 const f=fixture(level),before=f.raw(),model=new EquipmentEnhancementModel();model.setItems(f.e.ownedItems);model.select('eq-1');
 const preview=model.preview('classic',f.e),q=f.e.enhancementQuote('eq-1');
 assert.equal(preview.successChance,q.successChance);assert.equal(preview.goldCost,q.gold);assert.equal(preview.yuanbaoCost,q.yuanbao);
 assert.equal(preview.failureLevel,Math.max(0,level-1));assert.equal(f.raw(),before);
}
// Exact first-passage expectation includes paying and re-climbing after every failure.
function firstPassage(r,tier,kind,target){
 let step=[0,0,0],sum=[0,0,0];
 for(let level=0;level<target;level++){
  const q=enhancementTerms(r,tier,kind,level),p=q.successChance,cost=[1,q.gold,q.yuanbao];
  step=step.map((v,i)=>(cost[i]+(1-p)*v)/p);sum=sum.map((v,i)=>v+step[i]);
 }
 return sum.map(Math.round);
}
assert.deepEqual(firstPassage(legacyRules,'入门','weapon',30).slice(1),[1764910,10303]);
assert.deepEqual(firstPassage(rules,'入门','ring',15),[886,252684022,261026]);
assert.deepEqual(firstPassage(rules,'天龙','weapon',15),[886,260636413,280597]);
for(const [draw,toLevel] of [[.23-1e-8,15],[.23,13]]){
 const f=fixture(14),e=f.e;
 e.random=(_save,stream)=>{assert.equal(stream,'enhancementRng');return draw;};
 assert.equal(e.enhance('eq-1',14).toLevel,toLevel);
}
// Failed persistence and insufficient balance leave costs, gear AND the random roll untouched.
for(const seed of [1,failSeed]){
 const f=fixture(5,seed),e=f.e,id=e.ownedItems[0].id,before=e.snapshot,raw=f.raw();f.fail(true);
 assert.throws(()=>e.enhance(id),/写入失败/);assert.deepEqual(e.snapshot,before);assert.equal(f.raw(),raw);f.fail(false);
 assert.equal(e.enhance(id).success,roll(seed)<10/15);
}
for(const currency of ['gold','yuanbao']){
 const f=fixture(5,failSeed,s=>s[currency]=0),e=f.e,before=e.snapshot;assert.throws(()=>e.enhance(e.ownedItems[0].id),currency==='gold'?/金币不足/:/钻石不足/);assert.deepEqual(e.snapshot,before);
}
const stale=fixture(5,failSeed),other=stale.reload();stale.e.enhance('eq-1');const saved=stale.raw();assert.throws(()=>other.enhance('eq-1'),/另一窗口/);assert.equal(stale.raw(),saved);
// Historical credits also pay a failed attempt; loss cannot restore consumed credit.
const credits=fixture(5,failSeed,s=>s.instances[0].credit={gold:20000,yuanbao:20}),wallet=credits.e.wallet;
const cq=credits.e.enhancementQuote('eq-1');assert.deepEqual([cq.gold,cq.yuanbao],[0,0]);assert.equal(credits.e.enhance('eq-1').success,false);
assert.deepEqual(credits.e.wallet,wallet);assert.deepEqual(credits.e.snapshot.instances[0].credit,{gold:5800,yuanbao:5});
const highCredit=fixture(14,failSeed,s=>s.instances[0].credit={gold:100,yuanbao:30}),hc=highCredit.e;
const highQuote=hc.enhancementQuote('eq-1');
assert.deepEqual([highQuote.fullGold,highQuote.fullYuanbao,highQuote.gold,highQuote.yuanbao],[5682900,5775,5682800,5745]);
assert.equal(hc.enhance('eq-1').toLevel,13);
assert.deepEqual(highCredit.reload().snapshot.instances[0].credit,{gold:0,yuanbao:0});
const legacy=fixture(15,1,s=>{delete s.enhancementRng;});assert.equal(legacy.reload().snapshot.instances[0].enhancement,15);legacy.e.enhance('eq-1');assert.ok(legacy.e.snapshot.enhancementRng);
// Extremely large invalid costs abort before any currency, RNG or level mutation.
const overflow=fixture(Number.MAX_SAFE_INTEGER-1),before=overflow.e.snapshot;assert.throws(()=>overflow.e.enhance('eq-1'),/可保存范围/);assert.deepEqual(overflow.e.snapshot,before);
const report={passed:true,baseOneLevels0Through6,base25AtPlus5:47,monotonicCostAndChanceLevels:1000,priceVariants:30,quoteAboveOneMillion:true,attempts,atomicFailureRollback:true,independentLootRng:true,legacyCreditsPreserved:true,failSeed};
fs.writeFileSync(path.join(out,'logic-validation.json'),JSON.stringify(report,null,2));console.log('PASS enhancement: +15 probability boundary and first-passage costs, 30 price variants × 1000 levels, paid failures, rollback, independent RNG, reload and legacy credits');
