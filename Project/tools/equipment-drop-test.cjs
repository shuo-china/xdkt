const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EQUIPMENT_TIERS,equipmentTier,equipmentIconLayout,EquipmentDropSequence}=require('../assets/scripts/EquipmentPresentation.ts');
const {lootMotion,pillarMotes,LOOT_TIMING}=require('../assets/scripts/EquipmentDropModel.ts');
const catalog=require('../assets/resources/data/backpack-catalog.json'),items=catalog.items;
const tiers=Object.values(EQUIPMENT_TIERS);
assert.equal(tiers.length,9);
assert.equal(new Set(tiers.map(tier=>tier.frame)).size,9);
assert.equal(new Set(tiers.map(tier=>tier.color.join(','))).size,9);
assert.equal(new Set(tiers.map(tier=>tier.atlas.join(','))).size,9);
assert.deepEqual(items.filter(i=>equipmentTier(i).effect),items.filter(i=>['赤月','雷霆','战神','王者','天龙','特戒'].includes(i.tier)));
assert.ok(items.every(item=>equipmentTier(item)===EQUIPMENT_TIERS[item.tier==='特戒'?'王者':item.tier]));
for(const item of items){
 const g=equipmentIconLayout(item,catalog.equipmentDisplay),off=item.kind==='weapon'?(item.displayOffset??[0,0]):[0,0];
 const inset=item.iconCanvasSize?.76:1;
 const density=112/(item.iconCanvasSize??400)*inset;
 assert.deepEqual(g,{width:item.width*density,height:item.height*density,x:off[0]*density,y:(inset<1?0:-2)+off[1]*density,rotation:item.displayRotation||0});
}
const sequence=new EquipmentDropSequence(items),seen=new Set();
const kinds=['weapon','outfit','bracelet','ring','necklace'];
for(let i=0;i<90;i++){
 sequence.spawned(7);const item=sequence.died(7);assert.equal(item.kind,kinds[i%kinds.length]);
 assert.equal(sequence.died(7),null);seen.add(item.id);
}
assert.equal(seen.size,items.length);sequence.clear();assert.equal(sequence.died(7).id,items.find(i=>i.kind==='weapon').id);
const empty=new EquipmentDropSequence([]);assert.equal(empty.died(1),null);
const p={x:0,y:0},target={x:30,y:50};
assert.deepEqual(LOOT_TIMING,{land:.5,wait:1.2,collect:.5,collectStart:1.7,finish:2.2});
for(const [age,phase,done] of [[0,'fall',false],[.499,'fall',false],[.5,'ground',false],[1.699,'ground',false],[1.7,'collect',false],[2.199,'collect',false],[2.2,'collect',true]]){
 const pose=lootMotion(age,false,p,p,target);assert.equal(pose.phase,phase);assert.equal(pose.done,done);
 if(age<1.7)assert.equal(pose.scale,1,'No grow-on-spawn animation');
}
assert.equal(lootMotion(1.95,false,p,p,target).scale,.7);
for(let frame=0;frame<=66;frame++)assert.deepEqual(lootMotion(frame/30,false,p,p,target),lootMotion((frame*4)/120,false,p,p,target));
assert.equal(lootMotion(31,true,p,p,target).phase,'ground');
for(let i=0;i<930;i++){
 const t=i/30;assert.deepEqual(pillarMotes(t),pillarMotes((i*4)/120));assert.ok(pillarMotes(t).length<=18);
}
const a=pillarMotes(1),b=pillarMotes(1.1),shared=a.find(p=>b.some(q=>q.id===p.id));assert.ok(b.find(p=>p.id===shared.id).y>shared.y);
assert.deepEqual(pillarMotes(3,.5),[]);
const activeDrop=require('../art-source/effects/equipment-drop-active.json');
const source=require(path.resolve(__dirname,'..',activeDrop.source)),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex');
for(const receipt of source.receipts){assert.equal(hash(fs.readFileSync(path.resolve(__dirname,'..',receipt.runtime))),receipt.sha256);assert.equal(hash(fs.readFileSync(path.resolve(__dirname,'..',receipt.master))),receipt.sha256);}
console.log('PASS:',items.length,'Project layouts, sourced necklace quality, five-kind full drop sequence, respawn deduplication, timings, deterministic particles and original art');
