const assert=require('node:assert/strict');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs'),{writeClip,varint}=require('./spine-clip-writer.cjs');
const duration=1.6,stride=32,lift=12,swing=.25;
// Four-beat lateral-sequence walk: near hind, near fore, far hind, far fore.
// Each hoof swings for 25% and bears weight for 75%; there is no flight phase.
const feet=[['shep5',0],['shep11',.25],['shep8',.5],['shep14',.75]];
function local(b,x,y){const dx=x-b.worldX,dy=y-b.worldY,det=b.a*b.d-b.b*b.c;return [(b.d*dx-b.b*dy)/det,(-b.c*dx+b.a*dy)/det];}
function footAt(phase,offset){const p=((phase-offset)%1+1)%1;if(p<swing){const u=p/swing;return {x:stride/2-stride*(u-Math.sin(2*Math.PI*u)/(2*Math.PI)),y:lift*Math.sin(Math.PI*u)**2,angle:5*Math.sin(2*Math.PI*u),contact:false};}return {x:-stride/2+stride*(p-swing)/(1-swing),y:0,angle:0,contact:true};}
function transform(raw,atlas){
 const d=C.read(raw,atlas).data,rest=C.sample(d,'idle',0),anchors=feet.map(([name,offset])=>{const b=rest.findBone(name);return {name,offset,x:b.worldX,y:b.worldY,rotation:b.rotation};});
 const times=Array.from({length:97},(_,i)=>duration*i/96),poses=times.map(time=>{
  const phase=time/duration,sk=C.sample(d,'idle',0);
  sk.findBone('shep2').y+=1.2*Math.sin(4*Math.PI*phase);
  sk.findBone('shep2').rotation+=.25*Math.sin(2*Math.PI*phase);
  sk.findBone('shep15').rotation+=.7*Math.sin(4*Math.PI*phase);
  sk.findBone('shep18').rotation+=1.5*Math.sin(2*Math.PI*phase);
  sk.updateWorldTransform();
  for(const f of anchors){const b=sk.findBone(f.name),p=footAt(phase,f.offset);
   // The far hind leg is seen through the other legs; keep its step low and compact.
   if(f.name==='shep8'){p.x*=.55;p.y*=.4;p.angle*=.5;}
   [b.x,b.y]=local(b.parent,f.x+p.x,f.y+p.y);b.rotation=f.rotation+p.angle;}
  sk.updateWorldTransform();return sk;
 });
 const original=d.binaryAnimations.filter(a=>a.name!=='walk'),out=Buffer.concat([raw.subarray(0,d.binaryAnimationOffset),varint(original.length+1),...original.map(a=>raw.subarray(a.start,a.end)),writeClip(d,'walk',times,poses)]);
 const check=C.read(out,atlas).data;for(const a of original){const b=check.binaryAnimations.find(b=>b.name===a.name);assert.deepEqual(raw.subarray(a.start,a.end),out.subarray(b.start,b.end));}return out;
}
module.exports={transform,duration,stride,lift,swing,feet,footAt};
