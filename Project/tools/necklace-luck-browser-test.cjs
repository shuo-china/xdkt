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
  const ids=await p.evaluate(()=>{
   const e=__project.game.economy;
   return e.transaction(s=>{
    s.experienceMilli=100000000000;s.gold=100000;s.yuanbao=1000;
    return ['战神项链','王者项链','天龙项链'].map(name=>e.addInstance(s,e.catalog.find(i=>i.name===name).id).instanceId);
   });
  });
  await tap('BottomNav-equipment');await tap('Category-necklace');
  for(let i=0;i<ids.length;i++){
   await tap('InventoryItem-'+ids[i]);
   await p.waitForFunction(id=>__project.ui.snapshot().detailView?.itemId===id,ids[i]);
   const info=await p.evaluate(()=>__project.ui.snapshot().detailView);
   assert.deepEqual(info.sections.basic.map(x=>[x.label,x.value]),[['攻击','3-'+[8,9,10][i]],['幸运','+'+[1,1,2][i]]]);
   assert.equal(info.requiredLevel,[48,52,60][i]);assert.equal(info.sections.additional.length,0);
   await p.waitForFunction(()=>{
    const f=x=>x.activeInHierarchy&&(x.name==='DetailItem'?x:x.children.map(f).find(Boolean));
    return !!f(__project.game.canvas)?.getChildByName('EquipmentIcon')?.getComponent('cc.Sprite')?.spriteFrame;
   });
   await draw();await p.screenshot({path:path.join(process.argv[2],['war-god-necklace','royal-necklace','sky-dragon-necklace'][i]+'.png')});
   await p.keyboard.press('Escape');await draw();
  }
  await p.keyboard.press('Escape');await draw();
  const attack=await p.evaluate(async ids=>{
   const {game,store}=__project,e=game.economy,b=game.battle,h=b.hero,weapon=e.equipped.weapon;
   e.transaction(s=>{s.instances.find(x=>x.instanceId===weapon).weaponLuck=7;});
   const samples=[];
   for(const id of [null,...ids]){
    await store.equip('necklace',id);
    const hi=b.attackRange[1],lo=b.attackRange[0];if(lo===hi)throw Error('no attack spread');
    let cap=0,seed=615373;
    const original=b.random;
    try {
     b.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
     for(let i=0;i<100;i++){
      h.nextAttackAt=undefined;h.lastAttackAt=undefined;
      b.startAttack(h,{id:987,x:h.x+1,y:h.y,radius:.4});
      if(h.attrs[3]===hi)cap++;
     }
    }finally{b.random=original;}
    samples.push({luck:e.equippedAttackLuck,attack:[lo,hi],cap});
   }
   e.transaction(s=>{delete s.instances.find(x=>x.instanceId===weapon).weaponLuck;});
   return samples;
  },ids);
  assert.deepEqual(attack.map(x=>x.luck),[7,8,8,9]);
  assert.ok(attack.slice(0,3).every(x=>x.cap<100));
  assert.equal(attack[3].cap,100);
  await tap('NpcFunctionBubble-recycle');
  await tap('EnhancementItem-eq-1');
  await p.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.itemId==='eq-1');
  const toasts=[];
  for(const roll of [.7,.7,.01]){
   toasts.push(await p.evaluate(roll=>{
    const {game,ui}=__project,e=game.economy,old=e.random,gold=e.wallet.gold;
    try { e.random=()=>roll;ui.luckPanel.improve(); }
    finally { e.random=old; }
    if(e.wallet.gold!==gold-500)throw Error('prayer charge missing');
    return ui.messages.textFor(ui.luckPanel);
   },roll));
  }
  assert.deepEqual(toasts,['武器幸运 +1','祈福无效','武器幸运 -1']);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({attack,toasts}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

