const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs'),{writeClip,varint}=require('./spine-clip-writer.cjs');
const art=path.resolve(__dirname,'../art-source/monsters/deer-birth-legs-20261101');
const local=(b,x,y)=>{const dx=x-b.worldX,dy=y-b.worldY,det=b.a*b.d-b.b*b.c;return [(b.d*dx-b.b*dy)/det,(-b.c*dx+b.a*dy)/det]};
function transform(raw,atlas){
 const d=C.read(raw,atlas).data,idle=C.sample(d,'idle',0),body=idle.findBone('shep2'),duration=d.findAnimation('birth_summon').duration;
 const feet=['shep5','shep8','shep11','shep14'].map(name=>{const b=idle.findBone(name);return {name,point:local(body,b.worldX,b.worldY),angle:Math.atan2(b.c,b.a)-Math.atan2(body.c,body.a)}});
 const legNames=['shep3','shep4','shep5','shep6','shep7','shep8','shep9','shep10','shep11','shep12','shep13','shep14'];
 const times=Array.from({length:41},(_,i)=>duration*i/40),poses=times.map(time=>{
  const sk=C.sample(d,'birth_summon',time);
  for(const name of legNames){const a=idle.findBone(name),b=sk.findBone(name);for(const key of ['x','y','rotation','scaleX','scaleY','shearX','shearY'])b[key]=a[key];}
  sk.updateWorldTransform();const torso=sk.findBone('shep2');
  // Carry all four foot targets with the torso; the old clip moved them independently
  // beyond the knees, folding the skin over itself during the airborne phase.
  for(const f of feet){const b=sk.findBone(f.name),[x,y]=f.point,wx=torso.a*x+torso.b*y+torso.worldX,wy=torso.c*x+torso.d*y+torso.worldY;
   [b.x,b.y]=local(b.parent,wx,wy);const angle=Math.atan2(torso.c,torso.a)+f.angle;b.rotation+=(angle-Math.atan2(b.c,b.a))*180/Math.PI;
  }
  sk.updateWorldTransform();return sk;
 });
 const out=Buffer.concat([raw.subarray(0,d.binaryAnimationOffset),varint(d.animations.length),...d.binaryAnimations.map(a=>a.name==='birth_summon'?writeClip(d,a.name,times,poses):raw.subarray(a.start,a.end))]);
 const check=C.read(out,atlas).data;assert.deepEqual(out.subarray(0,d.binaryAnimationOffset),raw.subarray(0,d.binaryAnimationOffset));for(const a of d.binaryAnimations)if(a.name!=='birth_summon'){const b=check.binaryAnimations.find(x=>x.name===a.name);assert.deepEqual(out.subarray(b.start,b.end),raw.subarray(a.start,a.end));}return out;
}
module.exports={transform,art};
