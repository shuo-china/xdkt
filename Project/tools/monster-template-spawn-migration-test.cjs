const fs=require('fs'),path=require('path'),ts=require('typescript'),Module=require('module'),assert=require('node:assert/strict');
const compilerOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2015};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions}).outputText,f);
const src=path.resolve(__dirname,'../assets/scripts/Battle.ts'),old=new Module(src,module);old.filename=src;old.paths=module.paths;old._compile(ts.transpileModule(fs.readFileSync(path.join(__dirname,'fixtures/monster-config-migration-20261117/assets/scripts/Battle.ts'),'utf8'),{compilerOptions}).outputText,src);
const {Battle}=require(src),{MONSTER_TEMPLATES:T,validateMonsterTemplates}=require('../assets/scripts/MonsterTemplates.ts'),{MAP_MONSTER_SPAWNS:S,validateMapMonsterSpawns,applyConfiguredMonsterSpawns}=require('../assets/scripts/MapMonsterSpawns.ts'),data=require('../assets/resources/data/original.json');
const laterPreview={fireLizard:[619220,18000,[79,103],490,2250],templeGuard:[619221,18000,[79,103],550,2250],
    giantScytheSpider:[619222,23000,[84,108],600,2250],dragonMoth:[619210,11500,[56,78],1000,2320]};
for(const profile of ['legacy','classic']){const map={id:profile==='classic'?'attributeTrial':'probe',width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],obstacles:[],seed:1},a=new old.exports.Battle(data,map,profile),b=new Battle(data,map,profile);for(const kind of [...Object.keys(T),'wolf','hero']){if(laterPreview[kind]){
 const u=b.create(1,kind,{x:2,y:0});
 assert.deepEqual([u.unitId,u.hp,u.attackRange,u.skill.delayTime,u.skill.delayTime+u.skill.reloadTime],laterPreview[kind]);
 continue;
}if(kind==='niumoGuard'){
 const unit=b.create(1,kind,{x:2,y:0});
 assert.deepEqual([unit.unitId,unit.skill.id,unit.skill.bullets,unit.hp,unit.attackRange,unit.skill.reloadTime],[619043,619043,[61904301],845,[24,34],1770]);
 continue;
}const expected=a.create(1,kind,{x:2,y:0});
if(kind==='niutoumo'){expected.hp=expected.maxHp=expected.attrs[4]=805;expected.attrs[3]=23;expected.attackRange=[23,33];expected.skill.delayTime=700;expected.skill.reloadTime=2160-expected.skill.delayTime;}
// Apply the approved combat changes to the historical fixture before comparing units.
if(kind==='fireDragonGod'){expected.speed=expected.attrs[5]=0;expected.radius=1.5;expected.skill.range=170;}
if(kind==='zumaLeader'){
 expected.hp=expected.maxHp=expected.attrs[4]=6500;expected.attrs[3]=45;expected.attackRange=[45,85];
 expected.skill.delayTime=400;expected.skill.reloadTime=1400;
}
if(kind==='whiteBoar')expected.hp=expected.maxHp=expected.attrs[4]=1400;
if(kind==='deer'){expected.skill.range=24;expected.skill.reloadTime=3500-expected.skill.delayTime;}
if(kind==='niumoKing'){expected.hp=expected.maxHp=expected.attrs[4]=3000;expected.attrs[3]=32;expected.attackRange=[32,64];expected.skill.reloadTime=2000-expected.skill.delayTime;}
if(kind==='womaLeader')expected.hp=expected.maxHp=expected.attrs[4]=4500;
if(kind==='huangquanLeader'){expected.hp=expected.maxHp=expected.attrs[4]=6500;expected.skill.reloadTime=1400;}
if(kind==='magicDragonLord'){expected.hp=expected.maxHp=expected.attrs[4]=9000;expected.attrs[3]=60;expected.attackRange=[60,120];}
assert.deepEqual(b.create(1,kind,{x:2,y:0}),expected,kind);}}
// These slots keep the save keys written before their boss species changed.
const renamedSlots={
 'lostDesert|corpseKing|-40.875|10.875':'niumoKing',
 'lostDesert|corpseKing|-21.875|8.875':'niumoKing',
 'squareForest|corpseKing|23.875|21.125':'evilCentipede',
 'squareForest|corpseKing|-23.375|-23.125':'evilCentipede',
 'centipedeCave|evilCentipede|25.625|22.375':'corpseKing',
 'centipedeCave|evilCentipede|6.875|21.125':'corpseKing',
};
// The authored map files retain these five historical coordinates. The live table moved
// the encounters while keeping those coordinates in the saved identity.
const relocatedNormals = {
 'squareForest|sheep|-18.375|-2.625': {x:-9.625,y:-8.875},
 'squareForest|sheep|7.125|-16.125': {x:-3.625,y:-5.625},
 'squareForest|deer|0.875|5.875': {x:13.625,y:.875},
 'centipedeCave|steelFangSpiderNew|-11.875|-25.625': {x:.875,y:-12.125},
 'centipedeCave|scorpion|-32.875|-40.625': {x:-8.375,y:13.875},
};
const meadow={deer:{x:-10.25,y:-4.25},sheep:{x:5.75,y:-4.25}};
const fireAnchors={
 fireLizard:[{x:-115.25,y:3.25},{x:-106.25,y:-5.25},{x:-84.25,y:-40.25}],
 templeGuard:[{x:-119.75,y:15.25}],giantScytheSpider:[{x:-103.75,y:3.25}],
 fireDragonGod:[{x:-88.25,y:-43.25},{x:-24.5,y:50.5},{x:85.5,y:-3.5},{x:-79.5,y:35.5}],
};
const mothPoints=[{x:-106.75,y:-52.25},{x:-82.25,y:-53.25},{x:-95.75,y:-39.25}];
for(const m of require('../assets/resources/data/map-catalog.json').maps.filter(x=>x.mode==='field')){
 const source=require('../assets/resources/'+m.resource+'.json'),next=applyConfiguredMonsterSpawns({...source,id:m.id});
 const anchors=new Set(S[m.id].map(row=>row.spawnId));
 for(const kind of Object.keys(T).filter(k=>T[k].enabled)){
  const retained=(next[kind+'Spawns']||[]).filter(p=>anchors.has(p.spawnId));
  const expected=m.id==='scorchingCanyon' ? (fireAnchors[kind]??[]) : m.id==='demonDragonWasteland'&&kind==='dragonMoth'?mothPoints :
   (source[kind+'Spawns']||[]).map(p=>relocatedNormals[[m.id,kind,p.x,p.y].join('|')] ?? p);
  if(m.id==='squareForest'&&meadow[kind])expected.push(meadow[kind]);
  assert.deepEqual(retained.map(({spawnId,...p})=>p),expected);
 }
 for(const row of S[m.id]){
  if(renamedSlots[row.spawnId]){
   assert.equal(row.monsterId,renamedSlots[row.spawnId]);
   assert.equal(row.mapId,row.spawnId.split('|')[0]);
  }else if(row.populationMode==='starterMeadow'){
   assert.equal(row.spawnId,'squareForest|'+row.monsterId+'|starter-extra');
   assert.deepEqual(row.location,meadow[row.monsterId]);
  }else if(relocatedNormals[row.spawnId]){
   assert.equal(row.spawnId.split('|')[1],row.monsterId);
   assert.deepEqual(row.location,relocatedNormals[row.spawnId]);
  }else if(row.monsterId==='fireDragonGod'){
   assert.equal(row.spawnId,[m.id,row.monsterId,row.location.x,row.location.y-2].join('|'));
  }else if(row.monsterId==='dragonMoth'){
   const index=mothPoints.findIndex(p=>p.x===row.location.x&&p.y===row.location.y);assert(index>=0);
   assert.equal(row.spawnId,m.id+'|dragonMoth|fixed|'+index);
  }else{
   const original=row.monsterId==='zumaLeader'?'huangquanLeader':row.monsterId;
   assert.equal(row.spawnId,[m.id,original,row.location.x,row.location.y].join('|'));
  }
 }
}
for(const mutate of [t=>t.deer.hp=NaN,t=>t.deer.attackRange=[5,1],t=>t.deer.speed=-1,t=>t.deer.attackIntervalMs=1]){let t=structuredClone(T);mutate(t);assert.throws(()=>validateMonsterTemplates(t));}
for(const mutate of [r=>r.count=2,r=>r.respawn.delayMs=0.5,r=>r.respawn.jitterMs=1,r=>r.respawn.persist=false,r=>r.location.x=NaN,r=>r.monsterId='womaWarrior']){let s=structuredClone(S);mutate(Object.values(s)[0][0]);assert.throws(()=>validateMapMonsterSpawns(s));}
const moved=structuredClone(S),row=Object.values(moved)[0][0];row.location.x+=1;validateMapMonsterSpawns(moved);
console.log('PASS historical and new create results; configured map geometry and keys agree; invalid fields rejected; stable ID permits location edits');

const {mapForMonster}=require('../assets/scripts/MonsterRoster.ts');
const testMap={id:'squareForest',width:40,height:40,heroSpawn:{x:0,y:0},wolfSpawns:[],deerSpawns:[{x:2,y:0,spawnId:'squareForest|deer|2|0'}],obstacles:[],seed:1};
const single=mapForMonster(testMap,{id:'sheep',spawnKey:'sheepSpawns',skeleton:'fixture'});
assert.deepEqual(single.sheepSpawns,[{x:2,y:0}]);
assert.deepEqual(mapForMonster(testMap,{id:'mixed'}).deerSpawns,testMap.deerSpawns);
assert.deepEqual(testMap.deerSpawns,[{x:2,y:0,spawnId:'squareForest|deer|2|0'}]);
console.log('PASS single-kind debug strips original spawn identity; mixed and authoritative source preserve it');
