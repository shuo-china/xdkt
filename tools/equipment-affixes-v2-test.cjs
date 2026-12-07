const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {dropAffixBand,rollDropAffixes,validDropAffixes,validEquipmentAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const {projectDropAttributes}=require('../assets/scripts/EquipmentDropAttributes.ts');
const {resolveAttributes}=require('../assets/scripts/CharacterAttributes.ts');
const {equipmentDetailSections}=require('../assets/scripts/EquipmentDetailModel.ts');
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const config=require('../assets/resources/data/economy-config.json');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const clone=x=>JSON.parse(JSON.stringify(x)),find=name=>catalog.find(i=>i.name===name);
const tiers={入门:[1,50,100,130,260,80,160],成长:[2,70,130,170,340,110,210],进阶:[2,80,160,220,430,130,260],
    名器:[3,100,200,260,520,160,320],王者:[3,130,260,350,700,200,400],天龙:[4,150,300,400,800,250,500]};
const draw=(...seq)=>()=>{assert(seq.length);return seq.shift();};
let seed=101;
const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2**32;};
const sword=find('天龙圣剑'),outfit=find('天龙圣衣'),ring=find('天龙战戒')??catalog.find(i=>i.tier==='天龙'&&i.kind==='ring');
const counts=[0,0,0,0];
for(const item of catalog){
    const [cap,cLo,cHi,dLo,dHi,bLo,bHi]=tiers[item.tier];
    for(const [stat,min,max] of [['criticalRateBps',cLo,cHi],['criticalDamageBps',dLo,dHi],
        ['attackSpeedBps',bLo,bHi],['monsterDamageBonusBps',bLo,bHi]])assert.deepEqual(dropAffixBand(item,stat),{min,max,step:10});
    assert.equal(dropAffixBand(item,'attack').max,item.kind==='weapon'?cap:1);
    assert.equal(dropAffixBand(item,'defense').max,item.kind==='outfit'?cap:1);
    for(let i=0;i<3000;i++){
        const lines=rollDropAffixes(item,random);
        assert(validDropAffixes(lines,item));
        assert(lines.every(l=>l.stat!=='maxHp'));
        counts[lines.length]++;
    }
}
for(const [i,p] of [.60,.24,.12,.04].entries())assert(Math.abs(counts[i]/(3000*catalog.length)-p)<.004);
for(const [start,count] of [[0,0],[.599999,0],[.6,1],[.839999,1],[.84,2],[.959999,2],[.96,3],[.999999,3]])
    assert.equal(rollDropAffixes(sword,draw(start,...Array(12).fill(.99))).length,count);
assert.deepEqual(rollDropAffixes(sword,draw(.6,0,0)),[{stat:'attack',value:[0,1]}]);
assert.deepEqual(rollDropAffixes(sword,draw(.6,0,.9999)),[{stat:'attack',value:[4,4]}]);
assert.deepEqual(rollDropAffixes(outfit,draw(.6,0,.9999)),[{stat:'defense',value:[4,4]}]);
assert.deepEqual(rollDropAffixes(sword,draw(.6,.3,.9,.9999)),[{stat:'criticalDamageBps',value:800}]);
const pairCounts={};
for(let p=0;p<24;p++){
    const pair=rollDropAffixes(sword,draw(.6,0,(p+.5)/24))[0].value;
    pairCounts[pair]=(pairCounts[pair]??0)+1;
}
assert.equal(pairCounts['0,0'],undefined);
assert.equal(pairCounts['1,4'],2);assert.equal(pairCounts['4,4'],1);
for(const value of [[0,0],[3,1],[1,5],[0,2.5],[1]])assert(!validDropAffixes([{stat:'attack',value}],sword));
assert(!validDropAffixes([{stat:'attack',value:[0,2]}],ring));
assert(!validDropAffixes([{stat:'defense',value:[0,1]}],sword));
assert(!validDropAffixes([{stat:'attack',value:[0,1]}],outfit));
assert(!validDropAffixes([{stat:'criticalRateBps',value:300},{stat:'criticalDamageBps',value:800}],sword));
assert(!validDropAffixes([{stat:'attackSpeedBps',value:251}],sword));
assert(!validDropAffixes([{stat:'attackSpeedBps',value:500},{stat:'attackSpeedBps',value:500}],sword));
for(const name of ['大手镯','幽灵手套','阎罗手套']){
    const item=find(name);
    assert(!validDropAffixes([{stat:'attack',value:[1,1]}],item));
    assert(validDropAffixes([{stat:'monsterDamageBonusBps',value:dropAffixBand(item,'monsterDamageBonusBps').max}],item));
}
for(const name of ['金手镯','死神手套','强化雷霆护腕']){
    const item=find(name);
    assert(validDropAffixes([{stat:'attack',value:[1,1]},{stat:'defense',value:[1,1]}],item));
    assert(!validDropAffixes([{stat:'monsterDamageBonusBps',value:dropAffixBand(item,'monsterDamageBonusBps').max}],item));
}
for(const level of [0,1,10,100]){
    const result=projectDropAttributes({attack:[0,8],defense:[0,5]},undefined,level,config.enhancement,
        [{stat:'attack',value:[1,1]},{stat:'defense',value:[1,1]},{stat:'criticalDamageBps',value:430}]);
    assert.equal(result.attributes.attack[0],1);
    assert.equal(result.attributes.defense[0],1);
    assert.equal(result.attributes.criticalDamageBps,430);
    assert.deepEqual(result.breakdown.attack.natural,[1,1]);
}
let raw=null;const storage={getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
const open=()=>new EconomyStore(config,catalog,stones,storage,{},undefined,()=>1234567);
let e=open();
let id;
e.transaction(s=>{
    id='eq-'+s.nextId++;
    s.instances.push({...clone(s.instances[0]),instanceId:id,catalogId:sword.id,enhancement:5,equipmentAffixes:[],
        dropAffixesV2:[{stat:'attack',value:[4,4]},{stat:'criticalDamageBps',value:800},{stat:'attackSpeedBps',value:500}]});
});
const saved=raw;
e=open();assert.equal(raw,saved);
const owned=e.ownedItem(id);
assert.deepEqual(equipmentDetailSections(owned,'legacy').additional.map(i=>i.value),['4-4','8.0%','5.0%']);
const attrs=resolveAttributes([owned],'legacy',60,true);
assert.equal(attrs.criticalDamageBps,20800);assert.equal(attrs.attackSpeedBonusBps,500);
const s=e.snapshot,i=s.instances.find(i=>i.instanceId===id);
assert(validEquipmentAffixes(i.equipmentAffixes,sword.tier),'old readers see a valid zero-line legacy array');
assert.deepEqual(clone(i).dropAffixesV2,i.dropAffixesV2);
assert.throws(()=>e.transaction(s=>{s.instances.find(i=>i.instanceId===id).dropAffixesV2.push({stat:'criticalRateBps',value:300});}),/Invalid current drop affixes/);
assert.equal(raw,saved);
console.log('PASS current affix caps, one-decimal steps, distinct slots, 192000 seeded drops, integer endpoint distribution, storage and projection',counts);
