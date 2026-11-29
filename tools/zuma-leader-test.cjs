const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTERS}=require('../assets/scripts/MonsterConfig.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts');
const {loadRig,C}=require('./monster-hurt-build.cjs'),root=path.resolve(__dirname,'..'),rev='zuma-leader-claw-v4-installed-20261105',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const data=read('assets/resources/data/original.json'),catalog=read('assets/resources/data/monster-catalog.json'),option=catalog.monsters.find(x=>x.id==='zumaLeader');assert(option);
const source=read('assets/resources/data/maps/novice-camp.json'),before=JSON.stringify(source),map=mapForMonster(source,option);assert.equal(JSON.stringify(source),before);assert.equal(new Battle(data,map).units.slice(1).every(u=>u.kind==='zumaLeader'),true);
const isolated={...map,width:26,height:26,heroSpawn:{x:0,y:0},obstacles:[],collisionGrid:undefined,zumaLeaderSpawns:[{x:1,y:0}]};
const b=new Battle(data,isolated);b.hero.hp=b.hero.maxHp=100000;b.hero.alert=b.hero.chase=0;b.hero.searchTimer=1e9;b.attackRange=[0,0];b.units[1].target=0;b.units[1].alert=100;
const events=[];for(let i=0;i<50;i++){b.step();events.push(...b.events.splice(0).map(e=>({...e,time:b.time})));}
const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1&&e.target===0);assert(attack&&hit);assert.equal(hit.time-attack.time,400);assert(hit.amount>0);
b.restart();b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];const deaths=[],spawns=[];
for(let i=0;i<500&&deaths.length<2;i++){const u=b.units[1];b.hero.x=u.hp>0?u.x-1:u.origin.x-4;b.hero.y=u.y;b.hero.target=1;b.step();for(const e of b.events.splice(0)){if(e.type==='death'&&e.unit===1)deaths.push(b.time);if(e.type==='spawn'&&e.unit===1)spawns.push(b.time);}}
assert.equal(deaths.length,2);assert.equal(spawns[0]-deaths[0],5000);
const normalMaps={};for(const entry of read('assets/resources/data/map-catalog.json').maps){const m=read('assets/resources/'+entry.resource+'.json'),battle=new Battle(data,m);assert(!battle.units.some(u=>u.kind==='zumaLeader'));if(entry.mode==='safe')assert.equal(battle.enemyCount,0);normalMaps[entry.id]=battle.enemyCount;}
const rig=loadRig(path.join(root,'assets/resources/spine/zuma-leader/ZumaLeaderPixels')),regions=read(`art-source/monsters/${rev}/regions.json`),clips={Idle:['idle',.8],Move:['walk',.6],Attack:['attack',.8],Hit:['hurt',.22]};
let samples=0,maxError=0;for(const [action,[clip,duration]]of Object.entries(clips)){
 assert(Math.abs(rig.findAnimation(clip).duration-duration)<1e-7);
 const expected=regions.filter(x=>x.action===action);
 for(let i=0;i<expected.length;i++){
  const q=expected[i],sk=C.sample(rig,clip,(i+.25)*duration/expected.length),slot=sk.drawOrder[0],a=slot.getAttachment();assert.equal(a.name,q.name);
  const v=new Float32Array(8);a.computeWorldVertices(slot.bone,v,0,2);const box=[Math.min(v[0],v[2],v[4],v[6]),Math.min(v[1],v[3],v[5],v[7]),Math.max(v[0],v[2],v[4],v[6]),Math.max(v[1],v[3],v[5],v[7])],want=[q.box[0]-400,694-q.box[3],q.box[2]-400,694-q.box[1]];
  maxError=Math.max(maxError,...box.map((n,j)=>Math.abs(n-want[j])));samples++;
 }
}
assert(maxError<.001);assert.equal(samples,44);assert(rig.findAnimation('die'));
fs.writeFileSync(path.join(root,'reports',rev,'logic-validation.json'),JSON.stringify({passed:true,hitDelay:hit.time-attack.time,damage:hit.amount,deaths,spawns,normalMaps,spineFrames:samples,maxVertexError:maxError,durations:clips,deathFallback:'approved hit pose held, then existing game fade'},null,2));
console.log('PASS actual Spine runtime: 44 poses, coordinates/durations; 400ms hit, death/5s respawn, unchanged map rosters.');
