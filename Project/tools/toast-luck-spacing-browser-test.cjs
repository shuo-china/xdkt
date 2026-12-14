const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
  await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
  await p.evaluate(()=>{
   for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}
   const {game,ui}=__project; const e=game.economy;
   e.transaction(s=>{s.gold=500;s.yuanbao=5;s.weaponLuckRng=4096;});
   ui.openTownFunction('weapon-luck');ui.enhancementPanel.select(e.equipped.weapon);
   ui.luckPanel.improve();
  });
  const draw=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await p.waitForTimeout(120);await draw();
  assert.equal(await p.evaluate(()=>__project.ui.messages.clover.activeInHierarchy),true);
  const out=process.argv[2];
  await p.screenshot({path:path.join(out,'prayer-toast-aligned.png')});
  const clip=await p.evaluate(()=>{
   const {game,ui}=__project,toast=ui.messages,n=toast.clover;
   const c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect(),cam=game.canvas.getComponent('cc.Canvas').cameraComponent;
   const q=cam.worldToScreen(n.worldPosition),x=r.left+q.x*r.width/c.width,y=r.bottom-q.y*r.height/c.height;
   return {x:Math.floor(x-13),y:Math.floor(y-13),width:28,height:27};
  });
  const snap=name=>p.screenshot({path:path.join(out,name+'.png'),clip});
  await snap('luck-ink');await p.evaluate(()=>{__project.ui.messages.clover.active=false;});await draw();await snap('luck-backdrop');
  await p.evaluate(()=>{
   const {ui}=__project,t=ui.messages;
   t.show(ui.luckPanel,'\u6b66\u5668\u5e78\u8fd0 +1',{icon:'hammer'});
  });
  await p.waitForTimeout(120);await draw();
  await snap('hammer-ink');await p.evaluate(()=>{__project.ui.messages.icon.node.active=false;});await draw();await snap('hammer-backdrop');
  console.log('PASS live prayer uses clover, captured paired toast artwork');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
