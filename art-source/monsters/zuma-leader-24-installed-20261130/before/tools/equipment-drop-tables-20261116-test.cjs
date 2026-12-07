const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');const {Battle}=require('../assets/scripts/Battle.ts');
const {createMonsterLoot,dropChance}=require('../assets/scripts/MonsterLootTables.ts');
const {MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts');
const cfg=require('../assets/resources/data/economy-config.json');
const cat=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const data=require('../assets/resources/data/original.json');
let raw=null;
const now=Date.parse('2026-11-28T00:00:00Z');
const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value}};
const create=(config=cfg,loot)=>new EconomyStore(config,cat,stones,storage,{},ECONOMY_KEY,()=>now,loot);

// Expected totals are in basis points. Each named band is its actual percent per kill.
const encounters=[
    ['squareForest', ['sheep'], 1100, 1, 9, false, {'1–9级': 11}, 0],
    ['squareForest', ['deer'], 1200, 1, 9, false, {'1–9级': 12}, 0],
    ['squareForest', ['orc'], 1600, 1, 13, false, {'1–9级': 8, '10–14级': 8}, 0],
    ['squareForest', ['evilCentipede'], 4700, 1, 19, true, {'1–9级': 10, '10–14级': 23, '15–19级': 14}, 0],
    ['centipedeCave', ['scorpion'], 900.0, 10, 19, false, {'10–14级': 5.5, '15–19级': 3.5}, 200],
    ['centipedeCave', ['steelFangSpiderNew'], 1140.0, 10, 23, false, {'10–14级': 1.8, '15–19级': 6, '20–23级': 3.6}, 260],
    ['centipedeCave', ['blackJawSpider'], 1300.0, 10, 23, false, {'10–14级': 0.8, '15–19级': 4.6, '20–23级': 7.6}, 320],
    ['centipedeCave', ['corpseKing'], 4300, 15, 26, true, {'15–19级': 8, '20–23级': 25, '24–26级': 10}, 400],
    ['lostDesert', ['redBoar'], 710.0, 20, 28, false, {'20–23级': 4.3, '24–26级': 2.3, '27–29级': 0.5}, 220],
    ['lostDesert', ['scorpionSnake'], 780.0, 20, 28, false, {'20–23级': 3.1, '24–26级': 3.4, '27–29级': 1.3}, 270],
    ['lostDesert', ['whiteBoar'], 940.0, 24, 28, false, {'24–26级': 4, '27–29级': 5.4}, 330],
    ['lostDesert', ['niumoKing'], 3800, 30, 32, true, {'30–32级': 38}, 470],
    ['womaForestTemple', ['womaWarlord'], 520.0, 24, 32, false, {'24–26级': 1.2, '27–29级': 2.7, '30–32级': 1.3}, 240],
    ['womaForestTemple', ['niutoumo'], 590.0, 24, 32, false, {'24–26级': 1.2, '27–29级': 3.1, '30–32级': 1.6}, 280],
    ['womaForestTemple', ['niumoGuard'], 662.00, 28, 34, false, {'27–29级': 2.8, '30–32级': 3.6, '33–35级': 0.22}, 260],
    ['womaForestTemple', ['womaGuard'], 732.00, 28, 34, false, {'27–29级': 3, '30–32级': 4, '33–35级': 0.32}, 320],
    ['womaForestTemple', ['womaLeader'], 3900, 30, 40, true, {'30–32级': 28, '33–35级': 3, '36–40级': 8}, 540],
    ['womaTemple', ['bloodZombie'], 157.00, 30, 40, false, {'30–32级': 1.1, '33–35级': 0.12, '36–40级': 0.35}, 230],
    ['womaTemple', ['zumaStatue'], 236, 34, 52, false, {'33–35级': 0.2, '36–40级': 1.75, '41–42级': 0.35, '49–52级': 0.06}, 300],
    ['womaTemple', ['zumaGuardian'], 315, 34, 52, false, {'33–35级': 0.26, '36–40级': 2.2, '41–42级': 0.55, '49–52级': 0.14}, 360],
    ['womaTemple', ['huangquanLeader'], 3605, 40, 52, true, {'36–40级': 14, '41–42级': 11, '43–45级': 6.5, '46–48级': 3.5, '49–52级': 1.05}, 590],
    ['demonDragonWasteland', ['demonDragonBladesman', 'dragonMoth'], 174.8, 42, 60, false, {'41–42级': 0.7, '43–45级': 0.55, '46–48级': 0.24, '49–52级': 0.24, '53–60级': 0.018}, 240],
    ['demonDragonWasteland', ['demonDragonBruiser'], 220.6, 42, 60, false, {'41–42级': 0.75, '43–45级': 0.65, '46–48级': 0.4, '49–52级': 0.37, '53–60级': 0.036}, 320],
    ['demonDragonWasteland', ['magicDragonLord'], 3460, 43, 60, true, {'43–45级': 20, '46–48级': 12, '49–52级': 2.2, '53–60级': 0.4}, 620],
    ['scorchingCanyon', ['templeGuard', 'fireLizard'], 157.8, 43, 60, false, {'43–45级': 0.75, '46–48级': 0.55, '49–52级': 0.16, '53–60级': 0.118}, 360],
    ['scorchingCanyon', ['giantScytheSpider'], 197.5, 43, 60, false, {'43–45级': 0.85, '46–48级': 0.75, '49–52级': 0.22, '53–60级': 0.155}, 460],
    ['scorchingCanyon', ['fireDragonGod'], 2720, 43, 60, true, {'43–45级': 8, '46–48级': 14, '49–52级': 3, '53–60级': 2.2}, 750],
];
const itemById=new Map(cat.map(item=>[item.id,item]));
const necklace=cat.find(item=>item.name==='强化雷霆项链');
const base=create();
const {groups}=base.monsterLoot;
const allIds=Object.values(groups).flat();
assert.deepEqual(allIds.slice().sort(),cat.map(i=>i.id).sort());
assert.equal(allIds.length,64);
assert(cfg.recycle.every(i=>i.randomDropEligible));
assert.deepEqual(groups['36–40级'].map(id=>itemById.get(id).name).sort(),['圣战手镯','圣战戒指','圣战项链','天魔神甲'].sort());
for(const [name,level] of [['赤血魔剑',26],['命运之刃',28],['屠龙',34]]){
    assert.equal(cat.find(i=>i.name===name).requiredLevel,level,name);
}
for(const [name,ids] of Object.entries(groups)){
    const [from,to]=name.match(/[0-9]+/g).map(Number);
    assert.deepEqual(ids,cat.filter(i=>i.requiredLevel>=from&&i.requiredLevel<=to).map(i=>i.id));
}
const revised=createMonsterLoot(cat.map(i=>i.id===necklace.id?{...i,requiredLevel:52}:i));
assert(!revised.groups['43–45级'].includes(necklace.id));
assert(revised.groups['49–52级'].includes(necklace.id));

// A 0.001% per-kill rate must survive validation and settlement without rounding to zero.
const tinyLoot=createMonsterLoot(cat);
const tinyTable=tinyLoot.tables[base.rewardPlan('squareForest','deer').reward.lootTableId];
Object.assign(tinyTable,{chanceBps:0.1,weights:{'1–9级':1},weightTotal:1});
raw=null;
const tinyStore=create(cfg,tinyLoot);
for(const [key,roll,want] of [['tiny-hit',0.00000999/8,8],['tiny-miss',0.00001/8,0]]){
    tinyStore.random=()=>roll;
    assert.equal(tinyStore.claimKill(key,0,'squareForest','deer').items.length,want);
}
tinyTable.weightTotal=2;
assert.throws(()=>create(cfg,tinyLoot),/Invalid weighted loot table/);
tinyTable.weightTotal=1;
for(const lowerBand of [{group:'missing',chanceBps:300},{group:'1–9级',chanceBps:300},
    {group:'10–14级',chanceBps:0},{group:'10–14级',chanceBps:10001}]){
    tinyTable.lowerBand=lowerBand;
    assert.throws(()=>create(cfg,tinyLoot),/Invalid lower band loot/);
}

for(const [map,kind] of [['lostDesert','corpseKing'],['scorchingCanyon','niumoKing'],
    ['scorchingCanyon','demonDragonBladesman'],['scorchingCanyon','demonDragonBruiser']]){
    const before=base.snapshot;
    assert.equal(base.rewardPlan(map,kind),null);
    assert.equal(base.claimKill('retired|'+kind,0,map,kind),null);
    assert.deepEqual(base.snapshot,before);
}

function verifyDropFrequencies(store,map,kind,expected,random){
    const sampleSize=kind==='demonDragonBruiser'||kind==='magicDragonLord'?1000000:20000;
    store.state.rng=0x8ed3a159;
    store.random=random;
    const counts=new Map();
    const lower=store.rewardPlan(map,kind).drop.lowerBand;
    const lowerIds=lower ? groups[lower.group] : [];
    const lowIds=new Set(lowerIds), lowerChance=lower ? lower.chanceBps/10000 : 0;
    let hits=0,multiple=0;
    for(let n=0;n<sampleSize;n++){
        store.state.spawns={};
        const receipt=store.claimKill('sample',0,map,kind);
        if(receipt.items.length)hits++;
        if(receipt.items.length>1)multiple++;
        for(const id of receipt.items){
            assert(expected.has(id)||lowIds.has(id),kind+' '+id);
            counts.set(id,(counts.get(id)||0)+1);
        }
    }
    function checkFrequency(n,p,label){
        const mean=sampleSize*p;
        assert(Math.abs(n-mean)<6*Math.sqrt(mean*(1-p))+5,kind+' '+label+' '+n+' vs '+mean);
    }
    let zero=1,one=0;
    for(const p of expected.values()){
        one=one*(1-p)+zero*p;
        zero*=1-p;
    }
    one=one*(1-lowerChance)+zero*lowerChance;
    zero*=1-lowerChance;
    for(const id of lowerIds)checkFrequency(counts.get(id)||0,lowerChance/lowerIds.length,itemById.get(id).name);
    checkFrequency(hits,1-zero,'any equipment');
    checkFrequency(multiple,1-zero-one,'multiple items');
    for(const [id,p] of expected)checkFrequency(counts.get(id)||0,p,itemById.get(id).name);
    return sampleSize;
}

const declared=new Set(),reachable=new Set();
let speciesSamples=0;
for(const [map,kinds,chance,minimum,maximum,isBoss,percentages,extraBps] of encounters){
    for(const kind of kinds){
        declared.add(map+'|'+kind);
        raw=null;
        const store=create(),plan=store.rewardPlan(map,kind),drop=plan.drop;
        assert.equal(plan.isBoss,isBoss,kind);
        assert.equal(drop.chanceBps,chance,kind);
        assert.deepEqual(Object.keys(drop.weights),Object.keys(percentages),kind);
        assert.equal(Object.values(drop.weights).reduce((sum,weight)=>sum+weight,0),drop.weightTotal,kind);
        assert.equal(drop.bonusScope,'equipment');
        assert.deepEqual(drop.independent,[]);
        const bands=Object.keys(groups), lowest=bands.indexOf(Object.keys(percentages)[0]);
        assert.deepEqual(drop.lowerBand,extraBps>0 ? {group:bands[lowest-1],chanceBps:extraBps} : undefined);
        const expected=new Map();
        for(const [group,percent] of Object.entries(percentages)){
            assert(Math.abs(chance/100*drop.weights[group]/drop.weightTotal-percent)<1e-12,kind+' '+group);
            const ids=groups[group];
            for(const id of ids){
                expected.set(id,percent/100/ids.length);
                reachable.add(id);
            }
        }
        const levels=[...expected.keys()].map(id=>itemById.get(id).requiredLevel);
        assert.equal(Math.min(...levels),minimum,kind);
        assert.equal(Math.max(...levels),maximum,kind);
        assert.deepEqual([...expected.keys()].sort(),Object.keys(percentages).flatMap(group=>groups[group]).sort(),kind);
        for(const spawn of MAP_MONSTER_SPAWNS[map].filter(s=>s.monsterId===kind)){
            assert.deepEqual(store.rewardPlan(map,kind,spawn.spawnId).drop,drop,spawn.spawnId);
        }
        // Exercise the settlement sequence without serializing thousands of synthetic inventory entries.
        store.transaction=fn=>fn(store.state);
        store.addInstance=()=>({});
        const random=store.random.bind(store);
        assert.equal(drop.mode,'perItem');
        // Alternate hits and misses across adjacent items, including items in the same band.
        // Currency rolls precede the equipment entries. Affixes use their own stream.
        for(const parity of [0,1]){
            const draws=plan.reward.yuanbaoChanceBps===undefined?[0,0]:[0,0,0];
            const winners=[];
            let index=0;
            for(const [id,p] of expected){
                const hit=index++%2===parity;
                draws.push(hit?p-1e-10:p+1e-10);
                if(hit)winners.push(id);
            }
            if(drop.lowerBand){
                const newRate=drop.lowerBand.chanceBps/10000;
                const pool=groups[drop.lowerBand.group];
                draws.push(parity ? newRate+1e-10 : newRate-1e-10);
                if(!parity)winners.push(pool.at(-1));
            }
            store.state.spawns={};
            store.random=(_s,stream)=>stream?0.999999:draws.shift();
            assert.deepEqual(store.claimKill('alternating',0,map,kind).items,winners,kind);
            assert.equal(draws.length,0);
        }
        if(drop.lowerBand){
            // Test the old cap with very high equipment bonus and push both old rolls and
            // the additional roll just below their exact boundaries.
            const draws=(plan.reward.yuanbaoChanceBps===undefined?[0,0]:[0,0,0]);
            for(const [band,weight] of Object.entries(drop.weights))
                for(const id of groups[band])draws.push(weight/drop.weightTotal/groups[band].length-1e-10);
            draws.push(1e-10);
            store.state.spawns={};
            store.random=(_s,stream)=>stream?0.999999:draws.shift();
            const receipt=store.claimKill('capped',0,map,kind,1e7);
            assert.deepEqual(receipt.items,[...expected.keys(),groups[drop.lowerBand.group][0]],kind);
            assert.equal(draws.length,0);
        }
        if(require.main===module)speciesSamples+=verifyDropFrequencies(store,map,kind,expected,random);
    }
}
const deployed=new Set(Object.values(MAP_MONSTER_SPAWNS).flat().map(s=>s.mapId+'|'+s.monsterId));
assert.deepEqual(declared,deployed);
assert.deepEqual(reachable,new Set(cat.map(i=>i.id)));
const whiteBoarWeights = base.rewardPlan('lostDesert', 'whiteBoar').drop.weights;
const niumoKingWeights = base.rewardPlan('lostDesert', 'niumoKing').drop.weights;
for (const band of Object.keys(groups)) {
    assert(!(whiteBoarWeights[band] > 0 && niumoKingWeights[band] > 0), 'White Boar and Niumo King share ' + band);
}

// Drive the real per-kill rolls to the requested item, including the rarest endgame drops.
function awardSpecific(config,map,kind,name){
    raw=null;
    const store=create(config),drop=store.rewardPlan(map,kind).drop;
    const target=cat.find(i=>i.name===name);
    const draws=store.rewardPlan(map,kind).isBoss?[0,0]:[0,0,0];
    let probability=0;
    for(const [group,weight] of Object.entries(drop.weights)){
        const ids=groups[group].filter(id=>config.recycle.some(r=>r.itemId===id&&r.randomDropEligible));
        for(const id of ids){
            if(id===target.id)probability=drop.chanceBps/10000*weight/drop.weightTotal/ids.length;
            draws.push(id===target.id?probability-1e-12:0.999999);
        }
    }
    if(drop.lowerBand)draws.push(.999999);
    store.random=(_s,stream)=>stream?0.999999:draws.shift();
    const event=store.claimKill('targeted',0,map,kind);
    assert.deepEqual(draws,[]);
    assert.deepEqual(event.items,probability?[target.id]:[]);
    if(probability)assert.equal(create(config).ownedItems.at(-1).catalogId,target.id);
    return probability;
}
// Single-kill percentages for individual equipment, independently of the general drop gate.
for(const [map,kind,name,percent] of [
    ['squareForest','evilCentipede','天魔神甲',0],
    ['centipedeCave','steelFangSpiderNew','蓝色翡翠项链',3.6/7],
    ['centipedeCave','blackJawSpider','蓝色翡翠项链',7.6/7],
    ['centipedeCave','corpseKing','赤血魔剑',10/7],
    ['centipedeCave','corpseKing','命运之刃',0],
    ['lostDesert','redBoar','赤血魔剑',2.3/7],
    ['lostDesert','scorpionSnake','赤血魔剑',3.4/7],
    ['lostDesert','redBoar','命运之刃',.5/6],
    ['lostDesert','scorpionSnake','命运之刃',1.3/6],
    ['lostDesert','whiteBoar','赤血魔剑',4/7],
    ['lostDesert','niumoKing','赤血魔剑',0],
    ['lostDesert','whiteBoar','命运之刃',5.4/6],
    ['lostDesert','niumoKing','命运之刃',0],
    ['lostDesert','whiteBoar','裁决之杖',0],
    ['lostDesert','niumoKing','裁决之杖',38/3],
    ['lostDesert','niumoKing','阎罗手套',38/3],
    ['lostDesert','niumoKing','力量戒指',38/3],
    ['womaForestTemple','womaWarlord','命运之刃',2.7/6],
    ['womaForestTemple','womaGuard','命运之刃',3/6],
    ['womaForestTemple','womaLeader','命运之刃',0],
    ['womaTemple','bloodZombie','赤血魔剑',0],
    ['womaForestTemple','womaGuard','屠龙',.32],
    ['womaForestTemple','womaLeader','屠龙',3],
    ['womaTemple','bloodZombie','屠龙',.12],
    ['womaTemple','zumaGuardian','屠龙',.26],
    ['womaTemple','zumaStatue','雷霆战甲',.35/4],
    ['womaTemple','zumaGuardian','雷霆战甲',.55/4],
    ['lostDesert','niumoKing','屠龙',0],
    ['lostDesert','niumoKing','井中月',0],
    ['womaTemple','huangquanLeader','圣战戒指',14/4],
    ['womaTemple','huangquanLeader','雷霆项链',11/4],
    ['womaTemple','huangquanLeader','强化雷霆项链',6.5/5],
    ['demonDragonWasteland','demonDragonBruiser','王者之刃',.37/5],
    ['demonDragonWasteland','magicDragonLord','王者战甲',2.2/5],
    ['demonDragonWasteland','magicDragonLord','天龙圣剑',.4/5],
    ['scorchingCanyon','fireDragonGod','天龙项链',2.2/5],
    ['scorchingCanyon','giantScytheSpider','天龙圣剑',.155/5],
]){
    assert(Math.abs(awardSpecific(cfg,map,kind,name)-percent/100)<1e-12,name);
}
const kingNecklaceRates={
    'womaTemple|zumaStatue':.06/5,
    'womaTemple|zumaGuardian':.14/5,
    'womaTemple|huangquanLeader':1.05/5,
    'demonDragonWasteland|dragonMoth':.24/5,
    'demonDragonWasteland|demonDragonBladesman':.24/5,
    'demonDragonWasteland|demonDragonBruiser':.37/5,
    'demonDragonWasteland|magicDragonLord':2.2/5,
    'scorchingCanyon|fireLizard':.16/5,
    'scorchingCanyon|templeGuard':.16/5,
    'scorchingCanyon|giantScytheSpider':.22/5,
    'scorchingCanyon|fireDragonGod':3/5,
};
assert.equal(groups['49–52级'].length,5);
for(const key of declared){
    const [map,kind]=key.split('|');
    assert(Math.abs(awardSpecific(cfg,map,kind,'王者项链')-(kingNecklaceRates[key]??0)/100)<1e-12,key);
}
const restricted={...cfg,recycle:cfg.recycle.map(r=>r.itemId===necklace.id?{...r,randomDropEligible:false}:r)};
assert.equal(awardSpecific(restricted,'womaTemple','huangquanLeader',necklace.name),0);
assert(Math.abs(awardSpecific(restricted,'womaTemple','huangquanLeader','强化雷霆战戒')-.065/4)<1e-12);
console.log('PASS',declared.size,'map/species pairs and',reachable.size,'obtainable items');
if(speciesSamples)console.log('PASS drop frequencies across',speciesSamples,'sampled kills');
// Actual transactions: no guaranteed boss drop, multiple simultaneous drops, legacy daily fields ignored, duplicate claim and reload.
raw=null;let s=create();s.random=()=>.999;let r=s.claimKill('boss-1',0,'lostDesert','niumoKing');assert.equal(r.boss,true);assert.equal(r.items.length,0);assert.equal(s.claimKill('boss-1',0,'lostDesert','niumoKing'),null);assert.deepEqual(create().snapshot,s.snapshot);
s.random=()=>0;r=s.claimKill('boss-2',0,'centipedeCave','corpseKing');assert(r.items.length>1);assert.deepEqual(s.snapshot.instances.slice(-r.items.length).map(i=>i.catalogId),r.items);assert.equal(s.claimKill('boss-2',0,'centipedeCave','corpseKing'),null);
s.transaction(state=>{state.bossCount=24});s.random=()=>0;r=s.claimKill('boss-cap',0,'demonDragonWasteland','magicDragonLord');assert.equal(r.items.length,19);assert.equal(r.gold,30680);assert.equal(r.yuanbao,110);assert.equal(s.snapshot.bossCount,24);assert.deepEqual(create().snapshot,s.snapshot);
// Membership multiplies the base equipment chance and caps the final chance at 100%.
for (const [vip, threshold] of [[6,.192],[10,.24]]) {
 raw=null;s=create();s.transaction(state=>{state.vip=vip;});
 for (const [index, [roll, expected]] of [[threshold/8-1e-6,8],[threshold/8+1e-6,0]].entries()) {
  s.random=()=>roll;
  assert.equal(s.claimKill('vip-boundary-'+index,0,'squareForest','deer').items.length,expected);
 }
}
const bossDrop = s.rewardPlan('demonDragonWasteland','magicDragonLord').drop;
assert.equal(dropChance(bossDrop.chanceBps,bossDrop.bonusScope,s.membershipBonus.equipmentDropBonusBps),.692);
for(const [map,kind,band,percent] of [
    ['womaTemple','huangquanLeader','36–40级',28],['womaTemple','huangquanLeader','41–42级',22],
    ['demonDragonWasteland','magicDragonLord','49–52级',4.4],['demonDragonWasteland','magicDragonLord','53–60级',.8]
]){
    const table=s.rewardPlan(map,kind).drop;
    const chance=dropChance(table.chanceBps,table.bonusScope,s.membershipBonus.equipmentDropBonusBps);
    assert(Math.abs(chance*table.weights[band]/table.weightTotal-percent/100)<1e-12,band);
}
s.random=()=>.10;
const supplemental=s.claimKill('vip-uncapped',0,'demonDragonWasteland','magicDragonLord');
assert.equal(supplemental.items.length,1);
assert(groups[bossDrop.lowerBand.group].includes(supplemental.items[0]));
assert.equal(s.claimKill('vip-plus-gear-capped',0,'demonDragonWasteland','magicDragonLord',180000).items.length,9);
raw=null;s=create();s.random=()=>.126/8;r=s.claimKill('bonus-no',0,'squareForest','deer');assert.equal(r.items.length,0);s.random=()=>.126/8;r=s.claimKill('bonus-yes',0,'squareForest','deer',1000);assert.equal(r.items.length,8);
// All seven boss types enter the actual combat reward flow and use the existing spawn cooldown.
for(const [mapId,[kind]] of encounters.filter(x=>x[5])){raw=null;const e=create();e.random=()=>.999;const map={id:mapId,width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],obstacles:[],seed:1,[kind+'Spawns']:[{x:2,y:0}]};const b=new Battle(data,map);b.attachEconomy(e,map);const target=b.units[1];b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:target.maxHp+(target.defenseRange?.[1]??0)}},target,{dmg:10000});const death=b.events.find(x=>x.type==='death');assert(death?.reward?.boss,kind);assert.equal(death.reward.items.length,0);assert(b.nextBossRespawnMs>0,kind);assert.deepEqual(create().snapshot,e.snapshot)}
console.log('PASS drop boundaries, unlimited rewards, membership, saved receipts and 7 real boss deaths');
