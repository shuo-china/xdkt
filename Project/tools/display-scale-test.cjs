const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const settings=require('../assets/scripts/DisplaySettings.ts'),{equipmentIconLayout}=require('../assets/scripts/EquipmentPresentation.ts');
const bag=require('../assets/resources/data/backpack-catalog.json'),multipliers=settings.DISPLAY_MULTIPLIERS;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const read=()=>({hero:settings.actorPixelDensity('hero'),monster:settings.actorPixelDensity('deer'),effect:settings.sceneEffectDensity(),preview:settings.previewPixelDensity(),drop:settings.dropEquipmentPixelDensity('outfit'),dropEffect:settings.dropEffectPixelDensity()});
const baseline=read();
close(baseline.hero,.28);close(baseline.monster,.28);close(baseline.effect,128/325);
close(baseline.preview,.58);close(baseline.drop,.38);close(baseline.dropEffect,.82);
close(settings.dropEquipmentPixelDensity('weapon'),.46);
for(const kind of ['outfit','bracelet','ring','necklace'])close(settings.dropEquipmentPixelDensity(kind),.38);
close(settings.PILLAR_LOCAL_SIZE*settings.dropEffectPixelDensity(),444.4);
const {lootMotion,LOOT_TIMING}=require('../assets/scripts/EquipmentDropModel.ts');
close(settings.relativeSceneScale(baseline.effect),1);
// Authored default trajectory remains intact, including phase boundaries.
// All world positions (not only the arc) must scale proportionally when tuned.
const start={x:-7,y:19},end={x:11,y:5},target={x:33,y:68};
for(const relative of [.5,1,1.1,2])for(const age of [0,.075,.15,.299,.3,.65,.8,.95,1.1]){
 const scale=p=>({x:p.x*relative,y:p.y*relative});
 const normal=lootMotion(age,false,start,end,target);
 const tuned=lootMotion(age,false,scale(start),scale(end),scale(target),settings.relativeSceneScale(baseline.effect*relative));
 close(tuned.x,normal.x*relative);close(tuned.y,normal.y*relative);
 close(tuned.scale,normal.scale);assert.equal(tuned.phase,normal.phase);assert.equal(tuned.done,normal.done);
}
close(lootMotion(LOOT_TIMING.land/2,false,start,end,target).y,(start.y+end.y)/2+38);
const saved={...multipliers};
try{
 for(const key of Object.keys(multipliers)){
  assert.equal(multipliers[key],1);
  for(const value of [0,-1,1.05,NaN,Infinity]){
   multipliers[key]=value;assert.throws(()=>settings.displayMultiplier(key),/one decimal place/);
  }
  for(const value of [.1,.9,1,1.1,2]){multipliers[key]=value;assert.equal(settings.displayMultiplier(key),value);}
  multipliers[key]=1;
 }
 // Actor tuning moves world art together, while an already-released pose keeps its density.
 multipliers.actors=1.1;const changed=read();
 for(const key of ['hero','monster','effect'])close(changed[key]/baseline[key],1.1);
 for(const key of ['hero','monster'])close(settings.sceneEffectDensity(baseline[key]),baseline.effect*baseline[key]/.26);
 for(const key of ['preview','drop','dropEffect'])close(changed[key],baseline[key]);multipliers.actors=1;
 for(const [knob,result] of [['characterPreview','preview'],['dropEquipment','drop'],['dropEffects','dropEffect']]){
  multipliers[knob]=1.1;const actual=read();for(const key of Object.keys(actual))close(actual[key],baseline[key]*(key===result?1.1:1));multipliers[knob]=1;
 }
 multipliers.dropEquipment=1.1;close(settings.dropEquipmentPixelDensity('weapon'),.46*1.1);multipliers.dropEquipment=1;
 // Every icon size and source-pixel centring correction follows the same inventory knob.
 for(const item of bag.items)for(const size of [112,124,210]){
  const original=equipmentIconLayout(item,bag.equipmentDisplay,size);
  multipliers.equipmentIcons=1.1;const actual=equipmentIconLayout(item,bag.equipmentDisplay,size);multipliers.equipmentIcons=1;
  close(actual.width,original.width*1.1);close(actual.height,original.height*1.1);
  close(actual.x,original.x*1.1);const baselineY=item.iconCanvasSize?0:-2;close(actual.y-baselineY,(original.y-baselineY)*1.1);assert.equal(actual.rotation,original.rotation);
 }
 assert.equal('layout' in bag,false);
 // BackpackPanel is now the owned non-equipment page; it does not control actor or equipment scale.
 assert.equal(fs.existsSync(path.resolve(__dirname,'../assets/resources/data/actor-scale-profiles.json')),false);
}finally{Object.assign(multipliers,saved);}
console.log('PASS: approved densities preserved; five independent one-decimal controls; invalid precision rejected; actor/effect following and frozen poses; all '+bag.items.length+' icons at three sizes');
