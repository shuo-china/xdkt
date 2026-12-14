const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {parseMapCatalog,resolveMap,loadConfiguredMap,mapUrl}=require('../assets/scripts/MapCatalog.ts');
const {Battle}=require('../assets/scripts/Battle.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts');
const root=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
(async()=>{
 const catalog=parseMapCatalog(read('assets/resources/data/map-catalog.json'));
 assert.equal(resolveMap(catalog,null).id,'noviceCamp');assert.equal(resolveMap(catalog,'unknown').id,'noviceCamp');
 assert.throws(()=>parseMapCatalog({...catalog,maps:[...catalog.maps,catalog.maps[0]]}));
 assert.throws(()=>parseMapCatalog({...catalog,defaultId:'missing'}));
 assert.throws(()=>mapUrl(catalog,'missing','http://localhost/'));
 const extended=parseMapCatalog({...catalog,maps:[...catalog.maps,{id:'futureMap',name:'后续新增地图',resource:'data/maps/future',mode:'field',description:'扩展验证'}]});
 assert.ok(catalog.maps.some(m=>m.id==='noviceCamp'));assert.equal(new Set(catalog.maps.map(m=>m.id)).size,catalog.maps.length);
 const calls=[],forest=read('assets/resources/data/maps/novice-camp.json'),source=JSON.stringify(forest);
 const selected=await loadConfiguredMap(extended,'futureMap',async resource=>{calls.push(resource);return forest});
 assert.deepEqual(calls,['data/maps/future']);assert.equal(selected.map.id,'futureMap');assert.equal(JSON.stringify(forest),source);
 const url=new URL(mapUrl(catalog,'noviceCamp','http://localhost/?monster=sheep&test=1'));assert.equal(url.searchParams.get('monster'),'sheep');assert.equal(url.searchParams.get('map'),'noviceCamp');
 const data=read('assets/resources/data/original.json'),battle=new Battle(data,forest),g=forest.collisionGrid;
 assert.equal(battle.units.length,9);assert.equal(battle.units.filter(u=>u.kind==='sheep').length,2);assert.ok(battle.units.every(u=>battle.canOccupy(u.x,u.y,.65)));
 const cell=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth);
 const start=cell(forest.heroSpawn),seen=new Set([start]),queue=[start],safe=new Map();
 for(let i=0;i<queue.length;i++){
  const id=queue[i],r=Math.floor(id/g.columns),c=id%g.columns;
  for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nc=c+dc,nr=r+dr,n=nr*g.columns+nc;if(nc<0||nr<0||nc>=g.columns||nr>=g.rows||seen.has(n)||g.passable[nr][nc]!=='1')continue;
   if(!safe.has(n))safe.set(n,battle.canOccupy(g.originX+(nc+.5)*g.cellWidth,g.originY-(nr+.5)*g.cellHeight,.65));
   if(safe.get(n)){seen.add(n);queue.push(n);}
  }
 }
 const landmarks=read('art-source/maps/forest-only-sheep-20261103/landmarks.json');
 for(const landmark of landmarks)assert.ok(seen.has(cell(landmark.world)),landmark.name);
 for(const unit of battle.units)assert.ok(seen.has(cell(unit)));
 assert.equal(battle.canOccupy(-96,96,.65),false);
 const remixed=mapForMonster(forest,{id:'sheep',skeleton:'sheep',spawnKey:'sheepSpawns'});assert.equal(remixed.sheepSpawns.length,8);assert.equal(JSON.stringify(forest),source);
 battle.hero.hp=battle.hero.maxHp=100000;battle.attackRange=[300,300];
 for(let i=0;i<900;i++)battle.step();
 assert.ok(battle.kills>0);assert.ok(battle.events.some(e=>e.type==='spawn'));assert.ok(battle.canOccupy(battle.hero.x,battle.hero.y,battle.hero.radius));
 const result={registeredMaps:catalog.maps.map(m=>m.id),futureMapWithoutLoaderChanges:true,onlySelectedMapLoaded:true,landmarksConnected:landmarks.length,radius:.65,connectedCells:seen.size,kills:battle.kills,time:battle.time};
 fs.writeFileSync(path.join(root,'reports/forest-only-sheep-20261103/logic-validation.json'),JSON.stringify(result,null,2));console.log('PASS',JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});
