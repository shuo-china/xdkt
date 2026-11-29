/** Local native-mesh correction; keep texture, rig, weights, feet and animation clips. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs');
const root=path.resolve(__dirname,'..'),art=path.join(root,'art-source/monsters/deer-thigh-20261101');
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function transform(raw,atlas){
 const runtime=C.runtime(),proto=runtime.SkeletonBinary.prototype,readVertices=proto.readVertices,locations=new Map();
 proto.readVertices=function(input,count){const offsets=[],readFloat=input.readFloat;input.readFloat=function(){offsets.push(this.index);return readFloat.call(this)};try{const v=readVertices.call(this,input,count);locations.set(v.vertices,offsets);return v}finally{input.readFloat=readFloat}};
 let d;try{d=C.read(raw,atlas).data}finally{proto.readVertices=readVertices}
 const sk=C.sample(d,'idle',0),out=Buffer.from(raw);let changed=0;
 for(const entry of d.defaultSkin.getAttachments()){
  const a=entry.attachment;if(!['milu_9','milu_16'].includes(a.name))continue;
  const hip=sk.findBone(a.name==='milu_9'?'shep3':'shep6'),knee=sk.findBone(a.name==='milu_9'?'shep4':'shep7');
  const dx=knee.worldX-hip.worldX,dy=knee.worldY-hip.worldY,len=Math.hypot(dx,dy),ax=dx/len,ay=dy/len;
  const offsets=locations.get(a.vertices),world=new Float32Array(a.worldVerticesLength);a.computeWorldVertices(sk.slots[entry.slotIndex],0,world.length,world,0,2);
  let bi=0,vi=0;
  for(let v=0;v<world.length/2;v++){
   const x=world[v*2],y=world[v*2+1],px=x-hip.worldX,py=y-hip.worldY,t=(px*ax+py*ay)/len,radial=-px*ay+py*ax;
   const mask=a.name==='milu_9'?smooth(10,28,x):1;
   const amount=.38*smooth(-.35,.28,t)*(1-smooth(.7,1.35,t))*mask;
   const shiftX=ay*radial*amount,shiftY=-ax*radial*amount;
   const count=a.bones[bi++];for(let j=0;j<count;j++){
    const bone=sk.bones[a.bones[bi++]],det=bone.a*bone.d-bone.b*bone.c;
    if(amount>0){out.writeFloatBE(a.vertices[vi]+(bone.d*shiftX-bone.b*shiftY)/det,offsets[vi]);out.writeFloatBE(a.vertices[vi+1]+(-bone.c*shiftX+bone.a*shiftY)/det,offsets[vi+1]);changed++;}vi+=3;
   }
  }
 }
 assert(changed>0);assert.deepEqual(out.subarray(d.binaryAnimationOffset),raw.subarray(d.binaryAnimationOffset));return out;
}
module.exports={transform,art};
if(require.main===module)for(const n of ['Deer','DeerPixels']){const rel=`assets/resources/spine/deer/${n}`;fs.writeFileSync(path.join(root,rel+'.skel'),transform(fs.readFileSync(path.join(art,'before',rel+'.skel')),fs.readFileSync(path.join(root,rel+'.atlas'),'utf8')));}
