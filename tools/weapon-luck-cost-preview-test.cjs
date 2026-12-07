const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
  await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
  const draw=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await p.evaluate(()=>{for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}});
  const tap=async name=>{
   await p.waitForFunction(n=>{
    const find=x=>x.activeInHierarchy&&(x.name===n||x.children.some(find));
    return find(__project.game.canvas);
   },name,{timeout:12000});
   const xy=await p.evaluate(n=>{
    const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
    const f=x=>x.activeInHierarchy&&(x.name===n?x:x.children.map(f).find(Boolean));
    const q=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(f(g.canvas).worldPosition);
    return [r.left+q.x*r.width/c.width,r.bottom-q.y*r.height/c.height];
   },name);await p.touchscreen.tap(...xy);await draw();
  };

  const fund=async (gold,diamond)=>p.evaluate(([gold,diamond])=>{
   const {game,ui}=__project,e=game.economy;
   e.transaction(s=>{s.gold=gold;s.yuanbao=diamond;s.weaponLuckRng=4096;});
   ui.luckPanel.refresh();
  },[gold,diamond]);
  const state=()=>p.evaluate(()=>{
   const {ui}=__project;
   const color=label=>[label.color.r,label.color.g,label.color.b];
   const panel=ui.luckPanel;
   return {cost:[panel.snapshot().gold,panel.snapshot().diamonds],colors:[color(panel.gold.label),color(panel.diamond.label)],
     grey:panel.action.sprite.grayscale};
  });
  const brown=[97,55,24],red=[176,39,25];
  await tap('NpcFunctionBubble-recycle');
  await tap('EnhancementItem-eq-1');
  await p.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.itemId==='eq-1');
  await p.waitForFunction(()=>{
   const item=__project.ui.luckPanel.cell.root.getChildByName('EquipmentIcon');
   return !!item?.getComponent('cc.Sprite')?.spriteFrame;
  });
  await fund(2510,64);await draw();
  assert.deepEqual(await state(),{cost:['500','5'],colors:[brown,brown],grey:false});
  await p.screenshot({path:path.join(process.argv[2],'prayer-cost-only.png')});
  await tap('ImproveWeaponLuck');
  await p.waitForFunction(()=>__project.game.economy.wallet.gold===2010&&__project.game.economy.wallet.yuanbao===59);
  await fund(499,5);await draw();
  assert.deepEqual(await state(),{cost:['500','5'],colors:[red,brown],grey:true});
  await p.screenshot({path:path.join(process.argv[2],'prayer-cost-only-insufficient.png')});
  await tap('ImproveWeaponLuck');
  await p.waitForFunction(()=>!!__project.ui.messages.textFor(__project.ui.luckPanel));
  assert.deepEqual(await p.evaluate(()=>__project.game.economy.wallet),{gold:499,yuanbao:5});
  await fund(500,4);await draw();
  assert.deepEqual(await state(),{cost:['500','5'],colors:[brown,red],grey:true});
  assert.deepEqual(errors,[]);
  console.log('PASS amount-only, independent shortage states and unchanged resource debit');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
