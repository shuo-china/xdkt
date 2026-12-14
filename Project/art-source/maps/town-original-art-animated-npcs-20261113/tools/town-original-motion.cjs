// Independent, deterministic real-GPU pose inspection; no user browser/storage.
const{chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const{PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const ROOT=path.resolve(__dirname,'..'),REV='town-original-art-animated-npcs-20261113',REPORT=path.join(ROOT,'reports',REV),base='http://127.0.0.1:9523/',routes=JSON.parse(fs.readFileSync(path.join(REPORT,'navigation.json'))).routes;
const entries=[['smith','subject-smith-npc','strengthen'],['weapons','weapon-seller-npc','weapons'],['membership','subject-vip-npc','membership'],['recycle','subject-recycle-npc','recycle'],['bloodstone','subject-bloodstone-npc','bloodstone'],['tailor','tailor-visitor','tailor'],['jeweller','gemshop-npc','jeweller']];
const draw=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));let browser;
(async()=>{
 browser=await chromium.launch({channel:'chrome',headless:true});const results=[];fs.mkdirSync(path.join(REPORT,'gpu-poses'),{recursive:true});
 for(const[width,height]of[[1280,900],[390,844],[320,568]]){
  const c=await browser.newContext({viewport:{width,height}}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.stack));
  await p.goto(base+'?map=mengzhong&test=1');await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});
  const start=await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot());await p.waitForTimeout(160);const advanced=await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot());assert.equal(start.length,7);assert(start.every((s,i)=>s.elapsedMs!==advanced[i].elapsedMs),'live clock must advance');const rows=[];
  for(const[key,assetId,route]of entries){
   await p.evaluate(q=>{const g=__project.game;g.enabled=true;g.battle.setInput(0,0);g.battle.hero.x=q.x;g.battle.hero.y=q.y},routes.find(r=>r.name===route).approach);await p.waitForTimeout(300);await draw(p);
   const setup=await p.evaluate(assetId=>{const g=__project.game;g.enabled=false;for(const n of g.objects.children)if(n.name.startsWith('hero-'))n.active=false;const a=g.map.scene.assets[assetId].animation,seen=new Set(),phases=[];let t=0;for(const f of a.frames){const id=f.x+','+f.y;if(!seen.has(id)){seen.add(id);phases.push({elapsedMs:t+f.durationMs/2,x:f.x,y:f.y})}t+=f.durationMs}return{phases,anchor:a.anchor,offset:a.offset,pixelScale:a.pixelScale}},assetId);
   const shots=[],transforms=[];let clip;
   for(let i=0;i<setup.phases.length;i++){
    const pose=setup.phases[i],info=await p.evaluate(({assetId,pose})=>{const g=__project.game,s=g.sharedMapScene,a=s.animated.find(a=>a.assetId===assetId);s.updateAnimations(((pose.elapsedMs-a.elapsedMs+a.total)%a.total)/1000);const n=a.sprite.node,ui=n.getComponent('cc.UITransform'),b=ui.getBoundingBoxToWorld(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,el=document.querySelector('canvas'),r=el.getBoundingClientRect(),lo=cam.worldToScreen({x:b.x,y:b.y,z:0}),hi=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});return{bounds:{x:r.x+lo.x*r.width/el.width,y:r.y+(el.height-hi.y)*r.height/el.height,width:(hi.x-lo.x)*r.width/el.width,height:(hi.y-lo.y)*r.height/el.height},transform:[n.position.x,n.position.y,n.worldPosition.x,n.worldPosition.y,n.scale.x,n.scale.y,ui.width,ui.height,ui.anchorX,ui.anchorY],rect:[a.sprite.spriteFrame.rect.x,a.sprite.spriteFrame.rect.y,a.sprite.spriteFrame.rect.width,a.sprite.spriteFrame.rect.height],frame:a.index}}, {assetId,pose});
    assert.deepEqual(info.rect,[pose.x,pose.y,256,384]);transforms.push(info.transform);await draw(p);
    if(!clip){const b=info.bounds,x=Math.max(0,Math.floor(b.x)),y=Math.max(0,Math.floor(b.y));clip={x,y,width:Math.min(width-x,Math.ceil(b.width)+2),height:Math.min(height-y,Math.ceil(b.height)+2)};assert(clip.width>10&&clip.height>10,key+' clipped off screen')}
    const file=path.join(REPORT,'gpu-poses',`${width}-${key}-${i}.png`),raw=await p.screenshot({path:file,clip});shots.push(PNG.sync.read(raw));
   }
   assert(transforms.every(t=>JSON.stringify(t)===JSON.stringify(transforms[0])),key+' frame transform/foot anchor drift');
   const changes=shots.slice(1).map(s=>{let pixels=0;for(let i=0;i<s.data.length;i+=4)if(Math.max(...[0,1,2].map(c=>Math.abs(s.data[i+c]-shots[0].data[i+c])))>2)pixels++;return pixels});assert(changes.every(n=>n>0),key+' missing actual GPU pose change '+changes);
   rows.push({key,uniqueGpuPoses:shots.length,changedPixels:changes,fixedTransforms:true,setup,clip});await p.evaluate(()=>__project.game.enabled=true);
  }
  await p.evaluate(()=>{const g=__project.game;g.npcDialogue.open('north')});await p.waitForFunction(()=>__project.game.paused);const paused=await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot());await p.waitForTimeout(180);assert.deepEqual(await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot()),paused,'paused NPC clock');await p.evaluate(()=>__project.ui.close());await p.waitForFunction(()=>!__project.game.paused);await p.waitForTimeout(160);assert.notDeepEqual(await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot()),paused,'resume clock');
  // Restart actors in-place while existing town props keep one animation target each.
  await p.evaluate(()=>__project.game.restart());await draw(p);assert.equal(await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot().length),7);await p.reload();await p.waitForFunction(()=>window.__demoReady&&__project.game.sharedMapScene?.animationSnapshot().length===7,null,{timeout:120000});assert.deepEqual(errors,[]);results.push({width,height,npcs:rows,liveClock:true,pauseResume:true,restartAndReload:true,errors});await c.close();console.log('PASS motion GPU '+width);
 }
 await browser.close();fs.writeFileSync(path.join(REPORT,'motion-browser.json'),JSON.stringify({status:'pass',viewports:results},null,2));console.log('PASS 72 real-GPU NPC poses, fixed transforms, live clock and pause/restart/reload');
})().catch(async e=>{console.error(e);await browser?.close();process.exitCode=1});
