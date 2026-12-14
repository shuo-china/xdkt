const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='forest-square-open-installed-20261112',report=path.join(root,'reports',rev);
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),{parseMapCatalog,loadConfiguredMap}=require('../assets/scripts/MapCatalog.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts');
const map=read('assets/resources/data/maps/square-forest.json'),reg=read(`art-source/maps/${rev}/registration.json`),data=read('assets/resources/data/original.json');
const g=map.collisionGrid,cw=g.cellWidth,n=g.rows*g.columns,b=new Battle(data,map),radius=.65;
const cell=p=>Math.floor((g.originY-p.y)/cw)*g.columns+Math.floor((p.x-g.originX)/cw);
const point=i=>({x:g.originX+(i%g.columns+.5)*cw,y:g.originY-(Math.floor(i/g.columns)+.5)*cw});
const tests=[];function test(name,fn){fn();tests.push(name);console.log('PASS',name)}
(async()=>{
const catalog=parseMapCatalog(read('assets/resources/data/map-catalog.json')),before=read(`reports/${rev}/before/map-catalog.json`),calls=[];
const loaded=await loadConfiguredMap(catalog,'squareForest',async resource=>{calls.push(resource);return map});
test('New safe map loads by catalog; all previous maps and the default are preserved',()=>{
 assert.deepEqual(catalog.maps.filter(m=>m.id!=='squareForest'),before.maps);assert.equal(catalog.defaultId,before.defaultId);
 assert.deepEqual(calls,['data/maps/square-forest']);assert.equal(loaded.definition.mode,'safe');assert.equal(loaded.map.id,'squareForest');
 assert.equal(b.units.length,1);assert.equal(b.enemyCount,0);assert.equal(map.safeZone,true);
 assert.equal(map.scene.floorChunks.length,16);assert.equal(map.scene.props.length,reg.props);
});
let safe,seen,queue;
test('The original .65-radius collision implementation reaches all 16 selected regions',()=>{
 safe=Uint8Array.from({length:n},(_,i)=>{const p=point(i);return b.canOccupy(p.x,p.y,radius)?1:0});
 const start=cell(map.heroSpawn);assert.equal(safe[start],1);seen=new Uint8Array(n);seen[start]=1;queue=[start];
 for(let head=0;head<queue.length;head++){
  const i=queue[head];for(const j of [i-1,i+1,i-g.columns,i+g.columns])
   if(j>=0&&j<n&&!seen[j]&&safe[j]&&Math.abs(j%g.columns-i%g.columns)<=1){seen[j]=1;queue.push(j)}
 }
 assert.equal(queue.length,reg.bodyReachableCells);
 for(const z of reg.landmarks){assert.ok(seen[cell(z.world)],z.name);assert.ok(b.canOccupy(z.world.x,z.world.y,radius),z.name)}
 for(const f of reg.footprints)assert.equal(b.canOccupy(f.world.x,f.world.y,0),false,f.role);
 for(const [x,y] of [[-18.3,17.7],[18.4,-17.5],[-32,0],[32,0],[0,-32],[0,32]])assert.equal(b.canOccupy(x,y,radius),false,`${x},${y}`);
});
let ticks=0;
test('A physical character walks through the authored regions without crossing a blocker',()=>{
 const walk=new Battle(data,map),hero=walk.hero;walk.units=[hero];hero.radius=radius;
 for(const z of reg.landmarks){
  const start=cell(hero),goal=cell(z.world),parent=new Int32Array(n);parent.fill(-2);parent[start]=-1;const q=[start];
  for(let head=0;head<q.length&&parent[goal]===-2;head++){
   const i=q[head];for(const j of [i-1,i+1,i-g.columns,i+g.columns])if(j>=0&&j<n&&parent[j]===-2&&safe[j]&&Math.abs(j%g.columns-i%g.columns)<=1){parent[j]=i;q.push(j)}
  }
  assert.notEqual(parent[goal],-2,z.name);const route=[];for(let i=goal;i!==start;i=parent[i])route.push(point(i));route.reverse();
  for(const p of route){
   for(let i=0;i<16&&Math.hypot(hero.x-p.x,hero.y-p.y)>.07;i++){walk.move(hero,{x:p.x-hero.x,y:p.y-hero.y},50);assert.ok(walk.canOccupy(hero.x,hero.y,radius));ticks++}
   assert.ok(Math.hypot(hero.x-p.x,hero.y-p.y)<.12,z.name);
  }
 }
});
test('Ten minutes in the empty map causes no combat, rewards, health loss or victory',()=>{
 const walk=new Battle(data,map),hp=walk.hero.hp;
 for(let i=0;i<12000;i++)walk.step();
 assert.equal(walk.time,600000);assert.equal(walk.enemyCount,0);assert.equal(walk.hero.hp,hp);assert.equal(walk.result,'playing');assert.equal(walk.kills,0);
 walk.restart();assert.deepEqual({x:walk.hero.x,y:walk.hero.y},map.heroSpawn);assert.equal(walk.enemyCount,0);
 const serialized=JSON.stringify(map);
 for(const option of read('assets/resources/data/monster-catalog.json').monsters){
  if(option.id!=='mixed'&&!option.spawnKey)continue;
  assert.equal(new Battle(data,mapForMonster(map,option)).enemyCount,0,option.id);
 }
 assert.equal(JSON.stringify(map),serialized);
});
const result={passed:true,tests,regions:reg.landmarks.length,physicalTicks:ticks,bodyReachableCells:queue.length,radius,emptySimulationMs:600000};
fs.writeFileSync(path.join(report,'logic-validation.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});
