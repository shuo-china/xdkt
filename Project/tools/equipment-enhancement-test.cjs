const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EquipmentEnhancementModel}=require('../assets/scripts/EquipmentEnhancementModel.ts');
const {equipmentDetailRows}=require('../assets/scripts/EquipmentDetailModel.ts');
const items=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const baseline=JSON.stringify([items,stones]);let writes=0;
global.localStorage={setItem(){writes++},getItem(){return null}};
const m=new EquipmentEnhancementModel();m.setItems([...items,...stones,...items]);
const weapons=items.filter(i=>i.kind==='weapon').sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
assert.deepEqual(m.items,weapons);
for(const item of weapons){
    assert.equal(m.select(item.id),true);
    for(const profile of ['classic','legacy']){
        const p=m.preview(profile);assert.equal(p.itemId,item.id);assert.equal(p.currentLevel,0);
        assert.deepEqual(p.current,equipmentDetailRows(item,profile).map(r=>({key:r.key,label:r.label,value:r.value,basicValue:r.basicValue,total:r.total})));
        assert.equal(p.configured,false);assert.equal(p.nextAttributes,null);assert.equal(p.goldCost,null);assert.equal(p.yuanbaoCost,null);
    }
    m.back();assert.equal(m.selected,null);
}
for(const item of [...items.filter(i=>i.kind!=='weapon'),...stones])assert.equal(m.select(item.id),false);
m.select(weapons[0].id);m.setItems([]);assert.equal(m.selected,null);assert.equal(m.preview('classic'),null);
assert.equal(writes,0);assert.equal(JSON.stringify([items,stones]),baseline);
console.log('PASS weapon-only list, order, deduplication, profile-correct preview, back and selection pruning');
