/** Normalize the current 28 rigs from immutable originals, without changing their art or retained animation payloads. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm');
const {C,loadRig,meshes}=require('./monster-hurt-build.cjs');
const {writeClip,varint}=require('./spine-clip-writer.cjs');
const {isDeepStrictEqual}=require('node:util');
const R=path.resolve(__dirname,'..'),REV='monster-five-actions-20261105',A=path.join(R,'art-source/monsters',REV),P=path.join(R,'reports',REV);
const ACTIONS=['idle','move','attack','die','hurt'];
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save=(p,j)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(j,null,2)+'\n');};
const copy=(a,b)=>{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);};
const files=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]);
const inventory=()=>Object.fromEntries(files(path.join(R,'assets')).map(p=>[path.relative(R,p).replaceAll('\\','/'),sha(p)]));
function prepare(){
 assert(!fs.existsSync(path.join(A,'plan.json')),'Already prepared: originals must remain immutable');
 const ts=fs.readFileSync(path.join(R,'assets/scripts/MonsterConfig.ts'),'utf8');
 const move=vm.runInNewContext('('+ts.match(/export const MONSTER_MOVE=(\{[^;]+?\}) as const/)[1]+')');
 const items=read(path.join(R,'assets/resources/data/monster-catalog.json')).monsters.filter(m=>m.skeleton).map(m=>{
  const base='assets/resources/'+m.skeleton+'Pixels',ext=fs.existsSync(path.join(R,base+'.skel'))?'.skel':'.json',d=loadRig(path.join(R,base));
  for(const suffix of [ext,'.atlas'])copy(path.join(R,base+suffix),path.join(A,'before',base+suffix));
  return {...m,base,ext,runtime:base+ext,movement:move[m.id],beforeActions:d.animations.map(a=>a.name),addedHurt:!d.findAnimation('hurt'),beforeSha256:sha(path.join(R,base+ext))};
 });
 assert.equal(items.length,28);
 for(const rel of ['assets/scripts/DemoGame.ts','assets/scripts/MonsterConfig.ts','assets/scripts/MonsterTestViewer.ts','tools/verify-resources.py'])copy(path.join(R,rel),path.join(A,'before',rel));
 save(path.join(A,'plan.json'),{revision:REV,actions:ACTIONS,items});save(path.join(P,'before-assets.json'),inventory());
 console.log('Prepared immutable originals for 28 monsters; missing hurt:',items.filter(m=>m.addedHurt).length);
}
function envelope(t){const keys=[[0,0],[1/15,1],[.14,.7],[.24,.2],[.4,0]];for(let i=1;i<keys.length;i++)if(t<=keys[i][0]+1e-9){let u=Math.max(0,Math.min(1,(t-keys[i-1][0])/(keys[i][0]-keys[i-1][0])));u=u*u*(3-2*u);return keys[i-1][1]*(1-u)+keys[i][1]*u;}return 0;}
function translateWorld(b,dx,dy){const p=b.parent,det=p.a*p.d-p.b*p.c;b.x+=(p.d*dx-p.b*dy)/det;b.y+=(-p.c*dx+p.a*dy)/det;}
function hurtPoses(d,m){
 const h=read(path.join(R,'assets/resources/data/monster-pixels.json')).monsters[m.id].height;
 const facing=['demonDragonBladesman','scarecrow'].includes(m.id)?1:-1;
 const times=Array.from({length:25},(_,i)=>i/60);
 const poses=times.map(t=>{
  const sk=C.sample(d,'idle',0),w=envelope(t),bone=n=>{const b=sk.findBone(n);assert(b,m.id+' '+n);return b;};
  if(m.id==='niumoKing'){
   // This approved rig has root siblings: transform the complete upper body together.
   const pivot=bone('all2'),theta=-5*w*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
   for(const name of ['all5','all6','all13','all14','all15','all16','all17','all18']){
    const b=bone(name),dx=b.worldX-pivot.worldX,dy=b.worldY-pivot.worldY;
    translateWorld(b,c*dx-s*dy-dx+h*.007*w,s*dx+c*dy-dy-h*.003*w);b.rotation-=5*w;
   }
  }else{
   const upper=m.id==='scorpionSnake'?'JX13':m.id==='hookCat'?'ALL11':['demonDragonBladesman','scarecrow'].includes(m.id)?'archer11':m.id==='wolf'?'all4':'all4';
   const b=bone(upper);translateWorld(b,-facing*h*.012*w,-h*.004*w);b.rotation+=facing*7*w;
   if(m.id==='scorpionSnake')bone('JX10').rotation-=6*w;
   // Leave the pelvis, supporting legs and foot targets at the neutral pose.
  }
  sk.updateWorldTransform();return sk;
 });
 return {times,poses};
}
function jsonClip(d,times,poses){
 const clip={bones:{}};
 for(const setup of d.bones){const channels={};for(const [name,props]of [['rotate',['rotation']],['translate',['x','y']],['scale',['scaleX','scaleY']],['shear',['shearX','shearY']]]){
  const frames=poses.map((p,i)=>{const b=p.bones[setup.index],frame={time:times[i]};props.forEach((key,k)=>frame[name==='rotate'?'angle':k?'y':'x']=name==='scale'?b[key]/setup[key]:b[key]-setup[key]);return frame;});
  if(frames.some(f=>Object.entries(f).some(([k,v])=>k!=='time'&&Math.abs(v-(name==='scale'?1:0))>1e-7)))channels[name]=frames;
 }if(Object.keys(channels).length)clip.bones[setup.name]=channels;}
 const slots={};d.slots.forEach((s,i)=>{const a=poses[0].slots[i].getAttachment()?.name??null;if(a!==s.attachmentName)slots[s.name]={attachment:[{time:0,name:a}]};assert(poses.every(p=>p.slots[i].deform.length===0),'Review JSON deform explicitly');});
 if(Object.keys(slots).length)clip.slots=slots;
 return clip;
}
function string(s){const b=Buffer.from(s,'utf8');return Buffer.concat([varint(b.length+1),b]);}
function build(){
 const currentActive=path.join(R,'art-source/monsters/actions-active.json');assert(!fs.existsSync(currentActive)||!read(currentActive).movementSource,'Newer walking gaits are active; refuse to restore the earlier movement clips');
 const plan=read(path.join(A,'plan.json')),receipts=[];
 for(const m of plan.items){const base=path.join(A,'before',m.base);assert.equal(sha(base+m.ext),m.beforeSha256,'Immutable original changed: '+m.id);assert.equal(sha(base+'.atlas'),read(path.join(P,'before-assets.json'))[m.base+'.atlas'],'Immutable atlas changed: '+m.id);const d=loadRig(base),retained={idle:'idle',move:m.movement,attack:'attack',die:'die',hurt:'hurt'};let out;
  const added=m.addedHurt?hurtPoses(d,m):null;
  if(m.ext==='.json'){
   const j=read(base+m.ext),original=j.animations;j.animations=Object.fromEntries(ACTIONS.map(n=>[n,n==='hurt'&&added?jsonClip(d,added.times,added.poses):original[retained[n]]]));
   for(const n of ACTIONS)assert(j.animations[n],m.id+' '+n);out=Buffer.from(JSON.stringify(j,null,2)+'\n');
  }else{
   const raw=fs.readFileSync(base+m.ext),clips=ACTIONS.map(n=>{
    if(n==='hurt'&&added)return writeClip(d,n,added.times,added.poses);
    const a=d.binaryAnimations.find(a=>a.name===retained[n]);assert(a,m.id+' '+n);
    return Buffer.concat([string(n),raw.subarray(a.start+string(a.name).length,a.end)]);
   });out=Buffer.concat([raw.subarray(0,d.binaryAnimationOffset),varint(5),...clips]);
  }
  const target=path.join(A,'generated',m.runtime);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,out);copy(base+'.atlas',path.join(A,'generated',m.base+'.atlas'));
  assert.deepEqual(Array.from(loadRig(path.join(A,'generated',m.base)).animations,a=>a.name),ACTIONS);
  receipts.push({id:m.id,runtime:m.runtime,master:path.relative(R,target).replaceAll('\\','/'),sha256:sha(target),beforeSha256:m.beforeSha256,movementSource:m.movement,addedHurt:m.addedHurt,removed:m.beforeActions.filter(n=>!['idle',m.movement,'attack','die','hurt'].includes(n))});
 }
 save(path.join(A,'registration.json'),{revision:REV,actions:ACTIONS,method:'Retained JSON tracks / binary payloads preserved; selected locomotion renamed move; missing hurt authored from idle with planted foot IK and coherent upper-body recoil, 25 sampled keys / 0.4s.',newImageGenerationCalls:0,paidApiCalls:0,receipts});
 console.log('Built 28 rigs with exactly five actions; 15 new hurt clips; source art untouched');
}
function install(){
 assert(!fs.existsSync(path.join(R,'art-source/monsters/actions-active.json')),'Already installed; refuse original overwrite');
 const reg=read(path.join(A,'registration.json'));for(const r of reg.receipts){assert.equal(sha(path.join(R,r.runtime)),r.beforeSha256,r.runtime);assert.equal(sha(path.join(R,r.master)),r.sha256);}
 for(const r of reg.receipts)copy(path.join(R,r.master),path.join(R,r.runtime));
 for(const p of files(path.join(R,'art-source/monsters')).filter(p=>path.dirname(p)===path.join(R,'art-source/monsters')&&p.endsWith('-active.json'))){const j=read(p);copy(p,path.join(A,'before-active',path.basename(p)));j.actionStandardRevision=REV;j.actionStandardSource='art-source/monsters/'+REV+'/registration.json';save(p,j);}
 save(path.join(R,'art-source/monsters/actions-active.json'),{revision:REV,source:'art-source/monsters/'+REV+'/registration.json',report:'reports/'+REV+'/verification.json',activeMonsterCount:28,actions:ACTIONS,newHurtCount:15,archivedOriginals:'art-source/monsters/'+REV+'/before'});
 console.log('Installed 28 current rigs and appended action-standard pointers; prior geometry/texture/art/placement sources retained');
}
function rebuild(){
 assert.equal(read(path.join(R,'art-source/monsters/actions-active.json')).revision,REV);
 assert(!read(path.join(R,'art-source/monsters/actions-active.json')).movementSource,'Newer walking gaits are active; use their builder');
 const previous=read(path.join(A,'registration.json'));for(const r of previous.receipts)assert.equal(sha(path.join(R,r.runtime)),r.sha256,'Concurrent edit: '+r.runtime);
 save(path.join(P,'previous-build-registration.json'),previous);build();
 for(const r of read(path.join(A,'registration.json')).receipts)copy(path.join(R,r.master),path.join(R,r.runtime));
}
function vertexDelta(a,b){assert.equal(a.length,b.length);let error=0;for(let i=0;i<a.length;i++){assert.equal(a[i].vertices.length,b[i].vertices.length);assert.deepEqual(a[i].uv,b[i].uv);for(let k=0;k<a[i].vertices.length;k++)error=Math.max(error,Math.abs(a[i].vertices[k]-b[i].vertices[k]));}return error;}
function verify(){
 const active=read(path.join(R,'art-source/monsters/actions-active.json'));
 if(active.movementRevision==='monster-walk-gaits-20261105'){require('node:child_process').execFileSync(process.execPath,[path.join(R,'tools/monster-walk-gaits.cjs'),'verify'],{stdio:'inherit'});return;}
 const plan=read(path.join(A,'plan.json')),reg=read(path.join(A,'registration.json'));let retainedPoses=0,newPoses=0,maxError=0;const results=[];
 for(const m of plan.items){const old=loadRig(path.join(A,'before',m.base)),now=loadRig(path.join(R,m.base)),r=reg.receipts.find(r=>r.id===m.id);assert.equal(sha(path.join(R,r.runtime)),r.sha256);assert.equal(sha(path.join(R,r.master)),r.sha256);assert.deepEqual(Array.from(now.animations,a=>a.name),ACTIONS);
  const mapping={idle:'idle',move:m.movement,attack:'attack',die:'die',hurt:'hurt'},raw=fs.readFileSync(path.join(A,'before',m.runtime)),next=fs.readFileSync(path.join(R,m.runtime));
  if(m.ext==='.skel'){assert.deepEqual(raw.subarray(0,old.binaryAnimationOffset),next.subarray(0,now.binaryAnimationOffset));for(const n of ACTIONS.filter(n=>n!=='hurt'||!m.addedHurt)){const x=old.binaryAnimations.find(a=>a.name===mapping[n]),y=now.binaryAnimations.find(a=>a.name===n);assert.deepEqual(raw.subarray(x.start+string(x.name).length,x.end),next.subarray(y.start+string(n).length,y.end),m.id+' '+n);}}
  else{const a=read(path.join(A,'before',m.runtime)),b=read(path.join(R,m.runtime));for(const n of ACTIONS.filter(n=>n!=='hurt'||!m.addedHurt))assert.deepEqual(a.animations[mapping[n]],b.animations[n]);delete a.animations;delete b.animations;assert.deepEqual(a,b);}
  for(const n of ACTIONS.filter(n=>n!=='hurt'||!m.addedHurt)){const a=old.findAnimation(mapping[n]),b=now.findAnimation(n);assert.equal(a.duration,b.duration);for(let i=0;i<=Math.ceil(a.duration*20);i++){const t=Math.min(a.duration,i/20),error=vertexDelta(meshes(C.sample(old,mapping[n],t)),meshes(C.sample(now,n,t)));maxError=Math.max(maxError,error);assert(error<1e-5,m.id+' '+n);retainedPoses++;}}
  let maxMotion=0,anchorError=0;
  if(m.addedHurt){const neutral=C.sample(now,'idle',0),rest=meshes(neutral),h=now.findAnimation('hurt');assert(Math.abs(h.duration-.4)<1e-6);
   const feet=now.ikConstraints.filter(c=>/^(all9|all12|all21|all25|all29|all33|ALL6|ALL10|archer7|archer10|JX16|JX17|JX18|JX21)$/.test(c.name));
   for(let i=0;i<=24;i++){const sk=C.sample(now,'hurt',i/60),v=meshes(sk);for(const b of sk.bones)assert([b.worldX,b.worldY,b.a,b.b,b.c,b.d].every(Number.isFinite),m.id);const motion=vertexDelta(rest,v);maxMotion=Math.max(maxMotion,motion);if(i===0||i===24)assert(motion<.001,m.id+' hurt endpoint '+motion);
    for(const c of feet){const end=sk.findBone(c.bones[c.bones.length-1].name),oldEnd=neutral.findBone(end.data.name),point=b=>[b.worldX+b.a*b.data.length,b.worldY+b.c*b.data.length],x=point(end),y=point(oldEnd);anchorError=Math.max(anchorError,Math.hypot(x[0]-y[0],x[1]-y[1]));}newPoses++;
   }assert(maxMotion>1,m.id+' static hurt');assert(anchorError<.5,m.id+' foot drift '+anchorError);
  }
  results.push({id:m.id,actions:ACTIONS,addedHurt:m.addedHurt,maxHurtVertexMotion:maxMotion,maximumFootEndpointDrift:anchorError});
 }
 const before=read(path.join(P,'before-assets.json')),current=inventory(),changed=Object.keys(before).filter(k=>before[k]!==current[k]),added=Object.keys(current).filter(k=>!before[k]),removed=Object.keys(before).filter(k=>!current[k]);
 const allowed=new Set([...reg.receipts.map(r=>r.runtime),...['DemoGame.ts','MonsterConfig.ts','MonsterTestViewer.ts'].map(n=>'assets/scripts/'+n)]);
 for(const rel of changed)assert(allowed.has(rel)||rel.endsWith('.meta')&&reg.receipts.some(r=>r.runtime+'.meta'===rel),'Unexpected asset changed: '+rel);assert.deepEqual(added,[]);assert.deepEqual(removed,[]);
 save(path.join(P,'verification.json'),{passed:true,monsters:28,actionsPerMonster:5,totalActions:140,addedHurt:15,retainedPoses,newPoses,maxRetainedVertexError:maxError,results,scope:{changed,added,removed},mapsEconomyPNGAtlasAndOtherAssetsUnchanged:true});
 console.log('PASS 28 x 5 actions;',retainedPoses,'retained poses identical;',newPoses,'new hurt poses finite, distinct, recover and retain foot anchors');
}
function compiled(){
 const reg=read(path.join(A,'registration.json')),all=files(path.join(R,'build/web-desktop')),byname=new Map(all.map(p=>[path.basename(p),p])),has=(j,target)=>isDeepStrictEqual(j,target)||!!j&&typeof j==='object'&&Object.values(j).some(v=>has(v,target));
 const textures=read(path.join(R,read(path.join(R,'art-source/monsters/size-standard-active.json')).textureSource)).receipts;
 const verified=[];for(const rel of reg.receipts.flatMap(r=>[r.runtime,r.runtime.replace(/\.(json|skel)$/,'.atlas'),textures.find(t=>t.id===r.id).runtime])){
  const p=path.join(R,rel),uuid=read(p+'.meta').uuid,ext=path.extname(p),built=byname.get(uuid+ext)||byname.get(uuid+'.bin');assert(built,rel);if(ext==='.json')assert(has(read(built),read(p)),rel);else assert.equal(sha(p),sha(built),rel);verified.push(rel);
 }
 const names=['DemoGame.ts','MonsterTestViewer.ts','MonsterConfig.ts','Battle.ts','DisplaySettings.ts'],maps=all.filter(p=>p.endsWith('.js.map')).map(read);
 for(const n of names){const text=fs.readFileSync(path.join(R,'assets/scripts',n),'utf8').replaceAll('\r\n','\n'),found=maps.flatMap(j=>(j.sources||[]).map((s,i)=>[s,j.sourcesContent?.[i]])).filter(([s])=>s.replaceAll('\\','/').endsWith('/'+n));assert(found.length,n);for(const [,s]of found)assert.equal(s.replaceAll('\r\n','\n'),text,n);}
 save(path.join(P,'compiled.json'),{passed:true,resources:verified,completeSourceMappings:names});console.log('PASS',verified.length,'compiled resources and five complete TS source mappings');
}
module.exports={R,A,P,REV,ACTIONS,read,save,files,sha};
if(require.main===module){const commands={prepare,build,install,rebuild,verify,compiled};assert(commands[process.argv[2]],'prepare|build|install|rebuild|verify|compiled');commands[process.argv[2]]();}
