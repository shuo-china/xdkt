/** Author mesh proportions in the native Spine asset; leave pixels and animation bytes intact. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs');
const root=path.resolve(__dirname,'..'),art=path.join(root,'art-source/monsters/red-snake-slender-20261101');
function transform(raw,atlas){
 const s=C.runtime(),p=s.SkeletonBinary.prototype,readVertices=p.readVertices,locations=new Map();
 p.readVertices=function(input,count){const offsets=[],readFloat=input.readFloat;input.readFloat=function(){offsets.push(this.index);return readFloat.call(this)};try{const v=readVertices.call(this,input,count);locations.set(v.vertices,offsets);return v}finally{input.readFloat=readFloat}};
 let d;try{d=C.read(raw,atlas).data}finally{p.readVertices=readVertices}
 const sk=new s.Skeleton(d);sk.setToSetupPose();sk.updateWorldTransform();const out=Buffer.from(raw),stats=[];
 for(const entry of d.defaultSkin.getAttachments()){
  const a=entry.attachment;if(!['she3_4','she3_5'].includes(a.name))continue;
  const offsets=locations.get(a.vertices);assert(a.bones&&offsets?.length===a.vertices.length);
  const world=new Float32Array(a.worldVerticesLength);a.computeWorldVertices(sk.slots[entry.slotIndex],0,world.length,world,0,2);
  const anchor=sk.findBone('she11');let vi=0,bi=0;
  for(let v=0;v<world.length/2;v++){
   const count=a.bones[bi++];for(let k=0;k<count;k++){
    const bone=sk.bones[a.bones[bi++]],x=a.vertices[vi],y=a.vertices[vi+1];let nx=x,ny=y;
    if(a.name==='she3_4'){
     const px=bone.a*x+bone.b*y+bone.worldX,py=bone.c*x+bone.d*y+bone.worldY;
     const tx=anchor.worldX+(px-anchor.worldX)*.70-bone.worldX,ty=anchor.worldY+(py-anchor.worldY)*.70-bone.worldY,det=bone.a*bone.d-bone.b*bone.c;
     nx=(bone.d*tx-bone.b*ty)/det;ny=(-bone.c*tx+bone.a*ty)/det;
    }else {ny=y*.72;if(bone.data.name==='she11')nx=x*.70;}
    out.writeFloatBE(nx,offsets[vi]);out.writeFloatBE(ny,offsets[vi+1]);vi+=3;
   }
  }
  stats.push({attachment:a.name,influences:vi/3});
 }
 assert.equal(stats.length,2);assert.deepEqual(out.subarray(d.binaryAnimationOffset),raw.subarray(d.binaryAnimationOffset));
 const checked=C.read(out,atlas).data;assert.deepEqual(checked.bones.map(b=>({...b,parent:b.parent?.name})),d.bones.map(b=>({...b,parent:b.parent?.name})));
 return out;
}
function install(){for(const name of ['RedSnake','RedSnakePixels']){const rel=`assets/resources/spine/red-snake/${name}`,raw=fs.readFileSync(path.join(art,'before',rel+'.skel')),atlas=fs.readFileSync(path.join(root,rel+'.atlas'),'utf8');fs.writeFileSync(path.join(root,rel+'.skel'),transform(raw,atlas));}console.log('Native head 70%; body cross-section 72%; clips and PNG unchanged.');}
module.exports={transform,art};if(require.main===module)install();
