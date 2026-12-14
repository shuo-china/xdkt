const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {itemAttributeBonus,resolveAttributes}=require('../assets/scripts/CharacterAttributes.ts');const {equipmentDetailRows}=require('../assets/scripts/EquipmentDetailModel.ts');const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');const {Battle}=require('../assets/scripts/Battle.ts');
const cat=require('../assets/resources/data/backpack-catalog.json').items,cfg=require('../assets/resources/data/economy-config.json'),stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json'),map=require('./fixtures/combat-arena.json');
// Current base attack and defense before enhancement or random affixes.
const approved=structuredClone(require('./fixtures/balance-r9.json').equipment);
approved['麻痹戒指']={attack:[0,1]};
approved['天龙圣衣'].defense=[10,17];
approved['天龙战戒'].attack=[2,12];
const expected=new Map(Object.entries(approved).map(([name,row])=>[name,{
    attack:row.attack??undefined,defense:row.defense??undefined,
}]));
assert.equal(expected.size,cat.length);let rawSave=null;const storage={getItem:()=>rawSave,setItem:(k,v)=>rawSave=v};const store=new EconomyStore(cfg,cat,stones,storage,{},ECONOMY_KEY,()=>Date.UTC(2026,10,16));
for(const item of cat){const exp=expected.get(item.name);assert(exp,item.name);const instance={instanceId:'fixture',catalogId:item.id,enhancement:0,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}};const owned=store.projectInstance(instance);for(const [label,obj,profile] of [['catalog',item,'legacy'],['owned',owned,'legacy'],['classic',item,'classic']]){const attr=itemAttributeBonus(obj,profile);assert.deepEqual(attr.attack,exp.attack,item.name+' '+label+' attack');assert.deepEqual(attr.defense,exp.defense,item.name+' '+label+' defense');const rows=equipmentDetailRows(obj,profile);assert.deepEqual(rows.find(x=>x.key==='attack')?.total,exp.attack,item.name+' detail attack');assert.deepEqual(rows.find(x=>x.key==='defense')?.total,exp.defense,item.name+' detail defense')}
 const plus=store.projectInstance(instance,10);
 for(const key of ['attack','defense'])if(exp[key]){
    const expectedRange=exp[key].map((v,i)=>v+(item.kind==='weapon'&&key==='attack'&&i===1?10:0));
    assert.deepEqual(plus.attributes[key],expectedRange,item.name+' reinforcement '+key);
 }
 for(const key of ['criticalRateBps','criticalDamageBps']){
    for(const [obj,profile] of [[item,'legacy'],[item,'classic'],[owned,'legacy'],[plus,'legacy']]){
        assert.equal(itemAttributeBonus(obj,profile)[key],undefined,item.name+' '+key);
        assert.ok(!equipmentDetailRows(obj,profile).some(row=>row.key===key),item.name+' base-only '+key);
    }
 }
}
for (const [name, level, tier, rank] of [['重盔甲',21,'沃玛',3],['战神盔甲',28,'祖玛',3.5]]) {
    const item=cat.find(i=>i.name===name);
    const rule=cfg.recycle.find(i=>i.itemId===item.id);
    assert.deepEqual([item.requiredLevel,item.tier,item.rank,rule.tier],[level,tier,rank,tier]);
    assert.equal(item.equipId,'war-god-male-r2-20261028');
}
const criticalItems=cat.filter(i=>i.attributes?.criticalRateBps||i.attributes?.criticalDamageBps);
assert.equal(criticalItems.length,0);
function level60Loadout(names){
    const gear=names.map((name,index)=>store.projectInstance({instanceId:'loadout-'+index,catalogId:cat.find(i=>i.name===name).id,enhancement:0}));
    return resolveAttributes(gear,'legacy',60,true);
}
const dragon=level60Loadout(['天龙圣剑','天龙圣衣','天龙项链','天龙护腕','天龙护腕','天龙战戒','天龙战戒']);
assert.deepEqual(dragon.attackRange,[31,117]);
assert.equal(dragon.criticalRateBps,0);assert.equal(dragon.criticalDamageBps,20000);
const ring=cat.find(x=>x.name==='天魔神甲');const b=new Battle(data,map);b.attachEconomy(store,map);b.applyEquipment([store.projectInstance({instanceId:'r',catalogId:ring.id,enhancement:0,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}})]);assert.deepEqual(b.characterAttributes.defenseRange,[5,12]);assert.deepEqual(b.hero.defenseRange,[5,12]);
const source={...b.units[1],attrs:{...b.units[1].attrs,3:100000}},hits=[];for(const random of [0,0.999]){b.random=()=>random;b.hero.hp=b.hero.maxHp=1000000;b.events=[];b.applyHit(source,b.hero,{dmg:10000});hits.push(b.events.find(x=>x.type==='hit').amount)}assert(hits[0]>hits[1],JSON.stringify(hits));
const enhancedNecklace=cfg.recycle.find(x=>x.name==='强化雷霆项链');assert.equal(enhancedNecklace,undefined);
const king=cat.find(item=>item.name==='王者项链');
const warGodNecklace=cat.find(item=>item.name==='战神项链');
const dragonNecklace=cat.find(item=>item.name==='天龙项链');
assert(king.attack.every((value,index)=>value>=warGodNecklace.attack[index]&&value<=dragonNecklace.attack[index]));
assert(king.attack[1]<dragonNecklace.attack[1]);
for(const profile of ['legacy','classic']){
    const instance={instanceId:'king-fixture',catalogId:king.id,enhancement:0};
    for(const item of [king,store.projectInstance(instance),store.projectInstance(instance,10)]){
        assert.deepEqual(equipmentDetailRows(item,profile).map(row=>row.key),item===king&&profile==='legacy'?['attack']:['attack','luck']);
    }
    for(const [roll,wantMaximum] of [[0,false],[.999999,true]]){
        const combat=new Battle(data,map,profile);
        combat.enabled={kaitian:false,zhuri:false,liehuo:false};
        combat.gongshaEnabled=false;combat.cishaEnabled=false;
        const base=combat.characterAttributes.attackRange;
        combat.applyEquipment([store.projectInstance(instance)]);
        assert.deepEqual(combat.attackRange,[base[0]+3,base[1]+9]);
        const random=[roll,.5];combat.random=()=>random.shift();
        combat.startAttack(combat.hero,combat.units[1]);
        assert.equal(combat.hero.castAttack,combat.attackRange[wantMaximum?1:0]);
    }
}
console.log('PASS',cat.length,'approved item values, details, enhancement and real damage, including king necklace attack in both profiles',hits);
