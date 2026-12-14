const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {equipmentDetailRows,detailEnhancementLevel,equipmentDetailSections}=require('../assets/scripts/EquipmentDetailModel.ts');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const {itemAttributeLines}=require('../assets/scripts/CharacterAttributes.ts');
for(const profile of ['legacy','classic'])for(const item of catalog){
  const before=JSON.stringify(item),rows=equipmentDetailRows(item,profile);
  assert.equal(JSON.stringify(item),before,'Rendering must not mutate equipment or saved data');
  assert.ok(rows.length);
  assert.ok(rows.every(r=>r.parts.every(p=>!p.exceptional)),'Unassigned exceptional points must not be invented');
  const authoritative=itemAttributeLines(item,profile);
  if(authoritative.length)assert.equal(rows.length,authoritative.length,item.id);
  if(rows.find(r=>r.key==='attack'))assert.deepEqual(rows.find(r=>r.key==='attack').total,item.attributes?.attack&&profile==='classic'?item.attributes.attack:item.attack);
}
const base={...catalog[0],name:'演示装备',attack:[18,48],detail:{enhancementLevel:3,breakdown:{attack:{base:[10,30],natural:[5,10],exceptionalCurrent:[6,12]}}}};
const row=equipmentDetailRows(base,'classic')[0];
assert.equal(row.value,'18(+6)-48(+12)');
assert.deepEqual(row.total,[18,48],'Natural and enhancement are already included, never added again');
assert.deepEqual(row.reinforcement,[3,8],'Reinforcement includes both base and natural exceptional contributions');
assert.deepEqual(row.natural,[5,10]);assert.deepEqual(row.exceptionalCurrent,[6,12]);assert.equal(detailEnhancementLevel(base),3);
assert.deepEqual(row.parts.filter(p=>p.exceptional).map(p=>p.text),['(+6)','(+12)']);
const ranged={...base,attack:[9,40],detail:{breakdown:{attack:{base:[6,35],natural:[3,5],exceptionalCurrent:[3,5]}}}};
assert.equal(equipmentDetailRows(ranged,'classic')[0].value,'9(+3)-40(+5)');
const zero={...base,detail:{breakdown:{attack:{base:[18,48],natural:[0,0],exceptionalCurrent:[0,0]}}}};
assert.equal(equipmentDetailRows(zero,'classic')[0].value,'18-48','No (+0) noise');
const invalid={...base,detail:{breakdown:{attack:{base:[10,30],natural:[5,10],exceptionalCurrent:[999,12]}}}};
assert.equal(equipmentDetailRows(invalid,'classic')[0].value,'18-48','Unverified or impossible bonus receipts do not color a fake contribution');
const all={...catalog[0],attributes:{attack:[9,40],defense:[2,4],maxHp:120,hpRegenMilli:200,classicAttackSpeedPoints:2,criticalRateBps:300,criticalDamageBps:2500,dropRateBonusBps:200},
  detail:{breakdown:{dropRateBonusBps:{base:100,natural:100,exceptionalCurrent:100},criticalRateBps:{base:200,natural:100,exceptionalCurrent:100}}}};
assert.deepEqual(equipmentDetailRows(all,'classic').map(r=>r.key),['attack','defense','maxHp','hpRegenMilli','classicAttackSpeedPoints','criticalRateBps','criticalDamageBps','dropRateBonusBps']);
assert.equal(equipmentDetailRows(all,'classic').at(-1).value,'+2%(+1%)','Percentage annotations contain exactly one plus');
assert.equal(equipmentDetailRows(all,'classic').find(r=>r.key==='hpRegenMilli').value,'0.2点/秒');
const unknown={...catalog[0],attack:null};assert.equal(equipmentDetailRows(unknown,'legacy')[0].value,'待确认');
assert.equal(detailEnhancementLevel({...base,detail:{enhancementLevel:-2}}),0);
for(const profile of ['legacy','classic'])for(const item of catalog){
  const before=JSON.stringify(item),sections=equipmentDetailSections(item,profile);
  assert.equal(JSON.stringify(item),before);assert.equal(sections.requiredLevel,null);
  assert.deepEqual(sections.additional,[],'Catalog items without validated rolls do not get sample bonuses');
}
const separated=equipmentDetailSections(ranged,'classic');
assert.deepEqual(separated.basic,[{key:'attack',label:'攻击',value:'6–35'}]);
assert.deepEqual(separated.additional,[{key:'attack',label:'攻击',value:'+3–+5'}]);
assert.deepEqual(equipmentDetailSections(invalid,'classic').additional,[]);
const reinforced=equipmentDetailSections(base,'classic');
assert.equal(reinforced.basic[0].value,'12–36');assert.equal(reinforced.additional[0].value,'+6–+12');
assert.equal(equipmentDetailSections(all,'classic').additional.find(r=>r.key==='dropRateBonusBps').value,'+1%');
assert.equal(equipmentDetailSections(all,'classic').basic.find(r=>r.key==='dropRateBonusBps').value,'+1%');
assert.equal(equipmentDetailSections({...base,requiredLevel:60},'classic').requiredLevel,60);
assert.equal(equipmentDetailSections({...base,requiredLevel:0},'classic').requiredLevel,0);
for(const requiredLevel of [-1,1.5,Infinity,NaN,'60'])assert.equal(equipmentDetailSections({...base,requiredLevel},'classic').requiredLevel,null);
console.log('PASS: real catalog/profile values, no mutations/fake rolls, reinforced exceptional contributions, ranges/percent/regen/multi-attribute/unknown states');
