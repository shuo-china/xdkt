const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EquipmentStore}=require('../assets/scripts/ProjectUIState.ts');
const {Equipment}=require('../assets/scripts/Equipment.ts');
const {EquipmentDropSequence,equipmentIconLayout}=require('../assets/scripts/EquipmentPresentation.ts');
const catalog=require('../assets/resources/data/recovery-stones.json'),bag=require('../assets/resources/data/backpack-catalog.json');
const memory=new Map();global.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
const makeGame=()=>({battle:{attackRange:[30,30],hero:{hp:77,maxHp:100}},setWeapon(){return true},setOutfit(){return true}});
const g=makeGame(),store=new EquipmentStore(bag.items,g,catalog.items),attack=[...g.battle.attackRange];
assert.equal(store.get('bloodstone').id,catalog.defaultId);
assert.equal(store.items.length,bag.items.length);assert.equal(store.recoveryStones.length,8);
let changed=0;store.subscribe(()=>changed++);
for(const item of catalog.items){
 assert.equal(item.kind,'bloodstone');assert.equal(item.attack,null);
 assert.equal(store.items.some(i=>i.id===item.id),false);
 assert.equal(Math.max(item.width,item.height),224);
 store.setRecoveryStone(item.id);assert.equal(store.get('bloodstone'),item);assert.equal(store.findItem(item.id),item);
 assert.deepEqual(store.equippedSlots(item.id),['bloodstone']);assert.deepEqual(g.battle.attackRange,attack);
 assert.equal(g.battle.hero.hp,77,'Appearance-only integration must not invent healing values');
 for(const slot of ['bloodstone','ringLeft','necklace'])assert.throws(()=>store.equip(slot,item.id));
 assert.throws(()=>store.equip('bloodstone',null));assert.throws(()=>store.equipment.equip('bloodstone',undefined));
 const restored=new EquipmentStore(bag.items,makeGame(),catalog.items);assert.equal(restored.get('bloodstone').id,item.id);
 assert.deepEqual(restored.equipment.range(),attack);
 for(const size of [124,210]){
  const layout=equipmentIconLayout(item,bag.equipmentDisplay,size);
  assert.equal(layout.rotation,0);assert.equal(layout.x,0);assert.equal(layout.y,-2);
  assert.ok(Math.abs(layout.width-item.width*size/400)<1e-8);assert.ok(Math.abs(layout.height-item.height*size/400)<1e-8);
  assert.ok(Math.max(layout.width,layout.height)<size-8);
 }
}
assert.equal(changed,8);const last=store.get('bloodstone');
assert.throws(()=>store.setRecoveryStone('missing'));assert.throws(()=>store.setRecoveryStone(bag.items[0].id));
assert.equal(store.get('bloodstone'),last);
const direct=new Equipment();assert.throws(()=>direct.equip('bloodstone',null));
direct.equip('bloodstone',catalog.items[0]);assert.throws(()=>direct.equip('bloodstone',{kind:'ring'}));
for(const value of [null,'missing',bag.items[0].id]){
 const saved=JSON.parse(memory.get('project.equipment'));saved.bloodstone=value;memory.set('project.equipment',JSON.stringify(saved));
 const restored=new EquipmentStore(bag.items,makeGame(),catalog.items);assert.equal(restored.get('bloodstone').id,catalog.defaultId);
 assert.equal(restored.get('weapon').id,store.get('weapon').id);
}
const all=new EquipmentDropSequence([...bag.items,...catalog.items]);
for(let i=0;i<150;i++){all.spawned(1);assert.notEqual(all.died(1).kind,'bloodstone');}
const stonesOnly=new EquipmentDropSequence(catalog.items);assert.equal(stonesOnly.died(1),null);
assert.equal(catalog.mode,'appearance-only');assert.equal(catalog.removable,false);assert.equal(catalog.droppable,false);
console.log('PASS: eight fixed stone appearances, default/save/invalid-save migration, immutable ordinary equip path, unchanged attack and HP, shared accessory sizing and no drops');
