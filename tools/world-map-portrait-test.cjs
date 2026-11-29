const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'assets/scripts/MengzhongWorldMap.ts'),'utf8');
const transpiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const sandbox={exports:{},require:()=>({})};
vm.runInNewContext(transpiled,sandbox);
const layout=sandbox.exports.worldMapPortraitLayout;
const data=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/mengzhong-world-map.json'),'utf8'));
const names=['试炼场','盟重省','蜈蚣洞','沃玛','祖玛','魔龙','石墓','火龙','迷失沙漠'];
assert.deepEqual(data.regions.filter(r=>r.visible).map(r=>r.name).sort(),names.sort());
const expectedOrder=['centipede-cave','stone-tomb','woma','zuma','demon-dragon','fire-dragon'];
assert.deepEqual(data.regions.filter(r=>expectedOrder.includes(r.id)).sort((a,b)=>a.plaqueRect[1]-b.plaqueRect[1]).map(r=>r.id),expectedOrder);
assert.deepEqual(data.regions.filter(r=>expectedOrder.includes(r.id)).sort((a,b)=>a.landmark[1]-b.landmark[1]).map(r=>r.id),expectedOrder);
const inside=sandbox.exports.MengzhongWorldMap.prototype.withinHitArea;
const mapPrototype=sandbox.exports.MengzhongWorldMap.prototype;
const currentRegion=data.regions.find(r=>r.id===data.current);
let selected='';
const currentTap={catalog:data,viewport:{},markers:[{region:currentRegion,node:{}}],contains:()=>true,select:id=>{selected=id;}};
mapPrototype.selectAt.call(currentTap,{});
assert.equal(selected,'','current location plaque must not open a destination');
mapPrototype.select.call({catalog:data},data.current);
for(const region of data.regions.filter(r=>r.visible)){
 const [x,y]=[region.landmark[0]*data.width,region.landmark[1]*data.height];
 const selected=data.regions.find(r=>r.visible&&inside(x,y,r.hitArea));
 assert.equal(selected?.id,region.id,'landmark selects its own region: '+region.id);
 if(region.enabled){assert.ok(region.targetScene);assert.equal(region.teleportCost.currency,'gold');assert.ok(Number.isSafeInteger(region.teleportCost.amount));} else assert.equal(region.targetScene,null);
}
const results=[];
for(const [width,height] of [[390,844],[320,568],[320,844],[1280,900],[844,390],[543,595],[815,893],[1630,1786],[640,360],[2560,1271],[3840,1907]]){
 const geometry=layout(width,height,data.portrait,data.regions,data.current);
 assert.equal(geometry.markers.length,9);
 assert(Math.abs(geometry.imageHeight-geometry.imageWidth*(data.portrait.map[3]-3)/data.portrait.map[2])<.001,'map and clouds keep their source aspect ratio after excluding the baked footer border');assert.equal(geometry.detailHeight,56,'shared bottom navigation height');
 assert(Math.abs(geometry.cardHeight-geometry.mapHeight-geometry.detailHeight)<.001,'footer follows the fitted map');
 assert(Math.abs(geometry.imageWidth-geometry.columnWidth)<.001,'map and chrome must have exactly the same width');
 assert(geometry.cardHeight<=height+.001,'one complete card fits the viewport');
 if(!geometry.scrollable)assert(geometry.imageHeight<=geometry.mapHeight+.001,'whole map visible');
 for(const marker of geometry.markers){
  assert(marker.fontSize>=14&&marker.hitHeight>=44&&marker.hitWidth>=44);
  assert(marker.x-marker.width/2>=-geometry.columnWidth/2&&marker.x+marker.width/2<=geometry.columnWidth/2,'plaque stays in portrait column: '+marker.id);
  const limit=Math.max(0,(geometry.imageHeight-geometry.mapHeight)/2);
  const pan=Math.max(-limit,Math.min(limit,-marker.y));
  assert(marker.y+pan-marker.hitHeight/2>=-geometry.mapHeight/2-.001&&marker.y+pan+marker.hitHeight/2<=geometry.mapHeight/2+.001,'tap target not reachable: '+marker.id);
 }
 const compact=geometry.columnWidth<300,descriptionWidth=geometry.columnWidth*(compact?.58:.38),font=Math.max(12,geometry.columnWidth*.032);
 for(const r of data.regions.filter(r=>r.visible)){
  const lines=sandbox.exports.worldMapDescriptionLines(r.shortDescription,Math.floor(descriptionWidth/font)).split('\n');
  assert(lines.every(line=>!/^[，、；：。！？]/.test(line)),r.id+' starts a line with punctuation');
  assert(lines.length<=2,r.id+' description exceeds two lines');
 }
 for(let i=0;i<geometry.markers.length;i++)for(let j=i+1;j<geometry.markers.length;j++){
  const a=geometry.markers[i],b=geometry.markers[j];
  assert(Math.abs(a.x-b.x)>=(a.hitWidth+b.hitWidth)/2||Math.abs(a.y-b.y)>=(a.hitHeight+b.hitHeight)/2,'unambiguous targets: '+a.id+' / '+b.id);
 }
 results.push({width,height,map:[geometry.imageWidth,geometry.imageHeight],tapTargets:geometry.markers.map(m=>({id:m.id,width:m.hitWidth,height:m.hitHeight,fontSize:m.fontSize}))});
}
const dir=path.join(root,'reports',data.revision);
fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'layout.json'),JSON.stringify({status:'pass',results},null,2));
console.log('PASS exact six-region order/art landmarks, native cloud aspect ratio, same-width footer, punctuation and >=44px disjoint/reachable targets at eleven viewport sizes');
