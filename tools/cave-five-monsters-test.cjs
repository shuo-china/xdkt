const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTERS}=require('../assets/scripts/MonsterConfig.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts');
const root=path.resolve(__dirname,'..'),rev='centipede-cave-five-monsters-20261105',report=path.join(root,'reports',rev),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const map=read('assets/resources/data/maps/centipede-cave.json'),before=read(`reports/${rev}/before/assets/resources/data/maps/centipede-cave.json`),data=read('assets/resources/data/original.json'),catalog=read('assets/resources/data/monster-catalog.json');
const kinds=['blackMaggot','giantWorm','centipede','evilCentipede','scorpionSnake'];
for(const key of Object.keys(before))if(!key.endsWith('Spawns'))assert.deepEqual(map[key],before[key],key);
const points=m=>Object.entries(m).filter(([k,v])=>k.endsWith('Spawns')&&Array.isArray(v)).flatMap(([,v])=>v).map(JSON.stringify).sort();
assert.deepEqual(points(map),points(before));
const battle=new Battle(data,map);assert.deepEqual(battle.units.slice(1).map(u=>u.kind).sort(),[...kinds].sort());
const results=[];
for(const kind of kinds){
 assert.equal(map[kind+'Spawns'].length,1);assert(battle.canOccupy(map[kind+'Spawns'][0].x,map[kind+'Spawns'][0].y,MONSTERS[kind].radius));
 const original=JSON.stringify(map),preview=mapForMonster(map,catalog.monsters.find(m=>m.id===kind));assert.equal(JSON.stringify(map),original);assert.equal(preview[kind+'Spawns'].length,5);
 const isolated={...preview,heroSpawn:{x:0,y:0},width:26,height:26,obstacles:[],collisionGrid:undefined,[kind+'Spawns']:[{x:1,y:0}]};
 const b=new Battle(data,isolated);b.hero.hp=b.hero.maxHp=100000;b.hero.alert=0;b.hero.chase=0;b.hero.searchTimer=1e9;b.attackRange=[0,0];b.units[1].target=0;b.units[1].alert=100;
 const events=[];for(let i=0;i<50;i++){b.step();events.push(...b.events.splice(0).map(e=>({...e,time:b.time})));}
 const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1&&e.target===0);assert(attack&&hit,kind);assert.equal(hit.time-attack.time,400);assert(hit.amount>0);assert.equal(b.units[1].unitId,MONSTERS[kind].unitId);
 b.restart();b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];const deaths=[],spawns=[];
 for(let i=0;i<500&&deaths.length<2;i++){const u=b.units[1];b.hero.x=u.hp>0?u.x-1:u.origin.x-4;b.hero.y=u.y;b.hero.target=1;b.step();for(const e of b.events.splice(0)){if(e.type==='death'&&e.unit===1)deaths.push(b.time);if(e.type==='spawn'&&e.unit===1)spawns.push(b.time);}}
 assert.equal(deaths.length,2,kind);assert.equal(spawns[0]-deaths[0],5000);assert.equal(b.units[1].kind,kind);
 results.push({kind,hitDelay:hit.time-attack.time,damage:hit.amount,deaths,spawns});
}
for(const entry of read('assets/resources/data/map-catalog.json').maps.filter(m=>m.mode==='safe')){const safe=read('assets/resources/'+entry.resource+'.json');assert.equal(new Battle(data,safe).enemyCount,0);}
fs.writeFileSync(path.join(report,'logic-validation.json'),JSON.stringify({passed:true,geometryUnchanged:true,positionsUnchanged:5,defaultRoster:kinds,results},null,2));console.log('PASS: five species, original geometry/positions, 400ms attacks, damage, death/5s respawn, immutable preview and empty maps.');
