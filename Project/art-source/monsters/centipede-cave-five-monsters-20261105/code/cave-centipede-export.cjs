// Sample the existing authored functions directly; no browser, redraw, or new motion.
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),source=path.resolve(root,'../outputs/centipede-20261103');
const out=path.join(root,'art-source/monsters/centipede-cave-five-monsters-20261105/centipede');
fs.mkdirSync(out,{recursive:true});
const rig=JSON.parse(fs.readFileSync(path.join(source,'rig.json'),'utf8'));
const src=fs.readFileSync(path.join(source,'preview.js'),'utf8');
const helpers=src.slice(src.indexOf('const clamp='),src.indexOf('const descriptions='));
const geometry=src.slice(src.indexOf('function centerX('),src.indexOf('function draw('));
const context={rig,Math};vm.createContext(context);
vm.runInContext('const TAU=Math.PI*2;'+helpers+geometry+';this.sampleLeg=legPose;this.sampleBody=bodyPoint;',context);
const round=x=>Math.round(x*1000)/1000;
// Keep the author's screen registration. Ground anchor is the original alpha bottom, y=542.
const native=q=>[round((q[0]-500)*rig.scale),round(542-rig.origin[1]-(q[1]-10)*rig.scale)];
const order=[...rig.legs.map(l=>l.id),'body'],meshes={};
for(const id of order){
 const leg=rig.legs.find(l=>l.id===id),part=leg?.part||'body';
 const png=fs.readFileSync(path.join(source,'parts',part+'.png')),w=png.readUInt32BE(16),h=png.readUInt32BE(20);
 const nx=leg?8:18,ny=leg?10:80,points=[],uvs=[],triangles=[];
 for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){points.push([x*w/nx,y*h/ny]);uvs.push(x/nx,y/ny);}
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*(nx+1)+x;triangles.push(a,a+1,a+nx+2,a,a+nx+2,a+nx+1);}
 meshes[id]={part,size:[w,h],points,uvs,triangles};
}
function sample(action,phase){
 const result={},joints={};
 rig.centers.forEach((q,i)=>joints['body-'+i]=native(context.sampleBody(q,action,phase)));
 for(const id of order){
  const leg=rig.legs.find(l=>l.id===id);let transform;
  if(leg){const pose=context.sampleLeg(leg,action,phase);transform=pose.transform;pose.joints.forEach((q,i)=>joints[id+'-'+['hip','knee','toe'][i]]=native(q));}
  else transform=q=>context.sampleBody([q[0]+rig.bodyPart.crop[0],q[1]+rig.bodyPart.crop[1]],action,phase);
  result[id]=meshes[id].points.flatMap(q=>native(transform(q)));
 }
 return {meshes:result,joints};
}
const setup=sample('idle',0),actions={};
for(const a of rig.actions){const n=Math.round(a.duration*30);actions[a.id]={duration:a.duration,frames:Array.from({length:n+1},(_,i)=>({time:round(i*a.duration/n),...sample(a.id,i/n)}))};}
fs.writeFileSync(path.join(out,'sampled-meshes.json'),JSON.stringify({fps:30,order,meshes,setup:setup.meshes,setupJoints:setup.joints,actions}));
console.log('Sampled original centipede:',order.length,'meshes,',Object.values(actions).reduce((n,a)=>n+a.frames.length,0),'poses.');
