const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTERS,MONSTER_MOVE}=require('../assets/scripts/MonsterConfig.ts');
const root=path.resolve(__dirname,'..'),rev='demon-dragon-bladesman-installed-20261105',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const data=read('assets/resources/data/original.json'),map=read('assets/resources/data/maps/demon-dragon-wasteland.json'),reg=read(`art-source/monsters/${rev}/registration.json`),field=new Battle(data,map),spawn=reg.spawns[0];
assert.equal(field.enemyCount,1);assert.equal(field.units[1].kind,'demonDragonBladesman');assert.deepEqual(field.units[1].origin,spawn);
let pathSamples=0;for(let i=0;i<=100;i++){const t=i/100;assert(field.canOccupy(map.heroSpawn.x+(spawn.x-map.heroSpawn.x)*t,map.heroSpawn.y+(spawn.y-map.heroSpawn.y)*t,.65));pathSamples++;}
const fieldEvents=[],fieldStates=new Set();
for(let i=0;i<1200;i++){field.input={x:i<20?1:0,y:0};field.step();fieldStates.add(field.units[1].state);fieldEvents.push(...field.events.splice(0).map(e=>({...e,time:field.time})));if(fieldEvents.some(e=>e.type==='death'&&e.unit===1))break;}
assert(fieldStates.has('run')&&fieldStates.has('attack')&&fieldStates.has('die'));assert(field.hero.hp>0);assert(fieldEvents.some(e=>e.type==='hit'&&e.unit===1&&e.target===0));
const actualFieldCombat={time:field.time,states:[...fieldStates],heroHp:field.hero.hp,death:fieldEvents.find(e=>e.type==='death'&&e.unit===1),nativeInputTicks:20};
const ids=Object.values(MONSTERS).map(m=>m.unitId);assert.equal(new Set(ids).size,ids.length);assert.equal(MONSTER_MOVE.demonDragonBladesman,'walk');
const rosters={};for(const e of read('assets/resources/data/map-catalog.json').maps){const m=read('assets/resources/'+e.resource+'.json'),b=new Battle(data,m);if(e.id!=='demonDragonWasteland')assert(!b.units.some(u=>u.kind==='demonDragonBladesman'));if(e.mode==='safe')assert.equal(b.enemyCount,0);rosters[e.id]=b.units.slice(1).map(u=>u.kind);}
const isolated={...map,heroSpawn:{x:0,y:0},demonDragonBladesmanSpawns:[{x:1,y:0}],collisionGrid:undefined,obstacles:[],width:26,height:26};
const b=new Battle(data,isolated);b.hero.hp=b.hero.maxHp=100000;b.hero.alert=b.hero.chase=0;b.hero.searchTimer=1e9;b.attackRange=[0,0];b.units[1].target=0;b.units[1].alert=100;
const events=[];for(let i=0;i<50;i++){b.step();events.push(...b.events.splice(0).map(e=>({...e,time:b.time})));}
const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1&&e.target===0);assert(attack&&hit);assert.equal(hit.time-attack.time,400);assert(hit.amount>0);
b.restart();b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];const deaths=[],spawns=[];
for(let i=0;i<500&&deaths.length<2;i++){const u=b.units[1];b.hero.x=u.hp>0?u.x-1:u.origin.x-4;b.hero.y=u.y;b.hero.target=1;b.step();for(const e of b.events.splice(0)){if(e.type==='death'&&e.unit===1)deaths.push(b.time);if(e.type==='spawn'&&e.unit===1)spawns.push(b.time);}}
assert.equal(deaths.length,2);assert.equal(spawns[0]-deaths[0],5000);
const {loadRig,C}=require('./monster-hurt-build.cjs'),rig=loadRig(path.join(root,'assets/resources/spine/demon-dragon-bladesman/DemonDragonBladesmanPixels'));
assert.equal(rig.bones.length,32);assert.equal(rig.slots.length,15);assert.equal(rig.ikConstraints.length,2);assert(!rig.findAnimation('hurt'));
let poses=0,vertices=0,maxMirrorError=0,maxGripError=0;
const start=C.sample(rig,'idle',0),local={x:start.findBone('archer22').worldX,y:start.findBone('archer22').worldY};start.findBone('archer18').worldToLocal(local);
for(const a of rig.animations)for(let i=0;i<=Math.ceil(a.duration*60);i++){
 const sk=C.sample(rig,a.name,a.duration*i/Math.ceil(a.duration*60)),expected=[];
 const grip={...local};sk.findBone('archer18').localToWorld(grip);maxGripError=Math.max(maxGripError,Math.hypot(grip.x-sk.findBone('archer22').worldX,grip.y-sk.findBone('archer22').worldY));
 for(const slot of sk.drawOrder){const att=slot.getAttachment();if(!att)continue;const v=new Float32Array(att.worldVerticesLength);att.computeWorldVertices(slot,0,v.length,v,0,2);assert(v.every(Number.isFinite));expected.push(v);vertices+=v.length/2;}
 sk.scaleX=-1;sk.updateWorldTransform();let j=0;
 for(const slot of sk.drawOrder){const att=slot.getAttachment();if(!att)continue;const v=new Float32Array(att.worldVerticesLength);att.computeWorldVertices(slot,0,v.length,v,0,2);for(let n=0;n<v.length;n++)maxMirrorError=Math.max(maxMirrorError,Math.abs(v[n]-expected[j][n]*(n%2?1:-1)));j++;}poses+=2;
}
assert(maxMirrorError<.005,maxMirrorError);assert(maxGripError<.001,maxGripError);
const result={passed:true,spawn,pathSamples,actualFieldCombat,rosters,hitDelay:400,damage:hit.amount,deaths,spawns,poses,vertices,maxMirrorError,maxGripError,bones:32,slots:15,legIK:2,animations:rig.animations.map(a=>({name:a.name,duration:a.duration})),hurt:'flash only, no stun substitution'};
fs.writeFileSync(path.join(root,'reports',rev,'logic-validation.json'),JSON.stringify(result,null,2));console.log('PASS paths, all map rosters, hit/death/respawn, seven native clips and mirrors',JSON.stringify(result));
