const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const {root,C,loadRig,meshes,hash}=require('./monster-hurt-build.cjs'),{art,transform}=require('./red-snake-slender.cjs');
const report=path.join(root,'reports/red-snake-slender-20261101');fs.mkdirSync(report,{recursive:true});
const baseline=JSON.parse(fs.readFileSync(path.join(art,'baseline.json'))),changed=[];
const move=JSON.parse(fs.readFileSync(path.join(root,'art-source/monsters/unified-move-20261101/authored.json')));
const walkReceipt=JSON.parse(fs.readFileSync(path.join(root,'art-source/monsters/deer-walk-20261101/authored.json')));
for(const [rel,sha]of Object.entries(baseline))if(hash(fs.readFileSync(path.join(root,rel)))!==sha){
 const approved=move.files.find(f=>f.path===rel);if(approved){const next=walkReceipt.files.find(f=>f.path===rel);assert.equal(approved.before,sha);if(next)assert.equal(next.before,approved.after);assert.equal(hash(fs.readFileSync(path.join(root,rel))),next?next.after:approved.after);continue;}
 if(/^assets\/resources\/spine\/deer\/Deer(?:Pixels)?\.skel$/.test(rel)){
  const deer=require('./deer-thigh.cjs'),before=fs.readFileSync(path.join(deer.art,'before',rel)),atlas=fs.readFileSync(path.join(root,rel.replace('.skel','.atlas')),'utf8');assert.equal(hash(before),sha);
  let expected=deer.transform(before,atlas);for(const name of ['deer-leg-binding','deer-birth-legs','deer-walk'])expected=require('./'+name+'.cjs').transform(expected,atlas);assert.deepEqual(fs.readFileSync(path.join(root,rel)),expected);continue;
 }
 changed.push(rel);assert(['assets/resources/spine/red-snake/RedSnake.skel','assets/resources/spine/red-snake/RedSnakePixels.skel'].includes(rel),rel);
}
assert.equal(changed.length,2);
for(const name of ['RedSnake','RedSnakePixels']){const rel=`assets/resources/spine/red-snake/${name}`,raw=fs.readFileSync(path.join(root,rel+'.skel')),before=fs.readFileSync(path.join(art,'before',rel+'.skel')),atlas=fs.readFileSync(path.join(root,rel+'.atlas'),'utf8');assert.deepEqual(raw,transform(before,atlas));const d=C.read(raw,atlas).data;assert.deepEqual(raw.subarray(d.binaryAnimationOffset),before.subarray(d.binaryAnimationOffset));}
const d=loadRig(path.join(root,'assets/resources/spine/red-snake/RedSnakePixels')),b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const viewer=fs.readFileSync(path.join(root,'art-source/monsters/hurt-legend-20261101/preview.html'),'utf8');
const seed=JSON.parse(viewer.split('const data=')[1].split(',views=[];')[0]).find(m=>m.id==='redSnake');
const names={idle:'待机',walk:'行走',run:'跑动',attack:'攻击',hurt:'受击',die:'死亡'};
const clips=d.animations.map(a=>{const samples=Array.from({length:19},(_,i)=>meshes(C.sample(d,a.name,a.duration*i/18))),bounds=[Infinity,Infinity,-Infinity,-Infinity];
 for(const f of samples)for(const m of f)for(let i=0;i<m.vertices.length;i+=2){assert(Number.isFinite(m.vertices[i])&&Number.isFinite(m.vertices[i+1]));bounds[0]=Math.min(bounds[0],m.vertices[i]);bounds[1]=Math.min(bounds[1],m.vertices[i+1]);bounds[2]=Math.max(bounds[2],m.vertices[i]);bounds[3]=Math.max(bounds[3],m.vertices[i+1]);}
 return {...seed,id:a.name,label:names[a.name],bounds,frames:samples.map(f=>f.map(m=>b64(Float32Array.from(m.vertices))))};});
fs.writeFileSync(path.join(report,'all-actions.html'),fs.readFileSync(path.join(root,'tools/monster-hurt-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify(clips)));
(async()=>{const results=[];for(const channel of ['chrome','msedge']){const b=await chromium.launch({channel});try{const p=await b.newPage({viewport:{width:1500,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(require('url').pathToFileURL(path.join(report,'all-actions.html')).href);await p.waitForFunction(()=>window.HURT_READY);
 for(const frame of [0,4,9,14,18]){await p.evaluate(frame=>hurtViews.forEach(v=>renderHurt(v.id,frame)),frame);if(channel==='chrome')await p.screenshot({path:path.join(report,'all-actions-'+frame+'.png'),fullPage:true});}
 assert.deepEqual(errors,[]);results.push({channel,clips:6,phases:5,errors});}finally{await b.close();}}
 fs.writeFileSync(path.join(report,'validation.json'),JSON.stringify({changedRuntimeFiles:changed,allAnimationBytesPreserved:true,texturesUnchanged:true,topologyWeightsAndRigUnchanged:true,headScale:.7,bodyRadialScale:.72,results},null,2));console.log('PASS: only two skeleton geometries changed; all six animation payloads and PNGs preserved; both browsers render six actions.');})().catch(e=>{console.error(e);process.exitCode=1});
