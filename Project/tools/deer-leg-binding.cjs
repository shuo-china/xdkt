/** Smooth rear-leg skinning around the actual hip and knee axes. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs'),{varint}=require('./spine-clip-writer.cjs');
const art=path.resolve(__dirname,'../art-source/monsters/deer-leg-binding-20261101');
const smooth=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const floats=(...v)=>{const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeFloatBE(x,i*4));return b};
function transform(raw,atlas){
 const runtime=C.runtime(),proto=runtime.SkeletonBinary.prototype,read=proto.readVertices,locations=new Map();
 proto.readVertices=function(input,count){const start=input.index,v=read.call(this,input,count);locations.set(v.vertices,{start,end:input.index});return v};
 let d;try{d=C.read(raw,atlas).data}finally{proto.readVertices=read}
 const sk=C.sample(d,'idle',0),replacements=[];
 for(const entry of d.defaultSkin.getAttachments()){
  const a=entry.attachment;if(!['milu_9','milu_16'].includes(a.name))continue;
  const near=a.name==='milu_9',hip=sk.findBone(near?'shep3':'shep6'),knee=sk.findBone(near?'shep4':'shep7'),body=sk.findBone('shep20');
  const dx=knee.worldX-hip.worldX,dy=knee.worldY-hip.worldY,l2=dx*dx+dy*dy;
  const world=new Float32Array(a.worldVerticesLength);a.computeWorldVertices(sk.slots[entry.slotIndex],0,world.length,world,0,2);
  const parts=[Buffer.from([1])];let bi=0,vi=0;
  for(let v=0;v<world.length/2;v++){
   const old=[],count=a.bones[bi++];for(let j=0;j<count;j++){old.push({bone:a.bones[bi++],x:a.vertices[vi],y:a.vertices[vi+1],w:a.vertices[vi+2]});vi+=3;}
   const x=world[v*2],y=world[v*2+1],u=a.regionUVs[v*2],vv=a.regionUVs[v*2+1];
   const mask=near?smooth(.60,.68,u)*smooth(.46,.54,vv)*(1-smooth(.79,.87,vv)):1-smooth(.75,.9,vv);
   let influences=old;
   if(mask>1e-6){
    const t=((x-hip.worldX)*dx+(y-hip.worldY)*dy)/l2,upper=smooth(-.12,.40,t),lower=smooth(.7,1.3,t),weights=new Map();
    for(const f of old)weights.set(f.bone,(weights.get(f.bone)||0)+f.w*(1-mask));
    for(const [b,w]of [[body,1-upper],[hip,upper*(1-lower)],[knee,upper*lower]])weights.set(b.data.index,(weights.get(b.data.index)||0)+mask*w);
    const sum=[...weights.values()].reduce((a,b)=>a+b,0);
    influences=[...weights].filter(([,w])=>w>1e-7).map(([index,w])=>{const b=sk.bones[index],px=x-b.worldX,py=y-b.worldY,det=b.a*b.d-b.b*b.c;return {bone:index,x:(b.d*px-b.b*py)/det,y:(-b.c*px+b.a*py)/det,w:w/sum}});
   }
   parts.push(varint(influences.length));for(const f of influences)parts.push(varint(f.bone),floats(f.x,f.y,f.w));
  }
  replacements.push({...locations.get(a.vertices),bytes:Buffer.concat(parts)});
 }
 assert.equal(replacements.length,2);replacements.sort((a,b)=>a.start-b.start);const chunks=[];let offset=0;for(const r of replacements){chunks.push(raw.subarray(offset,r.start),r.bytes);offset=r.end;}chunks.push(raw.subarray(offset));const out=Buffer.concat(chunks),checked=C.read(out,atlas).data;
 assert.deepEqual(out.subarray(checked.binaryAnimationOffset),raw.subarray(d.binaryAnimationOffset));return out;
}
module.exports={transform,art};
