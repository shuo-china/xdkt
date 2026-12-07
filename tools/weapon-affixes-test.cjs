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
const stats=['attack','defense','maxHp','criticalRateBps','criticalDamageBps','attackSpeedBps','monsterDamageBonusBps'];
const caps={入门:[2,1,4,70,300,70,100],成长:[4,2,14,100,400,100,150],进阶:[8,3,30,140,500,140,200],
    名器:[12,5,55,180,600,180,300],王者:[16,7,85,240,800,240,400],天龙:[20,10,120,300,1000,300,500]};
const floors=[1,1,2,50,200,50,50],steps=[1,1,1,10,100,10,10];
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
    assert.equal(validWeaponAffixes([{stat:'attack',value:maximum[0]+1}],tier,0),false);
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
    [{stat:'monsterDamageBonusBps',value:55}],[{stat:'monsterDamageBonusBps',value:510}],[{stat:'monsterDamageBonusBps',value:40}],
    [{stat:'criticalDamageBps',value:250}],[{stat:'maxHp',value:1}],Array(4).fill({stat:'attack',value:1})])
    assert.equal(validWeaponAffixes(invalid,'天龙',0),false);

let raw=null,fail=false,writes=0;
const storage={getItem:()=>raw,setItem:(_k,v)=>{if(fail)throw Error('quota');raw=v;writes++;}};
const create=()=>new EconomyStore(config,catalog,stones,storage,{},ECONOMY_KEY,()=>123456789);
let e=create();
const initial=e.snapshot,wood=catalog.find(i=>i.name==='木剑'),dragon=catalog.find(i=>i.name==='天龙圣剑');
assert.equal(weaponAffixCount(wood),null);
assert.equal(weaponAffixCount(e.ownedItems.find(i=>i.kind==='outfit')),0);
const savedStarter=initial.instances.find(i=>i.catalogId===wood.id);
assert.deepEqual(savedStarter.equipmentAffixes,[]);delete savedStarter.equipmentAffixes;
assert(initial.instances.filter(i=>i!==savedStarter).every(i=>i.weaponAffixes===undefined));
const instance={...savedStarter,catalogId:dragon.id,enhancement:10};
const expectedStats={defense:[15,30],maxHp:360,criticalRateBps:900,criticalDamageBps:3000,attackSpeedBps:900,monsterDamageBonusBps:1500};
for(const [index,stat] of stats.entries()){
    const lines=Array.from({length:3},()=>({stat,value:caps.天龙[index]}));
    for(const level of [0,10,1000]){
        const owned=e.projectInstance({...instance,weaponAffixes:lines},level);
        const detail=equipmentDetailSections(owned,'legacy');
        assert.deepEqual(detail.basic.map(r=>r.key),['attack']);
        assert.deepEqual(detail.additional.map(r=>r.key),Array(3).fill(stat==='monsterDamageBonusBps'?'attackSpeedBps':stat));
        assert.deepEqual(detail.additional.map(r=>r.value),Array(3).fill(['20-20','5-10','120','3.0%','10.0%','3.0%','5.0%'][index]));
        assert.deepEqual(owned.attributes[stat==='monsterDamageBonusBps'?'attackSpeedBps':stat],stat==='attack'?[68,112+level]:expectedStats[stat]);
        const character=resolveAttributes([owned],'legacy',60,true);
        if(stat==='maxHp')assert.equal(character.maxHp,1724);
        if(stat==='criticalDamageBps'){assert.equal(character.criticalDamageBps,23000);assert.equal(character.criticalRateBps,0);}
        if(stat==='monsterDamageBonusBps'){
            assert.deepEqual(detail.additional.map(row=>row.label),Array(3).fill('攻击速度'));
            assert.deepEqual(equipmentDetailSections(owned,'classic'),detail);
            assert.equal(character.monsterDamageBonusBps,0);assert.equal(character.attackSpeedBonusBps,1500);
        }
        if(stat==='attackSpeedBps'){
            assert.deepEqual(equipmentDetailSections(owned,'classic'),detail);
            assert.equal(character.attackSpeedBps,10900);assert.equal(character.criticalRateBps,0);
        }
    }
}
const owned=e.projectInstance({...instance,weaponAffixes:[{stat:'maxHp',value:2},{stat:'defense',value:3},{stat:'maxHp',value:10}]});
assert.deepEqual(owned.attributes,{attack:[8,62],defense:[2,3],maxHp:12});
assert.deepEqual(equipmentDetailSections(owned,'legacy').additional.map(r=>r.value),['2','2-3','10']);

// Restore a pre-affix save. The original asymmetric attack bonus exceeds today's single-line cap.
const legacy=e.snapshot,old=legacy.instances.find(i=>i.catalogId===wood.id);
Object.assign(old,instance,{naturalBonus:{attack:[0,31]}});
delete old.weaponAffixes;delete old.equipmentAffixes;
const alreadyPlain={...savedStarter,instanceId:'eq-'+legacy.nextId++,weaponAffixes:[]};
const alreadyCritical={...savedStarter,instanceId:'eq-'+legacy.nextId++,weaponAffixes:[{stat:'criticalRateBps',value:70}]};
const oldAttack={...instance,instanceId:'eq-'+legacy.nextId++,weaponAffixes:[{stat:'attack',value:16}]};
legacy.instances.push(alreadyPlain,alreadyCritical,oldAttack);
legacy.experienceMilli=100000000000000;
legacy.weaponAffixRng=0x1234abcd;
const oldBytes=JSON.stringify(legacy);
raw=oldBytes;fail=true;
assert.throws(create,/写入失败/);assert.equal(raw,oldBytes);
fail=false;e=create();
const migrated=e.snapshot,after=migrated.instances.find(i=>i.instanceId===old.instanceId);
assert.equal(migrated.revision,legacy.revision+1);
assert.deepEqual({...after,weaponAffixes:undefined},{...old,weaponAffixes:undefined});
for(const item of [alreadyPlain,alreadyCritical,oldAttack]){
    assert.deepEqual(migrated.instances.find(i=>i.instanceId===item.instanceId),item);
}
assert.deepEqual(equipmentDetailSections(e.ownedItem(old.instanceId),'legacy').additional[0],
    {key:'attack',label:'攻击',value:'0-'+Math.min(31,Math.floor(dragon.attack[1]/2))});
assert.equal(weaponAffixCount(e.ownedItem(old.instanceId)),after.weaponAffixes.length+1);
assert.equal(after.weaponAffixes.length,Math.max(0,rollWeaponAffixes('天龙',randomSequence(legacy.weaponAffixRng)).length-1));
for(const field of ['gold','yuanbao','equipped','rng','dropBonusRng','enhancementRng'])assert.deepEqual(migrated[field],legacy[field]);
const saved=raw,writeCount=writes;e=create();assert.equal(raw,saved);assert.equal(writes,writeCount);
const preview=new EquipmentEnhancementModel();preview.setItems(e.ownedItems);preview.select(old.instanceId);
assert.equal(preview.preview('legacy',e).current.length,1);
const quote=e.enhancementQuote(old.instanceId);
assert.deepEqual(equipmentDetailSections(quote.next,'legacy').additional,equipmentDetailSections(e.ownedItem(old.instanceId),'legacy').additional);

// Shop copies remain plain even after reloading; random equipment is awarded on kills.
e.transaction(s=>{s.gold=100000;});
const plain=e.buyEquipment(wood.id);
assert.deepEqual(e.snapshot.instances.find(i=>i.instanceId===plain).equipmentAffixes,[]);
const beforeReload=raw;e=create();assert.equal(raw,beforeReload);
assert(e.snapshot.instances.find(i=>i.instanceId===plain).shopPurchased);
const loot=e.monsterLoot.tables[e.rewardPlan('squareForest','deer').reward.lootTableId];
loot.mode='singleWeighted';loot.chanceBps=0;
loot.independent=[{id:'weapon-copies',catalogId:dragon.id,quantity:2,chanceBps:10000,bonusScope:'none'}];
e.transaction(s=>{s.activePlayMs=540000000;s.experienceMilli=cumulativeExperience(60)*1000;});
const beforeDrop=e.snapshot;
fail=true;assert.throws(()=>e.claimKill('weapon-test',0,'squareForest','deer'),/写入失败/);
assert.deepEqual(e.snapshot,beforeDrop);fail=false;
const receipt=e.claimKill('weapon-test',0,'squareForest','deer');
assert.deepEqual(receipt.items,[dragon.id,dragon.id]);
const copies=e.snapshot.instances.slice(-2);
assert(copies.every(i=>Array.isArray(i.dropAffixesV5)&&i.equipmentAffixes.length===0&&i.naturalBonus===undefined));
assert.notEqual(copies[0].instanceId,copies[1].instanceId);
assert.equal(e.claimKill('weapon-test',0,'squareForest','deer'),null);
assert.deepEqual(create().snapshot,e.snapshot);

const map={id:'speed-affix-test',width:40,height:40,heroSpawn:{x:0,y:0},sheepSpawns:[{x:1,y:0}],wolfSpawns:[],obstacles:[],seed:123};
const speedPoints={economyItem:true,attributes:{classicAttackSpeedPoints:2}};
const speedWeapon=values=>e.projectInstance({...instance,weaponAffixes:values.map(value=>({stat:'attackSpeedBps',value}))},0);
for(const vip of [0,4,10]){
    e.transaction(save=>{save.experienceMilli=cumulativeExperience(60)*1000;save.vip=vip;});
    for(const profile of ['legacy','classic']){
        const baseInterval=profile==='legacy'?crystalAttackIntervalMs(60,2):normalAttackIntervalMs(60,2);
        for(const values of [[],[50],[300,300,300]]){
            const battle=new Battle(combat,map,profile);
            battle.attachEconomy(e,map,false);battle.applyEquipment([speedPoints,speedWeapon(values)]);
            const percentBps=values.reduce((a,b)=>a+b,0)+e.membershipBonus.attackSpeedBonusBps;
            const interval=baseInterval*10000/(10000+Math.min(10000,percentBps));
            assert(Math.abs(battle.characterAttributes.attackIntervalMs-interval)<1e-8);
            assert.equal(characterStats(battle).attackSpeed,`${100+Math.min(10000,percentBps)/100}%`);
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
// Exercise actual swings against ordinary monsters and bosses, including an equipment change before impact.
const monsterWeapon=e.projectInstance({...instance,weaponAffixes:Array(3).fill({stat:'monsterDamageBonusBps',value:500})},0);
for(const vip of [0,1]){
    e.transaction(save=>{save.vip=vip;});
    for(const kind of ['sheep','womaLeader']){
        const arena={...map,sheepSpawns:[],[kind+'Spawns']:[{x:1,y:0}]};
        for(const [skill,critical,armor] of [[false,false,7],[false,true,7],[true,false,7],[true,true,7],[false,false,9999]]){
            const battle=new Battle(combat,arena);
            battle.attachEconomy(e,arena,false);
            battle.applyEquipment([monsterWeapon,{economyItem:true,attributes:{criticalRateBps:critical?10000:0}}]);
            const total=e.bestiaryBonusBps;
            assert.equal(characterStats(battle).monsterDamage,'+'+total/100+'%');
            battle.enabled={kaitian:skill,zhuri:false,liehuo:false};battle.gongshaEnabled=false;battle.cishaEnabled=false;
            battle.random=()=>.5;
            const hero=battle.hero,target=battle.units[1];hero.target=target.id;target.hp=target.maxHp=100000;
            target.defenseRange=[armor,armor];battle.startAttack(hero,target);
            const swing=hero.castAttack,multiplier=skill?battle.activeSkills.kaitian.multiplier:10000;
            battle.updateCast(hero,hero.timer);battle.applyEquipment([]);
            assert.equal(battle.characterAttributes.monsterDamageBonusBps,e.membershipBonus.monsterDamageBonusBps);
            battle.hit(battle.bullets[0],target);
            const hit=battle.events.find(ev=>ev.type==='hit'&&ev.unit===hero.id);
            const rawDamage=Math.max(0,Math.floor(swing*multiplier/10000)-armor);
            const expected=Math.floor(rawDamage*(critical?2:1)*(10000+total)/10000);
            assert.equal(hit.amount,expected);assert.equal(target.maxHp-target.hp,expected);
            assert.equal(hit.ability,skill?'kaitian':undefined);assert.equal(hit.critical,critical);
            battle.applyEquipment([monsterWeapon]);hero.defenseRange=[0,0];target.attrs[3]=100;
            battle.applyHit(target,hero,{dmg:10000});assert.equal(battle.events.at(-1).amount,100);
        }
    }
}
console.log('PASS weapon affixes: six tiers, seven types, all value steps, 120000 rolls, real attack speed, normal and boss damage, purchases, loot, migration and reload');

const {rollEquipmentAffixes,validEquipmentAffixes,equipmentAffixBand,EQUIPMENT_AFFIX_BANDS}=require('../assets/scripts/WeaponAffixes.ts');
let stream=9182723;
const roll=()=>((stream=(Math.imul(1664525,stream)+1013904223)>>>0)/4294967296);
for(const tier of Object.keys(EQUIPMENT_AFFIX_BANDS)){
    const freq=[0,0,0,0],firstType=new Map(),n=40000;
    for(let i=0;i<n;i++){
        const affixes=rollEquipmentAffixes(tier,roll);
        assert(validEquipmentAffixes(affixes,tier));
        freq[affixes.length]++;
        if(affixes.length)firstType.set(affixes[0].stat,(firstType.get(affixes[0].stat)||0)+1);
        for(const {stat,value} of affixes){
            const {min,max,step}=equipmentAffixBand(tier,stat);
            if(stat==='attack'){
                assert.equal(value.length,2);
                assert(value[0]<=value[1]);
            }
            const endpoints=Array.isArray(value)?value:[value];
            assert(endpoints.every(points=>points>=min&&points<=max&&(points-min)%step===0));
        }
    }
    for(const [count,p] of [.52,.37,.10,.01].entries()){
        assert(Math.abs(freq[count]-p*n)<6*Math.sqrt(n*p*(1-p))+2);
    }
    const total=n-freq[0],p=1/stats.length;
    for(const stat of stats){
        assert(Math.abs(firstType.get(stat)-total*p)<6*Math.sqrt(total*p*(1-p))+2);
        const {min,max,step}=equipmentAffixBand(tier,stat);
        assert(!validEquipmentAffixes([{stat,value:min},{stat,value:max}],tier));
        assert(validEquipmentAffixes([{stat,value:min}],tier));
        assert(validEquipmentAffixes([{stat,value:max}],tier));
        assert(!validEquipmentAffixes([{stat,value:max+step}],tier));
    }
}
for(const value of [[5,12],[7,7]])assert(validEquipmentAffixes([{stat:'attack',value}],'天龙'));
for(const value of [[12,5],[4,12],[5,13],[5,5.5],[5],[5,6,7]])assert(!validEquipmentAffixes([{stat:'attack',value}],'天龙'));
assert(!validEquipmentAffixes([{stat:'defense',value:[4,5]}],'天龙'));

const rangedAttack=rollEquipmentAffixes('进阶',draws([.52,0,.3,0]));
assert.deepEqual(rangedAttack,[{stat:'attack',value:[2,3]}]);
for(const item of catalog.filter(i=>i.tier==='进阶')){
    const rangedItem=e.projectInstance({...instance,catalogId:item.id,equipmentAffixes:rangedAttack},0);
    assert.deepEqual(equipmentDetailSections(rangedItem,'legacy').additional,[{key:'attack',label:'攻击',value:'2-3'}]);
}
const flatAttack=rollEquipmentAffixes('进阶',draws([.52,0,.3,.3]));
assert.deepEqual(flatAttack,[{stat:'attack',value:[3,3]}]);
const flatItem=e.projectInstance({...instance,catalogId:catalog.find(i=>(i.legacyAffixTier??i.tier)==='进阶').id,equipmentAffixes:flatAttack},0);
assert.deepEqual(equipmentDetailSections(flatItem,'legacy').additional,[{key:'attack',label:'攻击',value:'3-3'}]);

const percentBands={
    入门:[[30,60],[200,300],[50,120],[50,120]],
    成长:[[40,100],[200,400],[70,170],[70,170]],
    进阶:[[60,150],[300,500],[100,250],[100,250]],
    名器:[[90,200],[300,700],[140,340],[140,340]],
    王者:[[110,240],[400,800],[170,420],[170,420]],
    天龙:[[140,300],[500,1000],[200,500],[200,500]],
};
for(const [tier,bands] of Object.entries(percentBands)){
    const weapon=catalog.find(item=>(item.legacyAffixTier??item.tier)===tier&&item.kind==='weapon');
    for(const [index,[min,max]] of bands.entries()){
        const stat=stats[index+3],selected=(index+3.5)/stats.length;
        for(const [roll,value] of [[0,min],[nearOne,max]]){
            const affixes=rollEquipmentAffixes(tier,draws([.52,selected,roll]));
            assert.deepEqual(affixes,[{stat,value}]);
            assert(validEquipmentAffixes(affixes,tier));
            const owned=e.projectInstance({...instance,catalogId:weapon.id,equipmentAffixes:affixes},0);
            assert.equal(owned.attributes[stat==='monsterDamageBonusBps'?'attackSpeedBps':stat],value);
            assert.equal(equipmentDetailSections(owned,'legacy').additional[0].value,(value/100).toFixed(1)+'%');
        }
    }
}

// Restore old Tianlong drops below the revised minimums, including the old off-slot rolls.
const preRebalance=e.snapshot;
const oldPercentItems=[
    [{stat:'criticalRateBps',value:70},{stat:'criticalDamageBps',value:200}],
    [{stat:'attackSpeedBps',value:70},{stat:'monsterDamageBonusBps',value:70}],
].map(equipmentAffixes=>({...instance,instanceId:'eq-'+preRebalance.nextId++,equipmentAffixes}));
preRebalance.instances.push(...oldPercentItems);
const priorPercentBytes=JSON.stringify(preRebalance),priorPercentWrites=writes;
raw=priorPercentBytes;
const restoredPercentGear=create();
assert.equal(writes,priorPercentWrites);
assert.equal(raw,priorPercentBytes);
for(const item of oldPercentItems){
    const owned=restoredPercentGear.ownedItem(item.instanceId);
    const totals={};
    for(const {stat,value} of item.equipmentAffixes){
        const key=stat==='monsterDamageBonusBps'?'attackSpeedBps':stat;
        totals[key]=(totals[key]??0)+value;
    }
    for(const [key,value] of Object.entries(totals))assert.equal(owned.attributes[key],value);
}
console.log('PASS 240000 equipment affix rolls, count odds, attack range display, all six revised tiers and prior saves');
