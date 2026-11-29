const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'assets/scripts/MengzhongWorldMap.ts'),'utf8');
const transpiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const sandbox={exports:{},require:()=>({})};
vm.runInNewContext(transpiled,sandbox);
const layout=sandbox.exports.worldMapPortraitLayout;
const data=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/mengzhong-world-map.json'),'utf8'));
const names=['森林试炼场','盟重省','蜈蚣洞','沃玛','祖玛','魔龙','石墓','火龙'];
assert.deepEqual(data.regions.filter(r=>r.visible).map(r=>r.name).sort(),names.sort());
const inside=sandbox.exports.MengzhongWorldMap.prototype.withinHitArea;
for(const region of data.regions.filter(r=>r.visible)){
 const [x,y]=[region.landmark[0]*data.width,region.landmark[1]*data.height];
 const selected=data.regions.find(r=>r.visible&&inside(x,y,r.hitArea));
 assert.equal(selected?.id,region.id,'landmark selects its own region: '+region.id);
 assert.equal(region.enabled,false);assert.equal(region.targetScene,null);
}
const results=[];
for(const [width,height] of [[390,844],[320,568],[320,844],[1280,900],[844,390]]){
 const geometry=layout(width,height,data.portrait,data.regions);
 assert.equal(geometry.markers.length,8);
 assert(Math.abs(geometry.imageWidth/geometry.imageHeight-data.portrait.map[2]/data.portrait.map[3])<1e-12,'landscape must keep aspect');
 assert(geometry.imageWidth<=geometry.columnWidth+.001&&geometry.imageHeight<=geometry.mapHeight+.001,'whole map visible');
 for(const marker of geometry.markers){
  assert(marker.fontSize>=14&&marker.hitHeight>=44&&marker.hitWidth>=44);
  assert(marker.x-marker.width/2>=-geometry.columnWidth/2&&marker.x+marker.width/2<=geometry.columnWidth/2,'plaque stays in portrait column: '+marker.id);
  assert(marker.y-marker.hitHeight/2>=-geometry.mapHeight/2&&marker.y+marker.hitHeight/2<=geometry.mapHeight/2,'tap target not clipped: '+marker.id);
 }
 for(let i=0;i<geometry.markers.length;i++)for(let j=i+1;j<geometry.markers.length;j++){
  const a=geometry.markers[i],b=geometry.markers[j];
  assert(Math.abs(a.x-b.x)>=(a.hitWidth+b.hitWidth)/2||Math.abs(a.y-b.y)>=(a.hitHeight+b.hitHeight)/2,'unambiguous targets: '+a.id+' / '+b.id);
 }
 results.push({width,height,map:[geometry.imageWidth,geometry.imageHeight],tapTargets:geometry.markers.map(m=>({id:m.id,width:m.hitWidth,height:m.hitHeight,fontSize:m.fontSize}))});
}
const dir=path.join(root,'reports/world-map-portrait-continent-20261113');
fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'layout.json'),JSON.stringify({status:'pass',results},null,2));
console.log('PASS full-map aspect, eight readable names, >=44px disjoint targets at five viewport sizes');
