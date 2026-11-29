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
    ['squareForest', ['sheep', 'deer'], 1000, 1, 9, false, {'1–9级': 10}],
    ['squareForest', ['orc'], 1100, 1, 13, false, {'1–9级': 7, '10–14级': 4}],
    ['squareForest', ['evilCentipede'], 2500, 1, 19, true, {'1–9级': 5, '10–14级': 14, '15–19级': 6}],
    ['centipedeCave', ['scorpion'], 700, 10, 19, false, {'10–14级': 4.5, '15–19级': 2.5}],
    ['centipedeCave', ['steelFangSpiderNew'], 800, 10, 23, false, {'10–14级': 1.5, '15–19级': 4.5, '20–23级': 2}],
    ['centipedeCave', ['blackJawSpider'], 850, 10, 23, false, {'10–14级': 1, '15–19级': 3.5, '20–23级': 4}],
    ['centipedeCave', ['corpseKing'], 2000, 15, 26, true, {'15–19级': 5, '20–23级': 12, '24–26级': 3}],
    ['lostDesert', ['redBoar'], 550, 20, 28, false, {'20–23级': 3.5, '24–26级': 1.75, '27–29级': 0.25}],
    ['lostDesert', ['scorpionSnake'], 550, 20, 28, false, {'20–23级': 2, '24–26级': 2.75, '27–29级': 0.75}],
    ['lostDesert', ['whiteBoar'], 600, 24, 28, false, {'24–26级': 3.5, '27–29级': 2.5}],
    ['lostDesert', ['niumoKing'], 1250, 30, 32, true, {'30–32级': 12.5}],
    ['womaForestTemple', ['womaWarlord', 'niutoumo'], 450, 24, 32, false, {'24–26级': 1.25, '27–29级': 2.5, '30–32级': 0.75}],
    ['womaForestTemple', ['womaGuard', 'niumoGuard'], 500, 28, 34, false, {'27–29级': 2.5, '30–32级': 2.4, '33–35级': 0.1}],
    ['womaForestTemple', ['womaLeader'], 1000, 30, 40, true, {'30–32级': 6.5, '33–35级': 2, '36–40级': 1.5}],
    ['womaTemple', ['bloodZombie'], 300, 30, 40, false, {'30–32级': 2.6, '33–35级': 0.25, '36–40级': 0.15}],
    ['womaTemple', ['zumaStatue'], 75, 34, 42, false, {'33–35级': 0.3, '36–40级': 0.375, '41–42级': 0.075}],
    ['womaTemple', ['zumaGuardian'], 100, 34, 42, false, {'33–35级': 0.375, '36–40级': 0.5, '41–42级': 0.125}],
    ['womaTemple', ['huangquanLeader'], 825, 40, 48, true, {'36–40级': 4, '41–42级': 2, '43–45级': 1.5, '46–48级': 0.75}],
    ['demonDragonWasteland', ['demonDragonBladesman'], 35, 42, 48, false, {'41–42级': 0.2, '43–45级': 0.1, '46–48级': 0.05}],
    ['demonDragonWasteland', ['demonDragonBruiser'], 50, 42, 52, false, {'41–42级': 0.25, '43–45级': 0.16, '46–48级': 0.08, '49–52级': 0.01}],
    ['demonDragonWasteland', ['magicDragonLord'], 500, 43, 60, true, {'43–45级': 2.5, '46–48级': 1.4, '49–52级': 1, '53–60级': 0.1}],
];
const itemById=new Map(cat.map(item=>[item.id,item]));
const necklace=cat.find(item=>item.name==='强化雷霆项链');
const base=create();
const {groups}=base.monsterLoot;
const allIds=Object.values(groups).flat();
assert.deepEqual(allIds.slice().sort(),cat.map(i=>i.id).sort());
assert.equal(allIds.length,63);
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
for(const [key,roll,want] of [['tiny-hit',0.00000999,1],['tiny-miss',0.00001,0]]){
    tinyStore.random=()=>roll;
    assert.equal(tinyStore.claimKill(key,0,'squareForest','deer').items.length,want);
}
tinyTable.weightTotal=2;
assert.throws(()=>create(cfg,tinyLoot),/Invalid weighted loot table/);

for(const [map,kind] of [['lostDesert','corpseKing'],['scorchingCanyon','niumoKing']]){
    const before=base.snapshot;
    assert.equal(base.rewardPlan(map,kind),null);
    assert.equal(base.claimKill('retired|'+kind,0,map,kind),null);
    assert.deepEqual(base.snapshot,before);
}

function verifyDropFrequencies(store,map,kind,chance,expected,random){
    const sampleSize=kind==='demonDragonBruiser'||kind==='magicDragonLord'?1000000:20000;
    store.state.rng=0x8ed3a159;
    store.random=random;
    const counts=new Map();
    let hits=0;
    for(let n=0;n<sampleSize;n++){
        store.state.spawns={};
        const receipt=store.claimKill('sample',0,map,kind);
        assert(receipt.items.length<=1);
        if(receipt.items.length){
            const [id]=receipt.items;
            assert(expected.has(id),kind+' '+id);
            counts.set(id,(counts.get(id)||0)+1);
            hits++;
        }
    }
    function checkFrequency(n,p,label){
        const mean=sampleSize*p;
        assert(Math.abs(n-mean)<6*Math.sqrt(mean*(1-p))+5,kind+' '+label+' '+n+' vs '+mean);
    }
    checkFrequency(hits,chance/10000,'any equipment');
    for(const [id,p] of expected)checkFrequency(counts.get(id)||0,p,itemById.get(id).name);
    return sampleSize;
}

const declared=new Set(),reachable=new Set();
let speciesSamples=0;
for(const [map,kinds,chance,minimum,maximum,isBoss,percentages] of encounters){
    for(const kind of kinds){
        declared.add(map+'|'+kind);
        raw=null;
        const store=create(),plan=store.rewardPlan(map,kind),drop=plan.drop;
        // Sample the repeatable natural table on an eligible endgame character.
        if(kind==='magicDragonLord')store.transaction(s=>{s.activePlayMs=540000000;s.experienceMilli=12566680000;s.receivedDragon=true;});
        assert.equal(plan.isBoss,isBoss,kind);
        assert.equal(drop.chanceBps,chance,kind);
        assert.deepEqual(Object.keys(drop.weights),Object.keys(percentages),kind);
        assert.equal(Object.values(drop.weights).reduce((sum,weight)=>sum+weight,0),drop.weightTotal,kind);
        assert.equal(drop.bonusScope,'equipment');
        assert.deepEqual(drop.independent,[]);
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
        assert.deepEqual([...expected.keys()].sort(),cat.filter(i=>i.requiredLevel>=minimum&&i.requiredLevel<=maximum).map(i=>i.id).sort(),kind);
        for(const spawn of MAP_MONSTER_SPAWNS[map].filter(s=>s.monsterId===kind)){
            assert.deepEqual(store.rewardPlan(map,kind,spawn.spawnId).drop,drop,spawn.spawnId);
        }
        // Exercise the settlement sequence without serializing thousands of synthetic inventory entries.
        store.transaction=fn=>fn(store.state);
        store.addInstance=()=>({});
        const random=store.random.bind(store);
        for(const [roll,want] of [[chance/10000-1e-7,1],[chance/10000,0]]){
            store.state.spawns={};store.random=()=>roll;
            assert.equal(store.claimKill('boundary',0,map,kind).items.length,want,kind);
        }
        let prior=0;
        for(const [band,weight] of Object.entries(drop.weights)){
            for(const position of [prior+0.001,prior+weight-0.001]){
                const draws=[0,0,0,position/drop.weightTotal,0];
                if(plan.reward.yuanbaoChanceBps!==undefined)draws.unshift(0);
                store.state.spawns={};
                store.random=(_state,stream)=>stream==='dropBonusRng'?0.999999:draws.shift();
                assert.deepEqual(store.claimKill('band-boundary',0,map,kind).items,[groups[band][0]],kind+' '+band);
                assert.equal(draws.length,0);
            }
            prior+=weight;
        }
        if(require.main===module)speciesSamples+=verifyDropFrequencies(store,map,kind,chance,expected,random);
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
    if(kind==='magicDragonLord')store.transaction(s=>{s.activePlayMs=540000000;s.experienceMilli=12566680000;s.receivedDragon=true;});
    const target=cat.find(i=>i.name===name);
    let prior=0;
    for(const [group,weight] of Object.entries(drop.weights)){
        const ids=cat.filter(i=>groups[group].includes(i.id)&&config.recycle.some(r=>r.itemId===i.id&&r.randomDropEligible));
        const index=ids.findIndex(i=>i.id===target.id);
        if(index>=0){
            const draws=[0,0,0,(prior+weight/2)/drop.weightTotal,(index+.5)/ids.length];
            store.random=(_s,stream)=>{
                if(stream==='weaponAffixRng')return 0;
                if(stream==='dropBonusRng')return .999999;
                return draws.shift();
            };
            // Ordinary monsters also roll the diamond chance. A zero succeeds and consumes its amount draw.
            if(!store.rewardPlan(map,kind).isBoss)draws.unshift(0);
            const event=store.claimKill('targeted',0,map,kind);
            assert.deepEqual(draws,[]);
            assert.deepEqual(event.items,[target.id]);
            assert.equal(create(config).ownedItems.at(-1).catalogId,target.id);
            return drop.chanceBps/10000*weight/drop.weightTotal/ids.length;
        }
        prior+=weight;
    }
    return 0;
}
// Single-kill percentages for individual equipment, independently of the general drop gate.
for(const [map,kind,name,percent] of [
    ['squareForest','evilCentipede','天魔神甲',0],
    ['centipedeCave','steelFangSpiderNew','蓝色翡翠项链',2/7],
    ['centipedeCave','blackJawSpider','蓝色翡翠项链',4/7],
    ['centipedeCave','corpseKing','赤血魔剑',3/7],
    ['centipedeCave','corpseKing','命运之刃',0],
    ['lostDesert','redBoar','赤血魔剑',1.75/7],
    ['lostDesert','scorpionSnake','赤血魔剑',2.75/7],
    ['lostDesert','redBoar','命运之刃',.25/6],
    ['lostDesert','scorpionSnake','命运之刃',.75/6],
    ['lostDesert','whiteBoar','赤血魔剑',3.5/7],
    ['lostDesert','niumoKing','赤血魔剑',0],
    ['lostDesert','whiteBoar','命运之刃',2.5/6],
    ['lostDesert','niumoKing','命运之刃',0],
    ['lostDesert','whiteBoar','裁决之杖',0],
    ['lostDesert','niumoKing','裁决之杖',12.5/3],
    ['lostDesert','niumoKing','阎罗手套',12.5/3],
    ['lostDesert','niumoKing','力量戒指',12.5/3],
    ['womaForestTemple','womaWarlord','命运之刃',2.5/6],
    ['womaForestTemple','womaGuard','命运之刃',2.5/6],
    ['womaForestTemple','womaLeader','命运之刃',0],
    ['womaTemple','bloodZombie','赤血魔剑',0],
    ['womaForestTemple','womaGuard','屠龙',.1],
    ['womaForestTemple','womaLeader','屠龙',2],
    ['womaTemple','bloodZombie','屠龙',.25],
    ['womaTemple','zumaGuardian','屠龙',.375],
    ['womaTemple','zumaStatue','雷霆战甲',.075/4],
    ['womaTemple','zumaGuardian','雷霆战甲',.125/4],
    ['lostDesert','niumoKing','屠龙',0],
    ['lostDesert','niumoKing','井中月',0],
    ['womaTemple','huangquanLeader','圣战戒指',1],
    ['womaTemple','huangquanLeader','雷霆项链',.5],
    ['womaTemple','huangquanLeader','强化雷霆项链',1.5/5],
    ['demonDragonWasteland','demonDragonBruiser','王者之刃',.01/4],
    ['demonDragonWasteland','magicDragonLord','王者战甲',.25],
    ['demonDragonWasteland','magicDragonLord','天龙圣剑',.02],
]){
    assert(Math.abs(awardSpecific(cfg,map,kind,name)-percent/100)<1e-12,name);
}
const restricted={...cfg,recycle:cfg.recycle.map(r=>r.itemId===necklace.id?{...r,randomDropEligible:false}:r)};
assert.equal(awardSpecific(restricted,'womaTemple','huangquanLeader',necklace.name),0);
assert(Math.abs(awardSpecific(restricted,'womaTemple','huangquanLeader','强化雷霆战戒')-.015/4)<1e-12);
console.log('PASS',declared.size,'map/species pairs and',reachable.size,'obtainable items');
if(speciesSamples)console.log('PASS drop frequencies across',speciesSamples,'sampled kills');
// Actual transactions: no guaranteed boss drop, one maximum, legacy daily fields ignored, duplicate claim and reload.
raw=null;let s=create();s.random=()=>.999;let r=s.claimKill('boss-1',0,'lostDesert','niumoKing');assert.equal(r.boss,true);assert.equal(r.items.length,0);assert.equal(s.claimKill('boss-1',0,'lostDesert','niumoKing'),null);assert.deepEqual(create().snapshot,s.snapshot);
s.random=()=>0;r=s.claimKill('boss-2',0,'centipedeCave','corpseKing');assert.equal(r.items.length,1);assert(s.ownedItems.some(x=>x.id===r.items[0]||x.catalogId===r.items[0]));
s.transaction(state=>{state.bossCount=24});s.random=()=>0;r=s.claimKill('boss-cap',0,'demonDragonWasteland','magicDragonLord');assert.equal(r.items.length,1);assert.equal(r.gold,38350);assert.equal(r.yuanbao,80);assert.equal(s.snapshot.bossCount,24);assert.deepEqual(create().snapshot,s.snapshot);
// Membership multiplies the base equipment chance and caps the final chance at 100%.
for (const [vip, threshold] of [[6,.15],[10,.20]]) {
 raw=null;s=create();s.transaction(state=>{state.vip=vip;});
 for (const [index, [roll, expected]] of [[threshold-1e-6,1],[threshold+1e-6,0]].entries()) {
  s.random=()=>roll;
  assert.equal(s.claimKill('vip-boundary-'+index,0,'squareForest','deer').items.length,expected);
 }
}
const bossDrop = s.rewardPlan('demonDragonWasteland','magicDragonLord').drop;
assert.equal(dropChance(bossDrop.chanceBps,bossDrop.bonusScope,s.membershipBonus.equipmentDropBonusBps),.1);
for(const [map,kind,band,percent] of [
    ['womaTemple','huangquanLeader','36–40级',8],['womaTemple','huangquanLeader','41–42级',4],
    ['demonDragonWasteland','magicDragonLord','49–52级',2],['demonDragonWasteland','magicDragonLord','53–60级',.2]
]){
    const table=s.rewardPlan(map,kind).drop;
    const chance=dropChance(table.chanceBps,table.bonusScope,s.membershipBonus.equipmentDropBonusBps);
    assert(Math.abs(chance*table.weights[band]/table.weightTotal-percent/100)<1e-12,band);
}
s.transaction(state=>{state.activePlayMs=540000000;state.experienceMilli=12566680000;});
s.random=()=>.999999;
assert.equal(s.claimKill('vip-uncapped',0,'demonDragonWasteland','magicDragonLord').items.length,0);
assert.equal(s.claimKill('vip-plus-gear-capped',0,'demonDragonWasteland','magicDragonLord',180000).items.length,1);
raw=null;s=create();s.random=()=>.105;r=s.claimKill('bonus-no',0,'squareForest','deer');assert.equal(r.items.length,0);s.random=()=>.105;r=s.claimKill('bonus-yes',0,'squareForest','deer',1000);assert.equal(r.items.length,1);
// All six boss types enter the actual combat reward flow and use the existing spawn cooldown.
for(const [mapId,[kind]] of encounters.filter(x=>x[5])){raw=null;const e=create();e.random=()=>.999;const map={id:mapId,width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],obstacles:[],seed:1,[kind+'Spawns']:[{x:2,y:0}]};const b=new Battle(data,map);b.attachEconomy(e,map);const target=b.units[1];b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:target.maxHp}},target,{dmg:10000});const death=b.events.find(x=>x.type==='death');assert(death?.reward?.boss,kind);assert.equal(death.reward.items.length,0);assert(b.nextBossRespawnMs>0,kind);assert.deepEqual(create().snapshot,e.snapshot)}
console.log('PASS drop boundaries, unlimited rewards, membership, saved receipts and 6 real boss deaths');
