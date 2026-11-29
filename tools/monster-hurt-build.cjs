const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),art=path.join(root,'art-source/monsters/hurt-legend-20261101');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs'),{writeClip,varint}=require('./spine-clip-writer.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const specs=[{id:'deer',dir:'deer',base:'Deer',label:'鹿',atlasId:'appr-161',
 bones:{shep2:{x:5,y:-10,rotation:2},shep15:{rotation:24,y:-4},shep18:{rotation:-6}},
 reference:'低头、肩背下沉、四蹄保持接地，然后恢复。'},
 {id:'redSnake',dir:'red-snake',base:'RedSnake',label:'红蛇',atlasId:'appr-36',
 bones:{she7:{rotation:12},she8:{rotation:16},she9:{rotation:-15},she10:{rotation:-13},she11:{rotation:9},she4:{rotation:-4},she5:{rotation:5}},
 reference:'颈部回缩下压、蛇身弯曲，根部位置保持，然后恢复。'},
 {id:'chicken',dir:'chicken',base:'Chicken',label:'鸡',atlasId:'appr-160',
 bones:{Body:{x:3.5,y:2,rotation:-8},Head:{x:2,rotation:-13},Wing:{rotation:12}},
 reference:'受击后缩颈、昂头后仰，双脚留在原地，再恢复。'}];
function loadRig(base){
 const atlas=fs.readFileSync(base+'.atlas','utf8');if(fs.existsSync(base+'.skel'))return C.read(fs.readFileSync(base+'.skel'),atlas).data;
 const s=C.runtime(),sizes={};for(const m of atlas.matchAll(/([^\r\n]+\.png)\r?\nsize: (\d+),\s*(\d+)/g))sizes[m[1]]={width:+m[2],height:+m[3]};
 const a=new s.TextureAtlas(atlas,n=>({setFilters(){},setWraps(){},getImage(){return sizes[n]}}));
 return new s.SkeletonJson(new s.AtlasAttachmentLoader(a)).readSkeletonData(JSON.parse(fs.readFileSync(base+'.json','utf8')));
}
function meshes(sk){return sk.drawOrder.flatMap(slot=>{const a=slot.getAttachment();if(!a?.region)return [];
 const v=new Float32Array(a.worldVerticesLength||8);if(a.worldVerticesLength)a.computeWorldVertices(slot,0,v.length,v,0,2);else a.computeWorldVertices(slot.bone,v,0,2);
 return [{vertices:Array.from(v),uv:Array.from(a.uvs),triangles:Array.from(a.triangles||[0,1,2,2,3,0])}];});}
function strength(t){const keys=[[0,0],[.066666667,1],[.133333333,.75],[.2,.24],[.3,0]];for(let i=1;i<keys.length;i++)if(t<=keys[i][0]+1e-8){let u=(t-keys[i-1][0])/(keys[i][0]-keys[i-1][0]);u=Math.max(0,Math.min(1,u));u=u*u*(3-2*u);return keys[i-1][1]*(1-u)+keys[i][1]*u;}return 0;}
function author(raw,atlas,spec){
 const d=C.read(raw,atlas).data,times=Array.from({length:19},(_,i)=>i/60);
 assert(!d.findAnimation('hurt'),'Use frozen source, not an already patched skeleton');
 const poses=times.map(t=>{const sk=C.sample(d,'idle',0),amount=strength(t);for(const [name,changes]of Object.entries(spec.bones)){
  const b=sk.findBone(name);assert(b,name);for(const [key,v]of Object.entries(changes))b[key]+=v*amount;
 }sk.updateWorldTransform();return sk;});
 const bytes=Buffer.concat([raw.subarray(0,d.binaryAnimationOffset),varint(d.animations.length+1),...d.binaryAnimations.map(a=>raw.subarray(a.start,a.end)),writeClip(d,'hurt',times,poses)]);
 const after=C.read(bytes,atlas).data;
 assert.deepEqual(bytes.subarray(0,d.binaryAnimationOffset),raw.subarray(0,d.binaryAnimationOffset));
 for(const a of d.binaryAnimations){const b=after.binaryAnimations.find(b=>b.name===a.name);assert.deepEqual(raw.subarray(a.start,a.end),bytes.subarray(b.start,b.end));}
 return {bytes,data:after};
}
function authorChicken(base,spec){
 const text=fs.readFileSync(base+'.json','utf8'),original=JSON.parse(text),d=loadRig(base),clip={bones:{}};
 for(const name of ['Body','Head','Wing','LegL','LegR'])clip.bones[name]={rotate:[],translate:[]};
 for(let i=0;i<=18;i++){const t=i/60,amount=strength(t),sk=C.sample(d,'idle',0),feet=['LegL','LegR'].map(n=>{const b=sk.findBone(n);return {name:n,x:b.worldX,y:b.worldY,angle:Math.atan2(b.c,b.a)*180/Math.PI}});
  for(const [name,changes]of Object.entries(spec.bones))for(const [key,v]of Object.entries(changes))sk.findBone(name)[key]+=v*amount;
  sk.updateWorldTransform();for(const f of feet){const b=sk.findBone(f.name),p=b.parent,dx=f.x-p.worldX,dy=f.y-p.worldY,det=p.a*p.d-p.b*p.c;
   b.x=(p.d*dx-p.b*dy)/det;b.y=(-p.c*dx+p.a*dy)/det;b.rotation+=f.angle-Math.atan2(b.c,b.a)*180/Math.PI;}
  for(const [name,tr]of Object.entries(clip.bones)){const b=sk.findBone(name);tr.rotate.push({time:t,angle:b.rotation-b.data.rotation});tr.translate.push({time:t,x:b.x-b.data.x,y:b.y-b.data.y});}
 }
 const key=text.indexOf('"hurt"',text.indexOf('"animations"')),start=text.indexOf('{',key);assert(key>=0);let depth=0,end=start,inString=false,escape=false;
 for(;end<text.length;end++){const c=text[end];if(inString){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')inString=false;}else if(c==='"')inString=true;else if(c==='{')depth++;else if(c==='}'&&!--depth){end++;break;}}
 const output=text.slice(0,start)+JSON.stringify(clip,null,2)+text.slice(end),check=JSON.parse(output);for(const name of Object.keys(original.animations))if(name!=='hurt')assert.deepEqual(check.animations[name],original.animations[name]);
 return Buffer.from(output);
}
function build(){const receipts=[];for(const s of specs)for(const suffix of ['', 'Pixels']){
 const rel=`assets/resources/spine/${s.dir}/${s.base}${suffix}`,before=path.join(art,'before',rel);
 if(s.id==='chicken'){const bytes=authorChicken(before,s);fs.writeFileSync(path.join(root,rel+'.json'),bytes);receipts.push({path:rel+'.json',before:hash(fs.readFileSync(before+'.json')),after:hash(bytes),updated:'hurt',duration:.3});continue;}
 const raw=fs.readFileSync(before+'.skel'),atlas=fs.readFileSync(before+'.atlas','utf8');
 let {bytes,data}=author(raw,atlas,s);
 if(s.id==='redSnake')bytes=require('./red-snake-slender.cjs').transform(bytes,atlas);
 if(s.id==='deer')bytes=require('./deer-thigh.cjs').transform(bytes,atlas);
 if(s.id==='deer')bytes=require('./deer-leg-binding.cjs').transform(bytes,atlas);
 if(s.id==='deer')bytes=require('./deer-birth-legs.cjs').transform(bytes,atlas);
 if(s.id==='deer')bytes=require('./deer-walk.cjs').transform(bytes,atlas);
 const file=path.join(root,rel+'.skel');fs.writeFileSync(file,bytes);
 receipts.push({path:rel+'.skel',before:hash(raw),after:hash(bytes),preservedAnimations:data.animations.filter(a=>a.name!=='hurt'&&(s.id!=='deer'||a.name!=='birth_summon')).map(a=>a.name),movement:s.id==='deer'?{name:'walk',duration:1.6}:undefined,repairedAnimations:s.id==='deer'?['birth_summon']:[],added:'hurt',duration:.3});
 }fs.writeFileSync(path.join(art,'authored.json'),JSON.stringify({version:'hurt-legend-20261101',method:'Reference motion adaptation; not frame-for-frame reproduction. No new image generation.',specs,receipts},null,2));console.log('Built hurt and deer birth repair; preserved other animation payloads.');}
module.exports={root,art,C,specs,author,hash,loadRig,meshes};if(require.main===module)build();
