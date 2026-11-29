const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EquipmentRecycleModel,RECYCLE_TIERS}=require('../assets/scripts/EquipmentRecycleModel.ts');
const {EquipmentStore}=require('../assets/scripts/ProjectUIState.ts');
const items=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const memory=new Map;global.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
const game={battle:{attributeProfile:'legacy'},setWeapon(){return true},setOutfit(){return true}};
const store=new EquipmentStore(items,game,stones),before=JSON.stringify([...memory]),original=JSON.stringify(items);
const model=new EquipmentRecycleModel(),worn=['weapon','outfit','bloodstone'].map(s=>store.get(s)?.id).filter(Boolean);
model.setItems([...items,...stones,...items],worn);
assert.equal(new Set(model.items.map(x=>x.id)).size,model.items.length);
assert.ok(model.items.every(i=>!worn.includes(i.id)&&i.kind!=='bloodstone'));
const expected=items.filter(i=>!worn.includes(i.id));assert.equal(model.items.length,expected.length);
for(const tier of RECYCLE_TIERS){
  model.clear();model.toggleTier(tier);const all=expected.filter(i=>i.tier===tier);
  assert.deepEqual(new Set(model.selectedIds),new Set(all.map(i=>i.id)));
  assert.equal(model.tierState(tier),all.length?'checked':'empty');
  if(all.length>1){model.toggle(all[0].id);assert.equal(model.tierState(tier),'partial');model.toggleTier(tier);assert.equal(model.tierState(tier),'checked');}
  model.toggleTier(tier);assert.equal(model.count,0);
}
model.toggleTier('入门');model.toggleTier('成长');
assert.equal(model.count,expected.filter(i=>['入门','成长'].includes(i.tier)).length);
const first=model.selectedIds[0];model.toggle(first);assert.ok(!model.has(first));model.toggle(first);
for(const id of [...worn,'missing',...stones.map(s=>s.id)])model.toggle(id);
assert.ok(model.selectedIds.every(id=>!worn.includes(id)&&id!=='missing'));
const selected=model.selectedIds[0];model.setItems(items,[...worn,selected]);assert.ok(!model.has(selected),'newly equipped item is removed from selection');
model.setItems([],[]);assert.equal(model.count,0);assert.equal(model.tierState('入门'),'empty');
assert.equal(model.snapshot().configured,false);assert.equal(model.snapshot().expectedYuanbao,null);assert.equal(model.snapshot().expectedGold,null);
assert.equal(JSON.stringify([...memory]),before,'selection must never write saved equipment or currency');
assert.equal(JSON.stringify(items),original,'catalog must not be consumed or rewritten');
console.log('PASS: six real tiers, batch/partial/single/clear states, deduplication, worn and stone exclusion, prune, empty state, no catalog or save writes');
