const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const goto=async map=>{
   await p.goto('http://127.0.0.1:9400/?test=1&map='+map);
   await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
  };
  await goto('mengzhong');
  const [x,y]=await p.evaluate(()=>{
   const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
   const f=n=>n.activeInHierarchy&&(n.name==='NpcFunctionBubble-bestiary'?n:n.children.map(f).find(Boolean));
   const a=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(f(g.canvas).worldPosition);
   // Watch creation as well as visibility so a fast loader cannot hide a regression.
   window.qaBestiaryLoading=false;
   const root=__project.ui.root,add=root.addChild;
   root.addChild=function(n){if(n.name==='BestiaryLoading')window.qaBestiaryLoading=true;return add.call(this,n);};
   return [r.left+a.x*r.width/c.width,r.bottom-a.y*r.height/c.height];
  });
  await p.touchscreen.tap(x,y);
  await p.waitForFunction(()=>__project.ui.snapshot().bestiary?.count===30);
  assert.equal(await p.evaluate(()=>window.qaBestiaryLoading),false);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>__project.ui.snapshot().bestiary),null);
  const stone=await p.evaluate(()=>{
   const {game,ui}=__project,e=game.economy;
   e.transaction(s=>{s.gold=24999;s.yuanbao=320;s.stone=4;});
   ui.openTownFunction('bloodstone');const panel=ui.bloodstoneUpgrade;
   const labels=()=>[game.topHud.goldLabel.string,panel.labels.get('GoldCost').string,panel.control.sprite.grayscale];
   const before=labels();
   panel.upgrade();const short=e.wallet;
   e.transaction(s=>{s.gold++;});
   const enough=labels();
   panel.upgrade();return {before,short,enough,after:e.wallet,rank:e.stone};
  });
  assert.deepEqual(stone,{before:['2.4W','2.5W',true],short:{gold:24999,yuanbao:320},enough:['2.5W','2.5W',false],after:{gold:0,yuanbao:0},rank:5});
  await goto('centipedeCave');
  const scroll=await p.evaluate(async()=>{
   const {game:g}=__project,e=g.economy;
   e.transaction(s=>{s.gold=10000;s.randomScrolls=0;});
   const v=g.randomScroll;await v.activate();const limit=v.quantityLimit;
   v.select(334);const shown=v.cost.label.string;v.buy();
   return {limit,shown,gold:e.wallet.gold,qty:e.randomScrolls};
  });
  assert.deepEqual(scroll,{limit:366,shown:'1W',gold:0,qty:334});
  assert.deepEqual(errors,[]);
  console.log('PASS town bestiary opens without a loading text; live stone/scroll prices and debits match at the threshold');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
