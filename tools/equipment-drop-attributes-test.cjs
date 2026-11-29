const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {dropBonusPoints,rollDropBonus,projectDropAttributes,validDropBonus}=require('../assets/scripts/EquipmentDropAttributes.ts');
const {equipmentDetailSections}=require('../assets/scripts/EquipmentDetailModel.ts');
const {enhancedAttribute}=require('../assets/scripts/EquipmentEnhancementRules.ts');
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const {EquipmentRecycleModel}=require('../assets/scripts/EquipmentRecycleModel.ts');
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const config=require('../assets/resources/data/economy-config.json');
assert.deepEqual(config.dropAttributeChanceBps,{normal:2000,boss:4000});
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;

const base={attack:[5,35],defense:[0,5],maxHp:15};
assert.equal(dropBonusPoints(35,50),17);
assert.equal(dropBonusPoints(5,20),1);
assert.equal(dropBonusPoints(1,50),0);
assert.equal(dropBonusPoints(35,100),17);
assert.deepEqual(rollDropBonus(base,()=>50),{attack:[2,17],defense:[0,2],maxHp:7});
const percentages=[20,50,10];
assert.deepEqual(rollDropBonus(base,()=>percentages.shift()),{attack:[1,7],defense:[0,2],maxHp:1});
assert.equal(percentages.length,0);
assert.equal(rollDropBonus({attack:[0,1],defense:[1,1]},()=>50),undefined);
const points={attack:[1,2],defense:[0,2],maxHp:7};
const projected=projectDropAttributes(base,points,1,config.enhancement);
assert.deepEqual(projected.attributes,{attack:[7,43],defense:[0,8],maxHp:24});
assert.deepEqual(projectDropAttributes({defense:[0,1],maxHp:2},undefined,1,config.enhancement).attributes,
    {defense:[0,2],maxHp:3});
// Percentage contributions are fixed and rounded in combat units.
const tiny={attack:[1,1],criticalRateBps:10,criticalDamageBps:1};
const tinyAt=level=>projectDropAttributes(tiny,undefined,level,config.enhancement).attributes;
assert.deepEqual(tinyAt(1),{attack:[2,2],criticalRateBps:10,criticalDamageBps:0});
assert.deepEqual(tinyAt(3),{attack:[4,4],criticalRateBps:10,criticalDamageBps:0});
assert.equal(tinyAt(22).criticalDamageBps,0);
assert.equal(tinyAt(23).criticalDamageBps,0);
const tinyCatalog=catalog.map((item,index)=>index===0?{...item,attributes:{...item.attributes,criticalDamageBps:1}}:item);
const tinyStore=new EconomyStore(config,tinyCatalog,stones,{getItem:()=>null,setItem:()=>{}});
const tinyInstance={instanceId:'tiny',catalogId:tinyCatalog[0].id,enhancement:23};
assert.equal(tinyStore.projectInstance(tinyInstance).attributes.criticalDamageBps,0);
for(const level of [0,1,2,1000]){
    assert.equal(projectDropAttributes({},undefined,level,config.enhancement,[{stat:'criticalDamageBps',value:800}]).attributes.criticalDamageBps,800);
}
assert.deepEqual(projected.breakdown.attack,{base:[5,35],natural:[1,2],exceptionalCurrent:[1,2]});
for(const level of [0,1,2,6,27,1000]){
    const owned=projectDropAttributes(base,points,level,config.enhancement);
    for(const key of ['attack','defense']){
        assert.deepEqual(owned.attributes[key],base[key].map((n,i)=>enhancedAttribute(n,level,config.enhancement)+points[key][i]));
        assert.deepEqual(owned.breakdown[key].exceptionalCurrent,points[key]);
    }
    assert.equal(owned.attributes.maxHp,enhancedAttribute(base.maxHp,level,config.enhancement)+points.maxHp);
    assert.equal(owned.breakdown.maxHp.exceptionalCurrent,points.maxHp);
}
assert.throws(()=>enhancedAttribute(Number.MAX_SAFE_INTEGER,0,config.enhancement,1),/超出可保存范围/);
assert.deepEqual(points,{attack:[1,2],defense:[0,2],maxHp:7});
assert.deepEqual(projectDropAttributes({attack:[2,3]},points,0,config.enhancement).attributes,{attack:[3,4]});
assert.deepEqual(projectDropAttributes({defense:[1,1]},points,0,config.enhancement).attributes,{defense:[1,1]});
for(const invalid of [null,[],{}, {attack:3},{defense:[1,-1]}, {attack:[0,0]},{maxHp:1.5},{unknown:3}])
    assert.equal(validDropBonus(invalid),false);
assert.equal(validDropBonus(points),true);

const saved=new Map();
let failWrite=false;
const storage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>{if(failWrite)throw Error('quota');saved.set(k,v);}};
// Different fixture rates make crossed normal/BOSS branches observable at exact boundaries.
const rules={...config,dropAttributeChanceBps:{normal:4000,boss:8000}};
const create=(loot)=>new EconomyStore(rules,catalog,stones,storage,{},ECONOMY_KEY,()=>123456789,loot);
for(const invalid of [null,{normal:1},{normal:10001,boss:0},{normal:0,boss:.5}]){
    assert.throws(()=>new EconomyStore({...rules,dropAttributeChanceBps:invalid},catalog,stones,storage),/附加属性概率/);
}
let store=create();
store.transaction(s=>{s.gold=100000;s.experienceMilli=100000000000;});
const sword=catalog.find(i=>i.name==='木剑'),starter=store.equipped.weapon;
const necklace=catalog.find(i=>i.name==='绿色项链');
const purchased=store.buyEquipment(sword.id);
function sections(id){return equipmentDetailSections(store.ownedItem(id),'legacy');}
const starterRows=sections(starter).additional,purchaseRows=sections(purchased).additional;
assert(!store.snapshot.instances.some(i=>i.naturalBonus));

// A recorded weapon roll is stable for every source, including a zero-line roll.
const legacy=saved.get(ECONOMY_KEY);
store=create();assert.equal(saved.get(ECONOMY_KEY),legacy);
assert.deepEqual(sections(purchased).additional,purchaseRows);

// Keep an old, already-owned monster drop as well as a shop purchase in the same save.
const old=JSON.parse(legacy);
const oldDrop={...old.instances.find(i=>i.instanceId===purchased),instanceId:'eq-'+old.nextId++};
delete oldDrop.shopPurchased;
old.instances.push(oldDrop);saved.set(ECONOMY_KEY,JSON.stringify(old));store=create();
assert.deepEqual(sections(oldDrop.instanceId).additional,purchaseRows);

const tableId=store.rewardPlan('squareForest','deer').reward.lootTableId;
const loot=structuredClone(store.monsterLoot);
const group=Object.keys(loot.groups).find(k=>loot.groups[k].includes(necklace.id));
loot.groups[group]=loot.groups[group].filter(id=>id!==necklace.id);
loot.groups.necklaceFixture=[necklace.id];
Object.assign(loot.tables[tableId],{chanceBps:10000,weights:{necklaceFixture:100},weightTotal:100,independent:[]});
store=create(loot);
const before=store.snapshot;
failWrite=true;
assert.throws(()=>store.claimKill('write-retry',0,'squareForest','deer'),/存档写入失败/);
assert.deepEqual(store.snapshot,before);
failWrite=false;
const receipt=store.claimKill('write-retry',0,'squareForest','deer');
assert.equal(receipt.items.length,1);
assert.deepEqual(create(loot).snapshot,store.snapshot);
assert.equal(store.claimKill('write-retry',0,'squareForest','deer'),null);

// Non-weapons still roll their separate, source-specific natural bonus.
function grant(key,map,kind,draws){
    const count=store.snapshot.instances.length,original=store.random,queue=draws.slice();
    store.random=(s,stream)=>{
        if(stream!=='dropBonusRng')return 0;
        assert(queue.length,'unexpected extra attribute roll');
        return queue.shift();
    };
    let receipt;
    try{receipt=store.claimKill(key,0,map,kind);}finally{store.random=original;}
    assert.equal(queue.length,0,'expected a separate roll for every stat and copy');
    const copies=store.snapshot.instances.slice(count);
    assert.deepEqual(copies.map(i=>i.catalogId),receipt.items);
    return copies;
}
const forest=(key,draws)=>grant(key,'squareForest','deer',draws);
const [miss]=forest('normal-at-boundary',[.4]);
assert.equal(miss.naturalBonus,undefined);
const [excellent]=forest('normal-just-below',[.399999,.999999]);
assert.deepEqual(excellent.naturalBonus,{attack:[1,2]});
assert.deepEqual(sections(excellent.instanceId).additional,[{key:'attack',label:'攻击',value:'1-2'}]);
assert.equal(store.ownedItem(excellent.instanceId).detail.hasNaturalBonus,true);
const recycling=new EquipmentRecycleModel();
const refreshRecycle=()=>recycling.setItems(store.ownedItems,Object.values(store.equipped));
refreshRecycle();recycling.toggleTier(necklace.tier);
assert.ok(recycling.has(excellent.instanceId)&&recycling.has(miss.instanceId));
assert.ok(!recycling.items.some(item=>item.id===starter));
const [rounded]=forest('rounded-to-zero',[0,0]);
assert.equal(rounded.naturalBonus,undefined);assert.deepEqual(sections(rounded.instanceId).additional,[]);

Object.assign(loot.tables[store.rewardPlan('lostDesert','niumoKing').reward.lootTableId],
    {chanceBps:10000,weights:{necklaceFixture:100},weightTotal:100,independent:[]});
const boss=(key,draws)=>grant(key,'lostDesert','niumoKing',draws);
assert.equal(boss('boss-at-boundary',[.8])[0].naturalBonus,undefined);
assert.deepEqual(boss('boss-just-below',[.799999,.999999])[0].naturalBonus,{attack:[1,2]});

// The independent-copy fixture exercises attributes after Tianlong eligibility.
store.transaction(s=>{s.receivedDragon=true;s.activePlayMs=540000000;s.experienceMilli=12566680000;});
const outfit=catalog.find(i=>i.name==='天龙圣衣'),bracelet=catalog.find(i=>i.name==='铁手镯');
const entry=(item,quantity)=>({id:item.id,catalogId:item.id,quantity,chanceBps:10000,bonusScope:'none'});
Object.assign(loot.tables[tableId],{chanceBps:0,independent:[entry(necklace,3),entry(outfit,1),entry(bracelet,1)]});
const extras=forest('independent-copies',[0,.999999, .4, 0,.45, 0,.39,.999999, 0,.999999]);
assert.deepEqual(extras.map(i=>i.naturalBonus),[{attack:[1,2]},undefined,{attack:[0,1]},{attack:[1,2],defense:[9,12]},undefined]);
assert.equal(new Set(extras.map(i=>i.instanceId)).size,5);

const id=excellent.instanceId,snapshot=store.snapshot,preview=new EquipmentEnhancementModel();
preview.setItems(store.ownedItems);preview.setCategory('necklace');assert(preview.select(id));
assert.deepEqual(preview.preview('legacy',store).nextAttributes[0].total,[4,8]);
assert.deepEqual(store.snapshot,snapshot);
store.random=(s,key)=>{assert.equal(key,'enhancementRng');return 0;};
assert(store.enhance(id).success);assert.deepEqual(store.ownedItem(id).attack,[4,8]);
refreshRecycle();assert.ok(!recycling.has(id),'tier selection drops a newly enhanced item');
assert.equal(equipmentDetailSections(store.enhancementQuote(id).next,'legacy').basic[0].value,'4-7');
assert(store.enhance(id).success);assert.deepEqual(store.ownedItem(id).attack,[5,9]);
assert.equal(sections(id).additional[0].value,'1-2');
store.random=(s,key)=>{assert.equal(key,'enhancementRng');return .999999;};
assert.equal(store.enhance(id).success,false);assert.deepEqual(store.ownedItem(id).attack,[4,8]);
store=create(loot);
assert.deepEqual(store.snapshot.instances.find(i=>i.instanceId===id).naturalBonus,excellent.naturalBonus);
// Previously saved gear contains just the enhancement level and the awarded integer points.
const priorSave=store.snapshot;
priorSave.instances.find(i=>i.instanceId===id).enhancement=10;
const priorBytes=JSON.stringify(priorSave);
const restoredGear=new EconomyStore(rules,catalog,stones,{getItem:()=>priorBytes,setItem:()=>assert.fail('unexpected migration write')},{},ECONOMY_KEY,()=>123456789,loot).ownedItem(id);
assert.deepEqual(restoredGear.attack,[13,17]);
assert.deepEqual(equipmentDetailSections(restoredGear,'legacy').additional,[{key:'attack',label:'攻击',value:'1-2'}]);
store.equip('necklace',id);assert.equal(create(loot).equipped.necklace,id);
refreshRecycle();assert.ok(!recycling.items.some(item=>item.id===id));
const whileWorn=store.snapshot;
assert.throws(()=>store.recycle([miss.instanceId,id]),/佩戴/);
assert.deepEqual(store.snapshot,whileWorn);
store.equip('necklace',null);
refreshRecycle();assert.ok(recycling.items.some(item=>item.id===id));
assert.deepEqual(store.recycleQuote([id]),store.recycleQuote([miss.instanceId]));
recycling.clear();recycling.toggleTier(necklace.tier);
assert.ok(!recycling.has(id));assert.ok(recycling.has(extras[0].instanceId)&&recycling.has(miss.instanceId));
recycling.toggle(id);recycling.toggleTier(necklace.tier);
assert.deepEqual(recycling.selectedIds,[id]);
recycling.toggleTier(necklace.tier);refreshRecycle();
assert.ok(recycling.has(id)&&recycling.has(extras[0].instanceId)&&recycling.has(miss.instanceId));
assert.deepEqual(sections(starter).additional,starterRows);assert.deepEqual(sections(purchased).additional,purchaseRows);
const selected=recycling.selectedIds,quote=store.recycleQuote(selected),wallet=store.wallet;
assert.deepEqual(store.recycle(selected),quote);
const afterRecycle=create(loot);
assert.ok(selected.every(itemId=>afterRecycle.ownedItem(itemId)===null));
assert.equal(afterRecycle.equipped.weapon,starter);
assert.deepEqual(afterRecycle.wallet,{gold:wallet.gold+quote.gold,yuanbao:wallet.yuanbao+quote.yuanbao});

// Bonus RNG consumption must not change currency, drop identities, quantity, XP or respawn.
const seed=store.snapshot;
function simulate(streamSeed){
    saved.set(ECONOMY_KEY,JSON.stringify({...seed,dropBonusRng:streamSeed}));const e=create(loot);
    const receipts=Array.from({length:40},(_,i)=>e.claimKill('rng-isolation-'+i,0,'squareForest','deer'));
    const s=e.snapshot;
    return {receipts,rng:s.rng,bonusRng:s.dropBonusRng,natural:s.instances.slice(seed.instances.length).map(i=>i.naturalBonus)};
}
const a=simulate(1),b=simulate(121314);
assert.deepEqual(a.receipts,b.receipts);assert.equal(a.rng,b.rng);
assert.notDeepEqual(a.natural,b.natural);assert.notEqual(a.bonusRng,b.bonusRng);
console.log('PASS dropped equipment attributes: source, per-stat rolls, floor/cap, normal/BOSS, independent copies, enhancement, recycle, legacy saves, rollback and RNG isolation');
