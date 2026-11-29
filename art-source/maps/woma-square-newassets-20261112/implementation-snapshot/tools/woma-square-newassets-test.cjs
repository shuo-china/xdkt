const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='woma-square-newassets-20261112',report=path.join(root,'reports',rev);
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),{parseMapCatalog,loadConfiguredMap}=require('../assets/scripts/MapCatalog.ts');
const map=read('assets/resources/data/maps/woma-temple.json'),reg=read(`art-source/maps/${rev}/registration.json`),original=read('assets/resources/data/original.json');
const before=read(`reports/${rev}/before/assets/resources/data/maps/woma-temple.json`),catalog=read('assets/resources/data/map-catalog.json'),beforeCat=read(`reports/${rev}/before/assets/resources/data/map-catalog.json`);
const b=new Battle(original,map),g=map.collisionGrid,n=g.rows*g.columns,cw=g.cellWidth,radius=.65;
const cell=p=>Math.floor((g.originY-p.y)/cw)*g.columns+Math.floor((p.x-g.originX)/cw);
const point=i=>({x:g.originX+(i%g.columns+.5)*cw,y:g.originY-(Math.floor(i/g.columns)+.5)*cw});
const neighbours=i=>[i-1,i+1,i-g.columns,i+g.columns].filter(j=>j>=0&&j<n&&Math.abs(j%g.columns-i%g.columns)<=1);
const tests=[];const test=(name,fn)=>{fn();tests.push(name);console.log('PASS',name)};
(async()=>{
const parsed=parseMapCatalog(catalog),loaded=await loadConfiguredMap(parsed,'womaTemple',async()=>map);
test('Woma selection loads the new real map and preserves all other maps and existing actor counts',()=>{
 assert.equal(loaded.map.revision,rev);assert.equal(loaded.definition.mode,'field');assert.equal(map.safeZone,false);
 assert.equal(catalog.defaultId,beforeCat.defaultId);assert.deepEqual(catalog.maps.filter(m=>m.id!=='womaTemple'),beforeCat.maps.filter(m=>m.id!=='womaTemple'));
 assert.equal(map.width,96);assert.equal(map.height,96);assert.equal(map.scene.floorChunks.length,36);assert.equal(map.scene.props.length,1565);
 assert.ok([...map.scene.floorChunks,...Object.values(map.scene.assets)].every(a=>a.texture.startsWith(`maps/${rev}/`)));
 for(const key of Object.keys(before).filter(k=>k.endsWith('Spawns')))assert.equal(map[key].length,before[key].length,key);
 assert.equal(b.enemyCount,4);assert.deepEqual(b.units.filter(u=>u.kind!=='hero').map(u=>u.kind).sort(),['flowerKissSpider','steelFangSpider','womaLeader','womaWarrior'].sort());
 for(const u of b.units)assert.ok(b.canOccupy(u.x,u.y,u.radius),`${u.kind}: ${u.x},${u.y},${u.radius}`);
});
let safe,seen,queue;
test('Real radius-.65 collision reaches both courts, peripheral clearings, every passage and all four monster spawns',()=>{
 safe=Uint8Array.from({length:n},(_,i)=>{const p=point(i);return b.canOccupy(p.x,p.y,radius)?1:0});
 const start=cell(map.heroSpawn);assert.equal(safe[start],1);seen=new Uint8Array(n);seen[start]=1;queue=[start];
 for(let head=0;head<queue.length;head++)for(const j of neighbours(queue[head]))if(!seen[j]&&safe[j]){seen[j]=1;queue.push(j)}
 assert.equal(queue.length,reg.bodyReachableCells);
 for(const p of [...reg.landmarks.map(z=>({...z.world,name:z.name})),...b.units])assert.ok(seen[cell(p)],p.name||p.kind);
 for(const [x,y] of [[-25,23],[30,2],[28,-29],[-48,0],[48,0],[0,-48],[0,48]])assert.equal(b.canOccupy(x,y,radius),false,`${x},${y}`);
 for(const f of reg.footprints)assert.equal(b.canOccupy(f.world.x,f.world.y,0),false,f.role);
 assert.ok(b.canOccupy(0,0,radius),'solid dry map centre');
});
let ticks=0,totalDistance=0;
test('Physical movement follows the connected dry land through all 16 regions without clipping props or ponds',()=>{
 const walk=new Battle(original,map),hero=walk.hero;walk.units=[hero];hero.radius=radius;
 for(const z of reg.landmarks){
  const start=cell(hero),goal=cell(z.world),parent=new Int32Array(n);parent.fill(-2);parent[start]=-1;const q=[start];
  for(let head=0;head<q.length&&parent[goal]===-2;head++)for(const j of neighbours(q[head]))if(parent[j]===-2&&safe[j]){parent[j]=q[head];q.push(j)}
  assert.notEqual(parent[goal],-2,z.name);const route=[];for(let i=goal;i!==start;i=parent[i])route.push(point(i));route.reverse();
  for(const p of route){for(let tries=0;tries<16&&Math.hypot(hero.x-p.x,hero.y-p.y)>.07;tries++){
   const x=hero.x,y=hero.y;walk.move(hero,{x:p.x-hero.x,y:p.y-hero.y},50);assert.ok(walk.canOccupy(hero.x,hero.y,radius));totalDistance+=Math.hypot(hero.x-x,hero.y-y);ticks++;
  }assert.ok(Math.hypot(hero.x-p.x,hero.y-p.y)<.12,z.name)}
 }
});
test('Restart preserves the configured map and roster; geometry does not modify combat values',()=>{
 const oldBattle=new Battle(original,before),current=new Battle(original,map);const fields=['unitId','hp','maxHp','radius','hurtRadius','speed','attrs'];
 for(const u of current.units){const prior=oldBattle.units.find(o=>o.kind===u.kind);for(const field of fields)assert.deepEqual(u[field],prior[field],`${u.kind}.${field}`)}
 current.restart();assert.deepEqual({x:current.hero.x,y:current.hero.y},map.heroSpawn);assert.equal(current.enemyCount,4);
});
const result={passed:true,tests,regions:reg.landmarks.length,bodyReachableCells:queue.length,physicalTicks:ticks,distanceWalked:totalDistance,monsters:4,radius};
fs.writeFileSync(path.join(report,'logic-tests.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});
