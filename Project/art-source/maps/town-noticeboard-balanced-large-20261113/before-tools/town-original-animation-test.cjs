const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const{mapAnimationFrame}=require('../assets/scripts/MapSpriteAnimation.ts'),m=require('../assets/resources/data/maps/mengzhong.json');
for(const a of Object.values(m.scene.assets).filter(a=>a.animation)){
 assert(a.animation.frames.length<=6,'NPC timeline exceeds six frames');
 const d=a.animation.frames.map(f=>f.durationMs),total=d.reduce((a,b)=>a+b,0);let elapsed=0;
 for(let i=0;i<d.length;i++){assert.equal(mapAnimationFrame(d,elapsed),i);assert.equal(mapAnimationFrame(d,elapsed+d[i]-.001),i);for(const cycle of[-3,1,1000])assert.equal(mapAnimationFrame(d,elapsed+total*cycle),i);elapsed+=d[i]}
 assert.equal(mapAnimationFrame(d,total),0);assert.equal(mapAnimationFrame(d,-.001),d.length-1);assert.deepEqual(a.animation.anchor,[128,332.5]);
}
for(const d of[[],[0],[20,-1],[Infinity]])assert.throws(()=>mapAnimationFrame(d,0));assert.throws(()=>mapAnimationFrame([10],NaN));
const b=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../art-source/maps/town-original-art-animated-npcs-20261113/before/assets/resources/data/maps/mengzhong.json'),'utf8'));
if(['town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113'].includes(m.revision)){const approved=JSON.parse(fs.readFileSync(path.resolve(__dirname,m.revision==='town-noticeboard-dense-left-20261113'?'../../outputs/town-noticeboard-dense-left-20261113/map.json':m.revision==='town-ranking-board-20261113'?'../../outputs/town-ranking-board-20261113/map.json':m.revision==='town-road-soft-ponds-20261113'?'../../outputs/town-road-soft-ponds-20261113/map.json':'../../outputs/town-portal-crossroads-center-20261113/map.json'),'utf8'));assert.deepEqual(m.scene.props,approved.scene.props);assert.deepEqual(m.collisionGrid,approved.collisionGrid);assert.deepEqual(m.scene.props.filter(p=>p.editorId!=='portal'&&p.editorId!=='noticeboard'),b.scene.props.filter(p=>p.editorId!=='portal'));}else{assert.deepEqual(m.scene.props,b.scene.props);assert.deepEqual(m.collisionGrid,b.collisionGrid)}assert.deepEqual(m.approvedLayout,b.approvedLayout);
console.log('PASS all seven nonuniform animation timelines, wrap boundaries, invalid data and fixed world geometry');
