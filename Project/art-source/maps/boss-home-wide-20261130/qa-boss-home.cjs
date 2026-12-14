const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),root=process.cwd(),ts=require(path.join(root,'node_modules/typescript'));
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const get=x=>require(path.join(root,x)), read=x=>JSON.parse(fs.readFileSync(path.join(root,x),'utf8'));
const {MONSTER_TEMPLATES:t}=get('assets/scripts/MonsterTemplates.ts');
const {MAP_MONSTER_SPAWNS:rows,validateMapMonsterSpawns}=get('assets/scripts/MapMonsterSpawns.ts');
const {Battle}=get('assets/scripts/Battle.ts');
const {reachableGround,segmentFitsGrid}=get('assets/scripts/MapTerrain.ts');
const {parseMapCatalog,loadConfiguredMap,resolveMap}=get('assets/scripts/MapCatalog.ts');
const {approvedDisplayMap}=get('assets/scripts/MonsterRoster.ts');
const catalog=read('assets/resources/data/map-catalog.json');
const old=read('art-source/maps/boss-home-wide-20261130/before/assets/resources/data/map-catalog.json');
const data=read('assets/resources/data/original.json');
const preview=read('assets/resources/data/preview-map-catalog.json');
const proof=read('art-source/maps/boss-home-wide-20261130/receipt.json');
(async()=>{
 const publicCatalog=parseMapCatalog(catalog),qa=parseMapCatalog({...catalog,maps:[...catalog.maps,...preview.maps]},true);
 assert.deepEqual(publicCatalog,parseMapCatalog(old));
 assert.equal(resolveMap(publicCatalog,'bossHome').id,old.defaultId);
 assert.equal(resolveMap(qa,'bossHome').previewOnly,true);
 const map=approvedDisplayMap((await loadConfiguredMap(qa,'bossHome',r=>read('assets/resources/'+r+'.json'))).map);
 validateMapMonsterSpawns();
 assert.equal(rows.bossHome,undefined);
 assert.equal(proof.previewRoster.length,10);
 assert(proof.previewRoster.every(x=>t[x.monsterId]?.enabled&&t[x.monsterId]?.category==='boss'));
 assert(!map.areaSpawnKinds);
 const b=new Battle(data,map),hero=b.hero;
 assert.equal(b.units.length,11);
 assert(b.units.slice(1).every(u=>t[u.kind].category==='boss'&&b.canOccupy(u.x,u.y,u.radius)));
 assert.equal(new Set(b.units.slice(1).map(u=>JSON.stringify([u.origin.x,u.origin.y]))).size,10);
 const g=map.collisionGrid,points=proof.previewRoster.map(row=>row.location);
 const ground=reachableGround(map,1.25);
 for(const pt of points)assert(ground.contains(pt,1.25));
 assert(b.canOccupy(hero.x,hero.y,1.25));
 for(const p of [{x:0,y:21},{x:-32,y:0},{x:33,y:0},{x:0,y:-22},{x:83.5,y:55.5}])assert(!b.canOccupy(p.x,p.y,.54));
 assert(!segmentFitsGrid(g,{x:0,y:0},{x:0,y:42}));
 for(const tile of map.scene.floorChunks){
   const f=path.join(root,'assets/resources',tile.texture+'.png'), buf=fs.readFileSync(f);
   assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),tile.sha256);
   assert.equal(buf.readUInt32BE(16),tile.width);
   assert.equal(buf.readUInt32BE(20),tile.height);
 }
 // Preview traversal uses the genuine navigation, collision tests, and battle step. Keep encounter checks separate from the walking pass.
 const walk=new Battle(data,map);
 walk.units=walk.units.slice(0,1);
 const xy=(x,y)=>({x:(x/1536-.5)*168,y:(.5-y/1024)*112});
 const belt=[[455,280],[768,118],[1080,280],[1360,512],[1080,742],[768,909],[455,742],[165,512],[455,280]].map(p=>xy(...p));
 const route=belt.concat(points,[map.heroSpawn]);
 let steps=0;
 for(const p of route){
   walk.navigateTo(p);assert(walk.navigationPath.length);
   for(let i=0;i<3200&&walk.navigationPath.length;i++){
    walk.step();steps++;
    assert(walk.canOccupy(walk.hero.x,walk.hero.y,walk.hero.radius));
   }
   assert(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)<.75,JSON.stringify({p,hero:[walk.hero.x,walk.hero.y],path:walk.navigationPath}));
 }
 console.log(JSON.stringify({publicCatalogUnchanged:true,units:b.units.length-1,distinctBosses:new Set(b.units.slice(1).map(u=>u.kind)).size,normalMonsters:0,routeTargets:route.length,steps,heroRadius:hero.radius,chunks:map.scene.floorChunks.length}));
})().catch(e=>{console.error(e);process.exitCode=1})
