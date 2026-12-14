const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const O=path.resolve(__dirname,'..'),P=path.resolve(O,'../../..'),R=path.join(P,'assets/resources'),out=path.resolve(P,'../outputs',path.basename(O));
const ts=require(path.join(P,'node_modules/typescript')),sharp=require('sharp');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const use=k=>require(path.join(P,'assets/scripts',k+'.ts')),read=k=>require(path.join(R,k+'.json'));
const {Battle}=use('core/Battle'),{reachableGround,canPlayerStandAt,segmentFitsGrid}=use('core/MapTerrain');
const {MONSTER_TEMPLATES}=use('core/MonsterTemplates'),{approvedDisplayMap}=use('core/MonsterRoster');
const {parseMapCatalog,loadConfiguredMap,resolveMap}=use('MapCatalog');
const {MAP_MONSTER_SPAWNS}=use('core/MapMonsterSpawns');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const json=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const old=require('../before/boss-home.json'),info=require('../art-register.json'),m=read('data/maps/boss-home-tomb');
const definitions=read('data/map-catalog'),preview=read('data/preview-map-catalog');
const normal=parseMapCatalog(definitions),test=parseMapCatalog({...definitions,maps:[...definitions.maps,...preview.maps]},true);
const layout=({id,name,revision,scene,collisionGrid,...m})=>{const {sourceWidth,sourceHeight,displayScale}=scene;const {passable,...grid}=collisionGrid;return {...m,sourceWidth,sourceHeight,displayScale,grid}};
async function check(){
 assert.equal(m.id,'bossHomeTomb');
 const crypt=require('../before/boss-home-tomb.json');
 assert.equal(m.revision,info.revision);
 assert.deepEqual(layout(m),layout(old));
 assert.deepEqual(layout(m),layout(crypt));
 assert.equal(m.scene.registrySha256,info.geometry.visualContourSha256);
 assert.deepEqual(m.collisionGrid.passable,require(path.join(out,'work/passable.json')));
 assert.equal(crypto.createHash('sha256').update(m.collisionGrid.passable.join('')).digest('hex'),info.geometry.collisionSha256);
 const gate=crypt.scene.props.filter(o=>o.assetId==='gate');
 assert.equal(m.scene.props.length,2);
 assert.deepEqual(m.scene.props,gate.map(p=>({...p,layer:'rear',depth:Math.floor(p.y-p.width*.325)})));
 assert.deepEqual(Object.keys(m.scene.assets),['gate']);
 assert.equal(m.scene.assets.gate.sha256,crypt.scene.assets.gate.sha256);
 for(const [i,line] of crypt.collisionGrid.passable.entries()){
  for(let x=0;x<line.length;x++)if(line[x]==='1')assert.equal(m.collisionGrid.passable[i][x],'1');
 }
 assert.deepEqual(preview,require('../before/preview-map-catalog.json'));
 for(const t of [...crypt.scene.floorChunks,...Object.values(crypt.scene.assets)])assert.equal(sha(path.join(R,t.texture+'.png')),t.sha256);
 assert.deepEqual(read('data/maps/boss-home'),old);
 assert.deepEqual(resolveMap(test,old.id),require('../before/preview-map-catalog.json').maps.find(v=>v.id===old.id));
 assert.equal(sha(path.join(O,'before/boss-home.png')),sha(path.join(R,'art/combat-minimap/boss-home.png')));
 const forestTex=new Set([...old.scene.floorChunks,...Object.values(old.scene.assets)].map(t=>t.texture));
 for(const t of [...old.scene.floorChunks,...Object.values(old.scene.assets)])assert.equal(sha(path.join(R,t.texture+'.png')),t.sha256);
 for(const t of [...m.scene.floorChunks,...Object.values(m.scene.assets)])assert(!forestTex.has(t.texture));
 assert.equal(resolveMap(normal,m.id).id,normal.defaultId);assert.equal(resolveMap(test,m.id).previewOnly,true);assert.equal(MAP_MONSTER_SPAWNS[m.id],undefined);
 const fingerprint=new Set();
 for(const t of [...m.scene.floorChunks,...Object.values(m.scene.assets)]){
   const p=path.join(R,t.texture+'.png'),header=fs.readFileSync(p);
   assert.equal(sha(p),t.sha256);assert.deepEqual([header.readUInt32BE(16),header.readUInt32BE(20)],[t.width,t.height]);
   const uid=JSON.parse(fs.readFileSync(p+'.meta')).uuid;assert(!fingerprint.has(uid));fingerprint.add(uid);
 }
 const data=read('data/original'),map=approvedDisplayMap((await loadConfiguredMap(test,m.id,read)).map);
 const battle=new Battle(data,map),h=battle.hero,bosses=battle.units.slice(1),locations=bosses.map(u=>({x:u.origin.x,y:u.origin.y}));
 assert.equal(bosses.length,10);
 for(const u of bosses){
  assert.equal(MONSTER_TEMPLATES[u.kind].category,'boss');assert(battle.canOccupy(u.x,u.y,u.radius));
  assert(old[u.kind+'Spawns'].some(p=>p.x===u.origin.x&&p.y===u.origin.y))
 }
 const ground=reachableGround(map,h.radius),wide=reachableGround(map,1.25);
 for(const p of locations)assert(wide.contains(p,1.25));
 const g=m.collisionGrid;let standable=0;
 for(let y=0;y<g.rows;y++)for(let x=0;x<g.columns;x++){
   const p={x:g.originX+(x+.5)*g.cellWidth,y:g.originY-(y+.5)*g.cellHeight};
   if(canPlayerStandAt(m,p.x,p.y,h.radius)){standable++;assert(ground.contains(p,h.radius));}
 }
 assert.equal(standable,ground.count);
 for(const [x,y] of [[0,21],[-32,0],[33,0],[0,-22],[83.5,55.5]])assert(!battle.canOccupy(x,y,h.radius));
 assert(!segmentFitsGrid(g,{x:0,y:0},{x:0,y:42}));
 const belt=[[455,280],[768,118],[1080,280],[1360,512],[1080,742],[768,909],[455,742],[165,512],[455,280]].map(([x,y])=>({x:(x/1536-.5)*168,y:(.5-y/1024)*112}));
 const points=[...belt,...locations,m.heroSpawn];
 const walk=new Battle(data,map);walk.units=walk.units.slice(0,1);
 let steps=0;
 for(const p of points){
   walk.navigateTo(p);assert(walk.navigationPath.length);
   for(let i=0;i<3200&&walk.navigationPath.length;i++){
    walk.step();steps++;assert(walk.canOccupy(walk.hero.x,walk.hero.y,walk.hero.radius))
   }
   assert(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)<.75,JSON.stringify(p));
 }
 const report={map:m.revision,baseline:crypt.revision,forest:old.revision,forestAssetsVerified:forestTex.size,layoutAndSpawnsUnchanged:true,collisionRebuilt:true,restored:info.geometry.fullyPavedRestored,previewOnly:true,cells:g.columns*g.rows,cover:info.groundPixelsVerified,
  walkable:info.geometry.groundCells,heroRadius:h.radius,standable,connected:ground.count,bosses:bosses.length,kinds:new Set(bosses.map(u=>u.kind)).size,
  contourSha256:m.scene.registrySha256,blockedHoles:4,props:m.scene.props.length,stamps:info.geometry.details,textureChecks:fingerprint.size,waypoints:points.length,steps};
 console.log(report);json(path.join(out,'navigation.json'),report);json(path.join(out,'targets.json'),points);
 const dir=path.join(out,'walk');fs.mkdirSync(dir,{recursive:true});
 const W=g.columns*4,H=g.rows*4;
 const mapPNG=path.join(dir,'map.png');await sharp(path.join(out,'full.png')).resize(W,H).png({compressionLevel:9,adaptiveFiltering:true}).toFile(mapPNG);
 const solid=Buffer.from(g.passable.join('').split('').map(v=>v==='1'?0:255)),solidPNG=path.join(dir,'solid.png');
 await sharp(solid,{raw:{width:g.columns,height:g.rows,channels:1}}).resize(W,H,{kernel:'nearest'}).toColourspace('b-w').png().toFile(solidPNG);
 const props={},objects=[],sizes={};
 for(const [key,a] of Object.entries(m.scene.assets).filter(([k])=>m.scene.props.some(p=>p.assetId===k&&p.layer!=='rear'))){
  const file=key+'.png',p=path.join(dir,file);const target=Math.min(a.width,Math.ceil(.8*Math.max(...m.scene.props.filter(v=>v.assetId===key).map(v=>v.width))));
  sizes[key]=await sharp(path.join(R,a.texture+'.png')).resize(target).png({compressionLevel:9,adaptiveFiltering:true}).toFile(p);
  props[key]={image:file,sha256:sha(p),solid:false,occupant_policy:'y_sort'};
 }
 for(const [idx,p] of m.scene.props.filter(p=>p.layer!=='rear').entries()){
  const a=sizes[p.assetId];
  objects.push({id:'item'+idx,prop:p.assetId,x:p.x*.4,y:p.y*.4,scale:p.width*.4/a.width,anchor_px:[a.width*p.pivot[0],a.height*p.pivot[1]],sortY:p.depth*.4,flip_x:p.flipX,layer:'props',solid:false,occlusion:'tall',occupant_policy:'y_sort'});
 }
 const convert=p=>[(p.x+84)*16,(56-p.y)*16],anchors={};
 points.slice(0,8).concat(locations).forEach((p,i)=>{const point=convert(p).map(t=>Math.floor(t/4)*4+2);anchors[(i<8?'loop_':'boss_')+(i<8?i+1:i-7)]={point,slots:[point]}});
 const bundle={schema:'generate2dmap.map_bundle.v2',id:m.revision,name:'BOSS之家·四象古墓',world:{width:W,height:H,unit:'px'},tile_size:4,
  layers:[{name:'terrain',kind:'image',image:'map.png',sha256:sha(mapPNG)},{name:'props',kind:'objects'}],props,objects,
  collision:{actorRadius:h.radius*16,ySquash:1},material_map:{image:'solid.png',sha256:sha(solidPNG),materials:{ground:{class:'decor',index:0},solid:{class:'solid',index:255}}},
  spawns:[{id:'hero',x:convert(m.heroSpawn)[0],y:convert(m.heroSpawn)[1]}],anchors,portals:[],interactions:[],art_source:'existing'};
 json(path.join(dir,'map-bundle.json'),bundle)
}
check().catch(e=>{console.error(e);process.exitCode=1})
