const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts'),{enhancedAttribute,enhancementTerms,successChanceText,validateEnhancementRules}=require('../assets/scripts/EquipmentEnhancementRules.ts');
const config=require('../assets/resources/data/economy-config.json'),rules=config.enhancement,catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const out=path.resolve(__dirname,'../../outputs/weapon-enhancement-20261202');fs.mkdirSync(out,{recursive:true});
function fixture(level=0,seed=1,edit=()=>{}){
 let raw=null,fail=false;const storage={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v;}};
 const create=()=>new EconomyStore(config,catalog,stones,storage,{},'qa',()=>1793850000000);
 let e=create(),s=e.snapshot;s.gold=1e12;s.yuanbao=1e12;s.instances[0].enhancement=level;s.enhancementRng=seed;edit(s);raw=JSON.stringify(s);e=create();
 return {e,reload:create,raw:()=>raw,fail:v=>fail=v};
}
function roll(seed){let x=seed;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0||1)/4294967296;}
const failSeed=Array.from({length:100000},(_,i)=>i+1).find(n=>roll(n)>.999);
assert.ok(failSeed);assert.equal(rules.maxLevel,null);
const baseOneLevels0Through6=Array.from({length:7},(_,n)=>enhancedAttribute(1,n,rules));
assert.deepEqual(baseOneLevels0Through6,[1,2,3,4,5,6,7]);
for(const [base,level,expected] of [[5,10,15],[6,13,19],[100,1000000,8000100],[25,5,35],[22,5,32],[22,10,42],[13,10,33],[13,25,63],[0,1000,0],[62,1,67],[62,2,72]]){
 assert.equal(enhancedAttribute(base,level,rules),expected);
}
assert.equal(enhancedAttribute(0,1000,rules,2),2);
assert.equal(enhancedAttribute(5,2,rules,3),10);
assert.equal(enhancedAttribute(1,Number.MAX_SAFE_INTEGER-1,rules),Number.MAX_SAFE_INTEGER);
assert.throws(()=>enhancedAttribute(1,Number.MAX_SAFE_INTEGER,rules),/可保存范围/);
assert.throws(()=>enhancedAttribute(100,Number.MAX_SAFE_INTEGER,rules),/可保存范围/);
const rates=rules.successChanceBps;
assert.equal(rates[0],10000);
for(let level=0;level<=1000;level++){
 const q=enhancementTerms(rules,level), p=enhancementTerms(rules,level+1);
 assert.equal(p.gold-q.gold,rules.goldPerLevel);
 assert.equal(p.yuanbao-q.yuanbao,rules.diamondsPerLevel);
 assert.equal(q.successChance,rates[Math.min(level,rates.length-1)]/10000);
 assert(q.successChance>=p.successChance);
}
assert.deepEqual([enhancementTerms(rules,0).gold,enhancementTerms(rules,0).yuanbao],[rules.goldAtPlusOne,0]);
assert.equal(enhancementTerms(rules,1000000).toLevel,1000001);
for(const [chance,label] of [[1,'100%'],[.985,'98.5%'],[.0035,'0.35%'],[.02,'2%']]){
 assert.equal(successChanceText(chance),label);
}
for(const invalid of [[],[9999],[10000,10001],[10000,0],[10000,50,100],[10000,50.1]]){
 assert.throws(()=>validateEnhancementRules({...rules,successChanceBps:invalid}),/成功率/);
}
for(const invalid of [0,-1,.5,Infinity,Number.MAX_SAFE_INTEGER+1]){
 assert.throws(()=>validateEnhancementRules({...rules,goldPerLevel:invalid}),/配置/);
 assert.throws(()=>validateEnhancementRules({...rules,diamondsPerLevel:invalid}),/配置/);
}
// The price schedule applies to every weapon. Non-weapons from old saves have no upgrade quote.
const comparable=fixture(0,1,s=>{
 const original=s.instances[0];
 for(const [i,item] of catalog.entries())s.instances.push({...original,instanceId:'eq-'+s.nextId++,catalogId:item.id,enhancement:i%2?14:3});
}).e;
for(const i of comparable.snapshot.instances.slice(2)){
 if(comparable.ownedItem(i.instanceId).kind!=='weapon'){
   assert.throws(()=>comparable.enhancementQuote(i.instanceId),/仅武器/);
   continue;
 }
 const {fullGold,fullYuanbao,successChance}=comparable.enhancementQuote(i.instanceId);
 const common=enhancementTerms(rules,i.enhancement);
 assert.deepEqual([fullGold,fullYuanbao,successChance],[common.gold,common.yuanbao,common.successChance]);
}
// Level-1 characters with zero play time can attempt every weapon enhancement tier.
const attempts=[];
for(const level of [0,1,5,9,10,11,12,13,14,15,16,17,20,1000])for(const seed of [1,failSeed]){
 const f=fixture(level,seed),e=f.e,id=e.ownedItems[0].id,before=e.snapshot,q=e.enhancementQuote(id),result=e.enhance(id,level);
 assert.equal(e.characterLevel,1);assert.equal(before.activePlayMs,undefined);assert.equal(before.legacyWeapon10,undefined);
 const success=roll(seed)<q.successChance;assert.equal(result.success,success);assert.equal(result.toLevel,success?level+1:Math.max(0,level-1));
 assert.deepEqual(q.next.attack,[2,5+level+1]);
 assert.deepEqual(e.ownedItem(id).attack,[2,5+result.toLevel]);
 assert.equal(e.wallet.gold,before.gold-q.gold);assert.equal(e.wallet.yuanbao,before.yuanbao-q.yuanbao);assert.equal(e.snapshot.rng,before.rng,'drop RNG must be independent');
 assert.notEqual(e.snapshot.enhancementRng,before.enhancementRng);assert.equal(e.snapshot.revision,before.revision+1);assert.deepEqual(f.reload().snapshot,e.snapshot);
 const saved=e.snapshot;assert.throws(()=>e.enhance(id,level),/已变更/);assert.deepEqual(e.snapshot,saved);
 attempts.push({level,seed,success,toLevel:result.toLevel,gold:q.gold,yuanbao:q.yuanbao});
}
// UI preview consumes the identical quote; reads never mutate saved equipment or RNG.
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
for(const level of [0,5,9,10,11,13,14,15,20,1000]){
 const f=fixture(level),before=f.raw(),model=new EquipmentEnhancementModel();model.setItems(f.e.ownedItems);model.select('eq-1');
 const preview=model.preview('classic',f.e),q=f.e.enhancementQuote('eq-1');
 assert.equal(preview.successChance,q.successChance);assert.equal(preview.goldCost,q.gold);assert.equal(preview.yuanbaoCost,q.yuanbao);
 assert.equal(preview.failureLevel,Math.max(0,level-1));assert.equal(f.raw(),before);
}
const boundary=enhancementTerms(rules,14).successChance;
for(const [draw,toLevel] of [[boundary-1e-8,15],[boundary,13]]){
 const f=fixture(14),e=f.e;
 e.random=(_save,stream)=>{assert.equal(stream,'enhancementRng');return draw;};
 assert.equal(e.enhance('eq-1',14).toLevel,toLevel);
}
// Failed persistence and insufficient balance leave costs, gear AND the random roll untouched.
for(const seed of [1,failSeed]){
 const f=fixture(5,seed),e=f.e,id=e.ownedItems[0].id,before=e.snapshot,raw=f.raw();f.fail(true);
 assert.throws(()=>e.enhance(id),/写入失败/);assert.deepEqual(e.snapshot,before);assert.equal(f.raw(),raw);f.fail(false);
 assert.equal(e.enhance(id).success,roll(seed)<enhancementTerms(rules,5).successChance);
}
for(const currency of ['gold','yuanbao']){
 const f=fixture(5,failSeed,s=>s[currency]=0),e=f.e,before=e.snapshot;assert.throws(()=>e.enhance(e.ownedItems[0].id),currency==='gold'?/金币不足/:/钻石不足/);assert.deepEqual(e.snapshot,before);
}
const stale=fixture(5,failSeed),other=stale.reload();stale.e.enhance('eq-1');const saved=stale.raw();assert.throws(()=>other.enhance('eq-1'),/另一窗口/);assert.equal(stale.raw(),saved);
// Historical credits also pay a failed attempt; loss cannot restore consumed credit.
const legacyPrice=enhancementTerms(rules,5);
const credits=fixture(5,failSeed,s=>s.instances[0].credit={gold:legacyPrice.gold+5800,yuanbao:legacyPrice.yuanbao+5}),wallet=credits.e.wallet;
const cq=credits.e.enhancementQuote('eq-1');assert.deepEqual([cq.gold,cq.yuanbao],[0,0]);assert.equal(credits.e.enhance('eq-1').success,false);
assert.deepEqual(credits.e.wallet,wallet);assert.deepEqual(credits.e.snapshot.instances[0].credit,{gold:5800,yuanbao:5});
const highCredit=fixture(14,failSeed,s=>s.instances[0].credit={gold:100,yuanbao:3}),hc=highCredit.e;
const highQuote=hc.enhancementQuote('eq-1'),legacyHigh=enhancementTerms(rules,14);
assert.deepEqual([highQuote.fullGold,highQuote.fullYuanbao,highQuote.gold,highQuote.yuanbao],[legacyHigh.gold,legacyHigh.yuanbao,Math.floor((legacyHigh.gold-100)/10)*10,legacyHigh.yuanbao-3]);
assert.equal(hc.enhance('eq-1').toLevel,13);
assert.deepEqual(highCredit.reload().snapshot.instances[0].credit,{gold:0,yuanbao:0});
const legacy=fixture(15,1,s=>{delete s.enhancementRng;});assert.equal(legacy.reload().snapshot.instances[0].enhancement,15);legacy.e.enhance('eq-1');assert.ok(legacy.e.snapshot.enhancementRng);
// Extremely large invalid costs abort before any currency, RNG or level mutation.
const overflow=fixture(Number.MAX_SAFE_INTEGER-1),before=overflow.e.snapshot;assert.throws(()=>overflow.e.enhance('eq-1'),/可保存范围/);assert.deepEqual(overflow.e.snapshot,before);
const report={passed:true,baseOneLevels0Through6,base25AtPlus5:enhancedAttribute(25,5,rules),linearCostAndChanceLevels:1000,catalogItemsCompared:catalog.length,quoteAboveOneMillion:true,attempts,atomicFailureRollback:true,independentLootRng:true,legacyCreditsPreserved:true,failSeed};
fs.writeFileSync(path.join(out,'logic-validation.json'),JSON.stringify(report,null,2));console.log('PASS weapon enhancement: one attack maximum point per level through +1001, weapon-only quotes, probability boundary, paid failures, rollback, independent RNG, reload and legacy credits');
