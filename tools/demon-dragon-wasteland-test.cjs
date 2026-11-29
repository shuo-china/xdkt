// The empty-map contract was superseded by the approved bladesman roster.
if (require('../art-source/maps/demon-dragon-wasteland-active.json').rosterRevision === 'demon-dragon-bladesman-installed-20261105') { require('./demon-dragon-bladesman-test.cjs'); return; }
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),rev=JSON.parse(fs.readFileSync(path.join(root,'art-source/maps/demon-dragon-wasteland-active.json'),'utf8')).revision,report=path.join(root,'reports',rev);
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const map=read('assets/resources/data/maps/demon-dragon-wasteland.json'),reg=read(`art-source/maps/${rev}/demo-registration.json`),original=read('assets/resources/data/original.json');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts'),b=new Battle(original,map),g=map.collisionGrid,tests=[];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function test(name,fn){fn();tests.push(name);console.log('PASS',name)}
const point=i=>({x:g.originX+(i%g.columns+.5)*.5,y:g.originY-(Math.floor(i/g.columns)+.5)*.5});
const cell=p=>Math.floor((g.originY-p.y)/.5)*g.columns+Math.floor((p.x-g.originX)/.5);
const ref=p=>({x:p.x/map.width*1536+768,y:512-p.y/map.height*1024});
let safe,seen,queue;
const neighbors=i=>[i-1,i+1,i-g.columns,i+g.columns].filter(j=>j>=0&&j<g.rows*g.columns&&Math.abs(j%g.columns-i%g.columns)<=1);
function flood(start,blocked=()=>false){const vis=new Uint8Array(safe.length),q=[cell(start)];vis[q[0]]=1;for(let h=0;h<q.length;h++)for(const j of neighbors(q[h]))if(!vis[j]&&safe[j]&&!blocked(ref(point(j)))){vis[j]=1;q.push(j)}return {vis,q};}
test('Approved revision, original public map entry and empty exploration state',()=>{
 assert.equal(map.id,'demonDragonWasteland');assert.equal(map.revision,'demon-dragon-edge-thickness-20261105');assert.deepEqual([map.width,map.height],[336,224]);assert.ok(map.safeZone);assert.equal(b.enemyCount,0);assert.equal(b.units.length,1);assert.ok(b.canOccupy(b.hero.x,b.hero.y,.65));assert.equal(map.scene.props.length,reg.props);assert.equal(map.scene.floorChunks.length,reg.groundChunks);
});
test('Full .65-body connectivity reaches every design region',()=>{
 safe=Uint8Array.from({length:g.rows*g.columns},(_,i)=>{const p=point(i);return b.canOccupy(p.x,p.y,.65)?1:0});
 ({vis:seen,q:queue}=flood(map.heroSpawn));assert.equal(queue.length,reg.bodySafeComponents[0]);assert.equal(reg.bodySafeComponents.length,1);assert.ok(queue.length>90000);
 for(const z of reg.landmarks)assert.ok(seen[cell(z.world)],z.name);
});
test('Two independent routes: either connection may be blocked while the alternate remains usable',()=>{
 const a=reg.landmarks.find(z=>z.name==='southwest').world,c=reg.landmarks.find(z=>z.name==='red-tree').world;
 const inner=p=>p.x>=660&&p.x<=840&&p.y>=300&&p.y<=387;
 const outer=p=>p.x>=1200&&p.x<=1525&&p.y>=568&&p.y<=628;
 assert.ok(flood(a,inner).vis[cell(c)],'Outer route still reaches northeast when central neck is blocked');
 assert.ok(flood(a,outer).vis[cell(c)],'Inner route still reaches northeast when east return is blocked');
 assert.ok(!flood(a,p=>inner(p)||outer(p)).vis[cell(c)],'Both independent corridor cuts separate the two main regions');
});
test('Every outer and hole wall blocks the actual body, including the two sealed former exits',()=>{
 for(const p of reg.wallSamples)assert.ok(!b.canOccupy(p.world[0],p.world[1],.65),'wall '+JSON.stringify(p.ref));
 for(const p of reg.wallGrid||[])assert.ok(!b.canOccupy(p.world[0],p.world[1],.65),'Native grid rock base '+JSON.stringify(p.world));
 for(let x=-map.width/2;x<=map.width/2;x+=.5){assert.ok(!b.canOccupy(x,map.height/2,.65));assert.ok(!b.canOccupy(x,-map.height/2,.65))}
 for(let y=-map.height/2;y<=map.height/2;y+=.5){assert.ok(!b.canOccupy(-map.width/2,y,.65));assert.ok(!b.canOccupy(map.width/2,y,.65))}
 for(const p of reg.solids)assert.ok(!b.canOccupy(p[0],p[1],.65),'Solid landmark base');
});
function route(start,goal){const first=cell(start),last=cell(goal),parent=new Int32Array(safe.length);parent.fill(-2);parent[first]=-1;const q=[first];for(let h=0;h<q.length&&parent[last]===-2;h++)for(const j of neighbors(q[h]))if(parent[j]===-2&&safe[j]){parent[j]=q[h];q.push(j)}assert.notEqual(parent[last],-2);const out=[];for(let i=last;i!==first;i=parent[i])out.push(point(i));return out.reverse();}
let bodyTicks=0,loopDistance=0;const routes=[];
test('Physical character movement completes the full loop and all side clearings',()=>{
 const walk=new Battle(original,map);walk.hero.radius=.65;
 for(const z of [...reg.loopCheckpoints,...reg.landmarks]){
  const points=route(walk.hero,z.world);routes.push({name:z.name||'loop',distance:points.length*.5});
  if(!z.name)loopDistance+=points.length*.5;
  for(const target of points){for(let i=0;i<24&&distance(walk.hero,target)>.08;i++){walk.move(walk.hero,{x:target.x-walk.hero.x,y:target.y-walk.hero.y},50);assert.ok(walk.canOccupy(walk.hero.x,walk.hero.y,.65));bodyTicks++}assert.ok(distance(walk.hero,target)<.13)}
  assert.ok(distance(walk.hero,z.world)<.15);
 }
});
test('All saved or explicit monster choices stay empty; ten minutes and restart remain stable',()=>{
 for(const choice of read('assets/resources/data/monster-catalog.json').monsters){const m=mapForMonster(map,choice);assert.equal(new Battle(original,m).enemyCount,0,choice.id);for(const [k,v]of Object.entries(m))if(k.endsWith('Spawns'))assert.deepEqual(v,[],k)}
 const idle=new Battle(original,map),hp=idle.hero.hp;for(let i=0;i<12000;i++)idle.step();assert.equal(idle.time,600000);assert.equal(idle.result,'playing');assert.equal(idle.hero.hp,hp);assert.equal(idle.enemyCount,0);assert.equal(idle.kills,0);idle.restart();assert.deepEqual({x:idle.hero.x,y:idle.hero.y},map.heroSpawn);assert.equal(idle.time,0);
});
fs.writeFileSync(path.join(report,'logic-tests.json'),JSON.stringify({passed:true,tests,bodyRadius:.65,connectedCells:queue.length,bodyMovementTicks:bodyTicks,loopDistanceWorld:loopDistance,wallSamples:reg.wallSamples.length,regions:reg.landmarks.length,routes,emptyDurationMs:600000},null,2));
console.log(JSON.stringify({passed:tests.length,connectedCells:queue.length,loopDistance,bodyTicks}));

(async()=>{const {parseMapCatalog,loadConfiguredMap,resolveMap}=require('../assets/scripts/MapCatalog.ts');const cat=parseMapCatalog(read('assets/resources/data/map-catalog.json')),calls=[];const selected=await loadConfiguredMap(cat,'demonDragonWasteland',async r=>{calls.push(r);return map});assert.equal(selected.definition.mode,'safe');assert.deepEqual(calls,['data/maps/demon-dragon-wasteland']);assert.equal(resolveMap(cat,null).id,'noviceCamp');assert.equal(resolveMap(cat,'unknown').id,'noviceCamp');assert.deepEqual(map,read(`art-source/maps/${rev}/demo-source-map.json`));console.log('PASS selected-only Project loader, safe mode and unchanged source');})().catch(e=>{console.error(e);process.exitCode=1});
