const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EquipmentEnhancementModel,ENHANCEMENT_KINDS}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const {equipmentDetailRows}=require('../assets/scripts/EquipmentDetailModel.ts');
const items=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const baseline=JSON.stringify([items,stones]);let writes=0;
global.localStorage={setItem(){writes++},getItem(){return null}};
const m=new EquipmentEnhancementModel();m.setItems([...items,...stones,...items]);
assert.equal(m.items.length,items.length);assert.ok(m.items.every(i=>i.kind!=='bloodstone'));
assert.equal(m.category,'weapon');assert.equal(m.visible.length,items.filter(i=>i.kind==='weapon').length);
for(const kind of ENHANCEMENT_KINDS){
    assert.equal(m.setCategory(kind),true);
    assert.equal(m.visible.length,items.filter(i=>i.kind===kind).length);
    for(const item of m.visible){
        assert.equal(m.select(item.id),true);
        for(const profile of ['classic','legacy']){
            const p=m.preview(profile);assert.equal(p.itemId,item.id);assert.equal(p.currentLevel,0);
            assert.deepEqual(p.current,equipmentDetailRows(item,profile).map(r=>({key:r.key,label:r.label,value:r.value,basicValue:r.basicValue,total:r.total})));
            assert.equal(p.configured,false);assert.equal(p.nextAttributes,null);assert.equal(p.goldCost,null);assert.equal(p.yuanbaoCost,null);
        }
        m.back();assert.equal(m.selected,null);
    }
    for(const item of items.filter(i=>i.kind!==kind))assert.equal(m.select(item.id),false);
}
assert.equal(m.setCategory('bloodstone'),false);for(const s of stones)assert.equal(m.select(s.id),false);
assert.equal(m.setCategory('all'),false);m.setCategory('weapon');m.select(m.visible[0].id);m.setItems([]);assert.equal(m.selected,null);assert.equal(m.preview('classic'),null);
m.setItems(items);m.select(m.visible[0].id);m.reset();assert.equal(m.category,'weapon');assert.equal(m.selected,null);
assert.equal(writes,0);assert.equal(JSON.stringify([items,stones]),baseline);
console.log('PASS all five equipment kinds, catalog deduplication, bloodstone exclusion, profile-correct attributes, pending rules, selection/back/reset/prune, no data or storage mutations');
