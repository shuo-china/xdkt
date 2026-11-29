const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='centipede-cave-installed-20261104',report=path.join(root,'reports',rev),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),{MONSTERS}=require('../assets/scripts/MonsterConfig.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts'),{parseMapCatalog,loadConfiguredMap,resolveMap}=require('../assets/scripts/MapCatalog.ts');
const map=read('assets/resources/data/maps/centipede-cave.json'),source=read(`art-source/maps/${rev}/demo-source-map.json`),reg=read(`art-source/maps/${rev}/demo-registration.json`),data=read('assets/resources/data/original.json'),g=map.collisionGrid,b=new Battle(data,map),tests=[];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cell=p=>Math.floor((g.originY-p.y)/.5)*g.columns+Math.floor((p.x-g.originX)/.5),point=i=>({x:g.originX+(i%g.columns+.5)*.5,y:g.originY-(Math.floor(i/g.columns)+.5)*.5});
function test(name,fn){fn();tests.push(name);console.log('PASS',name)}
let safe,seen,queue,combat;
(async()=>{
test('Original cave scene, navigation, hero position and all five monster positions preserved',()=>{
 for(const k of Object.keys(source))if(!k.endsWith('Spawns'))assert.deepEqual(map[k],source[k],k);
 assert.deepEqual(map.scene,source.scene);assert.equal(map.scene.floorChunks.length,256);assert.equal(map.scene.props.length,1740);assert.equal(b.units.length,6);
 assert.deepEqual(b.units.slice(1).map(u=>u.kind).sort(),['evilCentipede','flowerKissSpider','giantWorm','giantWorm','steelFangSpider']);
 const points=d=>Object.entries(d).filter(([k,v])=>k.endsWith('Spawns')&&Array.isArray(v)).flatMap(([,v])=>v).map(p=>JSON.stringify(p)).sort();assert.deepEqual(points(map),points(source));
 for(const u of b.units.slice(1)){const m=MONSTERS[u.kind];assert.equal(u.hp,m.hp);assert.equal(u.attrs[3],m.attack);assert.equal(u.speed,m.speed)}
});
test('Radius .65 connects eighteen regions and cave spawns using unmodified Project collision',()=>{
 safe=Uint8Array.from({length:g.rows*g.columns},(_,i)=>{const p=point(i);return b.canOccupy(p.x,p.y,.65)?1:0});const start=cell(map.heroSpawn);assert.ok(safe[start]);seen=new Uint8Array(safe.length);queue=[start];seen[start]=1;
 for(let head=0;head<queue.length;head++){const i=queue[head];for(const j of [i-1,i+1,i-g.columns,i+g.columns])if(j>=0&&j<safe.length&&!seen[j]&&safe[j]&&Math.abs(j%g.columns-i%g.columns)<=1){seen[j]=1;queue.push(j)}}
 assert.equal(queue.length,reg.largestRadiusComponentCells);for(const z of reg.landmarks)assert.ok(seen[cell(z.world)],z.name);for(const u of b.units)assert.ok(seen[cell(u)]&&b.canOccupy(u.x,u.y,.65),u.kind);
 for(const s of reg.wallSegments)assert.ok(!b.canOccupy((s.a[0]+s.b[0])/2,(s.a[1]+s.b[1])/2,.65),s.role);
});
test('A physical character traverses every cave region with original movement code',()=>{
 const walk=new Battle(data,map),h=walk.hero;walk.units=[h];h.radius=.65;let ticks=0;
 for(const z of reg.landmarks){const start=cell(h),goal=cell(z.world),q=[start],parent=new Int32Array(safe.length);parent.fill(-2);parent[start]=-1;
  for(let head=0;head<q.length&&parent[goal]===-2;head++){const i=q[head];for(const j of [i-1,i+1,i-g.columns,i+g.columns])if(j>=0&&j<safe.length&&parent[j]===-2&&safe[j]&&Math.abs(j%g.columns-i%g.columns)<=1){parent[j]=i;q.push(j)}}
  assert.notEqual(parent[goal],-2,z.name);const route=[];for(let i=goal;i!==start;i=parent[i])route.push(point(i));route.reverse();
  for(const target of route){for(let i=0;i<12&&distance(h,target)>.08;i++){walk.move(h,{x:target.x-h.x,y:target.y-h.y},50);assert.ok(walk.canOccupy(h.x,h.y,.65));ticks++}assert.ok(distance(h,target)<.12,z.name)}
 }
 fs.writeFileSync(path.join(report,'navigation.json'),JSON.stringify({passed:true,radius:.65,zones:reg.landmarks.length,connectedCells:queue.length,physicalTicks:ticks},null,2));
});
test('Field roster preview retains authored positions and leaves the imported source immutable',()=>{
 const before=JSON.stringify(map),remixed=mapForMonster(map,{id:'evilCentipede',skeleton:'existing',spawnKey:'evilCentipedeSpawns'});assert.equal(remixed.evilCentipedeSpawns.length,5);assert.equal(JSON.stringify(map),before);assert.deepEqual(mapForMonster(map,{id:'mixed'}),map);
});
test('All four cave monster profiles die and respawn repeatedly with their original balance',()=>{
 const records=[];
 for(const kind of ['steelFangSpider','evilCentipede','flowerKissSpider','giantWorm']){
  const c=new Battle(data,map),target=c.units.find(u=>u.kind===kind);c.units=[c.hero,target];target.id=1;
  const p=reg.landmarks.find(z=>z.name==='center').world;Object.assign(target,{x:p.x,y:p.y,origin:{...p}});Object.assign(c.hero,{x:p.x-1,y:p.y});c.hero.hp=c.hero.maxHp=100000;c.attackRange=[1000,1000];
  const deaths=[],spawns=[],hits=[];
  for(let i=0;i<1800&&deaths.length<2;i++){
   const u=c.units[1];if(u.hp>0){c.hero.x=u.x-1;c.hero.y=u.y;c.hero.target=1}else{c.hero.x=u.origin.x-4;c.hero.y=u.origin.y}
   c.step();for(const e of c.events.splice(0)){if(e.type==='death'&&e.unit===1)deaths.push(c.time);if(e.type==='spawn'&&e.unit===1)spawns.push(c.time);if(e.type==='hit'&&e.unit===0)hits.push(c.time)}
  }
  assert.equal(deaths.length,2,kind);assert.ok(deaths[1]-deaths[0]>=5000);assert.ok(spawns.length>=1);assert.ok(c.canOccupy(c.hero.x,c.hero.y,c.hero.radius));records.push({kind,initialHP:MONSTERS[kind].hp,deaths,spawns});
 }
 combat=records;
});
const catalog=parseMapCatalog(read('assets/resources/data/map-catalog.json')),calls=[];
const loaded=await loadConfiguredMap(catalog,'centipedeCave',async resource=>{calls.push(resource);return map});assert.deepEqual(calls,['data/maps/centipede-cave']);assert.equal(loaded.definition.mode,'field');assert.equal(resolveMap(catalog,null).id,'noviceCamp');assert.equal(resolveMap(catalog,'unknown').id,'noviceCamp');
fs.writeFileSync(path.join(report,'logic-validation.json'),JSON.stringify({passed:true,tests,registeredMaps:catalog.maps.map(m=>m.id),onlySelectedMapLoaded:true,combat},null,2));console.log('PASS selected-only loading; forest stays default');
})().catch(e=>{console.error(e);process.exitCode=1});
