const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports',process.env.MONSTER_CAPTURE_REV||'monster-walk-gaits-20261105'),phase=process.argv[2]||'before';
const ids=process.env.MONSTER_CAPTURE_IDS?process.env.MONSTER_CAPTURE_IDS.split(','):['wolf','bloodZombie','hongmoPigGuard','demonDragonBruiser','zumaGuardian','zumaStatue','womaLeader'];
(async()=>{fs.mkdirSync(path.join(out,phase),{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1280,height:900}});
try{await page.goto('http://127.0.0.1:9400/monster-actions-preview.html?gait='+phase);await page.waitForFunction(()=>window.ACTIONS_READY,null,{timeout:120000});
 const cameras=phase==='before'?{}:JSON.parse(fs.readFileSync(path.join(out,'cameras.json'),'utf8'));
 for(const id of ids){const frames=await page.evaluate(({id,camera})=>{
  const v=actionViews.find(v=>v.id===id+'/move');let box=[Infinity,Infinity,-Infinity,-Infinity];
  if(!camera){for(const a of actionViews.filter(v=>v.monster.id===id&&['idle','move'].includes(v.name)))for(const f of a.frames)for(const mesh of f)if(mesh.color[3]>.01)for(let i=0;i<mesh.vertices.length;i+=2){box[0]=Math.min(box[0],mesh.vertices[i]);box[1]=Math.min(box[1],mesh.vertices[i+1]);box[2]=Math.max(box[2],mesh.vertices[i]);box[3]=Math.max(box[3],mesh.vertices[i+1]);}
   const h=Math.max((box[3]-box[1])*.58,(box[2]-box[0])/1.35*.58);camera={center:[(box[0]+box[2])/2,(box[1]+box[3])/2],half:[h*1.35,h]};}
  gl.uniform2f(gl.getUniformLocation(program,'center'),...camera.center);gl.uniform2f(gl.getUniformLocation(program,'halfSize'),...camera.half);
  const images=[];for(let i=0;i<=32;i++){const index=Math.round(i/32*(v.frames.length-1));images.push(renderAction(id+'/move',index));}
  return{camera,images,duration:v.duration};
 },{id,camera:cameras[id]});cameras[id]=frames.camera;
 for(let i=0;i<frames.images.length;i++)fs.writeFileSync(path.join(out,phase,`${id}-${String(i).padStart(2,'0')}.png`),Buffer.from(frames.images[i].split(',')[1],'base64'));
 fs.writeFileSync(path.join(out,phase,id+'.json'),JSON.stringify({duration:frames.duration,camera:frames.camera}));
 }
 if(phase==='before')fs.writeFileSync(path.join(out,'cameras.json'),JSON.stringify(cameras,null,2));
 console.log('Captured actual preview canvases:',phase,ids.length,'gaits x 33 frames');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
