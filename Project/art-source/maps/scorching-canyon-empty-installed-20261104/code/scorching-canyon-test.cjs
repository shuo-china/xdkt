const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='scorching-canyon-empty-installed-20261104',report=path.join(root,'reports',rev),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTERS}=require('../assets/scripts/MonsterConfig.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts'),{parseMapCatalog,loadConfiguredMap,resolveMap}=require('../assets/scripts/MapCatalog.ts');
const map=read('assets/resources/data/maps/scorching-canyon.json'),source=read(`art-source/maps/${rev}/demo-source-map.json`),reg=read(`art-source/maps/${rev}/demo-registration.json`),data=read('assets/resources/data/original.json'),g=map.collisionGrid,b=new Battle(data,map),tests=[];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cell=p=>Math.floor((g.originY-p.y)/.5)*g.columns+Math.floor((p.x-g.originX)/.5),point=i=>({x:g.originX+(i%g.columns+.5)*.5,y:g.originY-(Math.floor(i/g.columns)+.5)*.5});
function test(name,fn){fn();tests.push(name);console.log('PASS',name)}
let safe,seen,queue,combat;
(async()=>{
test('Native canyon scene, navigation and hero position preserved; every monster spawn removed',()=>{
 for(const k of Object.keys(source))if(!k.endsWith('Spawns'))assert.deepEqual(map[k],source[k],k);else assert.deepEqual(map[k],[],k);
 assert.deepEqual(map.scene,source.scene);assert.equal(map.scene.floorChunks.length,237);assert.equal(map.scene.props.length,4209);assert.equal(b.units.length,1);
 assert.deepEqual(b.units.slice(1).map(u=>u.kind).sort(),[]);
 const points=d=>Object.entries(d).filter(([k,v])=>k.endsWith('Spawns')&&Array.isArray(v)).flatMap(([,v])=>v).map(p=>JSON.stringify(p)).sort();assert.deepEqual(points(map),[]);
 for(const u of b.units.slice(1)){const m=MONSTERS[u.kind];assert.equal(u.hp,m.hp);assert.equal(u.attrs[3],m.attack);assert.equal(u.speed,m.speed)}
});
test('Radius .65 connects all canyon regions using unmodified Project collision',()=>{
 safe=Uint8Array.from({length:g.rows*g.columns},(_,i)=>{const p=point(i);return b.canOccupy(p.x,p.y,.65)?1:0});const start=cell(map.heroSpawn);assert.ok(safe[start]);seen=new Uint8Array(safe.length);queue=[start];seen[start]=1;
 for(let head=0;head<queue.length;head++){const i=queue[head];for(const j of [i-1,i+1,i-g.columns,i+g.columns])if(j>=0&&j<safe.length&&!seen[j]&&safe[j]&&Math.abs(j%g.columns-i%g.columns)<=1){seen[j]=1;queue.push(j)}}
 assert.equal(queue.length,reg.largestRadiusComponentCells);for(const z of reg.landmarks)assert.ok(seen[cell(z.world)],z.name);for(const u of b.units)assert.ok(seen[cell(u)]&&b.canOccupy(u.x,u.y,.65),u.kind);
 for(const side of [-1,1]){assert.ok(!b.canOccupy(map.width/2*side,0,.65));assert.ok(!b.canOccupy(0,map.height/2*side,.65));}
});
test('A physical character traverses every canyon region with original movement code',()=>{
 const walk=new Battle(data,map),h=walk.hero;walk.units=[h];h.radius=.65;let ticks=0;
 for(const z of reg.landmarks){const start=cell(h),goal=cell(z.world),q=[start],parent=new Int32Array(safe.length);parent.fill(-2);parent[start]=-1;
  for(let head=0;head<q.length&&parent[goal]===-2;head++){const i=q[head];for(const j of [i-1,i+1,i-g.columns,i+g.columns])if(j>=0&&j<safe.length&&parent[j]===-2&&safe[j]&&Math.abs(j%g.columns-i%g.columns)<=1){parent[j]=i;q.push(j)}}
  assert.notEqual(parent[goal],-2,z.name);const route=[];for(let i=goal;i!==start;i=parent[i])route.push(point(i));route.reverse();
  for(const target of route){for(let i=0;i<12&&distance(h,target)>.08;i++){walk.move(h,{x:target.x-h.x,y:target.y-h.y},50);assert.ok(walk.canOccupy(h.x,h.y,.65));ticks++}assert.ok(distance(h,target)<.12,z.name)}
 }
 fs.writeFileSync(path.join(report,'navigation.json'),JSON.stringify({passed:true,radius:.65,zones:reg.landmarks.length,connectedCells:queue.length,physicalTicks:ticks},null,2));
});
test('Both accepted upper and lower routes remain traversable with the Project body',()=>{
 const routes=read(`art-source/maps/${rev}/demo-loop-routes.json`),lengths={};
 for(const [name,record] of Object.entries(routes)){
  const w=new Battle(data,map),h=w.hero;w.units=[h];h.radius=.65;Object.assign(h,point(record.route[0]));
  for(const index of record.route.slice(1)){
   const target=point(index);assert.ok(safe[index]);
   for(let n=0;n<12&&distance(h,target)>.08;n++)w.move(h,{x:target.x-h.x,y:target.y-h.y},50);
   assert.ok(w.canOccupy(h.x,h.y,.65));assert.ok(distance(h,target)<.12,name);
  }
  lengths[name]=(record.route.length-1)*g.cellWidth;
 }
 assert.ok(reg.nativeRightAngles);assert.ok(reg.roadRemoved);
 fs.writeFileSync(path.join(report,'loop-validation.json'),JSON.stringify({passed:true,lengths,nativeRightAngles:true,roadVisible:false},null,2));
});
test('Empty exploration runs ten minutes without monsters, damage or victory',()=>{
 const c=new Battle(data,map),hp=c.hero.hp;
 for(let i=0;i<12000;i++)c.step();
 assert.equal(c.time,600000);assert.equal(c.enemyCount,0);assert.equal(c.units.length,1);assert.equal(c.hero.hp,hp);assert.equal(c.result,'playing');assert.equal(c.kills,0);
 assert.ok(!c.events.some(e=>['hit','death','spawn','end'].includes(e.type)));
 c.restart();assert.equal(c.enemyCount,0);assert.equal(c.result,'playing');assert.deepEqual({x:c.hero.x,y:c.hero.y},source.heroSpawn);
 combat={time:600000,enemies:0,kills:0,hp,result:'playing'};
});
test('All existing roster previews remain empty when the map has no spawn points',()=>{
 const before=JSON.stringify(map);
 for(const option of read('assets/resources/data/monster-catalog.json').monsters){
  const d=mapForMonster(map,option),c=new Battle(data,d);assert.equal(c.enemyCount,0,option.id);
 }
 assert.equal(JSON.stringify(map),before);
});
const catalog=parseMapCatalog(read('assets/resources/data/map-catalog.json')),calls=[];
const loaded=await loadConfiguredMap(catalog,'scorchingCanyon',async resource=>{calls.push(resource);return map});assert.deepEqual(calls,['data/maps/scorching-canyon']);assert.equal(loaded.definition.mode,'safe');assert.equal(resolveMap(catalog,null).id,'noviceCamp');assert.equal(resolveMap(catalog,'unknown').id,'noviceCamp');
fs.writeFileSync(path.join(report,'logic-validation.json'),JSON.stringify({passed:true,tests,registeredMaps:catalog.maps.map(m=>m.id),onlySelectedMapLoaded:true,combat},null,2));console.log('PASS selected-only loading; forest stays default');
})().catch(e=>{console.error(e);process.exitCode=1});
