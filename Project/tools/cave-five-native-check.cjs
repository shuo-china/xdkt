const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),art=path.join(root,'art-source/monsters/centipede-cave-five-monsters-20261105');
async function main(){
 const dir='E:/CocosEditors/Creator/3.8.8/resources/resources/3d/engine/native/external/emscripten/spine/3.8',mod=require(path.join(dir,'spine.wasm.js'));
 const w=await(mod.default||mod)({wasmBinary:fs.readFileSync(path.join(dir,'spine.wasm'))});w.SpineWasmUtil.spineWasmInit();const reports=[];
 for(const [slug,base,source] of [['black-maggot','BlackMaggot','E:/game/outputs/black-maggot-20261103/native-spine'],['centipede','Centipede',path.join(art,'centipede')]]){
  const runtime=path.join(root,'assets/resources/spine',slug),model=JSON.parse(fs.readFileSync(path.join(source,'sampled-meshes.json'),'utf8'));
  const data=w.SpineWasmUtil.createSpineSkeletonDataWithJson(fs.readFileSync(path.join(runtime,base+'Pixels.json'),'utf8'),fs.readFileSync(path.join(runtime,base+'Pixels.atlas'),'utf8'),[base+'.png'],[base+'.png']);assert(data);
  const inst=new w.SkeletonInstance(),sk=inst.initSkeleton(data);inst.setPremultipliedAlpha(false);inst.setUseTint(false);
  let maxError=0,frames=0;const bounds=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [name,action] of Object.entries(model.actions))for(const f of action.frames){
   sk.setToSetupPose();const e=inst.setAnimation(0,name==='hit'?'hurt':name,false);e.trackTime=f.time;inst.updateAnimation(0);const render=inst.updateRenderData();
   const vertices=Buffer.from(w.HEAPU8.subarray(render.vPtr,render.vPtr+render.vCount*24)),expected=model.order.flatMap(id=>f.meshes[id]);assert.equal(render.vCount*2,expected.length);
   for(let i=0;i<render.vCount;i++){const x=vertices.readFloatLE(i*24),y=vertices.readFloatLE(i*24+4);assert(Number.isFinite(x+y));maxError=Math.max(maxError,Math.abs(x-expected[2*i]),Math.abs(y-expected[2*i+1]));bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);}frames++;
  }
  assert(maxError<.02);reports.push({slug,frames,maxVertexError:maxError,bounds});inst.destroy();
 }
 const pixelsFile=path.join(root,'assets/resources/data/monster-pixels.json'),pixels=JSON.parse(fs.readFileSync(pixelsFile,'utf8'));
 pixels.monsters.centipede.previewBounds=reports.find(x=>x.slug==='centipede').bounds;
 fs.writeFileSync(pixelsFile,JSON.stringify(pixels,null,2)+'\n');
 fs.writeFileSync(path.join(root,'reports/centipede-cave-five-monsters-20261105/native-validation.json'),JSON.stringify(reports,null,2));console.log(reports);
}main().catch(e=>{console.error(e);process.exit(1)});
