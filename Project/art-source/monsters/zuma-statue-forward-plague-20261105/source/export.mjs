import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';
import{setup,parents,boneNames,pose,makeMeshes,deform,inverse,durations,point}from'./rig.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')),write=(p,v)=>fs.writeFileSync(path.join(root,p),JSON.stringify(v,null,2));
const parts=read('part-map.json'),meshes=makeMeshes(parts),bones=boneNames.map(name=>{let b=setup[name],parent=parents[name],local=parent?inverse(setup[parent],b.x,b.y):[b.x,b.y];return{name,...(parent?{parent}:{}),x:local[0],y:local[1],rotation:b.r-(parent?setup[parent].r:0)}});
const slots=meshes.map(m=>({name:m.id,bone:'root',attachment:m.id})),attachments={},animations={};
for(const m of meshes){const vertices=[];for(const ws of m.weights){vertices.push(ws.length);for(const w of ws)vertices.push(boneNames.indexOf(w.bone),...w.local,w.weight);}attachments[m.id]={[m.id]:{type:'mesh',path:m.textureId,uvs:m.uvs,triangles:m.triangles,vertices,hull:0,width:m.width,height:m.height}};}
let samples=0,maxGrip=0,maxWeight=0,finite=true;const bounds={};
for(const[n,d]of Object.entries(durations)){
 let tracks=Object.fromEntries(boneNames.map(b=>[b,{translate:[],rotate:[]}]))
 let box=[Infinity,Infinity,-Infinity,-Infinity];const count=Math.ceil(d*60);
 for(let f=0;f<=count;f++){
  let time=d*f/count,p=pose(n,time);samples++;
  for(let i=0;i<boneNames.length;i++){let name=boneNames[i],b=p[name],parent=parents[name],l=parent?inverse(p[parent],b.x,b.y):[b.x,b.y],tr=tracks[name],r=b.r-(parent?p[parent].r:0)-bones[i].rotation;
   if(tr.rotate.length){let last=tr.rotate.at(-1).angle;r=last+((r-last+540)%360)-180;}
   tr.translate.push({time,x:l[0]-bones[i].x,y:l[1]-bones[i].y});tr.rotate.push({time,angle:r});
  }
  let grip=point(p.farWrist,12.8,-7.04);maxGrip=Math.max(maxGrip,Math.hypot(grip[0]-p.weapon.x,grip[1]-p.weapon.y));
  for(const m of meshes){let v=deform(m,p);for(let j=0;j<v.length;j+=2){finite&&=Number.isFinite(v[j])&&Number.isFinite(v[j+1]);box[0]=Math.min(box[0],v[j]);box[1]=Math.min(box[1],v[j+1]);box[2]=Math.max(box[2],v[j]);box[3]=Math.max(box[3],v[j+1]);}for(const ws of m.weights)maxWeight=Math.max(maxWeight,Math.abs(ws.reduce((s,w)=>s+w.weight,0)-1));}
 }
 animations[n]={bones:tracks};bounds[n]=box;
 if(n==='attack')animations[n].events=[{time:.54,name:'hit'}];
}
write('ZumaStatue.json',{skeleton:{hash:'zuma-letsgo-20261105',spine:'3.8.99',x:-145,y:0,width:273,height:325,images:'./parts/'},bones,slots,skins:[{name:'default',attachments}],events:{hit:{}},animations});
let atlas='ZumaStatue.png\nsize: 1774,887\nformat: RGBA8888\nfilter: Linear,Linear\nrepeat: none\n';for(const p of Object.values(parts)){let[x,y,x2,y2]=p.sourceCrop;atlas+=`${p.id}\n  rotate: false\n  xy: ${x}, ${y}\n  size: ${p.width}, ${p.height}\n  orig: ${p.width}, ${p.height}\n  offset: 0, 0\n  index: -1\n`;}
fs.writeFileSync(path.join(root,'ZumaStatue.atlas'),atlas);fs.copyFileSync(path.join(root,'parts-atlas.png'),path.join(root,'ZumaStatue.png'));
write('qa/rig-validation.json',{samples,finite,maxGripErrorPixels:maxGrip,maxWeightSumError:maxWeight,bones:bones.length,meshes:meshes.length,uniqueParts:Object.keys(parts).length,animations:durations,bounds,rigOrigin:'New rig inferred from Lets Go Legends 1039 sprite frame anatomy and attack timing; not original skeleton.'});
if(!finite||maxGrip>1e-7||maxWeight>1e-7)throw Error('Rig invariant failed');console.log(JSON.stringify({samples,finite,maxGrip,maxWeight,bones:bones.length,meshes:meshes.length}));
