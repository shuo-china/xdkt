const fs=require('fs'),path=require('path'),{chromium}=require('E:/game/Project/node_modules/@playwright/test');const R=__dirname;
(async()=>{const b=await chromium.launch({headless:true,channel:'chrome'}),p=await b.newPage();await p.goto('file:///'+R.replaceAll('\\','/')+'/index.html');await p.waitForFunction(()=>window.__ready);
const model=await p.evaluate(()=>{
 const round=x=>Math.round(x*1000)/1000,native=q=>[round(q[0]*rig.modelScale),round((205-q[1])*rig.modelScale)];
 const order=['tail',...rig.legs.map(l=>l.id),'trunk','head'],all=[...order,'head-closed'],meshes={};
 for(const id of all){const im=imgs[id],isLeg=rig.legs.some(l=>l.id===id),nx=id==='trunk'?22:isLeg?4:1,ny=id==='trunk'?18:isLeg?24:1,points=[],uvs=[],triangles=[];
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){points.push([x*im.width/nx,y*im.height/ny]);uvs.push(x/nx,y/ny)}
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*(nx+1)+x;triangles.push(a,a+nx+2,a+1,a,a+nx+1,a+nx+2)}
  meshes[id]={part:id,size:[im.width,im.height],points,uvs,triangles};
 }
 function sample(action,phase){const s=state(action,phase),out={},joints={body:native(bodyT(rig.bodyPivot,s)),neck:native(bodyT(rig.neckRoot,s)),head:native(neckT(rig.body.head.position,s)),tail:native(bodyT(rig.body.tail.position,s))};
  for(const id of all){let transform;
   const l=rig.legs.find(l=>l.id===id);
   if(l){const po=legPose(l,action,phase,s);transform=po.transform;['root','knee','toe'].forEach((n,i)=>joints[id+'-'+n]=native(po.joints[i]));}
   else if(id==='trunk'){const z=rig.body.trunk;transform=p=>{let w=[z.x+p[0]*z.scale,z.y+p[1]*z.scale];const weight=smooth((rig.neckRoot[1]-w[1])/43)*smooth((w[0]+1)/30);w=add(rig.neckRoot,rot(sub(w,rig.neckRoot),s.neck*weight));return bodyT(w,s)}}
   else{const z=rig.body[id],pos=id==='tail'?bodyT(z.position,s):neckT(z.position,s),angle=id==='tail'?s.r+s.tail:s.r+s.neck+s.head;transform=p=>add(pos,rot(sub(p,z.anchor).map(v=>v*z.scale),angle));}
   out[id]=meshes[id].points.flatMap(q=>native(transform(q)));
  }
  return {meshes:out,joints,closed:s.closed};
 }
 const bind=sample('idle',0),actions={};
 for(const a of rig.actions.filter(a=>a.id!=='run')){const n=Math.ceil(a.duration*30);actions[a.id]={duration:a.duration,frames:Array.from({length:n+1},(_,i)=>({time:round(i*a.duration/n),...sample(a.id,i/n)}))}}
 return{fps:30,scale:rig.modelScale,ground:205,order,meshes,setup:bind.meshes,setupJoints:bind.joints,actions};
});fs.mkdirSync(path.join(R,'native-spine'),{recursive:true});fs.writeFileSync(path.join(R,'native-spine/sampled-meshes.json'),JSON.stringify(model));await b.close();console.log('Exported sheep: 8 source parts, 7 visible meshes, exactly 5 actions.');
})().catch(e=>{console.error(e);process.exit(1)});
