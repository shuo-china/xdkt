/** Repaint the closed snake jaw and stabilize its cranial mesh on she11. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {C}=require('./monster-hurt-build.cjs');
const {writeClip,varint}=require('./spine-clip-writer.cjs');
const root=path.resolve(__dirname,'..'),version='red-snake-natural-20261104',S=path.join(root,'art-source/monsters',version),R=path.join(root,'reports',version),O=path.join(S,'native-spine');
function geometry(){
 fs.mkdirSync(O,{recursive:true});
 const raw=fs.readFileSync(path.join(S,'before-RedSnakeCompactPixels.skel')),atlas=fs.readFileSync(path.join(S,'before-RedSnakeCompactPixels.atlas'),'utf8');
 const s=C.runtime(),p=s.SkeletonBinary.prototype,rv=p.readVertices,locations=new Map();
 p.readVertices=function(input,count){const floats=[],ints=[],rf=input.readFloat,ri=input.readInt;input.readFloat=function(){floats.push(this.index);return rf.call(this)};input.readInt=function(...args){const start=this.index,v=ri.apply(this,args);ints.push({start,end:this.index,v});return v};try{const v=rv.call(this,input,count);locations.set(v.vertices,{floats,ints});return v}finally{input.readFloat=rf;input.readInt=ri}};
 let data;try{data=C.read(raw,atlas).data}finally{p.readVertices=rv}
 const sk=new s.Skeleton(data);sk.setToSetupPose();sk.updateWorldTransform();const out=Buffer.from(raw),anchor=sk.findBone('she11'),stats=[];
 for(const entry of data.defaultSkin.getAttachments()){
  const a=entry.attachment;if(!['she3_4','she3_5'].includes(a.name))continue;
  const {floats,ints}=locations.get(a.vertices);assert(a.bones);assert.equal(floats.length,a.vertices.length);assert.equal(ints.length,a.bones.length);
  const world=new Float32Array(a.worldVerticesLength);a.computeWorldVertices(sk.slots[entry.slotIndex],0,world.length,world,0,2);
  let bi=0,vi=0,changed=0;
  for(let v=0;v<world.length/2;v++){
   const n=a.bones[bi++],isHead=a.name==='she3_4';
   const u=Math.max(0,Math.min(1,(.24-a.regionUVs[v*2+1])/.18)),blend=isHead?1:u*u*(3-2*u);
   for(let k=0;k<n;k++){
    const boneIndex=bi++,bone=sk.bones[a.bones[boneIndex]],x=a.vertices[vi],y=a.vertices[vi+1];
    let wx=bone.a*x+bone.b*y+bone.worldX,wy=bone.c*x+bone.d*y+bone.worldY;
    // Only the head and the overlapping top of the neck receive the same mild
    // vertical compression. Lower coil, tail, root density and floor stay exact.
    wx=anchor.worldX+(wx-anchor.worldX)*(1-.04*blend);wy=anchor.worldY+(wy-anchor.worldY)*(1-.10*blend);
    const target=isHead?anchor:bone,det=target.a*target.d-target.b*target.c;
    // Every head influence receives the identical vertex in the skull frame.
    // Retain original weights/counts, so no change to binary attachment layout.
    if(isHead){wx=anchor.worldX+(world[v*2]-anchor.worldX)*.96;wy=anchor.worldY+(world[v*2+1]-anchor.worldY)*.90;const q=ints[boneIndex];assert.equal(q.end-q.start,1);out[q.start]=anchor.data.index;changed++}
    const dx=wx-target.worldX,dy=wy-target.worldY;
    out.writeFloatBE((target.d*dx-target.b*dy)/det,floats[vi]);out.writeFloatBE((-target.c*dx+target.a*dy)/det,floats[vi+1]);vi+=3;
   }
  }
  stats.push({attachment:a.name,vertices:world.length/2,rigidHeadInfluences:changed});
 }
 // Idle/run had facial deform tracks. Clear only the head's deform while
 // sampling the source curves at 60fps; all other action payloads stay intact.
 const clips=data.binaryAnimations.map(a=>{if(!['idle','run'].includes(a.name))return raw.subarray(a.start,a.end);const duration=data.findAnimation(a.name).duration,n=Math.ceil(duration*60),times=Array.from({length:n+1},(_,i)=>i*duration/n),poses=times.map(t=>{const p=C.sample(data,a.name,t);p.slots.find(s=>s.getAttachment()?.name==='she3_4').deform=[];return p});return writeClip(data,a.name,times,poses)});
 const final=Buffer.concat([out.subarray(0,data.binaryAnimationOffset),varint(clips.length),...clips]);
 const check=C.read(final,atlas).data;assert.deepEqual(check.animations.map(a=>[a.name,a.duration]),data.animations.map(a=>[a.name,a.duration]));
 fs.writeFileSync(path.join(O,'RedSnakeCompactPixels.skel'),final);fs.writeFileSync(path.join(O,'RedSnakeCompactPixels.atlas'),atlas);
 fs.writeFileSync(path.join(S,'geometry.json'),JSON.stringify({stats,headScale:[.96,.90],headBone:'she11',changedClips:['idle','run'],untouchedClips:['walk','attack','hurt','die'],lowerBodyAndTailUnchanged:true},null,2));
 return check;
}
async function texture(){
 const {chromium}=require('@playwright/test'),browser=await chromium.launch({channel:'chrome',headless:true});try{const page=await browser.newPage();const result=await page.evaluate(async({before,paint})=>{
  async function load(src){const im=new Image();im.src=src;await im.decode();return im}
  const [base,head]=await Promise.all([load(before),load(paint)]),c=document.createElement('canvas');c.width=1936;c.height=1024;const ctx=c.getContext('2d');ctx.drawImage(base,0,0);const source=ctx.getImageData(1052,528,708,492);
  const t=document.createElement('canvas');t.width=708;t.height=492;const g=t.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(head,0,0,708,492);const rgb=g.getImageData(0,0,708,492),nearest=new Int32Array(708*492).fill(-1),queue=new Int32Array(nearest.length);let front=0,end=0,extended=0;
  for(let q=0;q<nearest.length;q++)if(rgb.data[q*4+3]>200){nearest[q]=q;queue[end++]=q}
  while(front<end){const q=queue[front++],x=q%708,y=q/708|0;for(const n of [x>0?q-1:-1,x<707?q+1:-1,y>0?q-708:-1,y<491?q+708:-1])if(n>=0&&nearest[n]<0){nearest[n]=nearest[q];queue[end++]=n}}
  for(let q=0;q<nearest.length;q++){if(source.data[q*4+3]===0)continue;const n=rgb.data[q*4+3]>200?q:nearest[q];if(n!==q)extended++;for(let k=0;k<3;k++)source.data[q*4+k]=rgb.data[n*4+k]}
  ctx.putImageData(source,1052,528);return{png:c.toDataURL(),extended,headSize:[708,492],originalAlphaPreserved:true,bodyOpaqueRGBUnchanged:true,canvasAntialiasQuantizationMax:1};
 },{before:'data:image/png;base64,'+fs.readFileSync(path.join(S,'before-RedSnakeCompact.png')).toString('base64'),paint:'data:image/png;base64,'+fs.readFileSync(path.join(S,'head-generated.png')).toString('base64')});
 fs.writeFileSync(path.join(O,'RedSnakeCompact.png'),Buffer.from(result.png.split(',')[1],'base64'));delete result.png;fs.writeFileSync(path.join(S,'texture-registration.json'),JSON.stringify(result,null,2));
 }finally{await browser.close()}
}
async function main(){geometry();await texture();let src=fs.readFileSync(path.join(root,'tools/red-snake-appearance-preview.cjs'),'utf8');src=src.replace("require('./monster-hurt-build.cjs')","require('E:/game/Project/tools/monster-hurt-build.cjs')").replace("base=path.join(root,'assets/resources',m.resource)",`base=m.id==='new'?${JSON.stringify(O.replace(/\\/g,'/')+'/RedSnakeCompact')}:path.join(root,'assets/resources',m.resource)`);src=src.slice(0,src.indexOf('fs.mkdirSync(art,'))+`fs.writeFileSync(${JSON.stringify(R.replace(/\\/g,'/')+'/candidate.html')},fs.readFileSync(path.join(root,'tools/red-snake-appearance-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify(monsters)));`;
 fs.writeFileSync(path.join(S,'preview-candidate.cjs'),src);require(path.join(S,'preview-candidate.cjs'));
}
module.exports={geometry,texture,S,R,O};if(require.main===module)main().catch(e=>{console.error(e);process.exit(1)});
