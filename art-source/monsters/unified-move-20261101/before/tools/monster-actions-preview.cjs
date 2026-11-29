const fs=require('fs'),path=require('path');
const {root,art,C,specs,loadRig}=require('./monster-hurt-build.cjs');
const columns=[['birth_summon','出生 / 召唤'],['idle','待机'],['walk','行走'],['run','跑动'],['attack','攻击'],['hurt','受击'],['die','死亡']];
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const bounds=[Infinity,Infinity,-Infinity,-Infinity];
const monsters=specs.map(spec=>{
 const base=path.join(root,`assets/resources/spine/${spec.dir}/${spec.base}`),d=loadRig(base+'Pixels'),geometry=[],keys=new Map();
 const clips=columns.map(([name,label])=>{
  const animation=d.findAnimation(name);if(!animation)return {name,label,missing:true,note:name==='walk'?'没有独立行走动画；移动使用跑动。':'没有独立出生动画。'};
  const duration=animation.duration,count=Math.round(duration*60)+1;
  const frames=Array.from({length:count},(_,i)=>{
   const sk=C.sample(d,name,duration*i/(count-1));return sk.drawOrder.flatMap(slot=>{
    const a=slot.getAttachment();if(!a?.region)return [];
    const vertices=new Float32Array(a.worldVerticesLength||8);if(a.worldVerticesLength)a.computeWorldVertices(slot,0,vertices.length,vertices,0,2);else a.computeWorldVertices(slot.bone,vertices,0,2);
    const uv=b64(Float32Array.from(a.uvs)),indices=b64(Uint16Array.from(a.triangles||[0,1,2,2,3,0])),key=uv+indices;
    if(!keys.has(key)){keys.set(key,geometry.length);geometry.push({uv,indices});}
    const color=['r','g','b','a'].map(k=>slot.color[k]*a.color[k]*sk.color[k]);
    for(let j=0;j<vertices.length;j+=2){if(!Number.isFinite(vertices[j]+vertices[j+1]))throw Error('Invalid geometry');if(color[3]>.01){bounds[0]=Math.min(bounds[0],vertices[j]);bounds[1]=Math.min(bounds[1],vertices[j+1]);bounds[2]=Math.max(bounds[2],vertices[j]);bounds[3]=Math.max(bounds[3],vertices[j+1]);}}
    return [{geometry:keys.get(key),vertices:b64(vertices),color}];
   });
  });
  return {name,label,duration,frames,note:name==='birth_summon'?'素材自带召唤动作，尚未接入游戏出生。':name==='die'?'播放结束后停留片刻，再循环展示。':''};
 });
 return {id:spec.id,label:spec.label,texture:'data:image/png;base64,'+fs.readFileSync(base+'.png').toString('base64'),geometry,clips};
});
const payload={bounds,monsters},html=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify(payload));
fs.writeFileSync(path.join(art,'all-actions-preview.html'),html);fs.writeFileSync(path.join(root,'build/web-desktop/monster-actions-preview.html'),html);
console.log('Built all-actions preview: 18 actual clips, 3 explicitly unavailable slots; shared pixel scale.');
