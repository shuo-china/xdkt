const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const {root,art,C,loadRig,specs,hash}=require('./monster-hurt-build.cjs');
const report=path.join(root,'reports/monster-hurt-20261101');fs.mkdirSync(report,{recursive:true});
function staticChecks(){
 const baseline=JSON.parse(fs.readFileSync(path.join(art,'baseline.json'))),authored=JSON.parse(fs.readFileSync(path.join(art,'authored.json'))),allowed=new Set(['assets/scripts/DemoGame.ts',...authored.receipts.map(x=>x.path)]),changed=[];
 const move=JSON.parse(fs.readFileSync(path.join(root,'art-source/monsters/unified-move-20261101/authored.json')));for(const f of move.files){const walk=JSON.parse(fs.readFileSync(path.join(root,'art-source/monsters/deer-walk-20261101/authored.json'))).files.find(w=>w.path===f.path);if(walk)assert.equal(walk.before,f.after);assert.equal(hash(fs.readFileSync(path.join(root,f.path))),walk?walk.after:f.after);allowed.add(f.path);}
 for(const [rel,sha]of Object.entries(baseline)){assert(fs.existsSync(path.join(root,rel)),rel);if(hash(fs.readFileSync(path.join(root,rel)))!==sha){changed.push(rel);assert(allowed.has(rel),'Unexpected runtime change: '+rel);}}
 for(const s of specs)for(const suffix of ['', 'Pixels']){
  const rel=`assets/resources/spine/${s.dir}/${s.base}${suffix}`,base=path.join(root,rel),before=path.join(art,'before',rel),d=loadRig(base),old=loadRig(before);
  assert(d.findAnimation('hurt'));assert(Math.abs(d.findAnimation('hurt').duration-.3)<1e-6);
  if(s.id!=='chicken'){const b=fs.readFileSync(base+'.skel'),a=fs.readFileSync(before+'.skel');const geometry=s.id==='redSnake'?require('./red-snake-slender.cjs').transform(a,fs.readFileSync(base+'.atlas','utf8')):s.id==='deer'?require('./deer-leg-binding.cjs').transform(require('./deer-thigh.cjs').transform(a,fs.readFileSync(base+'.atlas','utf8')),fs.readFileSync(base+'.atlas','utf8')):a;assert.deepEqual(b.subarray(0,d.binaryAnimationOffset),geometry.subarray(0,C.read(geometry,fs.readFileSync(base+'.atlas','utf8')).data.binaryAnimationOffset));const expected=s.id==='deer'?require('./deer-birth-legs.cjs').transform(geometry,fs.readFileSync(base+'.atlas','utf8')):a,expectedData=C.read(expected,fs.readFileSync(base+'.atlas','utf8')).data;for(const x of expectedData.binaryAnimations){const y=d.binaryAnimations.find(y=>y.name===x.name);assert.deepEqual(b.subarray(y.start,y.end),expected.subarray(x.start,x.end));}}
  else {const a=JSON.parse(fs.readFileSync(before+'.json')),b=JSON.parse(fs.readFileSync(base+'.json'));for(const n of Object.keys(a.animations))if(n!=='hurt')assert.deepEqual(a.animations[n],b.animations[n]);delete a.animations;delete b.animations;assert.deepEqual(a,b);}
  const idle=C.sample(d,'idle',0);for(let i=0;i<=18;i++){const sk=C.sample(d,'hurt',i/60);for(const b of sk.bones)assert([b.worldX,b.worldY,b.a,b.b,b.c,b.d].every(Number.isFinite));
   const anchors=s.id==='deer'?['shep5','shep8','shep11','shep14']:s.id==='chicken'?['LegL','LegR']:['she2'];
   for(const n of anchors){const a=sk.findBone(n),b=idle.findBone(n);assert(Math.hypot(a.worldX-b.worldX,a.worldY-b.worldY)<.001,s.id+' ground anchor drift');}
  }
 }
 return {runtimeFiles: Object.keys(baseline).length,changed,oldClipsPreserved:true,groundAnchorsStable:true};
}
(async()=>{const results={static:staticChecks(),browsers:[]};
 for(const channel of ['chrome','msedge']){const b=await chromium.launch({channel,headless:true});try{
  const page=await b.newPage({viewport:{width:1500,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/monster-hurt-preview.html');await page.waitForFunction(()=>window.HURT_READY);
  for(const id of specs.map(x=>x.id))for(const side of [1,-1])for(let frame=0;frame<=18;frame++){
   const count=await page.evaluate(({id,side,frame})=>{renderHurt(id,frame,side);const v=hurtViews.find(v=>v.id===id),gl=v.canvas.getContext('webgl'),pixels=new Uint8Array(v.canvas.width*v.canvas.height*4);gl.readPixels(0,0,v.canvas.width,v.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let count=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>32)count++;return count;},{id,side,frame});assert(count>1000,'Empty render');
  }
  await page.evaluate(()=>hurtViews.forEach(v=>renderHurt(v.id,4,1)));await page.screenshot({path:path.join(report,channel+'-preview.png')});
  if(channel==='chrome'){
   fs.mkdirSync(path.join(report,'frames'),{recursive:true});for(let i=0;i<=18;i++){await page.evaluate(i=>hurtViews.forEach(v=>renderHurt(v.id,i,1)),i);await page.screenshot({path:path.join(report,'frames',String(i).padStart(2,'0')+'.png'),clip:{x:0,y:145,width:1500,height:495}});}
  }
  for(const id of specs.map(x=>x.id)){
   const card=page.locator(`article[data-id="${id}"]`);await card.locator('.step').click();await card.locator('.flip').click();await card.locator('select').first().selectOption('.25'.replace('.25','0.25'));await card.locator('.mode').selectOption('before');await card.locator('.mode').selectOption('current');await card.locator('.play').click();
  }await page.waitForTimeout(220);assert(await page.evaluate(()=>hurtViews.every(v=>v.playing)));
  for(const width of [390,320]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(report,channel+'-'+width+'.png'),fullPage:true});}
  await page.setViewportSize({width:720,height:1000});await page.goto('http://127.0.0.1:9400/?test=1');await page.waitForFunction(()=>window.__demoReady);
  const game=await page.evaluate(()=>{
   const g=window.__project.game;g.paused=true;g.restart();g.battle.events=[];for(const v of g.actors.values())v.skeleton.paused=true;const records=[];
   for(const kind of ['chicken','deer','redSnake'])for(const facing of [1,-1])for(const state of ['idle','run','return','attack']){
    const u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id);u.hp=u.maxHp=10000;u.state=state;u.facing=facing;v.hitAge=0;g.play(u,state==='attack'?'attack':'idle',state!=='attack');
    const beforeHp=u.hp;g.battle.events=[];g.battle.applyHit(g.battle.hero,u,{dmg:1000});g.consumeEvents();const pose=v.skeleton.getCurrent(0).animation.name;
    g.updateWorld(.05);const held=v.skeleton.getCurrent(0).animation.name;const damaged=u.hp<beforeHp;
    g.updateWorld(.31);const recovery=v.skeleton.getCurrent(0).animation.name;
    records.push({kind,facing,state,pose,held,damaged,recovery});
   }
   const deaths=[];for(const kind of ['chicken','deer','redSnake']){const u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id);u.hp=1;u.state='idle';g.play(u,'hurt',false);g.battle.events=[];g.battle.applyHit(g.battle.hero,u,{dmg:10000});g.consumeEvents();g.updateWorld(.1);deaths.push({kind,hp:u.hp,animation:v.skeleton.getCurrent(0).animation.name});}
   return {records,deaths};
  });
  for(const r of game.records){assert(r.damaged);assert.equal(r.pose,r.state==='attack'?'attack':'hurt');assert.equal(r.held,r.pose);assert.notEqual(r.recovery,'hurt');}
  for(const r of game.deaths){assert.equal(r.hp,0);assert.equal(r.animation,'die');}
  assert.deepEqual(errors,[]);results.browsers.push({channel,previewPoses:114,mobileWidths:[390,320],game,errors});
 }finally{await b.close();}}
 fs.writeFileSync(path.join(report,'validation.json'),JSON.stringify(results,null,2));console.log('PASS: preserved clips, fixed ground anchors, two browsers, 228 preview poses, 48 hit paths, 6 death paths.');
})().catch(e=>{console.error(e);process.exitCode=1});
