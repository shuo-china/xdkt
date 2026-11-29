const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const {root,art,C,specs,loadRig,meshes}=require('./monster-hurt-build.cjs');
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const monsters=specs.map(s=>{
 const rel=`assets/resources/spine/${s.dir}/${s.base}`,base=path.join(root,rel),d=loadRig(base+'Pixels'),old=loadRig(path.join(s.id==='redSnake'?require('./red-snake-slender.cjs').art:art,'before',rel+'Pixels'));
 const frames=Array.from({length:19},(_,i)=>meshes(C.sample(d,'hurt',i/60))),idle=meshes(C.sample(d,'idle',0));
 const beforeFrames=Array.from({length:19},(_,i)=>meshes(C.sample(old,old.findAnimation('hurt')?'hurt':'idle',old.findAnimation('hurt')?i/60:0)));
 const endpoints=[0,18].map(i=>Math.max(...frames[i].flatMap((m,j)=>m.vertices.map((v,k)=>Math.abs(v-idle[j].vertices[k])))));
 assert(endpoints.every(x=>x<.001),'Hurt must return to the exact idle pose');
 const bounds=[Infinity,Infinity,-Infinity,-Infinity];for(const f of frames)for(const m of f)for(let i=0;i<m.vertices.length;i+=2){bounds[0]=Math.min(bounds[0],m.vertices[i]);bounds[1]=Math.min(bounds[1],m.vertices[i+1]);bounds[2]=Math.max(bounds[2],m.vertices[i]);bounds[3]=Math.max(bounds[3],m.vertices[i+1]);}
 return {...s,bounds,endpoints,texture:'data:image/png;base64,'+fs.readFileSync(base+'.png').toString('base64'),
   reference:'data:image/gif;base64,'+fs.readFileSync(path.join(root,`../传奇图鉴/07_怪物/怪物形象/${s.atlasId}/Struck.gif`)).toString('base64'),
   meshes:frames[0].map(m=>({uv:b64(Float32Array.from(m.uv)),indices:b64(Uint16Array.from(m.triangles)),count:m.triangles.length})),
   frames:frames.map(f=>f.map(m=>b64(Float32Array.from(m.vertices)))),beforeFrames:beforeFrames.map(f=>f.map(m=>b64(Float32Array.from(m.vertices))))};
});
const template=fs.readFileSync(path.join(__dirname,'monster-hurt-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify(monsters));
fs.writeFileSync(path.join(art,'preview.html'),template);const build=path.join(root,'build/web-desktop');if(fs.existsSync(build))fs.writeFileSync(path.join(build,'monster-hurt-preview.html'),template);
console.log('Built standalone preview from installed Pixels skeletons.');
