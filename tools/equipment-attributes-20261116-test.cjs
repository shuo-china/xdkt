const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {itemAttributeBonus,resolveAttributes}=require('../assets/scripts/CharacterAttributes.ts');const {equipmentDetailRows}=require('../assets/scripts/EquipmentDetailModel.ts');const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');const {Battle}=require('../assets/scripts/Battle.ts');
const cat=require('../assets/resources/data/backpack-catalog.json').items,cfg=require('../assets/resources/data/economy-config.json'),stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json'),map=require('./fixtures/combat-arena.json');
// Base catalog from the November 27 release, before fixed critical bonuses.
const raw=`
天龙圣剑 10,62 -
天龙圣衣 5,10 18,25
天龙护腕 0,12 3,5
天龙战戒 0,18 3,5
天龙项链 5,11 -
王者之刃 8,42 -
王者战甲 2,4 10,15
王者护腕 1,8 -
王者战戒 0,12 -
战神手镯 1,5 1,2
战神戒指 0,9 -
战神项链 4,9 -
开天 6,40 -
凤天魔甲 2,2 8,12
强化雷霆护腕 1,5 0,2
强化雷霆战戒 0,9 -
强化雷霆项链 3,8 -
雷霆战甲 1,3 5,12
雷霆护腕 1,4 0,2
雷霆战戒 0,8 -
雷霆项链 3,7 -
屠龙 5,35 -
骑士手镯 2,2 -
力量戒指 0,6 -
绿色项链 2,5 -
裁决之杖 0,30 -
战神盔甲 - 5,9
圣战手镯 2,3 0,1
圣战戒指 0,7 -
圣战项链 3,6 -
天魔神甲 1,2 5,12
幽灵手套 - 0,3
龙之戒指 0,5 -
幽灵项链 0,5 -
凝霜 10,13 -
炼狱 0,25 -
井中月 7,22 -
阎罗手套 - 0,4
八荒 4,12 -
凌风 6,12 -
斩马刀 5,15 -
修罗 0,20 -
赤血魔剑 10,15 -
命运之刃 12,16 -
金手镯 1,1 0,1
死神手套 1,2 -
黑色水晶戒指 0,2 -
金戒指 1,1 -
骷髅戒指 0,3 -
珊瑚戒指 0,4 -
蓝色翡翠项链 2,2 -
魔鬼项链 0,2 -
木剑 2,5 -
青铜剑 3,7 -
铁剑 5,9 -
青铜斧 0,15 -
布衣 - 2,2
轻型盔甲 - 3,3
铁手镯 1,1 -
大手镯 - 1,1
古铜戒指 0,1 -
金项链 0,1 1,1
传统项链 1,1 -`;
const expected=new Map(raw.trim().split('\n').map(line=>{
    const [name,attack,defense]=line.trim().split(/\s+/);
    return [name,{attack:attack==='-'?undefined:attack.split(',').map(Number),defense:defense==='-'?undefined:defense.split(',').map(Number)}];
}));
assert.equal(expected.size,63);assert.equal(cat.length,63);let rawSave=null;const storage={getItem:()=>rawSave,setItem:(k,v)=>rawSave=v};const store=new EconomyStore(cfg,cat,stones,storage,{},ECONOMY_KEY,()=>Date.UTC(2026,10,16));
for(const item of cat){const exp=expected.get(item.name);assert(exp,item.name);const instance={instanceId:'fixture',catalogId:item.id,enhancement:0,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}};const owned=store.projectInstance(instance);for(const [label,obj,profile] of [['catalog',item,'legacy'],['owned',owned,'legacy'],['classic',item,'classic']]){const attr=itemAttributeBonus(obj,profile);assert.deepEqual(attr.attack,exp.attack,item.name+' '+label+' attack');assert.deepEqual(attr.defense,exp.defense,item.name+' '+label+' defense');const rows=equipmentDetailRows(obj,profile);assert.deepEqual(rows.find(x=>x.key==='attack')?.total,exp.attack,item.name+' detail attack');assert.deepEqual(rows.find(x=>x.key==='defense')?.total,exp.defense,item.name+' detail defense')}
 const plus=store.projectInstance(instance,10);
 for(const key of ['attack','defense'])if(exp[key]){
    const expectedRange=exp[key].map(v=>v===0?0:Math.max(v+10,Math.floor(v*28/10)));
    assert.deepEqual(plus.attributes[key],expectedRange,item.name+' reinforcement '+key);
 }
 for(const key of ['criticalRateBps','criticalDamageBps']){
    for(const [obj,profile] of [[item,'legacy'],[item,'classic'],[owned,'legacy'],[plus,'legacy']]){
        assert.equal(itemAttributeBonus(obj,profile)[key],undefined,item.name+' '+key);
        assert.ok(!equipmentDetailRows(obj,profile).some(row=>row.key===key),item.name+' base-only '+key);
    }
 }
}
const criticalItems=cat.filter(i=>i.attributes?.criticalRateBps||i.attributes?.criticalDamageBps);
assert.equal(criticalItems.length,0);
function level60Loadout(names){
    const gear=names.map((name,index)=>store.projectInstance({instanceId:'loadout-'+index,catalogId:cat.find(i=>i.name===name).id,enhancement:0}));
    return resolveAttributes(gear,'legacy',60,true);
}
const dragon=level60Loadout(['天龙圣剑','天龙圣衣','天龙项链','天龙护腕','天龙护腕','天龙战戒','天龙战戒']);
assert.deepEqual(dragon.attackRange,[32,155]);
assert.equal(dragon.criticalRateBps,0);assert.equal(dragon.criticalDamageBps,20000);
const ring=cat.find(x=>x.name==='天魔神甲');const b=new Battle(data,map);b.attachEconomy(store,map);b.applyEquipment([store.projectInstance({instanceId:'r',catalogId:ring.id,enhancement:0,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}})]);assert.deepEqual(b.characterAttributes.defenseRange,[5,12]);assert.deepEqual(b.hero.defenseRange,[5,12]);
const source={...b.units[1],attrs:{...b.units[1].attrs,3:100000}},hits=[];for(const random of [0,0.999]){b.random=()=>random;b.hero.hp=b.hero.maxHp=1000000;b.events=[];b.applyHit(source,b.hero,{dmg:10000});hits.push(b.events.find(x=>x.type==='hit').amount)}assert(hits[0]>hits[1],JSON.stringify(hits));
const enhancedNecklace=cfg.recycle.find(x=>x.name==='强化雷霆项链');assert.equal(enhancedNecklace.attributePending,false);assert.equal(enhancedNecklace.randomDropEligible,true);
console.log('PASS 63 independent approved item values, legacy/classic details, owned projections, enhancement, defense range and real damage',hits);
