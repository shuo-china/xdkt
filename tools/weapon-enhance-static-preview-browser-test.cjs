const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
  await page.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
  await page.evaluate(()=>{for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}});
  const tap=async name=>{
   await page.waitForFunction(n=>{
    const find=x=>x.activeInHierarchy&&(x.name===n||x.children.some(find));
    return find(__project.game.canvas);
   },name,{timeout:12000});
   const xy=await page.evaluate(n=>{
    const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
    const f=x=>x.activeInHierarchy&&(x.name===n?x:x.children.map(f).find(Boolean));
    const q=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(f(g.canvas).worldPosition);
    return [r.left+q.x*r.width/c.width,r.bottom-q.y*r.height/c.height];
   },name);await page.touchscreen.tap(...xy);
  };
  const id=await page.evaluate(()=>{
   const e=__project.game.economy;
   return e.transaction(s=>{
    s.experienceMilli=100000000000;s.gold=209;s.yuanbao=8447;
    const w=e.addInstance(s,e.catalog.find(i=>i.name==='铁剑').id);
    w.enhancement=8;w.weaponLuck=1;w.locked=true;s.equipped.weapon=w.instanceId;
    return w.instanceId;
   });
  });
  await page.evaluate(()=>__project.ui.openTownFunction('strengthen'));
  await tap('EnhancementItem-'+id);
  await page.waitForFunction(()=>__project.ui.snapshot().enhancement?.view==='detail');
  const out=await page.evaluate(()=>{
   const find=(x,n)=>x.activeInHierarchy&&(x.name===n?x:x.children.map(c=>find(c,n)).find(Boolean));
   const root=__project.game.canvas;
   return Object.fromEntries(['EnhancementBefore-attack','EnhancementAfter-attack','EnhancementAttributeArrow-attack','EnhancementBefore-luck','EnhancementAfter-luck','EnhancementAttributeArrow-luck','EnhancementProgressArrow'].map(n=>{const node=find(root,n);return [n,node?node.getComponent('cc.Label')?.string??true:null];}));
  });
  assert.ok(out['EnhancementBefore-attack']&&out['EnhancementAfter-attack']);
  assert.equal(out['EnhancementBefore-luck'],'幸运 +1');
  assert.equal(out['EnhancementAfter-luck'],null);
  assert.equal(out['EnhancementAttributeArrow-luck'],null);
  assert.equal(out['EnhancementAttributeArrow-attack'],true);
  assert.equal(out.EnhancementProgressArrow,true);
  assert.deepEqual(errors,[]);
  const dir=path.resolve(__dirname,'../reports/weapon-enhance-static-preview-20261206');
  fs.mkdirSync(dir,{recursive:true}); await page.screenshot({path:path.join(dir,'enhancement-iron-luck.png')});
  console.log('PASS',JSON.stringify(out));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

