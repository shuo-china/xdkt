const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY,shopEquipmentEligible,compareShopEquipment}=require('../assets/scripts/EconomyStore.ts');
const config=structuredClone(require('../assets/resources/data/economy-config.json')),items=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
let raw=null,fail=false;const storage={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v;}};
const create=()=>new EconomyStore(config,items,stones,storage,{},ECONOMY_KEY,()=>1);let e=create();
const {EquipmentMarket}=require('../assets/scripts/EquipmentMarket.ts');
const prices=config.recycle;
for(const invalid of [prices.slice(1),[prices[1],...prices.slice(1)],prices.map((price,index)=>index===0?{...price,itemId:'absent'}:price)])assert.throws(()=>new EquipmentMarket(items,invalid),/目录不一致/);
assert.throws(()=>new EquipmentMarket([items[1],...items.slice(1)],prices),/目录不一致/);
for(const item of items){
    const row=config.recycle.find(r=>r.itemId===item.id);
    if(shopEquipmentEligible(item)){
        assert(Number.isSafeInteger(row.shopGold)&&row.shopGold>(row.shopRecycleGold??row.gold),item.name);
        assert.deepEqual(e.shopQuote(item.id),{gold:row.shopGold,yuanbao:0});
    }else{
        assert.throws(()=>e.shopQuote(item.id),/不在商店出售/);
        assert.throws(()=>e.buyEquipment(item.id),/不在商店出售/);
    }
}
for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
    const stock=items.filter(item=>item.kind===kind&&shopEquipmentEligible(item));
    assert(new Set(stock.map(item=>e.shopQuote(item.id).gold)).size>1,kind);
}
const starterRow=prices.find(row=>row.itemId===items[0].id);
const legacyPrices=prices.map(({shopGold,...row})=>row);
assert.equal(new EquipmentMarket(items,legacyPrices).shopQuote(starterRow.itemId).gold,starterRow.gold*2);
const belowRecycle=prices.map(row=>row===starterRow?{...row,shopGold:(row.shopRecycleGold??row.gold)-1}:row);
assert.throws(()=>new EquipmentMarket(items,belowRecycle).shopQuote(starterRow.itemId),/价格无效/);
const necklaces=items.filter(i=>i.kind==='necklace'&&shopEquipmentEligible(i)).sort(compareShopEquipment);assert.deepEqual(necklaces.map(i=>i.tier),['入门','入门','成长','成长']);
assert.ok(!shopEquipmentEligible(items.find(i=>i.name==='绿色项链')));
e.transaction(s=>{s.gold=e.shopQuote(items[0].id).gold*2;});
const item=items[0],q=e.shopQuote(item.id),wallet=e.wallet,count=e.ownedItems.length,id=e.buyEquipment(item.id);
assert.equal(e.ownedItems.length,count+1);assert.equal(e.ownedItem(id).catalogId,item.id);assert.deepEqual(e.wallet,{gold:wallet.gold-q.gold,yuanbao:wallet.yuanbao-q.yuanbao});assert.deepEqual(create().snapshot,e.snapshot);
let before=e.snapshot;fail=true;assert.throws(()=>e.buyEquipment(item.id),/存档写入失败/);assert.deepEqual(e.snapshot,before);fail=false;
let saved=JSON.parse(raw);saved.gold=0;saved.yuanbao=0;raw=JSON.stringify(saved);e=create();before=e.snapshot;assert.throws(()=>e.buyEquipment(item.id),/不足/);assert.deepEqual(e.snapshot,before);
// A premium-recycling item must not create yuanbao when bought with gold, even after reload.
saved=JSON.parse(raw);saved.gold=10000000;saved.yuanbao=0;raw=JSON.stringify(saved);e=create();
const premium=items.find(i=>i.tier==='成长'), premiumRow=config.recycle.find(r=>r.itemId===premium.id);premiumRow.yuanbao=4;
const premiumId=e.buyEquipment(premium.id);e=create();assert.deepEqual(e.recycleQuote([premiumId]),{gold:premiumRow.shopRecycleGold??premiumRow.gold,yuanbao:0});
const beforeRecycle=e.wallet;e.recycle([premiumId]);assert.equal(e.wallet.yuanbao,beforeRecycle.yuanbao);assert.equal(e.wallet.gold,beforeRecycle.gold+(premiumRow.shopRecycleGold??premiumRow.gold));
premiumRow.yuanbao=0;assert.throws(()=>e.shopQuote('unknown'),/不存在/);console.log('PASS shop: green limit, quality order, gold prices, atomic purchase, reload, recycling and rollback');
