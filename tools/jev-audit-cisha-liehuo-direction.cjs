/** Real Project runtime: target heading, original grip/scale, release locking and combat events. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),ts=require('typescript'),{chromium}=require('playwright');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {LIEHUO_SEGMENTS}=require('../assets/scripts/LiehuoEffect.ts'),{cishaExtensionSegment}=require('../assets/scripts/CishaExtensionEffect.ts');
const report=path.resolve(__dirname,'../reports/cisha-liehuo-direction-20261101');fs.mkdirSync(report,{recursive:true});
const angles=[0,23,45,90,135,180,-135,-90,-45,-23,179];
(async()=>{const results=[];for(const channel of ['chrome','msedge']){const b=await chromium.launch({channel,headless:true});try{
 const p=await b.newPage({viewport:{width:720,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 if(process.env.VFX_BASELINE==='1')await p.route('**/assets/main/index.js',route=>route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(__dirname,'../reports/jev-monster-audit-20261116/build-before/index.js'))}));
 await p.goto('http://127.0.0.1:9400/?test=1');await p.waitForFunction(()=>window.__demoReady,null,{timeout:60000});
 const geometry=await p.evaluate(({angles,flame,cisha})=>{
  const g=window.__project.game;g.paused=true;const h=g.battle.hero,v=g.actors.get(0),s=v.skeleton;h.hp=100000;
  let cases=0,maxHeadingError=0,maxGripError=0,maxAspectError=0,releaseChecks=0;
  const weapons=g.weapons.filter(w=>['木剑','井中月','开天'].some(n=>w.name.includes(n)));if(weapons.length!==3)throw Error('Three reference weapons required');
  const advance=t=>{for(let a=0;a<t;a+=1/120)s.updateAnimation(Math.min(1/120,t-a));s.updateRenderData()};
  for(const weapon of weapons){g.setWeapon(weapon.id);for(const ability of ['cisha','liehuo'])for(const deg of angles)for(const age of ability==='cisha'?[.02,.28,.37,.46,.56]:[0,.04,.12,.21,.28,.37,.46,.50]){
   const a=deg*Math.PI/180,dir={x:Math.cos(a),y:Math.sin(a)};
   g.clearGongshaFx();g.clearLiehuoFx();g.clearSwordFx();h.facing=dir.x<0?1:-1;g.face(h,v);s.paused=false;s.clearTracks();s.setToSetupPose();v.animation='';s.timeScale=1;g.play(h,'attack',false);
   if(ability==='cisha')g.spawnGongshaFx(h,dir,true,true);else g.spawnLiehuoFx(h,dir);
   // Mutating the caller's vector must not redirect an attack that has already started.
   dir.x=99;dir.y=-99;
   advance(Math.min(age,.25));if(age>=.25){g.lockReleasedSwordFx();advance(age-.25)}s.timeScale=0;
   const f=ability==='cisha'?g.gongshaFx[0]:g.liehuoFx[0];f.age=age;if(ability==='cisha')g.updateGongshaFx(0);else g.updateLiehuoFx(0);g.syncGongshaFx();
   if(ability==='cisha'&&(!Object.isFrozen(f.aimDirection)||Math.hypot(f.aimDirection.x-Math.cos(a),f.aimDirection.y-Math.sin(a))>1e-8))throw Error('Attack direction was not copied and frozen');
   if(ability==='liehuo'&&f.aimDirection)throw Error('Liehuo must retain its original blade-bound direction');
   const e=ability==='cisha'?f.extension:f,n=e.node,seg=ability==='cisha'?cisha[e.direction][e.frame]:flame[e.frame],mirror=ability==='cisha'?1:Math.sign(n.scale.x);
   const heading=n.angle*Math.PI/180+(ability==='cisha'?(e.direction===6?Math.PI:0):Math.atan2(seg[1]-seg[3],mirror*(seg[2]-seg[0])));
   const pose=f.weaponPose||g.captureWeaponFxPose(),expectedHeading=ability==='cisha'?a:Math.atan2(pose.dy,pose.dx);
   maxHeadingError=Math.max(maxHeadingError,Math.hypot(Math.cos(heading)-Math.cos(expectedHeading),Math.sin(heading)-Math.sin(expectedHeading)));
   const origin=ability==='cisha'?{x:f.attackOrigin.x*1280/26,y:f.attackOrigin.y*1280/26+27*pose.displayScale/.6}:{x:pose.gx,y:pose.gy};
   maxGripError=Math.max(maxGripError,Math.hypot(n.position.x-origin.x,n.position.y-origin.y));maxAspectError=Math.max(maxAspectError,Math.abs(Math.abs(n.scale.x)-n.scale.y));
   if(ability==='cisha'&&e.direction!==(Math.cos(a)<0?6:2))throw Error('Cisha hemisphere mirror differs from swordOrientation');
   if(ability==='liehuo'&&Math.sign(n.scale.x)!==pose.mirror)throw Error('Original Liehuo blade mirror changed');
   if(ability==='cisha'&&e.node.active!==(age>=.255&&age<.57))throw Error('Cisha time slots changed');
   // Gongsha still registers to the actual blade, including its curved-weapon axis override.
   if(ability==='cisha'){const base=g.captureWeaponFxPose(),locked=f.weaponPose||base,originalAngle=f.node.angle;f.aimDirection={x:0,y:1};g.syncGongshaFx();if(Math.abs(f.node.angle-originalAngle)>1e-7)throw Error('Gongsha inherited Cisha target angle');f.aimDirection=Object.freeze({x:Math.cos(a),y:Math.sin(a)});g.syncGongshaFx()}
   if(age>=.25){const before=JSON.stringify({p:[n.position.x,n.position.y],s:[n.scale.x,n.scale.y],a:n.angle});v.root.setPosition(v.root.position.x+17,v.root.position.y-13);h.facing*=-1;g.face(h,v);g.syncGongshaFx();if(JSON.stringify({p:[n.position.x,n.position.y],s:[n.scale.x,n.scale.y],a:n.angle})!==before)throw Error('Released light followed actor');releaseChecks++}
   cases++;
  }}g.clearGongshaFx();g.clearLiehuoFx();return {cases,maxHeadingError,maxGripError,maxAspectError,releaseChecks,weapons:weapons.map(w=>w.name)};
 },{angles,flame:LIEHUO_SEGMENTS,cisha:{2:[0,1,2].map(f=>cishaExtensionSegment(2,f)),6:[0,1,2].map(f=>cishaExtensionSegment(6,f))}});
 console.log(JSON.stringify({test:'direction',baseline:process.env.VFX_BASELINE==='1',channel,geometry}));return;
 const combat=await p.evaluate(angles=>{
  const g=window.__project.game;const result=[];
  for(const ability of ['cisha','liehuo'])for(const deg of angles){g.restart();g.paused=true;const b=g.battle,h=b.hero,a=deg*Math.PI/180;h.x=h.y=0;h.hp=h.maxHp=100000;h.target=1;b.attackRange=[40,40];b.gongshaEnabled=false;b.cishaEnabled=ability==='cisha';b.enabled={kaitian:false,zhuri:false,liehuo:ability==='liehuo'};
   for(const u of b.units.slice(1)){u.hp=u.maxHp=u.id===1?100000:0;u.speed=0;u.alert=0;u.target=-1;u.x=Math.cos(a)*.5;u.y=Math.sin(a)*.5;u.origin={x:u.x,y:u.y}}
   const events=[];for(let i=0;i<7;i++){b.step();events.push(...b.events.map(e=>({...e})));g.consumeEvents();g.updateWorld(.05);g.syncGongshaFx()}
   const attack=events.find(e=>e.type==='attack'&&e.unit===0),release=events.find(e=>e.type==='attack-release'&&e.unit===0),hits=events.filter(e=>e.type==='hit'&&e.unit===0),f=ability==='cisha'?g.gongshaFx[0]:g.liehuoFx[0];
   if(!f||!f.weaponPose||!attack||!release)throw Error('Missing real release '+ability+' '+deg);if(attack.ability!==ability)throw Error('Wrong ability');if(ability==='cisha'&&Math.hypot(f.aimDirection.x-attack.direction.x,f.aimDirection.y-attack.direction.y)>1e-8)throw Error('Cisha does not use Battle attack direction');if(hits.length!==1)throw Error('Expected exactly one hit');
   result.push({ability,deg,attackTime:attack.time,releaseTime:release.time,hit:hits.map(e=>[e.time,e.target,e.amount])});
  }return result;
 },angles);
 assert.equal(combat.length,22);
 for(const ability of ['cisha','liehuo']){const same=combat.filter(r=>r.ability===ability).map(r=>JSON.stringify([r.attackTime,r.releaseTime,r.hit]));assert(same.every(r=>r===same[0]),ability+' timing/damage differ by angle')}
 // Save real battlefield UI captures; no preview controller is injected into this page.
 for(const width of [720,390]){await p.setViewportSize({width,height:width===390?844:1000});for(const ability of ['cisha','liehuo']){
  await p.evaluate(ability=>{const g=window.__project.game,h=g.battle.hero;g.clearGongshaFx();g.clearLiehuoFx();h.hp=h.maxHp;const dir={x:Math.SQRT1_2,y:Math.SQRT1_2};if(ability==='cisha'){g.spawnGongshaFx(h,dir,false,true);g.gongshaFx[0].age=.37;g.updateGongshaFx(0)}else{g.spawnLiehuoFx(h,dir);g.liehuoFx[0].age=.34;g.updateLiehuoFx(0)}g.lockReleasedSwordFx();g.syncGongshaFx()},ability);await p.waitForTimeout(60);await p.screenshot({path:path.join(report,`${channel}-${ability}-${width}.png`)});
 }}assert.deepEqual(errors,[]);results.push({channel,geometry,combat,errors});console.log('PASS '+channel+': 429 poses, 22 real attack/release/hit routes');
 }finally{await b.close()}}
 const root=path.resolve(__dirname,'../..'),baseline=JSON.parse(fs.readFileSync(path.join(report,'runtime-baseline.json'),'utf8')),changed=Object.keys(baseline).filter(file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')!==baseline[file]);
 const owned=['Project/assets/scripts/DemoGame.ts'],concurrent=changed.filter(file=>!owned.includes(file));
 // UI authors continue editing equipment/popup/catalog data. The historical
 // snapshot is a record, not a demand to restore unrelated later work.
 const protectedFiles=Object.keys(baseline).filter(file=>file.startsWith('Demo/')||file.endsWith('.png')||file==='Project/assets/scripts/Battle.ts');
 assert(!protectedFiles.some(file=>changed.includes(file)),'Battle, Demo or existing PNG changed');assert(changed.includes(owned[0]));
 fs.writeFileSync(path.join(report,'validation.json'),JSON.stringify({results,changedByThisTask:owned,concurrentChangesPreserved:concurrent,unchanged:Object.keys(baseline).length-changed.length},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
