/** Flatten the existing native head mesh; preserve all pixels, bones and clip payloads. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),C=require('../../Demo/tools/hero-basic-sword-core.cjs');
const root=path.resolve(__dirname,'..'),source=path.join(root,'art-source/monsters/monster-review-sideview-20261105/before/assets/resources/spine/red-snake/RedSnakePixels');
const out=path.join(root,'art-source/monsters/monster-review-sideview-20261105/red-snake-flat-face');fs.mkdirSync(out,{recursive:true});
const raw=fs.readFileSync(source+'.skel'),atlas=fs.readFileSync(source+'.atlas','utf8'),s=C.runtime(),p=s.SkeletonBinary.prototype,read=p.readVertices,locations=new Map();
p.readVertices=function(input,count){const offsets=[],readFloat=input.readFloat;input.readFloat=function(){offsets.push(this.index);return readFloat.call(this);};try{const v=read.call(this,input,count);locations.set(v.vertices,offsets);return v;}finally{input.readFloat=readFloat;}};
let d;try{d=C.read(raw,atlas).data;}finally{p.readVertices=read;}
const sk=C.sample(d,'idle',0),anchor=sk.findBone('she11'),result=Buffer.from(raw),receipts=[];
for(const item of d.defaultSkin.getAttachments()){
 const a=item.attachment;if(!a.bones)continue;const offsets=locations.get(a.vertices);assert(offsets&&offsets.length===a.vertices.length);
 const world=new Float32Array(a.worldVerticesLength);a.computeWorldVertices(sk.slots[item.slotIndex],0,world.length,world,0,2);let bi=0,vi=0,countChanged=0;
 for(let v=0;v<world.length/2;v++){
  let blend=1;if(a.name==='she3_5'){const z=Math.max(0,Math.min(1,(world[v*2+1]-100)/35));blend=z*z*(3-2*z);}
  const n=a.bones[bi++];for(let k=0;k<n;k++){
   const bone=sk.bones[a.bones[bi++]],x=a.vertices[vi],y=a.vertices[vi+1],wx=bone.a*x+bone.b*y+bone.worldX,wy=bone.c*x+bone.d*y+bone.worldY;
   const tx=wx+(anchor.worldX+(wx-anchor.worldX)*.90-wx)*blend-bone.worldX,ty=wy+(anchor.worldY+(wy-anchor.worldY)*.68-wy)*blend-bone.worldY,det=bone.a*bone.d-bone.b*bone.c;
   result.writeFloatBE((bone.d*tx-bone.b*ty)/det,offsets[vi]);result.writeFloatBE((-bone.c*tx+bone.a*ty)/det,offsets[vi+1]);if(blend)countChanged++;vi+=3;
  }
 }
 receipts.push({attachment:a.name,modifiedInfluences:countChanged});
}
assert.deepEqual(result.subarray(d.binaryAnimationOffset),raw.subarray(d.binaryAnimationOffset));
fs.writeFileSync(path.join(out,'RedSnakePixels.skel'),result);fs.copyFileSync(source+'.atlas',path.join(out,'RedSnakePixels.atlas'));fs.copyFileSync(path.join(path.dirname(source),'RedSnake.png'),path.join(out,'RedSnake.png'));
const after=C.read(result,atlas).data,bounds=[Infinity,Infinity,-Infinity,-Infinity],poses=[];
for(const a of after.animations)for(let i=0;i<=Math.ceil(a.duration*30);i++){const pose=C.sample(after,a.name,Math.min(a.duration,i/30));for(const m of C.meshes(pose)){if(m.alpha<.01)continue;for(let j=0;j<m.vertices.length;j+=2){const x=m.vertices[j],y=m.vertices[j+1];assert(Number.isFinite(x+y));bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);}}}
for(const [label,data]of [['before',d],['after',after]])poses.push({label,meshes:C.meshes(C.sample(data,'idle',0)).filter(m=>m.alpha>.01)});
fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify({headScale:[.9,.68],neckBlendY:[100,135],bones:after.bones.length,clips:after.animations.map(a=>a.name),clipBytesPreserved:true,receipts,bounds,poses,texture:path.join(out,'RedSnake.png')},null,2));
console.log('PASS native red snake face flattened, neck blended; original pixels/bones/all clip bytes preserved.');
