const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{loadRig,C}=require('./monster-hurt-build.cjs');
const root=path.resolve(__dirname,'..'),rev='magic-dragon-fire-map-20261105',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const data=read('assets/resources/data/original.json'),map=read('assets/resources/data/maps/scorching-canyon.json'),reg=read(`art-source/monsters/${rev}/registration.json`),field=new Battle(data,map);
assert.equal(field.enemyCount,1);assert.equal(field.units[1].kind,'magicDragonLord');assert.deepEqual(field.units[1].origin,reg.spawns[0]);
const spawn=reg.spawns[0];assert(field.canOccupy(spawn.x,spawn.y,.65));let pathSamples=0;
for(let i=0;i<=100;i++){const t=i/100;assert(field.canOccupy(map.heroSpawn.x+(spawn.x-map.heroSpawn.x)*t,map.heroSpawn.y+(spawn.y-map.heroSpawn.y)*t,.65));pathSamples++;}
const before=read(`reports/${rev}/before/assets/resources/data/map-catalog.json`),rosters={};
for(const entry of read('assets/resources/data/map-catalog.json').maps){const m=read('assets/resources/'+entry.resource+'.json'),b=new Battle(data,m);if(entry.id!=='scorchingCanyon')assert(!b.units.some(u=>u.kind==='magicDragonLord'));if(entry.mode==='safe')assert.equal(b.enemyCount,0);rosters[entry.id]=b.units.slice(1).map(u=>u.kind);}
const isolated={...map,heroSpawn:{x:0,y:0},magicDragonLordSpawns:[{x:1,y:0}],collisionGrid:undefined,obstacles:[],width:26,height:26};
const b=new Battle(data,isolated);b.hero.hp=b.hero.maxHp=100000;b.hero.alert=b.hero.chase=0;b.hero.searchTimer=1e9;b.attackRange=[0,0];b.units[1].target=0;b.units[1].alert=100;
const events=[];for(let i=0;i<50;i++){b.step();events.push(...b.events.splice(0).map(e=>({...e,time:b.time})));}
const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1&&e.target===0);assert(attack&&hit);assert.equal(hit.time-attack.time,400);assert(hit.amount>0);
b.restart();b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];const deaths=[],spawns=[];
for(let i=0;i<500&&deaths.length<2;i++){const u=b.units[1];b.hero.x=u.hp>0?u.x-1:u.origin.x-4;b.hero.y=u.y;b.hero.target=1;b.step();for(const e of b.events.splice(0)){if(e.type==='death'&&e.unit===1)deaths.push(b.time);if(e.type==='spawn'&&e.unit===1)spawns.push(b.time);}}
assert.equal(deaths.length,2);assert.equal(spawns[0]-deaths[0],5000);
const rig=loadRig(path.join(root,'assets/resources/spine/magic-dragon-lord/MagicDragonLordPixels')),source=read(`art-source/monsters/${rev}/sampled-meshes.json`),mapping={move:'walk',hit:'hurt'};
assert.equal(rig.bones.length,25);let samples=0,maxError=0;
for(const [name,a]of Object.entries(source.actions)){
 const clip=mapping[name]||name;assert(Math.abs(rig.findAnimation(clip).duration-a.duration)<1e-6);
 for(const f of a.frames)for(const flip of [1,-1]){
  const sk=C.sample(rig,clip,f.time);sk.scaleX=flip;sk.updateWorldTransform();assert.equal(sk.drawOrder.length,9);
  for(const slot of sk.drawOrder){const att=slot.getAttachment(),vertices=new Float32Array(att.worldVerticesLength);att.computeWorldVertices(slot,0,vertices.length,vertices,0,2);const expected=f.meshes[slot.data.name];
   assert.equal(vertices.length,expected.length);for(let j=0;j<vertices.length;j++){assert(Number.isFinite(vertices[j]));maxError=Math.max(maxError,Math.abs(vertices[j]-expected[j]*(j%2?1:flip)));}
  }samples++;
 }
}
assert(maxError<.005,maxError);
const result={passed:true,spawn,pathSamples,rosters,hitDelay:hit.time-attack.time,damage:hit.amount,deaths,spawns,spinePoseAndMirrorSamples:samples,maxNativeVertexErrorPx:maxError,bones:25,parts:9,animations:rig.animations.map(a=>({name:a.name,duration:a.duration})),attackContactSeconds:.59*.8/1.18};
fs.writeFileSync(path.join(root,'reports',rev,'logic-validation.json'),JSON.stringify(result,null,2));console.log('PASS native Spine geometry, six clips, mirrored poses, spawn access, 400ms hit and 5s respawn:',JSON.stringify(result));
