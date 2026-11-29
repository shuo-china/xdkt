const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {R,A,P,ACTIONS,read,save}=require('./monster-five-actions.cjs'),{loadRig}=require('./monster-hurt-build.cjs');
(async()=>{
 const runtime='E:/CocosEditors/Creator/3.8.8/resources/resources/3d/engine/native/external/emscripten/spine/3.8',mod=require(path.join(runtime,'spine.wasm.js'));
 const w=await(mod.default||mod)({wasmBinary:fs.readFileSync(path.join(runtime,'spine.wasm'))});w.SpineWasmUtil.spineWasmInit();
 function make(base,ext){const atlas=fs.readFileSync(base+'.atlas','utf8'),pages=[...atlas.matchAll(/^([^\r\n]+\.png)\r?\nsize:/gm)].map(x=>x[1]);let data;
  if(ext==='.json')data=w.SpineWasmUtil.createSpineSkeletonDataWithJson(fs.readFileSync(base+ext,'utf8'),atlas,pages,pages);
  else{const raw=fs.readFileSync(base+ext),ptr=w.SpineWasmUtil.createStoreMemory(raw.length);w.HEAPU8.set(raw,ptr);data=w.SpineWasmUtil.createSpineSkeletonDataWithBinary(raw.length,atlas,pages,pages);w.SpineWasmUtil.freeStoreMemory();}
  assert(data,base);const instance=new w.SkeletonInstance(),skeleton=instance.initSkeleton(data);instance.setPremultipliedAlpha(false);instance.setUseTint(false);return {instance,skeleton};
 }
 function sample(actor,name,t,sign){actor.skeleton.setToSetupPose();actor.skeleton.scaleX=sign;actor.skeleton.scaleY=1;actor.instance.setAnimation(0,name,false).trackTime=Math.fround(t);actor.instance.updateAnimation(0);const m=actor.instance.updateRenderData();return{count:m.vCount,raw:Buffer.from(w.HEAPU8.subarray(m.vPtr,m.vPtr+m.vCount*24))};}
 let poses=0,vertices=0,maxRetainedError=0,maxHurtEndpointError=0;const results=[];
 for(const m of read(path.join(A,'plan.json')).items){const before=make(path.join(A,'before',m.base),m.ext),current=make(path.join(R,m.base),m.ext),d=loadRig(path.join(R,m.base));let count=0,finiteVertices=0;
  for(const action of ACTIONS){const duration=d.findAnimation(action).duration;for(const sign of [-1,1])for(let i=0;i<=Math.ceil(duration*30);i++){
   const t=Math.min(duration,i/30),next=sample(current,action,t,sign);assert(next.count>0,m.id+' '+action+' invisible');
   for(let k=0;k<next.count;k++){const off=k*24;assert(Number.isFinite(next.raw.readFloatLE(off)+next.raw.readFloatLE(off+4)),m.id+' '+action);}
   if(action!=='hurt'||!m.addedHurt){const old=sample(before,action==='move'?m.movement:action,t,sign);assert.equal(next.count,old.count,m.id+' '+action);for(let k=0;k<next.count;k++){const off=k*24;maxRetainedError=Math.max(maxRetainedError,Math.abs(next.raw.readFloatLE(off)-old.raw.readFloatLE(off)),Math.abs(next.raw.readFloatLE(off+4)-old.raw.readFloatLE(off+4)));assert.deepEqual(next.raw.subarray(off+8,off+24),old.raw.subarray(off+8,off+24),m.id+' UV/color');}}
   poses++;count++;vertices+=next.count;finiteVertices+=next.count;
  }}
  if(m.addedHurt)for(const sign of [-1,1]){const rest=sample(current,'idle',0,sign);for(const t of [0,.4]){const next=sample(current,'hurt',t,sign);assert.equal(next.count,rest.count);for(let k=0;k<next.count;k++){const off=k*24;maxHurtEndpointError=Math.max(maxHurtEndpointError,Math.abs(next.raw.readFloatLE(off)-rest.raw.readFloatLE(off)),Math.abs(next.raw.readFloatLE(off+4)-rest.raw.readFloatLE(off+4)));}}}
  results.push({id:m.id,actions:ACTIONS,poses:count,finiteVertices});
 }
 assert(maxRetainedError<.001,maxRetainedError);assert(maxHurtEndpointError<.01,maxHurtEndpointError);
 save(path.join(P,'native-validation.json'),{passed:true,runtime:'Cocos Creator 3.8.8 Spine 3.8 WASM',poses,vertices,maxRetainedError,maxHurtEndpointError,results});console.log('PASS native',poses,'two-sided poses,',vertices,'finite vertices; retained error',maxRetainedError,'hurt endpoints',maxHurtEndpointError);
})().catch(e=>{save(path.join(P,'native-failure-'+Date.now()+'.json'),{error:e.stack});console.error(e);process.exitCode=1;});
