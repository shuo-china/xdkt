const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('E:/game/Project/node_modules/@playwright/test');
const R=__dirname,O=path.join(R,'native-spine');
async function main(){
 const dir='E:/CocosEditors/Creator/3.8.8/resources/resources/3d/engine/native/external/emscripten/spine/3.8',mod=require(path.join(dir,'spine.wasm.js'));
 const w=await(mod.default||mod)({wasmBinary:fs.readFileSync(path.join(dir,'spine.wasm'))});w.SpineWasmUtil.spineWasmInit();
 const data=w.SpineWasmUtil.createSpineSkeletonDataWithJson(fs.readFileSync(path.join(O,'RedSnakePixels.json'),'utf8'),fs.readFileSync(path.join(O,'RedSnakePixels.atlas'),'utf8'),['RedSnake.png'],['RedSnake.png']);assert(data);
 const inst=new w.SkeletonInstance(),sk=inst.initSkeleton(data);inst.setPremultipliedAlpha(false);inst.setUseTint(false);
 const source=JSON.parse(fs.readFileSync(path.join(O,'sampled-meshes.json'))),bounds=[Infinity,Infinity,-Infinity,-Infinity];let maxError=0,frames=0,idle;
 for(const [name,action]of Object.entries(source.actions))for(const frame of action.frames){
  sk.setToSetupPose();const e=inst.setAnimation(0,name==='hit'?'hurt':name,false);e.trackTime=frame.time;inst.updateAnimation(0);const model=inst.updateRenderData();
  const vertices=Buffer.from(w.HEAPU8.subarray(model.vPtr,model.vPtr+model.vCount*24)),allExpected=source.order.flatMap(id=>frame.meshes[id]),visibleExpected=source.order.filter(id=>frame.opacity[id]>.001).flatMap(id=>frame.meshes[id]),expected=model.vCount*2===allExpected.length?allExpected:visibleExpected;assert.equal(model.vCount*2,expected.length);
  for(let i=0;i<model.vCount;i++){const x=vertices.readFloatLE(i*24),y=vertices.readFloatLE(i*24+4);assert(Number.isFinite(x)&&Number.isFinite(y));maxError=Math.max(maxError,Math.abs(x-expected[i*2]),Math.abs(y-expected[i*2+1]));bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y)}frames++;
  if(name==='idle'&&frame.time===0)idle={vertices:vertices.toString('base64'),indices:Buffer.from(w.HEAPU8.subarray(model.iPtr,model.iPtr+model.iCount*2)).toString('base64'),count:model.iCount,bounds:[...bounds],texture:'data:image/png;base64,'+fs.readFileSync(path.join(O,'RedSnake.png')).toString('base64')};
 }
 assert(maxError<.02,'Native vertex mismatch '+maxError);
 // Use the established project calibration renderer for a real Spine/WebGL alpha measurement.
 const src=fs.readFileSync('E:/game/Demo/tools/monster-pixels.cjs','utf8');eval(src.slice(src.indexOf('async function render('),src.indexOf('function install(')));
 const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage();const rendered=await render(page,idle);await browser.close();fs.writeFileSync(path.join(O,'native-idle.png'),Buffer.from(rendered.image.split(',')[1],'base64'));
 const report={frames,maxVertexError:maxError,body:rendered.size,idleBounds:rendered.bounds,previewBounds:bounds,animations:['idle','walk','attack','hurt','die']};fs.writeFileSync(path.join(O,'validation.json'),JSON.stringify(report,null,2));console.log(report);inst.destroy();
}main().catch(e=>{console.error(e);process.exit(1)});
