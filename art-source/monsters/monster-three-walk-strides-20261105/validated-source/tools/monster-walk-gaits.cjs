const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {C,loadRig,meshes}=require('./monster-hurt-build.cjs'),{writeClip,varint}=require('./spine-clip-writer.cjs');
const R=path.resolve(__dirname,'..'),REV='monster-walk-gaits-20261105',A=path.join(R,'art-source/monsters',REV),P=path.join(R,'reports',REV);
const ids=['wolf','bloodZombie','hongmoPigGuard','demonDragonBruiser','zumaGuardian','zumaStatue','womaLeader'];
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save=(p,j)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(j,null,2)+'\n');},copy=(a,b)=>{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);};
const files=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]),inventory=()=>Object.fromEntries(files(path.join(R,'assets')).map(p=>[path.relative(R,p).replaceAll('\\','/'),sha(p)]));
function prepare(){assert(!fs.existsSync(path.join(A,'plan.json')),'Immutable originals already prepared');const catalog=read(path.join(R,'assets/resources/data/monster-catalog.json')).monsters;
 const items=ids.map(id=>{const m=catalog.find(m=>m.id===id),base='assets/resources/'+m.skeleton+'Pixels',ext=fs.existsSync(path.join(R,base+'.skel'))?'.skel':'.json';for(const s of [ext,'.atlas'])copy(path.join(R,base+s),path.join(A,'before',base+s));return{...m,base,ext,runtime:base+ext,sha256:sha(path.join(R,base+ext))};});
 save(path.join(A,'plan.json'),{revision:REV,items});save(path.join(P,'before-assets.json'),inventory());console.log('Prepared 7 immutable current five-action rigs');
}
const smooth=u=>u*u*(3-2*u);
function step(q,offset,support,stride,lift){const phase=((q+offset)%1+1)%1;let distance,height=0,pitch=0;
 if(phase<support){const u=phase/support;distance=stride*(1-2*u);pitch=u<.12?2*(1-smooth(u/.12)):u>.88?-2*smooth((u-.88)/.12):0;}
 else{const u=(phase-support)/(1-support),tangent=-2*stride*(1-support)/support;distance=stride*(-1+2*smooth(u))+tangent*u*(1-u)*(1-2*u);height=lift*Math.sin(Math.PI*u)**2;pitch=-3*Math.sin(2*Math.PI*u);}
 return{phase,support:phase<support,distance,lift:height,pitch};
}
function translateWorld(b,dx,dy){const p=b.parent,det=p.a*p.d-p.b*p.c;b.x+=(p.d*dx-p.b*dy)/det;b.y+=(-p.c*dx+p.a*dy)/det;}
function setWorld(b,x,y){translateWorld(b,x-b.worldX,y-b.worldY);}
function rotateWorld(b,r){const current=Math.atan2(b.c,b.a)*180/Math.PI;b.rotation+=((r-current+540)%360)-180;}
function rigidWorldBone(b,rest,x,y,r){
 const oldAngle=Math.atan2(rest.c,rest.a),angle=r-oldAngle,c=Math.cos(angle),s=Math.sin(angle),a=c*rest.a-s*rest.c,cc=s*rest.a+c*rest.c,bb=c*rest.b-s*rest.d,d=s*rest.b+c*rest.d;
 const p=b.parent,det=p.a*p.d-p.b*p.c,la=(p.d*a-p.b*cc)/det,lc=(-p.c*a+p.a*cc)/det,lb=(p.d*bb-p.b*d)/det,ld=(-p.c*bb+p.a*d)/det;
 setWorld(b,x,y);b.rotation=Math.atan2(lc,la)*180/Math.PI;b.shearX=0;b.scaleX=Math.hypot(la,lc);b.scaleY=Math.hypot(lb,ld);b.shearY=Math.atan2(ld,lb)*180/Math.PI-b.rotation-90;
}
function buildMotion(m){
 const data=loadRig(path.join(A,'before',m.base)),neutral=C.sample(data,'idle',0),h=read(path.join(R,'assets/resources/data/monster-pixels.json')).monsters[m.id].height;
 const wolf=m.id==='wolf',boss=['zumaStatue','womaLeader'].includes(m.id),duration=wolf?1.4:m.id==='zumaGuardian'?1.6:m.id==='bloodZombie'||m.id==='demonDragonBruiser'?1.5:boss?1.4:1.4;
 const support=wolf?.78:.68,stride=h*(wolf?.032:boss?.032:.024),lift=h*(wolf?.025:boss?.016:.014),count=Math.round(duration*60),times=Array.from({length:count+1},(_,i)=>duration*i/count),records=[];
 const legs=boss?[{side:'near',offset:0},{side:'far',offset:.5}]:wolf?[{target:'all21',offset:.75},{target:'all25',offset:.25},{target:'all29',offset:0},{target:'all33',offset:.5}]:[{target:'all9',offset:0},{target:'all12',offset:.5}];
 const poses=times.map((time,index)=>{const q=time/duration,phase=q*Math.PI*2,sk=C.sample(data,'idle',0),contacts=[];
  if(!boss)for(const c of sk.ikConstraints)c.mix=0;
  const body=sk.findBone(boss?'body':'all2');translateWorld(body,0,-h*(boss?.018:wolf?.024:.008)+h*.002*(1-Math.cos(phase*(wolf?4:2))));body.rotation+=(boss?-1.2:0)+.45*Math.sin(phase);sk.updateWorldTransform();
  if(!boss){const upper=sk.findBone(wolf?'all4':'all4');upper.rotation+=(wolf?.4:1)*Math.sin(phase);sk.updateWorldTransform();
   for(const leg of legs){const s=step(q,leg.offset,support,stride,lift),b=sk.findBone(leg.target),rest=neutral.findBone(leg.target);setWorld(b,rest.worldX-s.distance,rest.worldY+s.lift-s.distance*.12);b.rotation=rest.rotation+s.pitch;
    const original=neutral.ikConstraints.find(c=>c.data.target.name===leg.target),ik=sk.ikConstraints.find(c=>c.data.target.name===leg.target),upper=ik.bones[0],lower=ik.bones[1],u0=original.bones[0],l0=original.bones[1],tip=[l0.worldX+l0.a*l0.data.length,l0.worldY+l0.c*l0.data.length],goal=[tip[0]-s.distance,tip[1]+s.lift-s.distance*.12],hip=[upper.worldX,upper.worldY],l1=Math.hypot(l0.worldX-u0.worldX,l0.worldY-u0.worldY),l2=Math.hypot(l0.a,l0.c)*l0.data.length,dx=goal[0]-hip[0],dy=goal[1]-hip[1],length=Math.hypot(dx,dy);
    assert(length<l1+l2,m.id+' unreachable native foot '+leg.target+' '+index);
    const bend=(l0.worldX-u0.worldX)*(tip[1]-l0.worldY)-(l0.worldY-u0.worldY)*(tip[0]-l0.worldX),a=Math.acos(Math.max(-1,Math.min(1,(l1*l1+length*length-l2*l2)/(2*l1*length)))),angle=Math.atan2(dy,dx)+(bend<0?1:-1)*a,knee=[hip[0]+l1*Math.cos(angle),hip[1]+l1*Math.sin(angle)];
    rigidWorldBone(upper,u0,...hip,angle);sk.updateWorldTransform();rigidWorldBone(lower,l0,...knee,Math.atan2(goal[1]-knee[1],goal[0]-knee[0]));sk.updateWorldTransform();
    contacts.push({name:leg.target,...s,x:rest.worldX-s.distance,y:rest.worldY+s.lift-s.distance*.12,chainEnd:goal,upper:upper.data.name,lower:lower.data.name});}
   sk.updateWorldTransform();
  }else{
   for(const leg of legs){const n=leg.side+'Thigh',k=leg.side+'Shin',f=leg.side+'Foot',thigh=sk.findBone(n),shin=sk.findBone(k),foot=sk.findBone(f),nr=neutral.findBone(n),kr=neutral.findBone(k),fr=neutral.findBone(f),s=step(q,leg.offset,support,stride,lift);
    const hip=[thigh.worldX,thigh.worldY],goal=[fr.worldX+s.distance,fr.worldY-s.distance*.16+s.lift],l1=Math.hypot(kr.worldX-nr.worldX,kr.worldY-nr.worldY),l2=Math.hypot(fr.worldX-kr.worldX,fr.worldY-kr.worldY),dx=goal[0]-hip[0],dy=goal[1]-hip[1],d=Math.hypot(dx,dy);
    assert(d<l1+l2-.00001,m.id+' unreachable foot '+leg.side+' '+index+' '+d+' / '+(l1+l2));
    const a=Math.acos(Math.max(-1,Math.min(1,(l1*l1+d*d-l2*l2)/(2*l1*d)))),base=Math.atan2(dy,dx);
    // Both knees bend toward the facing direction; never swap the knee branch mid-cycle.
    const r=base+a,knee=[hip[0]+l1*Math.cos(r),hip[1]+l1*Math.sin(r)];
    rotateWorld(thigh,r*180/Math.PI);sk.updateWorldTransform();setWorld(shin,...knee);rotateWorld(shin,Math.atan2(goal[1]-knee[1],goal[0]-knee[0])*180/Math.PI);sk.updateWorldTransform();setWorld(foot,...goal);rotateWorld(foot,s.pitch);sk.updateWorldTransform();
    contacts.push({name:leg.side,...s,x:goal[0],y:goal[1],hip,knee,reach:d,length:l1+l2});
   }
   // The shoulders and held weapon retain their hierarchy; wings settle instead of flapping.
   if(m.id==='womaLeader')for(const name of ['nearWing','nearWingFold','nearWingTip','farWing','farWingFold','farWingTip']){const b=sk.findBone(name);b.rotation+=.5*Math.sin(phase+(name.startsWith('near')?0:.6));}
   sk.updateWorldTransform();
  }
  records.push({time,contacts});return sk;
 });
 return{data,duration,support,stride,lift,times,poses,records};
}
function jsonClip(data,times,poses){const out={bones:{}};for(const setup of data.bones){const tracks={translate:[],rotate:[],scale:[],shear:[]};let last;
 for(let i=0;i<poses.length;i++){const b=poses[i].bones[setup.index],t=times[i];let angle=b.rotation-setup.rotation;if(last!==undefined)angle=last+((angle-last+540)%360)-180;last=angle;tracks.translate.push({time:t,x:b.x-setup.x,y:b.y-setup.y});tracks.rotate.push({time:t,angle});tracks.scale.push({time:t,x:b.scaleX/setup.scaleX,y:b.scaleY/setup.scaleY});tracks.shear.push({time:t,x:b.shearX-setup.shearX,y:b.shearY-setup.shearY});}
 out.bones[setup.name]=tracks;
 }return out;}
function build(){const active=read(path.join(R,'art-source/monsters/actions-active.json'));assert(active.movementRevision===REV||!active.movementRevision,'Later movement revision is active; refuse overwrite');const receipts=[],samples={};for(const m of read(path.join(A,'plan.json')).items){assert.equal(sha(path.join(A,'before',m.runtime)),m.sha256);const motion=buildMotion(m),base=path.join(A,'before',m.base);let bytes;
 if(m.ext==='.json'){const j=read(base+'.json'),clip=jsonClip(motion.data,motion.times,motion.poses);if(m.id==='womaLeader')clip.slots={head:{attachment:[{time:0,name:'head'}]},swipe:{color:[{time:0,color:'ffffff00'}]},dust:{color:[{time:0,color:'ffffff00'}]}};j.animations.move=JSON.parse(JSON.stringify(clip,(k,v)=>typeof v==='number'?Number(v.toFixed(8)):v));bytes=Buffer.from(JSON.stringify(j,null,2)+'\n');}
 else{const raw=fs.readFileSync(base+'.skel'),d=motion.data;bytes=Buffer.concat([raw.subarray(0,d.binaryAnimationOffset),varint(d.animations.length),...d.binaryAnimations.map(a=>a.name==='move'?writeClip(d,'move',motion.times,motion.poses):raw.subarray(a.start,a.end))]);}
 const target=path.join(A,'generated',m.runtime);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);copy(base+'.atlas',path.join(A,'generated',m.base+'.atlas'));
 receipts.push({id:m.id,runtime:m.runtime,master:path.relative(R,target).replaceAll('\\','/'),sha256:sha(target),beforeSha256:m.sha256,duration:motion.duration,supportDuty:motion.support,strideAmplitude:motion.stride,footLift:motion.lift,animationChanged:'move'});samples[m.id]=motion.records;
 }save(path.join(A,'registration.json'),{revision:REV,receipts,method:'New planted walking gait from the approved idle pose. Four-beat canine walk / alternating supported biped steps. No running clip slow-down. Existing non-movement clips and all artwork retained.',imagegenCalls:0,paidApiCalls:0});save(path.join(A,'motion-samples.json'),samples);console.log('Built 7 supported walking gaits');}
function install(){const reg=read(path.join(A,'registration.json'));assert(!read(path.join(R,'art-source/monsters/actions-active.json')).movementSource,'Refuse older installation over a movement amendment');for(const r of reg.receipts)assert.equal(sha(path.join(R,r.runtime)),r.beforeSha256);for(const r of reg.receipts)copy(path.join(R,r.master),path.join(R,r.runtime));
 for(const name of ['actions-active.json','monster-review-active.json','nine-map-rosters-active.json','zuma-statue-active.json','woma-leader-active.json']){const p=path.join(R,'art-source/monsters',name),j=read(p);copy(p,path.join(A,'before-active',name));j.movementRevision=REV;j.movementSource='art-source/monsters/'+REV+'/registration.json';save(p,j);}console.log('Installed 7 move-only amendments; five actions retained');}
function rebuild(){const prior=read(path.join(A,'registration.json'));for(const r of prior.receipts)assert.equal(sha(path.join(R,r.runtime)),r.sha256,'Concurrent change');save(path.join(P,'previous-registration.json'),prior);build();for(const r of read(path.join(A,'registration.json')).receipts)copy(path.join(R,r.master),path.join(R,r.runtime));}
function verify(){const active=read(path.join(R,'art-source/monsters/actions-active.json'));if(active.movementVerificationTool&&active.movementVerificationTool!=='tools/monster-walk-gaits.cjs'){require('node:child_process').execFileSync(process.execPath,[path.join(R,active.movementVerificationTool),'verify'],{stdio:'inherit'});return;}if(active.movementRevision==='monster-five-moves-restored-20261105'){require('node:child_process').execFileSync(process.execPath,[path.join(R,'tools/monster-five-moves-restored.cjs'),'verify'],{stdio:'inherit'});return;}const reg=read(path.join(A,'registration.json')),metrics=[];let poses=0,vertices=0,maxLoopError=0,maxFootError=0;
 for(const m of read(path.join(A,'plan.json')).items){const old=loadRig(path.join(A,'before',m.base)),d=loadRig(path.join(R,m.base)),r=reg.receipts.find(r=>r.id===m.id);assert.equal(sha(path.join(R,r.runtime)),r.sha256);assert.equal(sha(path.join(R,r.master)),r.sha256);assert.deepEqual(Array.from(d.animations,a=>a.name),['idle','move','attack','die','hurt']);
  if(m.ext==='.json'){const a=read(path.join(A,'before',m.runtime)),b=read(path.join(R,m.runtime));delete a.animations.move;delete b.animations.move;assert.deepEqual(a,b,m.id+' changed beyond move');}
  else{const a=fs.readFileSync(path.join(A,'before',m.runtime)),b=fs.readFileSync(path.join(R,m.runtime));assert.deepEqual(a.subarray(0,old.binaryAnimationOffset),b.subarray(0,d.binaryAnimationOffset));for(const x of old.binaryAnimations.filter(a=>a.name!=='move')){const y=d.binaryAnimations.find(a=>a.name===x.name);assert.deepEqual(a.subarray(x.start,x.end),b.subarray(y.start,y.end),m.id+' '+x.name);}}
  const duration=d.findAnimation('move').duration,first=meshes(C.sample(d,'move',0)),last=meshes(C.sample(d,'move',duration));for(let i=0;i<first.length;i++)for(let j=0;j<first[i].vertices.length;j++)maxLoopError=Math.max(maxLoopError,Math.abs(first[i].vertices[j]-last[i].vertices[j]));
  const samples=read(path.join(A,'motion-samples.json'))[m.id];let minSupport=9,maxSupport=0;
  for(const s of samples){const count=s.contacts.filter(c=>c.support).length;minSupport=Math.min(minSupport,count);maxSupport=Math.max(maxSupport,count);assert(count>0,m.id+' airborne');const sk=C.sample(d,'move',s.time);for(const c of s.contacts){const foot=sk.findBone(c.name==='near'||c.name==='far'?c.name+'Foot':c.name);maxFootError=Math.max(maxFootError,Math.hypot(foot.worldX-c.x,foot.worldY-c.y));if(c.chainEnd){const end=sk.findBone(c.lower);maxFootError=Math.max(maxFootError,Math.hypot(end.worldX+end.a*end.data.length-c.chainEnd[0],end.worldY+end.c*end.data.length-c.chainEnd[1]));}}}
  for(let i=0;i<=Math.ceil(duration*60);i++){const sk=C.sample(d,'move',Math.min(duration,i/60));for(const b of sk.bones)assert([b.worldX,b.worldY,b.a,b.b,b.c,b.d].every(Number.isFinite));for(const mesh of meshes(sk)){vertices+=mesh.vertices.length/2;assert(mesh.vertices.every(Number.isFinite));}poses++;}
  metrics.push({id:m.id,duration,supportDuty:r.supportDuty,minSupport,maxSupport});
 }assert(maxLoopError<.002,'Loop discontinuity '+maxLoopError);assert(maxFootError<.002,'Foot path mismatch '+maxFootError);
 const before=read(path.join(P,'before-assets.json')),now=inventory(),changed=Object.keys(before).filter(k=>before[k]!==now[k]),allowed=reg.receipts.map(r=>r.runtime);assert.deepEqual(Object.keys(now).sort(),Object.keys(before).sort());assert.deepEqual(changed.sort(),allowed.sort());
 save(path.join(P,'verification.json'),{passed:true,onlySevenMovementClipsChanged:true,nonMovementClipsByteOrObjectIdentical:true,fiveActionsFor28Preserved:true,poses,vertices,maxLoopError,maxFootError,metrics,scope:{changed,added:[],removed:[]},PNGAtlasTSMapsRostersBattleEconomyAndOtherMonstersUnchanged:true});console.log('PASS 7 move-only rigs, support contacts throughout, loop error',maxLoopError,'foot path error',maxFootError);}
module.exports={R,A,P,REV,ids,read,save,sha,files,buildMotion,step,translateWorld,setWorld,rotateWorld,rigidWorldBone,jsonClip};
if(require.main===module){const commands={prepare,build,install,rebuild,verify};assert(commands[process.argv[2]]);commands[process.argv[2]]();}
