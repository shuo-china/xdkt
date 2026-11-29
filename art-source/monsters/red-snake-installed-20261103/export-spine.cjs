const fs=require('fs'),path=require('path'),{chromium}=require('E:/game/Project/node_modules/@playwright/test');
const R=__dirname;
(async()=>{const b=await chromium.launch({headless:true,channel:'chrome'}),p=await b.newPage();await p.goto('file:///'+R.replaceAll('\\','/')+'/index.html');await p.waitForFunction(()=>window.__ready);
 const model=await p.evaluate(()=>{
  const rounded=x=>Math.round(x*1000)/1000,toNative=q=>[rounded(q[0]-290),rounded(288-q[1])],order=['body','jaw','tongue','head'],meshes={};
  for(const id of order){const im=images[id],nx=id==='body'?64:1,ny=id==='body'?44:1,points=[],uvs=[],triangles=[];for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){points.push([x*im.width/nx,y*im.height/ny]);uvs.push(x/nx,y/ny)}for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*(nx+1)+x;triangles.push(a,a+nx+2,a+1,a,a+nx+1,a+nx+2)}meshes[id]={part:id,size:[im.width,im.height],points,uvs,triangles}}
  function sample(action,phase){const po=pose(action,phase),out={},joints={},opacity={body:1,jaw:1,head:1,tongue:po.jaw>.10?clamp(po.jaw*1.6):0};po.dst.forEach((q,i)=>joints['body'+i]=toNative(q));
   const headAnchor=deform(...rig.headAnchor,po),headAngle=po.ha+po.angles[N-1]*.7;
   for(const id of order){const m=meshes[id],part=parts[id];let transform;
    if(id==='body')transform=q=>deform(q[0]+part.crop[0],q[1]+part.crop[1],po);
    else{let pivot,anchor=headAnchor,scale,angle=headAngle;
     if(id==='head'){pivot=rig.headPivot;scale=rig.headScale}
     else if(id==='jaw'){const off=rot(...rig.jawOffset,headAngle);anchor=[headAnchor[0]+off[0],headAnchor[1]+off[1]];pivot=rig.jawPivot;scale=rig.jawScale;angle-=po.jaw*.6}
     else{const off=rot(...rig.tongueOffset,headAngle);anchor=[headAnchor[0]+off[0],headAnchor[1]+off[1]];pivot=rig.tonguePivot;scale=rig.tongueScale;angle+=Math.sin(phase*TAU*3)*.08}
     joints[id]=toNative(anchor);transform=q=>{const v=rot((q[0]+part.crop[0]-pivot[0])*scale,(q[1]+part.crop[1]-pivot[1])*scale,angle);return[anchor[0]+v[0],anchor[1]+v[1]]};
    }out[id]=m.points.flatMap(q=>toNative(transform(q)));
   }return{meshes:out,joints,opacity};
  }
  const bind=sample('idle',0),actions={};for(const a of rig.actions){const n=Math.round(a.duration*30);actions[a.id]={duration:a.duration,frames:Array.from({length:n+1},(_,i)=>({time:rounded(i*a.duration/n),...sample(a.id,i/n)}))}}
  return{version:'3.8',fps:30,origin:[290,288],order,meshes,setup:bind.meshes,setupJoints:bind.joints,actions};
 });const O=path.join(R,'native-spine');fs.mkdirSync(O,{recursive:true});fs.writeFileSync(path.join(O,'sampled-meshes.json'),JSON.stringify(model));
 const atlas=await p.evaluate(async parts=>{const c=document.createElement('canvas');c.width=2048;c.height=1024;const ctx=c.getContext('2d'),regions={};let x=4,y=4,row=0;for(const part of parts){const im=new Image();im.src=part.data;await im.decode();if(x+im.width+4>2048){x=4;y+=row+8;row=0}if(y+im.height+4>1024)throw Error('atlas overflow');ctx.drawImage(im,x,y);regions[part.id]=[x,y,im.width,im.height];x+=im.width+8;row=Math.max(row,im.height)}return{regions,png:c.toDataURL()};},['body','head','jaw','tongue'].map(id=>({id,data:'data:image/png;base64,'+fs.readFileSync(path.join(R,'parts',id+'.png')).toString('base64')})));
 fs.writeFileSync(path.join(O,'RedSnake.png'),Buffer.from(atlas.png.split(',')[1],'base64'));
 let lines=['RedSnake.png','size: 2048,1024','format: RGBA8888','filter: Linear,Linear','repeat: none'];for(const[part,[x,y,w,h]]of Object.entries(atlas.regions))lines.push(part,'  rotate: false',`  xy: ${x}, ${y}`,`  size: ${w}, ${h}`,`  orig: ${w}, ${h}`,'  offset: 0, 0','  index: -1');fs.writeFileSync(path.join(O,'RedSnakePixels.atlas'),lines.join('\n')+'\n');
 const parents={};for(let i=0;i<33;i++)parents['body'+i]=i?'body'+(i-1):'root';parents.head='body32';parents.jaw='head';parents.tongue='head';const bones=[{name:'root'}];for(const[name,parent]of Object.entries(parents)){const q=model.setupJoints[name],r=model.setupJoints[parent]||[0,0];bones.push({name,parent,x:q[0]-r[0],y:q[1]-r[1]})}
 const attachments={};for(const n of model.order){const m=model.meshes[n];attachments[n]={[n]:{type:'mesh',path:n,uvs:m.uvs,triangles:m.triangles,vertices:model.setup[n],width:m.size[0],height:m.size[1]}}}
 const animations={};for(const[action,a]of Object.entries(model.actions)){
  const deform={},tracks={},slots={};for(const n of model.order){deform[n]={[n]:a.frames.map(f=>({time:f.time,vertices:f.meshes[n].map((v,i)=>Math.round((v-model.setup[n][i])*1000)/1000)}))};slots[n]={color:a.frames.map(f=>({time:f.time,color:'ffffff'+Math.round(f.opacity[n]*255).toString(16).padStart(2,'0')}))}}
  for(const bone of bones.slice(1)){tracks[bone.name]={translate:a.frames.map(f=>{const q=f.joints[bone.name],r=f.joints[bone.parent]||[0,0];return{time:f.time,x:Math.round((q[0]-r[0]-bone.x)*1000)/1000,y:Math.round((q[1]-r[1]-bone.y)*1000)/1000}})}}
  animations[action==='hit'?'hurt':action]={deform:{default:deform},bones:tracks,slots};
 }
 const doc={skeleton:{spine:'3.8.99',width:390,height:188,images:'./'},bones,slots:model.order.map(n=>({name:n,bone:'root',attachment:n,color:n==='tongue'?'ffffff00':'ffffffff'})),skins:[{name:'default',attachments}],animations};fs.writeFileSync(path.join(O,'RedSnakePixels.json'),JSON.stringify(doc));
 await b.close();console.log('Exported 4 RGBA parts, 37 control/marker bones, 163 sampled poses, 5 continuous mesh animations.');
})().catch(e=>{console.error(e);process.exit(1)});
