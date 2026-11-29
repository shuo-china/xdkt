const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {rollWeaponAffixes,validWeaponAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {equipmentDetailSections,weaponAffixCount}=require('../assets/scripts/EquipmentDetailModel.ts');
const {resolveAttributes}=require('../assets/scripts/CharacterAttributes.ts');
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const {Battle}=require('../assets/scripts/Battle.ts');
const {characterStats}=require('../assets/scripts/CharacterStats.ts');
const {crystalAttackIntervalMs,normalAttackIntervalMs,cumulativeExperience}=require('../assets/scripts/WarriorProgression.ts');
const combat=require('../assets/resources/data/original.json');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const config=require('../assets/resources/data/economy-config.json');
const stones=require('../assets/resources/data/recovery-stones.json').items;
const stats=['attack','defense','maxHp','criticalRateBps','criticalDamageBps','attackSpeedBps'];
const caps={入门:[1,1,4,70,300,70],成长:[2,2,14,100,400,100],进阶:[4,3,30,140,500,140],
    名器:[7,5,55,180,600,180],王者:[11,7,85,240,800,240],天龙:[16,10,120,300,1000,300]};
const floors=[1,1,2,50,200,50],steps=[1,1,1,10,100,10];
function draws(values){
    let at=0;
    return ()=>{assert(at<values.length,'unexpected random draw');return values[at++];};
}
function randomSequence(seed){
    let state=seed;
    return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
}
const nearOne=1-Number.EPSILON;
for(const [tier,maximum] of Object.entries(caps)){
    for(const [draw,count] of [[0,0],[.399999,0],[.4,1],[.699999,1],[.7,2],[.899999,2],[.9,3],[nearOne,3]]){
        assert.equal(rollWeaponAffixes(tier,draws([draw,...Array(count*2).fill(0)])).length,count);
    }
    stats.forEach((stat,index)=>{
        const kind=(index+.5)/stats.length,step=steps[index],size=(maximum[index]-floors[index])/step+1;
        for(let i=0;i<size;i++){
            const value=floors[index]+i*step,roll=(i+.5)/size;
            const line=rollWeaponAffixes(tier,draws([.4,kind,roll]));
            assert.deepEqual(line,[{stat,value}]);assert(validWeaponAffixes(line,tier,0));
        }
        assert.deepEqual(rollWeaponAffixes(tier,draws([.99,kind,nearOne,kind,nearOne,kind,nearOne])),
            Array.from({length:3},()=>({stat,value:maximum[index]})));
    });
    const random=randomSequence(1234567),counts=[0,0,0,0],types=stats.map(()=>0);
    for(let i=0;i<20000;i++){
        const lines=rollWeaponAffixes(tier,random);counts[lines.length]++;
        for(const line of lines)types[stats.indexOf(line.stat)]++;
    }
    [.4,.3,.2,.1].forEach((p,i)=>assert(Math.abs(counts[i]/20000-p)<.012));
    const total=types.reduce((a,b)=>a+b);
    types.forEach(n=>assert(Math.abs(n/total-1/stats.length)<.012));
}
for(const invalid of [null,[null],[{stat:'defense',value:11}],[{stat:'criticalRateBps',value:55}],
    [{stat:'attackSpeedBps',value:55}],[{stat:'attackSpeedBps',value:310}],[{stat:'attackSpeedBps',value:40}],
    [{stat:'criticalDamageBps',value:250}],[{stat:'maxHp',value:1}],Array(4).fill({stat:'attack',value:1})])
    assert.equal(validWeaponAffixes(invalid,'天龙',0),false);

let raw=null,fail=false,writes=0;
const storage={getItem:()=>raw,setItem:(_k,v)=>{if(fail)throw Error('quota');raw=v;writes++;}};
const create=()=>new EconomyStore(config,catalog,stones,storage,{},ECONOMY_KEY,()=>123456789);
let e=create();
const initial=e.snapshot,wood=catalog.find(i=>i.name==='木剑'),dragon=catalog.find(i=>i.name==='天龙圣剑');
assert.equal(weaponAffixCount(wood),null);
assert.equal(weaponAffixCount(e.ownedItems.find(i=>i.kind==='outfit')),null);
const savedStarter=initial.instances.find(i=>i.catalogId===wood.id);
assert(Array.isArray(savedStarter.weaponAffixes));
assert(initial.instances.filter(i=>i!==savedStarter).every(i=>i.weaponAffixes===undefined));
const instance={...savedStarter,catalogId:dragon.id,enhancement:10};
const expectedStats={attack:[76,221],defense:[15,30],maxHp:360,criticalRateBps:900,criticalDamageBps:3000,attackSpeedBps:900};
for(const [index,stat] of stats.entries()){
    const lines=Array.from({length:3},()=>({stat,value:caps.天龙[index]}));
    for(const level of [0,10,1000]){
        const owned=e.projectInstance({...instance,weaponAffixes:lines},level);
        const detail=equipmentDetailSections(owned,'legacy');
        assert.deepEqual(detail.basic.map(r=>r.key),['attack']);
        assert.deepEqual(detail.additional.map(r=>r.key),Array(3).fill(stat));
        assert.deepEqual(detail.additional.map(r=>r.value),Array(3).fill(['16','5-10','120','3.0%','10.0%','3.0%'][index]));
        if(level===10||stat!=='attack')assert.deepEqual(owned.attributes[stat],expectedStats[stat]);
        const character=resolveAttributes([owned],'legacy',60,true);
        if(stat==='maxHp')assert.equal(character.maxHp,1724);
        if(stat==='criticalDamageBps'){assert.equal(character.criticalDamageBps,23000);assert.equal(character.criticalRateBps,0);}
        if(stat==='attackSpeedBps'){
            assert.deepEqual(equipmentDetailSections(owned,'classic'),detail);
            assert.equal(character.attackSpeedBps,10900);assert.equal(character.criticalRateBps,0);
        }
    }
}
const owned=e.projectInstance({...instance,weaponAffixes:[{stat:'maxHp',value:2},{stat:'defense',value:3},{stat:'maxHp',value:10}]});
assert.deepEqual(owned.attributes,{attack:[28,173],defense:[2,3],maxHp:12});
assert.deepEqual(equipmentDetailSections(owned,'legacy').additional.map(r=>r.value),['2','2-3','10']);

// Restore a pre-affix save. The original asymmetric attack bonus exceeds today's single-line cap.
const legacy=e.snapshot,old=legacy.instances.find(i=>i.catalogId===wood.id);
Object.assign(old,instance,{naturalBonus:{attack:[0,31]}});
delete old.weaponAffixes;
const alreadyPlain={...savedStarter,instanceId:'eq-'+legacy.nextId++,weaponAffixes:[]};
const alreadyCritical={...savedStarter,instanceId:'eq-'+legacy.nextId++,weaponAffixes:[{stat:'criticalRateBps',value:70}]};
legacy.instances.push(alreadyPlain,alreadyCritical);
legacy.experienceMilli=100000000000000;
legacy.weaponAffixRng=0x1234abcd;
const oldBytes=JSON.stringify(legacy);
raw=oldBytes;fail=true;
assert.throws(create,/写入失败/);assert.equal(raw,oldBytes);
fail=false;e=create();
const migrated=e.snapshot,after=migrated.instances.find(i=>i.instanceId===old.instanceId);
assert.equal(migrated.revision,legacy.revision+1);
assert.deepEqual({...after,weaponAffixes:undefined},{...old,weaponAffixes:undefined});
for(const item of [alreadyPlain,alreadyCritical]){
    assert.deepEqual(migrated.instances.find(i=>i.instanceId===item.instanceId),item);
}
assert.deepEqual(equipmentDetailSections(e.ownedItem(old.instanceId),'legacy').additional[0],{key:'attack',label:'攻击',value:'0-31'});
assert.equal(weaponAffixCount(e.ownedItem(old.instanceId)),after.weaponAffixes.length+1);
assert.equal(after.weaponAffixes.length,Math.max(0,rollWeaponAffixes('天龙',randomSequence(legacy.weaponAffixRng)).length-1));
for(const field of ['gold','yuanbao','equipped','rng','dropBonusRng','enhancementRng'])assert.deepEqual(migrated[field],legacy[field]);
const saved=raw,writeCount=writes;e=create();assert.equal(raw,saved);assert.equal(writes,writeCount);
const preview=new EquipmentEnhancementModel();preview.setItems(e.ownedItems);preview.select(old.instanceId);
assert.equal(preview.preview('legacy',e).current.length,1);
const quote=e.enhancementQuote(old.instanceId);
assert.deepEqual(equipmentDetailSections(quote.next,'legacy').additional,equipmentDetailSections(e.ownedItem(old.instanceId),'legacy').additional);

// Every purchased copy uses the weapon stream exactly once, including a saved zero roll.
e.transaction(s=>{s.gold=100000;});
const realRandom=e.random;
const nextRoll=draws([.23,.91,.65,nearOne,.65,nearOne,.65,nearOne,.91,.95,nearOne,.95,nearOne,.95,nearOne]);
e.random=(s,k)=>k==='weaponAffixRng'?nextRoll():realRandom.call(e,s,k);
const plain=e.buyEquipment(wood.id),triple=e.buyEquipment(wood.id),swift=e.buyEquipment(wood.id);
assert.equal(weaponAffixCount(e.ownedItem(plain)),0);
assert.equal(weaponAffixCount(e.ownedItem(triple)),3);
assert.deepEqual(equipmentDetailSections(e.ownedItem(plain),'legacy').additional,[]);
assert.deepEqual(e.ownedItem(triple).attributes,{attack:[2,5],criticalRateBps:210});
const beforeReload=raw,writesBeforeReload=writes;e=create();
assert.equal(raw,beforeReload);assert.equal(writes,writesBeforeReload);
assert.deepEqual(e.snapshot.instances.find(i=>i.instanceId===plain).weaponAffixes,[]);
assert(e.snapshot.instances.find(i=>i.instanceId===triple).shopPurchased);
assert.deepEqual(e.ownedItem(swift).attributes,{attack:[2,5],attackSpeedBps:210});
const loot=e.monsterLoot.tables[e.rewardPlan('squareForest','deer').reward.lootTableId];
loot.chanceBps=0;
loot.independent=[{id:'weapon-copies',catalogId:dragon.id,quantity:2,chanceBps:10000,bonusScope:'none'}];
e.transaction(s=>{s.activePlayMs=540000000;s.experienceMilli=12566680000;});
const beforeDrop=e.snapshot;
fail=true;assert.throws(()=>e.claimKill('weapon-test',0,'squareForest','deer'),/写入失败/);
assert.deepEqual(e.snapshot,beforeDrop);fail=false;
const receipt=e.claimKill('weapon-test',0,'squareForest','deer');
assert.deepEqual(receipt.items,[dragon.id,dragon.id]);
const copies=e.snapshot.instances.slice(-2);
assert(copies.every(i=>Array.isArray(i.weaponAffixes)&&i.naturalBonus===undefined));
assert.notEqual(copies[0].instanceId,copies[1].instanceId);
assert.equal(e.claimKill('weapon-test',0,'squareForest','deer'),null);
assert.deepEqual(create().snapshot,e.snapshot);

const map={id:'speed-affix-test',width:40,height:40,heroSpawn:{x:0,y:0},sheepSpawns:[{x:1,y:0}],wolfSpawns:[],obstacles:[],seed:123};
const speedPoints={economyItem:true,attributes:{classicAttackSpeedPoints:2}};
const speedWeapon=values=>e.projectInstance({...instance,weaponAffixes:values.map(value=>({stat:'attackSpeedBps',value}))},0);
for(const vip of [0,4,10]){
    e.transaction(save=>{save.experienceMilli=cumulativeExperience(60)*1000;save.vip=vip;});
    for(const profile of ['legacy','classic']){
        const baseInterval=(profile==='legacy'?crystalAttackIntervalMs:normalAttackIntervalMs)(60,2);
        for(const values of [[],[50],[300,300,300]]){
            const battle=new Battle(combat,map,profile);
            battle.attachEconomy(e,map,false);battle.applyEquipment([speedPoints,speedWeapon(values)]);
            const percentBps=values.reduce((a,b)=>a+b,0)+e.membershipBonus.attackSpeedBonusBps;
            const interval=baseInterval*10000/(10000+Math.min(10000,percentBps));
            assert(Math.abs(battle.characterAttributes.attackIntervalMs-interval)<1e-8);
            assert.equal(characterStats(battle).attackSpeed,(1000/interval).toFixed(1)+'次/秒');
            battle.hero.hp=battle.hero.maxHp=1e9;battle.units[1].hp=battle.units[1].maxHp=1e9;
            for(let i=0;i<2000;i++)battle.step();
            const swings=battle.events.filter(ev=>ev.type==='attack'&&ev.unit===0).map(ev=>ev.time);
            assert(swings.length>25);
            // Formal combat carries fractional deadlines. The trial uses its original strict tick gate.
            const actualInterval=profile==='legacy'?interval:(Math.floor(interval/battle.stepMs)+1)*battle.stepMs;
            assert(Math.abs(swings.at(-1)-swings[0]-(swings.length-1)*actualInterval)<=battle.stepMs+.001);
            battle.applyEquipment([speedPoints]);
            assert.equal(battle.characterAttributes.attackIntervalMs,baseInterval*10000/(10000+e.membershipBonus.attackSpeedBonusBps));
        }
    }
}
console.log('PASS weapon affixes: six tiers, all value steps, 120000 rolls, repeats, displayed and sustained attack speed, purchases, loot, migration, retries and reload');
