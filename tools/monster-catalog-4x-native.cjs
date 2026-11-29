const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {A,P,F,read,save}=require('./monster-catalog-4x.cjs'),{loadRig}=require('./monster-hurt-build.cjs');
(async()=>{
 const runtime='E:/CocosEditors/Creator/3.8.8/resources/resources/3d/engine/native/external/emscripten/spine/3.8',mod=require(path.join(runtime,'spine.wasm.js')),w=await(mod.default||mod)({wasmBinary:fs.readFileSync(path.join(runtime,'spine.wasm'))});w.SpineWasmUtil.spineWasmInit();
 const plan=read(path.join(A,'plan.json')),results=[];let poses=0,vertices=0,maxError=0;
 function make(m,where){const base=path.join(A,where,m.base),atlas=fs.readFileSync(base+'.atlas','utf8'),pages=[...atlas.matchAll(/^([^\r\n]+\.png)\r?\nsize:/gm)].map(x=>x[1]);let data;
  if(m.ext==='.json')data=w.SpineWasmUtil.createSpineSkeletonDataWithJson(fs.readFileSync(base+m.ext,'utf8'),atlas,pages,pages);
  else{const raw=fs.readFileSync(base+m.ext),ptr=w.SpineWasmUtil.createStoreMemory(raw.length);w.HEAPU8.set(raw,ptr);data=w.SpineWasmUtil.createSpineSkeletonDataWithBinary(raw.length,atlas,pages,pages);w.SpineWasmUtil.freeStoreMemory();}
  assert(data,m.id);const instance=new w.SkeletonInstance(),skeleton=instance.initSkeleton(data);instance.setPremultipliedAlpha(false);instance.setUseTint(false);return {instance,skeleton};
 }
 function sample(actor,name,t,sign){actor.skeleton.setToSetupPose();actor.skeleton.scaleX=sign;actor.skeleton.scaleY=1;actor.instance.setAnimation(0,name,false).trackTime=Math.fround(t);actor.instance.updateAnimation(0);const m=actor.instance.updateRenderData();return {count:m.vCount,raw:Buffer.from(w.HEAPU8.subarray(m.vPtr,m.vPtr+m.vCount*24))};}
 for(const m of plan.items){const old=make(m,'before'),next=make(m,'masters'),d=loadRig(path.join(A,'before',m.base));let count=0,total=0,error=0,worst;
  for(const a of d.animations)for(const sign of [1,-1])for(let i=0;i<=Math.ceil(a.duration*30);i++){
   const t=Math.min(a.duration,i/30),x=sample(old,a.name,t,sign),y=sample(next,a.name,t,sign);assert.equal(y.count,x.count,m.id+' '+a.name);
   for(let v=0;v<x.count;v++){const p=v*24,delta=Math.max(Math.abs(x.raw.readFloatLE(p)*F-y.raw.readFloatLE(p)),Math.abs(x.raw.readFloatLE(p+4)*F-y.raw.readFloatLE(p+4)));assert(Number.isFinite(delta));if(delta>error)worst={clip:a.name,t,sign,vertex:v,expected:[x.raw.readFloatLE(p)*F,x.raw.readFloatLE(p+4)*F],actual:[y.raw.readFloatLE(p),y.raw.readFloatLE(p+4)]};error=Math.max(error,delta);assert.equal(x.raw.readFloatLE(p+12),y.raw.readFloatLE(p+12));assert.equal(x.raw.readFloatLE(p+16),y.raw.readFloatLE(p+16));assert.equal(x.raw.readUInt32LE(p+8),y.raw.readUInt32LE(p+8));assert.equal(x.raw.readUInt32LE(p+20),y.raw.readUInt32LE(p+20));total++;}count++;
  }
  old.instance.destroy();next.instance.destroy();poses+=count;vertices+=total;maxError=Math.max(maxError,error);results.push({id:m.id,poses:count,vertices:total,maxError:error,worst,clips:d.animations.map(a=>({name:a.name,duration:a.duration})),bothDirections:true,uvAndColorsIdentical:true});console.log('Native comparison',m.id,count,error);
 }
 const maximumDisplayError=maxError*768/3250,passed=maximumDisplayError<.1;
 save(path.join(P,'native-validation.json'),{passed,runtime:'Cocos Creator 3.8.8 native Spine 3.8 WASM',poses,vertices,maxError,maximumDisplayError,displayTolerance:.1,results});assert(passed,'Native display error '+maximumDisplayError);
})().catch(e=>{console.error(e);process.exitCode=1;});
