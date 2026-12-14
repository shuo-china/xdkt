const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
}).outputText,file);
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const {canWearEquipment}=require('../assets/scripts/Equipment.ts');
const {rollSharedDropAffixes,sharedDropAffixBand,validFieldDropAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const cfg=require('../assets/resources/data/economy-config.json');
const cat=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const fixture=require('./fixtures/balance-r9.json').equipment;
const ring=cat.find(item=>item.id==='ring-black-crystal-ring-8x-20261030');
assert.equal(ring.requiredLevel,7);
assert.equal(ring.requiredLevel,fixture[ring.name].level);
assert.equal(canWearEquipment(ring,6),false);
assert.equal(canWearEquipment(ring,7),true);
assert.equal(sharedDropAffixBand('王者','attack').max,3);
assert.equal(sharedDropAffixBand('王者','defense').max,4);
assert.equal(sharedDropAffixBand('天龙','defense').max,5);
for(const [tier,cap,historical] of [['王者',4,5],['天龙',5,6]]){
    const radix=cap+1, pairs=new Set();
    for(let i=0;i<radix*radix-1;i++){
        const draws=[.98,.2,(i+.5)/(radix*radix-1)];
        const [line]=rollSharedDropAffixes(tier,()=>draws.shift());
        assert.equal(line.stat,'defense');
        assert.ok(line.value[0]<=line.value[1]&&line.value[1]>0&&line.value[1]<=cap);
        pairs.add(line.value.join('-'));
    }
    assert.ok(pairs.has(cap+'-'+cap));
    assert.equal(validFieldDropAffixes([{stat:'defense',value:[historical,historical]}],tier),true);
    assert.equal(validFieldDropAffixes([{stat:'defense',value:[1,historical+1]}],tier),false);
}
assert.equal(sharedDropAffixBand('天龙','attack').max,3);
const kingPairs=new Map();
for(let i=0;i<15;i++){
    const draws=[.98,0,(i+.5)/15];
    const [line]=rollSharedDropAffixes('王者',()=>draws.shift());
    assert.equal(line.stat,'attack');
    const key=line.value.join('-');kingPairs.set(key,(kingPairs.get(key)??0)+1);
}
assert.deepEqual(Object.fromEntries(kingPairs),{'0-1':2,'0-2':2,'0-3':2,'1-1':1,'1-2':2,'1-3':2,'2-2':1,'2-3':2,'3-3':1});
assert.equal(validFieldDropAffixes([{stat:'attack',value:[1,4]}],'王者'),false);
let raw=null;
const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
const open=()=>new EconomyStore(cfg,cat,stones,storage,{},'test',()=>1700000000000);
const store=open();
const oldAffixes=[{stat:'attack',value:[3,3]},{stat:'defense',value:[2,5]}];
const id=store.transaction(save=>{
    const instanceId='eq-'+save.nextId++;
    save.instances.push({...save.instances[0],instanceId,catalogId:store.monsterLoot.groups['王者'][0],dropAffixesV5:oldAffixes});
    return instanceId;
});
assert.deepEqual(open().snapshot.instances.find(i=>i.instanceId===id).dropAffixesV5,oldAffixes);
const oldDragon=[{stat:'defense',value:[3,6]}];
const dragonId=store.transaction(save=>{
    const instanceId='eq-'+save.nextId++;
    save.instances.push({...save.instances[0],instanceId,catalogId:store.monsterLoot.groups['天龙'][0],dropAffixesV5:oldDragon});
    return instanceId;
});
assert.deepEqual(open().snapshot.instances.find(i=>i.instanceId===dragonId).dropAffixesV5,oldDragon);
console.log('PASS 王者 attack +3, 王者/天龙 defense +4/+5, intact legacy stats, and ring Lv7');
