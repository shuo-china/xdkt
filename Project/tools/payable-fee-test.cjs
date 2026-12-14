const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:7}}).outputText,f);
const {EconomyStore,affordableRandomScrollQuantity,randomScrollPurchaseGold}=require('../assets/scripts/EconomyStore.ts');
const {formatCurrencyAmount:show,payableCurrency}=require('../assets/scripts/CurrencyFormat.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
let raw=null;
const e=new EconomyStore(config,catalog,stones,{getItem:()=>raw,setItem:(_,v)=>{raw=v;}});
const verify=(q,action,exactShop=false)=>{
 for(const k of ['gold','yuanbao']){
  const fee=q[k];if(!fee)continue;
  if(!exactShop||fee>=10000)assert.equal(show(fee),show(payableCurrency(fee)));
  assert.notEqual(show(fee-1),show(fee));
  e.transaction(s=>{s.gold=q.gold;s.yuanbao=q.yuanbao;s[k]--;});
  const before=e.snapshot;
  assert.throws(action);
  assert.deepEqual(e.snapshot,before);
 }
 e.transaction(s=>{s.gold=q.gold;s.yuanbao=q.yuanbao;});
 action();
 assert.deepEqual(e.wallet,{gold:0,yuanbao:0});
};
const changes=[];
for(const row of config.skills){
 e.transaction(s=>{s.experienceMilli=100000000000;s.skills[row.skillId]=row.fromLevel;});
 const q=e.nextSkill(row.skillId);
 for(const k of ['gold','yuanbao'])if(row[k]!==q[k])changes.push([row.name+' Lv'+row.toLevel,k,row[k],q[k]]);
 verify(q,()=>e.upgradeSkill(row.skillId));
}
for(const row of config.membership){
 e.transaction(s=>{s.vip=row.level-1;});
 const q=e.nextMembership;
 for(const k of ['gold','yuanbao'])if(row[k]!==q[k])changes.push(['VIP'+row.level,k,row[k],q[k]]);
 verify(q,()=>e.upgradeMembership());
}
for(const row of config.bloodstones.slice(1)){
 e.transaction(s=>{s.stone=row.tier-1;});
 const q=e.nextStone;
 for(const k of ['gold','yuanbao'])if(row[k]!==q[k])changes.push([row.name+' Lv'+row.tier,k,row[k],q[k]]);
 verify(q,()=>e.upgradeStone());
}
const {shopEquipmentEligible}=require('../assets/scripts/EquipmentMarket.ts');
const below=amount=>amount<100?amount:amount<10000?Math.floor(amount/10)*10:Math.floor(amount/1000)*1000;
for (const n of [0,1,9,99,100,101,109,110,401,9999,10000,10001,10999,11000])assert.equal(payableCurrency(n),below(n));
let shopChanges=0;
for(const item of catalog.filter(shopEquipmentEligible)){
 const base=e.market.shopQuote(item.id),q=e.shopQuote(item.id);
 assert.equal(q.gold,base.gold<10000?base.gold:below(base.gold));
 if(q.gold!==base.gold)shopChanges++;
 verify(q,()=>e.buyEquipment(item.id),true);
}
assert.equal(shopChanges,0);

for(const [level,credit,gold,diamonds] of [[68,0,9920,200],[69,0,10000,200],[69,100,9960,200],[100,0,14000,300],[3334,0,483000,10000]]){
 e.transaction(s=>{const item=s.instances.find(x=>x.instanceId===s.equipped.weapon);item.enhancement=level;item.credit={gold:credit,yuanbao:0};});
 const id=e.equipped.weapon,q=e.enhancementQuote(id);
 assert.deepEqual([q.gold,q.yuanbao],[gold,diamonds]);
 verify(q,()=>e.enhance(id,level));
}
for(const [gold,qty] of [[29,0],[9999,333],[10000,366],[10999,366],[11000,399]]) assert.equal(affordableRandomScrollQuantity(gold),qty);
for(const [n,gold] of [[333,9990],[334,10000],[366,10000],[367,11000]]){
 assert.equal(randomScrollPurchaseGold(n),gold);
 const before=e.randomScrolls;
 verify({gold,yuanbao:0},()=>e.buyRandomScrolls(n));
 assert.equal(e.randomScrolls,before+n);
}
e.transaction(s=>{s.gold=10000;s.yuanbao=10000;});e.spendTravel({gold:10001,yuanbao:10555});assert.deepEqual(e.wallet,{gold:0,yuanbao:0});
console.log(JSON.stringify(changes));
console.log('PASS exact visible debit and threshold for every fixed row, high enhancement/legacy credits, and random scroll batches');
