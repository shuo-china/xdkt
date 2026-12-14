const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
}).outputText,f);
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const {Battle}=require('../assets/scripts/Battle.ts');
const {rollSharedDropAffixes,validFieldDropAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const {MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts');
const {cumulativeExperience}=require('../assets/scripts/WarriorProgression.ts');
const {equipment}=require('./fixtures/balance-r9.json');
const monsters=Object.fromEntries(require('./fixtures/approved-field-loot-20261207.json').map(row=>[row.id,{
    ...require('./fixtures/balance-r9.json').monsters[row.id],
    respawnSec:({niumoKing:420,womaLeader:540,zumaLeader:660,magicDragonLord:900,fireDragonGod:1200})[row.id]??require('./fixtures/balance-r9.json').monsters[row.id].respawnSec,
    rates:Object.fromEntries(Object.entries(row.rates).map(([tier,percent])=>[tier,percent/100])),
}]));
const cfg=require('../assets/resources/data/economy-config.json');
const cat=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const data=require('../assets/resources/data/original.json');
let raw=null;
const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
const open=(config=cfg)=>new EconomyStore(config,cat,stones,storage,{},'test',()=>1700000000000);
const e=open(),groups=e.monsterLoot.groups;
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' versus '+b);
assert.equal(cat.filter(i=>i.tier!=='特戒').length,62);
for(const [tier,ids] of Object.entries(groups)){
    if(tier==='特戒'){assert.deepEqual(ids,['ring-paralysis']);continue;}
    const expected=Object.entries(equipment).filter(([,i])=>i.tier===tier).map(([name])=>name);
    assert.deepEqual(new Set(ids.map(id=>cat.find(i=>i.id===id).name)),new Set(expected));
}
assert.equal(Object.keys(e.monsterLoot.tables).length,30);
assert.equal(e.monsterLoot.tables['boss:bossHomeTomb:huangquanLeader'],e.rewardPlan('bossHomeTomb','huangquanLeader').drop);
assert.deepEqual(new Set(Object.values(MAP_MONSTER_SPAWNS).flat().map(row=>row.monsterId)),new Set(Object.keys(monsters)));
// Boundary rolls prove the VIP multiplier and cap act independently, including on sub-basis-point rates.
for(const [id,reference] of Object.entries(monsters)){
    const {map,rates}=reference,plan=e.rewardPlan(map,id),table=plan.drop;
    const entries=Object.entries(rates);
    assert.equal(table.mode,'perTier');assert.deepEqual(Object.keys(table.weights),Object.keys(rates));
    for(const [tier,p] of entries){
        near(table.weights[tier],p*10000);near(e.baseTierDropPercent(map,id,tier),p*100);
    }
    near(table.chanceBps,10000*(1-entries.reduce((miss,[,p])=>miss*(1-p),1)));
    for(const vip of [0,7,10]){
        e.transaction(s=>{s.vip=vip;});
        for(const [phase,extra] of [[0,0],[1,0],[0,1e12]]){
            const draws=[0,0,0],expected=[];
            for(const [index,[tier,p]] of entries.entries()){
                const chance=Math.min(1,p*(1+(vip*1000+extra)/10000));
                if(chance===1||(index+phase)%2===0){
                    draws.push(chance*(1-1e-8),phase?.999999:0);
                    expected.push(phase?groups[tier].at(-1):groups[tier][0]);
                }else draws.push(Math.min(.999999999,chance*(1+1e-8)));
            }
            for(const entry of table.independent){
                const roll=.9999999;
                draws.push(roll);
                if(roll<Math.min(1,entry.chanceBps/10000*(1+(vip*1000+extra)/10000)))expected.push(entry.catalogId);
            }
            e.random=(_,stream)=>{if(stream)return 0;assert(draws.length);return draws.shift();};
            const key=[id,vip,phase,extra].join('-');
            assert.deepEqual(e.claimKill(key,0,map,id,extra).items,expected);
            assert.equal(draws.length,0);assert.equal(e.claimKill(key,0,map,id,extra),null);
        }
    }
}
assert.deepEqual(open().snapshot,e.snapshot);
// Exercise every selector interval (including the first and last slots), through the real kill settlement.
raw=null;const uniform=open();
for(const [tier,ids] of Object.entries(groups)){
    if(tier==='特戒')continue;
    const [id,m]=Object.entries(monsters).find(([,r])=>r.rates[tier]>0);
    for(let i=0;i<ids.length;i++){
        const stream=[0,0,0,...Object.keys(m.rates).flatMap(t=>t===tier?[0,(i+.5)/ids.length]:[.9999999])];
        for(const _ of uniform.rewardPlan(m.map,id).drop.independent)stream.push(.9999999);
        uniform.random=(_,sub)=>sub?0:stream.shift();
        assert.deepEqual(uniform.claimKill(tier+i,0,m.map,id).items,[ids[i]]);
        assert.equal(stream.length,0);
    }
}
raw=null;const exclude=cat.find(i=>i.name==='雷霆项链');
const restricted=open({...cfg,recycle:cfg.recycle.map(row=>row.itemId===exclude.id?{...row,randomDropEligible:false}:row)});
assert.deepEqual(restricted.eligibleDropGroups['雷霆'],groups['雷霆'].filter(id=>id!==exclude.id));
for(const [id,m] of Object.entries(monsters).filter(([,r])=>r.boss)){
    raw=null;const store=open();store.transaction(s=>{s.bossCount=24;});store.random=()=>.999999;
    const map={id:m.map,width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],obstacles:[],seed:1,[id+'Spawns']:[{x:2,y:0}]};
    const b=new Battle(data,map);b.attachEconomy(store,map);
    const target=b.units.find(u=>u.kind===id);
    b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:target.maxHp+m.defense[1]+1}},target,{dmg:10000});
    const receipt=b.events.find(x=>x.type==='death'&&x.unit===target.id).reward;
    assert(receipt.boss);assert.deepEqual(receipt.items,[]);assert.equal(receipt.respawnMs,m.respawnSec*1000);
    assert.deepEqual(open().snapshot,store.snapshot);
}
const statTypes=['attack','defense','criticalRateBps','criticalDamageBps','monsterDamageBonusBps','attackSpeedBps'];
for(const tier of cfg.tierOrder){
    for(const [draw,count] of [[0,0],[.80,0],[.899999,0],[.90,1],[.98,1],[.989999,1]]){
        for(const [index,stat] of statTypes.entries()){
            const queue=count?[draw,(index+.5)/statTypes.length,.99999]:[draw];
            const lines=rollSharedDropAffixes(tier,()=>queue.shift());
            assert.deepEqual(lines.map(line=>line.stat),Array(count).fill(stat));
            assert(validFieldDropAffixes(lines,tier));assert.equal(queue.length,0);
        }
    }
}
// Tianlong attack rolls equally likely ordered pairs except 0-0, then sorts them.
const tianlongPairs=new Map();
for(let i=0;i<15;i++){
    const draws=[.98,0,(i+.5)/15];
    const [line]=rollSharedDropAffixes('天龙',()=>draws.shift());
    assert.equal(line.stat,'attack');assert(validFieldDropAffixes([line],'天龙'));
    const key=line.value.join('-');tianlongPairs.set(key,(tianlongPairs.get(key)??0)+1);
}
assert.deepEqual(Object.fromEntries(tianlongPairs),{'0-1':2,'0-2':2,'0-3':2,'1-1':1,'1-2':2,'1-3':2,'2-2':1,'2-3':2,'3-3':1});
// A pre-existing three-line V5 item survives reopening; new kills can grant two or three.
raw=null;const affixStore=open();
const oldV5=[{stat:'attack',value:[3,3]},{stat:'defense',value:[6,6]},{stat:'criticalRateBps',value:300}];
const oldId=affixStore.transaction(s=>{
    const instanceId='eq-'+s.nextId++;
    s.instances.push({...s.instances[0],instanceId,catalogId:groups['天龙'][0],dropAffixesV5:oldV5});
    return instanceId;
});
assert.deepEqual(open().snapshot.instances.find(i=>i.instanceId===oldId).dropAffixesV5,oldV5);
const [tianlongMonster,tianlongFixture]=Object.entries(monsters).find(([,m])=>m.rates['天龙']>0);
for(const [roll,count] of [[.998999,2],[.999,3]]){
    const previousCount=affixStore.snapshot.instances.length;
    affixStore.random=(_,stream)=>stream==='dropBonusRng'?roll:0;
    const receipt=affixStore.claimKill('affix-count-test-'+count,0,tianlongFixture.map,tianlongMonster);
    assert(receipt.items.some(id=>groups['天龙'].includes(id)));
    const newItems=open().snapshot.instances.slice(previousCount).filter(i=>i.catalogId!=='ring-paralysis');
    assert(newItems.length>0);
    for(const item of newItems){
        assert.equal(item.dropAffixesV5.length,count);
        assert.deepEqual(item.dropAffixesV5.map(line=>line.stat),Array(count).fill('attackSpeedBps'));
    }
}
// Historical IDs change once. Worn slots, instance identity, locks and stored V4 values survive; non-weapons lose enhancement.
raw=null;const current=open(),legacy=current.snapshot;
legacy.experienceCurve='R8';
legacy.experienceMilli=require('./fixtures/balance-r7.json').experience.slice(0,59).reduce((a,b)=>a+b,0)*1000+500;
legacy.autoRecycle={enabled:true,tiers:['入门','成长','进阶','名器']};
const pairs=[
    ['braceletLeft','bracelet-strengthened-thunder-wristguard-8x-20261030','bracelet-thunder-wristguard-8x-20261030'],
    ['ringRight','ring-strengthened-thunder-war-ring-8x-20261030','ring-thunder-war-ring-8x-20261030'],
    ['necklace','necklace-enhanced-thunder-necklace-8x-20261103','necklace-thunder-necklace-8x-20261103'],
];
for(const [slot,from] of pairs){
    const instance={...legacy.instances[0],instanceId:'eq-'+legacy.nextId++,catalogId:from,locked:true,enhancement:7,
        dropAffixesV4:[{stat:'monsterDamageBonusBps',value:200},{stat:'attack',value:[1,2]}]};
    legacy.instances.push(instance);legacy.equipped[slot]=instance.instanceId;
}
raw=JSON.stringify(legacy);const migrated=open(),save=migrated.snapshot;
assert.equal(migrated.characterLevel,60);assert(migrated.totalExperience>=cumulativeExperience(60));
for(const [slot,from,to] of pairs){
    const old=legacy.instances.find(i=>i.catalogId===from);
    assert.deepEqual(save.instances.find(i=>i.instanceId===old.instanceId),{...old,catalogId:to,enhancement:0});
    assert.equal(save.equipped[slot],old.instanceId);
    assert.equal(migrated.ownedItem(old.instanceId).attributes.monsterDamageBonusBps,200);
}
assert.deepEqual(migrated.wallet,{gold:legacy.gold,yuanbao:legacy.yuanbao});
assert.deepEqual(save.autoRecycle,{enabled:true,tiers:cfg.tierOrder.slice(0,7)});
const bytes=raw;assert.deepEqual(open().snapshot,save);assert.equal(raw,bytes);
console.log('PASS 29 monsters × nine tiers, scoped VIP caps, uniform item draws, all affix thresholds, seven boss deaths and retired Thunder save conversion');
