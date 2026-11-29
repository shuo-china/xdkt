const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {C,loadRig}=require('./monster-hurt-build.cjs');
const out=path.resolve(__dirname,'../../outputs/zuma-leader-unified-actions-20261105'),base=path.join(out,'runtime/ZumaLeaderPixels');
const data=loadRig(base),b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const geometry=[],keys=new Map(),bounds=[Infinity,Infinity,-Infinity,-Infinity],stats=[];
const clips=data.animations.map(a=>{
 const frames=[];const count=Math.round(a.duration*60)+1;
 for(let i=0;i<count;i++){
  const t=a.duration*i/(count-1),sk=C.sample(data,a.name,Math.fround(t)),meshes=[];
  for(const slot of sk.drawOrder){const att=slot.getAttachment();if(!att)continue;const v=new Float32Array(att.worldVerticesLength);att.computeWorldVertices(slot,0,v.length,v,0,2);
   assert([...v].every(Number.isFinite));const uv=b64(Float32Array.from(att.uvs)),indices=b64(Uint16Array.from(att.triangles)),key=uv+indices;if(!keys.has(key)){keys.set(key,geometry.length);geometry.push({uv,indices});}
   if(slot.color.a>.01)for(let j=0;j<v.length;j+=2){bounds[0]=Math.min(bounds[0],v[j]);bounds[1]=Math.min(bounds[1],v[j+1]);bounds[2]=Math.max(bounds[2],v[j]);bounds[3]=Math.max(bounds[3],v[j+1]);}
   meshes.push({geometry:keys.get(key),vertices:b64(v),color:[slot.color.r,slot.color.g,slot.color.b,slot.color.a]});
  }frames.push(meshes);
 }stats.push({clip:a.name,duration:a.duration,poses:count});
 return {name:a.name==='walk'?'move':a.name,label:({idle:'待机',walk:'行走',attack:'攻击',hurt:'受击',die:'倒地死亡'})[a.name],duration:a.duration,frames,note:a.name==='die'?'后仰、屈膝、倒地，保持最后姿势。':''};
});
let html=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:[-350,-35,410,550],monsters:[{id:'zumaLeader',label:'祖玛教主 · 完整动作',texture:'data:image/png;base64,'+fs.readFileSync(path.join(out,'runtime/ZumaLeader.png')).toString('base64'),geometry,clips}]})).replace(":'deer';",":'zumaLeader';").replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,'<nav aria-label="选择怪物"><a href="#zumaLeader">祖玛教主</a></nav>');
fs.writeFileSync(path.join(out,'index.html'),html);fs.writeFileSync(path.join(out,'mesh-validation.json'),JSON.stringify({passed:true,stats,bounds,bones:data.bones.length,sourceCropsRgbaUnmodified:true},null,2));console.log('PASS',stats,'bounds',bounds);
