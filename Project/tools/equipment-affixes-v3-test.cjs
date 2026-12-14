const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {rollSharedDropAffixes,validSharedDropAffixes,sharedDropAffixBand,validDropAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const {equipmentDetailSections}=require('../assets/scripts/EquipmentDetailModel.ts');
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const {resolveAttributes}=require('../assets/scripts/CharacterAttributes.ts');
const config=require('../assets/resources/data/economy-config.json');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const tiers={入门:[1,50,100,130,260,80,160],成长:[1,70,130,170,340,110,210],进阶:[2,80,160,220,430,130,260],
    名器:[2,100,200,260,520,160,320],王者:[3,130,260,350,700,200,400],天龙:[4,150,300,400,800,250,500]};
const stats=['attack','defense','criticalRateBps','criticalDamageBps','monsterDamageBonusBps','attackSpeedBps'];
const draw=(...seq)=>()=>{assert(seq.length);return seq.shift();};
for(const [tier,[cap,cLo,cHi,dLo,dHi,bLo,bHi]] of Object.entries(tiers)){
    const defenseCap={入门:1,成长:2,进阶:3,名器:4,王者:6,天龙:8}[tier];
    assert.deepEqual(stats.map(s=>sharedDropAffixBand(tier,s)),[
        {min:0,max:cap,step:1},{min:0,max:defenseCap,step:1},{min:cLo,max:cHi,step:10},
        {min:dLo,max:dHi,step:10},{min:bLo,max:bHi,step:10},{min:bLo,max:bHi,step:10}]);
    for(const [n,stat] of stats.entries()){
        for(const [value,max] of [[0,false],[.999999,true]]){
            const lines=rollSharedDropAffixes(tier,draw(.96,...Array.from({length:3},()=>[(n+.5)/stats.length,value]).flat()));
            const band=sharedDropAffixBand(tier,stat);
            const expected=n<2?(max?[band.max,band.max]:[0,1]):max?band.max:band.min;
            assert.deepEqual(lines,Array.from({length:3},()=>({stat,value:expected})));
            assert(validSharedDropAffixes(lines,tier));
        }
    }
}
for(const [u,n] of [[0,0],[.599999,0],[.6,1],[.839999,1],[.84,2],[.959999,2],[.96,3],[.999999,3]])
    assert.equal(rollSharedDropAffixes('天龙',draw(u,...Array(6).fill(.99))).length,n);
for(const value of [[0,0],[3,1],[1,5],[0,2.5],[1]])assert(!validSharedDropAffixes([{stat:'attack',value}],'天龙'));
for(const line of [{stat:'maxHp',value:5},{stat:'attackSpeedBps',value:251},{stat:'criticalDamageBps',value:390}])
    assert(!validSharedDropAffixes([line],'天龙'));
assert(!validSharedDropAffixes([], 'constructor'));
let seed=111;const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2**32;};
const counts=[0,0,0,0],frequency=Object.fromEntries(stats.map(s=>[s,0])),sample=240000;
for(let i=0;i<sample;i++){
    const lines=rollSharedDropAffixes('天龙',random);
    assert(validSharedDropAffixes(lines,'天龙'));
    counts[lines.length]++;
    for(const {stat} of lines)frequency[stat]++;
}
for(const [i,p] of [.60,.24,.12,.04].entries())assert(Math.abs(counts[i]/sample-p)<.004);
const average=Object.values(frequency).reduce((x,y)=>x+y)/stats.length;
for(const n of Object.values(frequency))assert(Math.abs(n/average-1)<.022);

let raw=null;const storage={getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
const open=()=>new EconomyStore(config,catalog,stones,storage,{},undefined,()=>1234567);
const e=open(),ring=catalog.find(i=>i.kind==='ring'&&i.tier==='天龙');
const sword=catalog.find(i=>i.name==='天龙圣剑');
const old=[{stat:'attack',value:[4,4]},{stat:'criticalDamageBps',value:800}];
const attack=[{stat:'attack',value:[4,4]},{stat:'attack',value:[2,3]},{stat:'attack',value:[0,1]}];
const crit=rollSharedDropAffixes('天龙',draw(.99,.4,.99999,.6,.99999,.6,.99999));
assert.deepEqual(crit,[{stat:'criticalRateBps',value:300},{stat:'criticalDamageBps',value:800},{stat:'criticalDamageBps',value:800}]);
const ids=[], previousRangeDrops=[
    [catalog.find(i=>i.tier==='成长'),[{stat:'attack',value:[0,2]},{stat:'defense',value:[2,2]}]],
    [catalog.find(i=>i.tier==='名器'),[{stat:'attack',value:[3,3]},{stat:'defense',value:[1,3]}]],
];
for(const [item,lines] of previousRangeDrops){
    assert(!validSharedDropAffixes(lines,item.tier));
    assert(validSharedDropAffixes(lines,item.tier,true));
    for(const stat of ['attack','defense']){
        assert(!validSharedDropAffixes([{stat,value:[1,4]}],item.tier,true));
    }
}
e.transaction(s=>{
    for(const [item,key,lines] of [[sword,'dropAffixesV2',old],[ring,'dropAffixesV3',attack],[ring,'dropAffixesV3',crit],...previousRangeDrops.map(([item,lines])=>[item,'dropAffixesV3',lines])]){
        const instanceId='eq-'+s.nextId++;ids.push(instanceId);
        s.instances.push({instanceId,catalogId:item.id,enhancement:8,protected:false,locked:false,
            invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0},equipmentAffixes:[],[key]:lines});
    }
});
const blackCrystal=catalog.find(i=>i.name==='黑色水晶戒指');
assert.deepEqual([blackCrystal.tier,blackCrystal.requiredLevel,blackCrystal.attack,
    config.recycle.find(i=>i.itemId===blackCrystal.id).tier],['入门',8,[1,2],'入门']);
const oldBlackCrystal=[
    ['equipmentAffixes',[{stat:'attack',value:[1,3]}]],
    ['dropAffixesV2',[{stat:'criticalRateBps',value:130}]],
    ['dropAffixesV3',[{stat:'attack',value:[2,2]},{stat:'attackSpeedBps',value:210}]],
];
const blackIds=e.transaction(s=>oldBlackCrystal.map(([key,lines])=>{
    const instanceId='eq-'+s.nextId++;
    s.instances.push({instanceId,catalogId:blackCrystal.id,enhancement:0,protected:false,locked:false,
        invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0},equipmentAffixes:[],[key]:lines});
    return instanceId;
}));
const bytes=raw, restored=open();
oldBlackCrystal.forEach(([key,lines],i)=>{
    assert.deepEqual(restored.snapshot.instances.find(x=>x.instanceId===blackIds[i])[key],lines);
    assert.equal(restored.ownedItem(blackIds[i]).tier,'入门');
});
assert.equal(raw,bytes,'opening an old/new mixed save does not rewrite the save');
assert.deepEqual(restored.snapshot.instances.find(i=>i.instanceId===ids[0]).dropAffixesV2,old);
assert.deepEqual(restored.snapshot.instances.find(i=>i.instanceId===ids[1]).dropAffixesV3,attack);
for(const [n,[item,lines]] of previousRangeDrops.entries()){
    assert.deepEqual(restored.snapshot.instances.find(i=>i.instanceId===ids[3+n]).dropAffixesV3,lines);
    const shown=restored.ownedItem(ids[3+n]);
    assert.equal(shown.catalogId,item.id);
    assert.deepEqual(equipmentDetailSections(shown,'classic').additional.map(i=>i.value),lines.map(i=>i.value.join('-')));
}
assert(validDropAffixes(old,sword));assert(!validDropAffixes(attack,ring));
for(const level of [0,8,10]){
    const instance=restored.snapshot.instances.find(i=>i.instanceId===ids[1]);
    const owned=restored.projectInstance(instance,level),plain=restored.projectInstance({...instance,dropAffixesV3:[]},level);
    assert.deepEqual(owned.attack,plain.attack.map((v,i)=>v+[6,8][i]));
    assert.deepEqual(equipmentDetailSections(owned,'classic').additional.map(i=>i.value),['4-4','2-3','0-1']);
}
const ownedCrit=restored.ownedItem(ids[2]);
assert.deepEqual(equipmentDetailSections(ownedCrit,'classic').additional.map(i=>i.value),['3.0%','8.0%','8.0%']);
const attrs=resolveAttributes([ownedCrit],'classic');
assert.equal(attrs.criticalRateBps,300);
assert.equal(attrs.criticalDamageBps,21600);
assert.throws(()=>restored.transaction(s=>{s.instances.find(i=>i.instanceId===ids[1]).dropAffixesV3.push(attack[0]);}),/Invalid shared drop affixes/);
assert.throws(()=>restored.transaction(s=>{s.instances.find(i=>i.instanceId===ids[0]).dropAffixesV3=[];}),/Invalid shared drop affixes/);
assert.equal(raw,bytes);
console.log('PASS shared affix bands, six equal draws, duplicate stacking, mixed crits, detail rows and old/new saves',counts,frequency);
