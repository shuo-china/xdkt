const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {dropBonusPoints,rollDropBonus,projectDropAttributes,validDropBonus}=require('../assets/scripts/EquipmentDropAttributes.ts');
const {equipmentDetailSections}=require('../assets/scripts/EquipmentDetailModel.ts');
const {enhancedAttribute}=require('../assets/scripts/EquipmentEnhancementRules.ts');
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const {EquipmentRecycleModel}=require('../assets/scripts/EquipmentRecycleModel.ts');
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {validFieldDropAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const config=require('../assets/resources/data/economy-config.json');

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
assert.deepEqual(projected.attributes,{attack:[7,40],defense:[0,8],maxHp:24});
assert.deepEqual(projectDropAttributes(base,points,1,config.enhancement,[],'weapon').attributes,
    {attack:[6,38],defense:[0,7],maxHp:22});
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
const rules=config;
const create=(loot)=>new EconomyStore(rules,catalog,stones,storage,{},ECONOMY_KEY,()=>123456789,loot);
let store=create();
store.transaction(s=>{s.gold=100000;s.yuanbao=1000;s.experienceMilli=100000000000;});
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
// This fixture changes group membership across the catalog and exercises the equal-weight table format.
for(const table of Object.values(loot.tables))delete table.itemBaseBps;
const group=Object.keys(loot.groups).find(k=>loot.groups[k].includes(necklace.id));
loot.groups[group]=loot.groups[group].filter(id=>id!==necklace.id);
loot.groups.necklaceFixture=[necklace.id];
Object.assign(loot.tables[tableId],{chanceBps:10000,itemBaseBps:undefined,mode:'singleWeighted',weights:{necklaceFixture:100},weightTotal:100,independent:[],lowerBand:undefined});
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

// Each new drop receives its own roll, with the same distribution for both sources.
function grant(key,map,kind,draws){
    const count=store.snapshot.instances.length,original=store.random,queue=draws.slice();
    store.random=(s,stream)=>{
        if(stream!=='dropBonusRng')return 0;
        assert(queue.length,'unexpected extra attribute roll');
        return queue.shift();
    };
    let receipt;
    try{receipt=store.claimKill(key,0,map,kind);}finally{store.random=original;}
    assert.equal(queue.length,0,'expected a separate quality roll for each drop');
    const copies=store.snapshot.instances.slice(count);
    assert.deepEqual(copies.map(i=>i.catalogId),receipt.items);
    return copies;
}
const forest=(key,draws)=>grant(key,'squareForest','deer',draws);
const [miss]=forest('normal-below-boundary',[.899999]);
assert.equal(miss.naturalBonus,undefined);
assert.deepEqual(miss.dropAffixesV5,[]);
assert.deepEqual(sections(miss.instanceId).additional,[]);
const [excellent]=forest('normal-at-boundary',[.90,0,0]);
assert.deepEqual(excellent.dropAffixesV5,[{stat:'attack',value:[0,1]}]);
assert.deepEqual(sections(excellent.instanceId).additional,[{key:'attack',label:'攻击',value:'0-1'}]);
assert.equal(store.ownedItem(excellent.instanceId).detail.hasNaturalBonus,true);
const recycling=new EquipmentRecycleModel();
const refreshRecycle=()=>recycling.setItems(store.ownedItems,Object.values(store.equipped));
refreshRecycle();recycling.toggleTier(necklace.tier);
assert.ok(!recycling.has(excellent.instanceId)&&recycling.has(miss.instanceId));
assert.ok(!recycling.items.some(item=>item.id===starter));
const [rounded]=forest('no-lines',[0]);
assert.equal(rounded.naturalBonus,undefined);assert.deepEqual(sections(rounded.instanceId).additional,[]);

Object.assign(loot.tables[store.rewardPlan('lostDesert','niumoKing').reward.lootTableId],
    {chanceBps:10000,itemBaseBps:undefined,mode:'singleWeighted',weights:{necklaceFixture:100},weightTotal:100,independent:[],lowerBand:undefined});
const boss=(key,draws)=>grant(key,'lostDesert','niumoKing',draws);
assert.deepEqual(boss('boss-below-boundary',[.899999])[0].dropAffixesV5,[]);
assert.deepEqual(boss('boss-at-boundary',[.90,0,0])[0].dropAffixesV5,[{stat:'attack',value:[0,1]}]);

// Independent drops roll their attributes separately for each copy, including Tianlong.
const outfit=catalog.find(i=>i.name==='天龙圣衣'),bracelet=catalog.find(i=>i.name==='铁手镯');
const entry=(item,quantity)=>({id:item.id,catalogId:item.id,quantity,chanceBps:10000,bonusScope:'none'});
Object.assign(loot.tables[tableId],{chanceBps:0,independent:[entry(necklace,3),entry(outfit,1),entry(bracelet,1)]});
const extras=forest('independent-copies',[
    .95,0,.9999,
    .85,
    .90,0,0,
    .99,0,.9999,
    0,
]);
assert.deepEqual(extras.map(i=>i.dropAffixesV5.length),[1,0,1,1,0]);
assert.equal(new Set(extras.map(i=>i.instanceId)).size,5);

const weaponId=store.transaction(s=>{
    const item=store.addInstance(s,sword.id);
    item.dropAffixesV5=[{stat:'attack',value:[1,1]}];
    return item.instanceId;
});
const id=excellent.instanceId,snapshot=store.snapshot,preview=new EquipmentEnhancementModel();
preview.setItems(store.ownedItems);assert(!preview.select(id));assert(preview.select(weaponId));
assert.deepEqual(preview.preview('legacy',store).nextAttributes[0].total,[3,7]);
assert.throws(()=>store.enhance(id),/仅武器/);
assert.deepEqual(store.snapshot,snapshot);
store.random=(s,key)=>{assert.equal(key,'enhancementRng');return 0;};
assert(store.enhance(weaponId).success);assert.deepEqual(store.ownedItem(weaponId).attack,[3,7]);
assert.equal(equipmentDetailSections(store.enhancementQuote(weaponId).next,'legacy').basic[0].value,'2-7');
assert(store.enhance(weaponId).success);assert.deepEqual(store.ownedItem(weaponId).attack,[3,8]);
assert.equal(sections(weaponId).additional[0].value,'1-1');
store.random=(s,key)=>{assert.equal(key,'enhancementRng');return .999999;};
assert.equal(store.enhance(weaponId).success,false);assert.deepEqual(store.ownedItem(weaponId).attack,[3,7]);
store=create(loot);
assert.deepEqual(store.ownedItem(weaponId).attack,[3,7]);
assert.deepEqual(store.snapshot.instances.find(i=>i.instanceId===id).dropAffixesV5,excellent.dropAffixesV5);
store.transaction(s=>{s.instances.find(i=>i.instanceId===id).enhancement=1;});
refreshRecycle();assert.ok(!recycling.has(id),'tier selection skips previously enhanced equipment');
// Previously saved gear contains just the enhancement level and the awarded integer points.
const priorSave=store.snapshot;
priorSave.instances.find(i=>i.instanceId===id).enhancement=10;
const priorBytes=JSON.stringify(priorSave);
const restoredGear=new EconomyStore(rules,catalog,stones,{getItem:()=>priorBytes,setItem:()=>assert.fail('unexpected migration write')},{},ECONOMY_KEY,()=>123456789,loot).ownedItem(id);
assert.deepEqual(restoredGear.attack,[12,16]);
assert.deepEqual(equipmentDetailSections(restoredGear,'legacy').additional,[{key:'attack',label:'攻击',value:'0-1'}]);
// An off-slot stat from the old 60% band can fall below today's minimum.
const savedAffixes=[{stat:'attack',value:1},{stat:'maxHp',value:9}];
const olderInstance=priorSave.instances.find(i=>i.instanceId===id);
delete olderInstance.dropAffixesV5;olderInstance.equipmentAffixes=savedAffixes;
const olderBytes=JSON.stringify(priorSave);
const olderStore=new EconomyStore(rules,catalog,stones,{getItem:()=>olderBytes,setItem:()=>assert.fail('unexpected migration write')},{},ECONOMY_KEY,()=>123456789,loot);
assert.deepEqual(olderStore.snapshot.instances.find(i=>i.instanceId===id).equipmentAffixes,savedAffixes);
assert.deepEqual(olderStore.ownedItem(id).attack,[13,16]);
assert.equal(olderStore.ownedItem(id).attributes.maxHp,9);
store.equip('necklace',id);assert.equal(create(loot).equipped.necklace,id);
refreshRecycle();assert.ok(!recycling.items.some(item=>item.id===id));
const whileWorn=store.snapshot;
assert.throws(()=>store.recycle([miss.instanceId,id]),/佩戴/);
assert.deepEqual(store.snapshot,whileWorn);
store.equip('necklace',null);
refreshRecycle();assert.ok(!recycling.items.some(item=>item.id===id));
assert.throws(()=>store.recycleQuote([id]),/极品/);
const beforeExceptional=store.snapshot;
assert.throws(()=>store.recycle([miss.instanceId,id]),/极品/);
assert.deepEqual(store.snapshot,beforeExceptional);
assert.equal(olderStore.isRecyclable(id),false);
recycling.clear();recycling.toggleTier(necklace.tier);
assert.ok(!recycling.has(id)&&!recycling.has(extras[0].instanceId)&&recycling.has(extras[1].instanceId)&&recycling.has(miss.instanceId));
const selectedBefore=recycling.selectedIds;
recycling.toggle(id);refreshRecycle();
assert.deepEqual(recycling.selectedIds,selectedBefore);
assert.deepEqual(sections(starter).additional,starterRows);assert.deepEqual(sections(purchased).additional,purchaseRows);
const selected=recycling.selectedIds,quote=store.recycleQuote(selected),wallet=store.wallet;
assert.deepEqual(store.recycle(selected),quote);
const afterRecycle=create(loot);
assert.ok(selected.every(itemId=>afterRecycle.ownedItem(itemId)===null));
assert.ok(afterRecycle.ownedItem(id)&&afterRecycle.ownedItem(extras[0].instanceId));
assert.equal(afterRecycle.equipped.weapon,starter);
assert.deepEqual(afterRecycle.wallet,{gold:wallet.gold+quote.gold,yuanbao:wallet.yuanbao+quote.yuanbao});

// Every slot in a tier draws from the same pool and gets a single attribute at most.
const king=catalog.filter(item=>item.tier==='王者');
assert.equal(new Set(king.map(item=>item.kind)).size,5);
Object.assign(loot.tables[tableId],{independent:king.map(item=>entry(item,1))});
const sameTier=forest('affix-slot-parity',king.flatMap(()=>[.99,0,.9999]));
assert.equal(sameTier.length,king.length);
for(const drop of sameTier){
    const item=catalog.find(i=>i.id===drop.catalogId);
    assert(validFieldDropAffixes(drop.dropAffixesV5,item.tier));
    assert.deepEqual(drop.dropAffixesV5,[{stat:'attack',value:[3,3]}]);
    const owned=store.ownedItem(drop.instanceId);
    const base=item.attributes?.attack??item.attack??[0,0];
    assert.deepEqual(owned.attack,[base[0]+3,base[1]+3]);
    assert.deepEqual(equipmentDetailSections(owned,'legacy').additional.map(i=>i.value),['3-3']);
}

// Bonus RNG consumption must not change currency, drop identities, quantity, XP or respawn.
const seed=store.snapshot;
function simulate(streamSeed){
    saved.set(ECONOMY_KEY,JSON.stringify({...seed,dropBonusRng:streamSeed}));const e=create(loot);
    const receipts=Array.from({length:40},(_,i)=>e.claimKill('rng-isolation-'+i,0,'squareForest','deer'));
    const s=e.snapshot;
    return {receipts,rng:s.rng,bonusRng:s.dropBonusRng,affixes:s.instances.slice(seed.instances.length).map(i=>i.dropAffixesV5)};
}
const a=simulate(1),b=simulate(121314);
assert.deepEqual(a.receipts,b.receipts);assert.equal(a.rng,b.rng);
assert.notDeepEqual(a.affixes,b.affixes);assert.notEqual(a.bonusRng,b.bonusRng);
console.log('PASS 90% plain / 10% one exceptional attribute for normal and boss drops, independent copies, enhancement, recycling, legacy saves, rollback and RNG isolation');
