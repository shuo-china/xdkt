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
const base={...catalog[0],name:'演示装备',attack:[20,56],detail:{enhancementLevel:3,breakdown:{attack:{base:[10,30],natural:[5,10],exceptionalCurrent:[5,10]}}}};
const row=equipmentDetailRows(base,'classic')[0];
assert.equal(row.value,'20(5)-56(10)');
assert.deepEqual(row.total,[20,56]);
assert.deepEqual(row.reinforcement,[5,16],'Only the base receives the 18% per level');
assert.deepEqual(row.natural,[5,10]);assert.deepEqual(row.exceptionalCurrent,row.natural);assert.equal(detailEnhancementLevel(base),3);
assert.deepEqual(row.parts.filter(p=>p.exceptional).map(p=>p.text),['(5)','(10)']);
const ranged={...base,attack:[9,40],detail:{breakdown:{attack:{base:[6,35],natural:[3,5],exceptionalCurrent:[3,5]}}}};
assert.equal(equipmentDetailRows(ranged,'classic')[0].value,'9(3)-40(5)');
const zero={...base,detail:{breakdown:{attack:{base:[20,56],natural:[0,0],exceptionalCurrent:[0,0]}}}};
assert.equal(equipmentDetailRows(zero,'classic')[0].value,'20-56');
const invalid={...base,detail:{breakdown:{attack:{base:[10,30],natural:[5,10],exceptionalCurrent:[999,12]}}}};
assert.equal(equipmentDetailRows(invalid,'classic')[0].value,'20-56','Unverified or impossible bonus receipts do not color a fake contribution');
const all={...catalog[0],attributes:{attack:[9,40],defense:[2,4],maxHp:120,hpRegenMilli:200,classicAttackSpeedPoints:2,criticalRateBps:300,criticalDamageBps:2500,dropRateBonusBps:200},
  detail:{breakdown:{dropRateBonusBps:{base:100,natural:100,exceptionalCurrent:100}}}};
assert.deepEqual(equipmentDetailRows(all,'classic').map(r=>r.key),['attack','defense','maxHp','hpRegenMilli','criticalRateBps','criticalDamageBps','classicAttackSpeedPoints','dropRateBonusBps']);
assert.deepEqual(equipmentDetailSections(all,'classic').basic.filter(r=>r.key.startsWith('critical')).map(r=>r.value),['+3.0%','+25.0%']);
assert.equal(equipmentDetailRows(all,'classic').at(-1).value,'+2%(1%)','Only the ordinary percentage uses a leading sign');
assert.equal(equipmentDetailRows(all,'classic').find(r=>r.key==='hpRegenMilli').value,'0.2点/秒');
const unknown={...catalog[0],attack:null};assert.equal(equipmentDetailRows(unknown,'legacy')[0].value,'待确认');
assert.equal(detailEnhancementLevel({...base,detail:{enhancementLevel:-2}}),0);
for(const profile of ['legacy','classic'])for(const item of catalog){
  const before=JSON.stringify(item),sections=equipmentDetailSections(item,profile);
  assert.equal(JSON.stringify(item),before);assert.equal(sections.requiredLevel,item.requiredLevel);
  assert.deepEqual(sections.additional,[],'Catalog items without validated rolls do not get sample bonuses');
}
const separated=equipmentDetailSections(ranged,'classic');
assert.deepEqual(separated.basic,[{key:'attack',label:'攻击',value:'6-35'}]);
assert.deepEqual(separated.additional,[{key:'attack',label:'攻击',value:'3-5'}]);
assert.deepEqual(equipmentDetailSections(invalid,'classic').additional,[]);
const reinforced=equipmentDetailSections(base,'classic');
assert.equal(reinforced.basic[0].value,'15-46');assert.equal(reinforced.additional[0].value,'5-10');
const woodSword=catalog.find(item=>item.name==='木剑');
const swordAtNine={...woodSword,attack:[3,17],detail:{enhancementLevel:9,breakdown:{attack:{base:[2,5],natural:[1,3],exceptionalCurrent:[1,3]}}}};
const swordDetail=equipmentDetailSections(swordAtNine,'legacy');
assert.deepEqual(swordDetail.basic,[{key:'attack',label:'攻击',value:'2-14',reinforcementBonus:9}]);
assert.deepEqual(swordDetail.additional,[{key:'attack',label:'攻击',value:'1-3'}]);
assert.equal(equipmentDetailSections(woodSword,'legacy').basic[0].reinforcementBonus,undefined);
assert.equal(equipmentDetailSections({...swordAtNine,kind:'ring'},'legacy').basic[0].reinforcementBonus,undefined);
assert.equal(equipmentDetailSections({...swordAtNine,detail:{enhancementLevel:9}},'legacy').basic[0].reinforcementBonus,undefined);
const oldBreakdown={base:[10,30],natural:[5,10],exceptionalCurrent:[6,12]};
const oldView={...base,detail:{breakdown:{attack:oldBreakdown}}};
assert.equal(equipmentDetailSections(oldView,'classic').additional[0].value,'5-10');
assert.equal(equipmentDetailSections(all,'classic').additional.find(r=>r.key==='dropRateBonusBps').value,'1%');
assert.equal(equipmentDetailSections(all,'classic').basic.find(r=>r.key==='dropRateBonusBps').value,'+1%');
assert.equal(equipmentDetailSections({...base,requiredLevel:60},'classic').requiredLevel,60);
assert.equal(equipmentDetailSections({...base,requiredLevel:0},'classic').requiredLevel,0);
for(const stone of require('../assets/resources/data/recovery-stones.json').items)
  assert.equal(equipmentDetailSections(stone,'classic').requiredLevel,null);
for(const requiredLevel of [-1,1.5,Infinity,NaN,'60'])assert.equal(equipmentDetailSections({...base,requiredLevel},'classic').requiredLevel,null);
console.log('PASS: real catalog/profile values, flat unsigned drop bonuses, ranges/percent/regen/multi-attribute/unknown states');

const {equipmentDetailContentLayout,equipmentDetailFooterButton,equipmentDetailModalLayout,equipmentDetailWidth,DETAIL_REFERENCE}=require('../assets/scripts/EquipmentDetailLayout.ts');
const {MODAL_PAPER,modalReferenceMetrics,footerActionLayout,RECYCLE_LAYOUT}=require('../assets/scripts/PopupPresentation.ts');
assert.equal(equipmentDetailWidth(),809);
assert.equal(DETAIL_REFERENCE.attributeWidth,676);
assert.equal(DETAIL_REFERENCE.hero.size,256);
assert.equal(DETAIL_REFERENCE.hero.x-DETAIL_REFERENCE.hero.size/2,-DETAIL_REFERENCE.attributeWidth/2,
  'The equipment frame and the lower attribute strips share the left edge');
const compact=equipmentDetailContentLayout(1,0),reference=equipmentDetailContentLayout(1,3);
assert.equal(compact.additionalVisible,false);assert.equal(compact.naturalHeight,649.5);
assert.equal(reference.additionalVisible,true);assert.equal(reference.naturalHeight,1027.5);
assert.equal(equipmentDetailContentLayout(1,1).naturalHeight,843.5);
assert.equal(equipmentDetailContentLayout(3,0).naturalHeight-compact.naturalHeight,184);
for(const [width,height] of [[320,464],[320,740],[390,740],[506.25,796]]){
  const pairedShort=equipmentDetailContentLayout(1,0,false,2),pairedLong=equipmentDetailContentLayout(8,8,false,2);
  for(const content of [compact,reference,equipmentDetailContentLayout(8,8),equipmentDetailContentLayout(8,3,true),pairedShort,pairedLong]){
    const layout=equipmentDetailModalLayout(width,height,1,content);
    const paired=content.actions===2;
    assert.ok(layout.panelWidth*layout.scale<=width*.78+1e-6,'The whole card fits the canvas');
    assert.ok(layout.closeSize*layout.scale>=44-1e-6);assert.ok(layout.actionHeight*layout.scale>=44-1e-6);
    assert.ok((layout.height+layout.closeSize+18)*layout.scale<=height-48+1e-6,'Entire assembly fits above navigation');
    const ref=modalReferenceMetrics(width,height),paperWidth=layout.panelWidth;
    assert.ok(layout.attributeViewportHeight>0);assert.ok(layout.height<=content.naturalHeight-content.footerHeight+layout.usedFooter+layout.padding.top+layout.padding.bottom+1e-6);
    assert.ok(Math.abs((layout.padding.top-paperWidth*MODAL_PAPER.top)*layout.scale-ref.topGap)<1e-6);
    assert.ok(Math.abs((layout.padding.bottom-paperWidth*MODAL_PAPER.bottom)*layout.scale-ref.bottomGap)<1e-6);
    const bodyWidth=layout.bodyWidth*layout.scale;
    const buttons=footerActionLayout(content.actions,bodyWidth,ref.unit,44.5,paired,equipmentDetailFooterButton(content.actions));
    if(paired){
      const single=equipmentDetailModalLayout(width,height,1,equipmentDetailContentLayout(1,content.additionalVisible?1:0));
      assert.equal(layout.panelWidth*layout.scale,single.panelWidth*single.scale);
      assert.equal(bodyWidth,single.bodyWidth*single.scale);
      assert.ok(!buttons.stacked&&buttons.gap>0&&2*buttons.hitWidth+buttons.gap<=bodyWidth+1e-6);
      assert.ok(buttons.faceWidth<RECYCLE_LAYOUT.buttonWidth*ref.unit&&buttons.faceHeight<RECYCLE_LAYOUT.buttonHeight*ref.unit);
      assert.ok(buttons.hitWidth>=44.5&&buttons.hitHeight>=44.5);
    }else{
      assert.ok(Math.abs(buttons.faceWidth-RECYCLE_LAYOUT.buttonWidth*ref.unit)<1e-6);
      assert.ok(Math.abs(buttons.faceHeight-RECYCLE_LAYOUT.buttonHeight*ref.unit)<1e-6);
    }
  }
}
const oneExceptional=equipmentDetailContentLayout(1,1,false,1,true);
const shortScreen=equipmentDetailModalLayout(320,490,1,oneExceptional,568);
assert.ok(shortScreen.attributeViewportHeight+1e-6>=oneExceptional.attributeHeight,
    'A short phone fits one basic and one exceptional row above the shared footer');
const plainOwned=equipmentDetailContentLayout(1,0,false,1,true);
const plainFooter=equipmentDetailModalLayout(390,844,1,plainOwned);
const exceptionalFooter=equipmentDetailModalLayout(390,844,1,oneExceptional);
assert.equal(plainFooter.usedFooter-plainFooter.lockFooter.faceHeight,75);
assert.equal(exceptionalFooter.usedFooter-exceptionalFooter.lockFooter.faceHeight,55);
const readOnly=equipmentDetailContentLayout(1,0,false,false);
for(const [width,height] of [[320,464],[390,740],[506.25,796]]){
  for(const actions of [1,2]){
    const owned=equipmentDetailContentLayout(1,3,false,actions,true);
    const layout=equipmentDetailModalLayout(width,height,1,owned);
    const {lockWidth,faceHeight,hitHeight,gap}=layout.lockFooter;
    const mainWidth=(layout.bodyWidth-lockWidth-actions*gap)/actions;
    assert.ok(lockWidth<mainWidth && gap>0);
    assert.ok(Math.min(lockWidth,mainWidth,hitHeight)*layout.scale>=44.5-1e-6);
    assert.ok(hitHeight>=faceHeight && layout.usedFooter>=hitHeight);
    assert.ok(layout.height*layout.scale<=height-48);
  }
}
const readOnlyLong=equipmentDetailContentLayout(8,8,false,false);
assert.equal(readOnly.naturalHeight,469.5);
assert.equal(readOnly.naturalHeight+compact.footerHeight,compact.naturalHeight);
for(const [content,screenHeight] of [[readOnly,844],[readOnlyLong,300]]){
  const layout=equipmentDetailModalLayout(390,screenHeight,1,content);
  const attributeTop=DETAIL_REFERENCE.attributeTop-DETAIL_REFERENCE.bodyTop;
  assert.ok(Math.abs(layout.height-layout.padding.top-attributeTop-layout.attributeViewportHeight-layout.padding.bottom)<1e-6);
  assert.ok(layout.closeSize*layout.scale>=44);
  if(content===readOnly)assert.ok(Math.abs(layout.attributeViewportHeight-content.attributeHeight)<1e-6);
  else assert.ok(layout.attributeViewportHeight<content.attributeHeight,'Long read-only detail still scrolls when needed');
}
console.log('PASS compact detail: empty section removed, exact reference row count, content height, small-screen overflow and safe controls');
