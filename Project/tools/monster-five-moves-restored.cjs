/** Restore only the five user-selected locomotion clips from the immutable pre-walk resources. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {C,loadRig}=require('./monster-hurt-build.cjs');
const {R,read,save,sha,files}=require('./monster-walk-gaits.cjs');
const REV='monster-five-moves-restored-20261105',A=path.join(R,'art-source/monsters',REV),P=path.join(R,'reports',REV),ids=['wolf','bloodZombie','hongmoPigGuard','demonDragonBruiser','zumaGuardian'];
const copy=(a,b)=>{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);},inventory=()=>Object.fromEntries(files(path.join(R,'assets')).map(p=>[path.relative(R,p).replaceAll('\\','/'),sha(p)]));
function install(){
 assert(!fs.existsSync(path.join(A,'registration.json')),'Already restored; refuse repeated installation');
 const prior=read(path.join(R,'art-source/monsters/monster-walk-gaits-20261105/registration.json')),plan=read(path.join(R,'art-source/monsters/monster-walk-gaits-20261105/plan.json'));
 const baseline=read(path.join(R,'art-source/monsters/monster-five-actions-20261105/registration.json'));
 const receipts=[];save(path.join(P,'before-assets.json'),inventory());
 for(const r of prior.receipts){assert.equal(sha(path.join(R,r.runtime)),r.sha256,'Concurrent revision: '+r.id);
  if(!ids.includes(r.id)){receipts.push({...r,retained:true,retainedSource:'art-source/monsters/monster-walk-gaits-20261105/registration.json'});continue;}
  const m=plan.items.find(m=>m.id===r.id),original='art-source/monsters/monster-walk-gaits-20261105/before/'+r.runtime;
  assert.equal(sha(path.join(R,original)),m.sha256);assert.equal(m.sha256,baseline.receipts.find(x=>x.id===r.id).sha256);
  copy(path.join(R,r.runtime),path.join(A,'before',r.runtime));copy(path.join(R,original),path.join(A,'masters',r.runtime));
  receipts.push({id:r.id,runtime:r.runtime,master:'art-source/monsters/'+REV+'/masters/'+r.runtime,sha256:m.sha256,beforeSha256:r.sha256,original,restored:true,duration:loadRig(path.join(R,'art-source/monsters/monster-walk-gaits-20261105/before',m.base)).findAnimation('move').duration});
 }
 // The four non-movement binary payloads are identical, so a byte-exact resource restoration changes only move.
 for(const r of receipts.filter(r=>r.restored)){const base=r.runtime.replace(/\.skel$/,''),before=loadRig(path.join(R,base)),original=loadRig(path.join(R,r.original.replace(/\.skel$/,''))),x=fs.readFileSync(path.join(R,r.runtime)),y=fs.readFileSync(path.join(R,r.original));
  assert.deepEqual(x.subarray(0,before.binaryAnimationOffset),y.subarray(0,original.binaryAnimationOffset));
  for(const a of before.binaryAnimations.filter(a=>a.name!=='move')){const b=original.binaryAnimations.find(b=>b.name===a.name);assert.deepEqual(x.subarray(a.start,a.end),y.subarray(b.start,b.end),r.id+' '+a.name);}
 }
 save(path.join(A,'registration.json'),{revision:REV,restoredIds:ids,retainedWalkingIds:['zumaStatue','womaLeader'],previousSource:'art-source/monsters/monster-walk-gaits-20261105/registration.json',receipts,newImages:0,paidApiCalls:0});
 for(const r of receipts.filter(r=>r.restored))copy(path.join(R,r.master),path.join(R,r.runtime));
 for(const name of ['actions-active.json','monster-review-active.json','nine-map-rosters-active.json']){const p=path.join(R,'art-source/monsters',name),j=read(p);copy(p,path.join(A,'before-active',name));j.movementRevision=REV;j.movementSource='art-source/monsters/'+REV+'/registration.json';j.movementReport='reports/'+REV+'/summary.json';j.movementDocumentation='docs/'+REV+'.txt';save(p,j);}
 console.log('Restored five exact original resources; both boss walking fixes retained');
}
function verify(){const active=read(path.join(R,'art-source/monsters/actions-active.json'));if(active.movementVerificationTool&&active.movementVerificationTool!=='tools/monster-five-moves-restored.cjs'){require('node:child_process').execFileSync(process.execPath,[path.join(R,active.movementVerificationTool),'verify'],{stdio:'inherit'});return;}const reg=read(path.join(A,'registration.json')),before=read(path.join(P,'before-assets.json')),now=inventory(),results=[];let poses=0;
 for(const r of reg.receipts){assert.equal(sha(path.join(R,r.runtime)),r.sha256);assert.equal(sha(path.join(R,r.master)),r.sha256);if(r.restored)assert.equal(sha(path.join(R,r.original)),r.sha256);const base=r.runtime.replace(/\.(json|skel)$/, ''),d=loadRig(path.join(R,base));assert.deepEqual(Array.from(d.animations,a=>a.name),['idle','move','attack','die','hurt']);
  for(const a of d.animations)for(let i=0;i<=Math.ceil(a.duration*30);i++){const s=C.sample(d,a.name,Math.min(a.duration,i/30));for(const b of s.bones)assert([b.worldX,b.worldY,b.a,b.b,b.c,b.d].every(Number.isFinite));poses++;}
  results.push({id:r.id,restored:!!r.restored,retained:!!r.retained,moveSeconds:d.findAnimation('move').duration});
 }
 assert.deepEqual(Object.keys(now).sort(),Object.keys(before).sort());const changed=Object.keys(before).filter(k=>now[k]!==before[k]);assert.deepEqual(changed.sort(),reg.receipts.filter(r=>r.restored).map(r=>r.runtime).sort());
 save(path.join(P,'verification.json'),{passed:true,restoredFiveResourcesByteExact:true,bossWalkingFixesByteExact:true,onlyMoveChanged:true,poses,results,scope:{changed,added:[],removed:[]},allOtherAssetsByteIdentical:true});console.log('PASS five exact restorations, two walking fixes preserved;',poses,'finite poses; only five runtime files changed');
}
module.exports={R,A,P,REV,ids,read,save,sha,files};
if(require.main===module){assert(['install','verify'].includes(process.argv[2]));({install,verify})[process.argv[2]]();}
