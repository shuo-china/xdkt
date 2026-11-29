const fs=require('fs'),path=require('path'),{chromium}=require('E:/game/Project/node_modules/@playwright/test');const R=__dirname;
(async()=>{const b=await chromium.launch({headless:true,channel:'chrome'}),p=await b.newPage();await p.goto('file:///'+R.replaceAll('\\','/')+'/index.html');await p.waitForFunction(()=>window.__ready);
 const model=await p.evaluate(()=>{
 const rounded=x=>Math.round(x*1000)/1000,toNative=q=>[rounded(q[0]-285),rounded(338-q[1])];
 const order=[...rig.legs.map((l,i)=>l.layer==='rear'?'leg'+i:null).filter(Boolean),'body',...rig.legs.map((l,i)=>l.layer==='front'?'leg'+i:null).filter(Boolean),'head','jaw'];
 const meshes={};for(const id of order){const part=id.startsWith('leg')?rig.legs[+id.slice(3)].id:id,im=images[part],nx=id==='body'?44:1,ny=id==='body'?34:1,points=[],uvs=[],triangles=[];for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){points.push([x*im.width/nx,y*im.height/ny]);uvs.push(x/nx,y/ny)}for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*(nx+1)+x;triangles.push(a,a+nx+2,a+1,a,a+nx+1,a+nx+2)}meshes[id]={part,size:[im.width,im.height],points,uvs,triangles}}
 function sample(action,phase){const po=pose(action,phase),out={},joints={};po.dst.forEach((q,i)=>joints['body'+i]=toNative(q));
  for(const id of order){const m=meshes[id],part=parts[m.part];let transform;
   if(id==='body')transform=q=>deform(q[0]+part.crop[0],q[1]+part.crop[1],po);
   else{let pivot,anchor,scale,angle=0;
    if(id.startsWith('leg')){const i=+id.slice(3),l=rig.legs[i];pivot=l.pivot;anchor=deform(...l.anchor,po);scale=l.scale;if(action==='walk')angle=Math.sin(po.p*TAU+l.phase*TAU)*.20;if(action==='die')angle=(i<3?.4:-.55)*po.collapse;angle+=po.angles[weights(...l.anchor)[0]];joints[id+'-root']=toNative(anchor)}
    else{anchor=deform(...rig.headAnchor,po);angle=po.ha+po.angles[7]*.45;if(id==='head'){pivot=rig.headPivot;scale=rig.headScale;joints.head=toNative(anchor)}else{const offset=rot(-76,9+po.jaw*5,angle);anchor=[anchor[0]+offset[0],anchor[1]+offset[1]];pivot=[1318,222];scale=rig.jawScale;angle-=po.jaw*.25;joints.jaw=toNative(anchor)}}
    transform=q=>{const v=rot((q[0]+part.crop[0]-pivot[0])*scale,(q[1]+part.crop[1]-pivot[1])*scale,angle);return[anchor[0]+v[0],anchor[1]+v[1]]};
    if(id.startsWith('leg'))joints[id+'-tip']=toNative(transform([m.size[0]/2,m.size[1]-2]));
   }out[id]=m.points.flatMap(q=>toNative(transform(q)));
  }return{meshes:out,joints};
 }
 const bind=sample('idle',0),actions={};for(const a of rig.actions){const n=Math.ceil(a.duration*30);actions[a.id]={duration:a.duration,frames:Array.from({length:n+1},(_,i)=>({time:rounded(i*a.duration/n),...sample(a.id,i/n)}))}}
 return{version:'3.8',fps:30,origin:[285,338],order,meshes,setup:bind.meshes,setupJoints:bind.joints,actions};
 });fs.mkdirSync(path.join(R,'native-spine'),{recursive:true});fs.writeFileSync(path.join(R,'native-spine/sampled-meshes.json'),JSON.stringify(model));await b.close();console.log('Exported approved worm poses: 11 mesh instances, 9 source parts.')
})().catch(e=>{console.error(e);process.exit(1)});
