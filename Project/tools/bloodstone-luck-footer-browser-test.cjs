const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const out=process.env.PROJECT_TEST_SCREENSHOTS;
const url=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/?map=mengzhong&test=1';
async function qa(b,width,height){
 const touch=width<720,c=await b.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
 try{
 const p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message));
 await p.goto(url);await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady,null,{timeout:70000});
 await p.evaluate(()=>{for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}});
 async function click(name){
   const point=await p.evaluate(name=>{const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
     const f=n=>n.activeInHierarchy&&(n.name===name?n:n.children.map(f).find(Boolean));
     const n=f(g.canvas),p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(n.worldPosition);
     return [r.left+p.x*r.width/c.width,r.bottom-p.y*r.height/c.height];},name);
   if(touch)await p.touchscreen.tap(...point);else await p.mouse.click(...point);
 }
 async function capture(ofLuck){
  const pre=ofLuck?'Luck':'Bloodstone',action=ofLuck?'ImproveWeaponLuck':'BloodstoneEnhance',heading=ofLuck?'LuckResourceHeading':'BloodstoneResourcesHeading';
  return p.evaluate(({pre,action,heading})=>{
    const g=__project.game,root=g.canvas;
    const finder=(n,name)=>n.activeInHierarchy&&(n.name===name?n:n.children.map(c=>finder(c,name)).find(Boolean));
    const f=n=>finder(root,n);
    const box=n=>{const r=n.getComponent('cc.UITransform').getBoundingBoxToWorld();return [r.x,r.y,r.width,r.height];};
    const cap=n=>f(n)?.getComponent('cc.Label')?.string;
    const h=box(f(heading+'Pill')),r=box(f(pre+'GoldFrame')),a=box(f(action).getChildByName('ActionArtwork').getChildByName('ActionFace'));
    const panel=f(pre==='Luck'?'WeaponLuckPanel':'BloodstoneUpgradePanel');
    const paper=box(panel.getChildByName('ModalTemplate').getChildByName('ModalSurface'));
    const free={hToR:h[1]-r[1]-r[3],rToA:r[1]-a[1]-a[3],aToFrame:a[1]-paper[1]-paper[2]*59/991,hs:h[3],is:r[3],rh:a[3]};
    const x=n=>f(n)?.worldPosition.x;
    const css=document.getElementById('GameCanvas').getBoundingClientRect();
    const px=css.height/(2*g.canvas.getComponent('cc.Canvas').cameraComponent.orthoHeight);
    return {free,px,stone:[x('BloodstoneCurrentName'),x('CurrentRecoveryValue'),x('BloodstoneNextName'),x('NextRecoveryValue')],current:cap('CurrentRecoveryValue'),next:cap('NextRecoveryValue'),unit:!!f('RecoveryUnit')};
  },{pre,action,heading});
 }
 await click('NpcFunctionBubble-west');await p.waitForFunction(()=>__project.ui.snapshot().bloodstoneUpgrade?.open);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const stone=await capture(false);
 assert.equal(stone.unit,false);assert.ok(stone.current.endsWith('/秒')&&stone.next.endsWith('/秒'));
 assert.ok(Math.abs(stone.stone[0]-stone.stone[1])<.01&&Math.abs(stone.stone[2]-stone.stone[3])<.01);
 if(out&&width===390)await p.screenshot({path:path.join(out,'bloodstone-aligned.png')});
 await p.keyboard.press('Escape');
 await click('NpcFunctionBubble-recycle');await p.waitForFunction(()=>__project.ui.snapshot().weaponLuckList?.view==='grid');
 await click('EnhancementItem-eq-1');await p.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.itemId==='eq-1');
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const luck=await capture(true);
 const dims=Object.keys(stone.free);
 for(const k of dims)assert.ok(Math.abs(stone.free[k]-luck.free[k])*luck.px<1.25,JSON.stringify({width,key:k,stone:stone.free,luck:luck.free}));
 assert.deepEqual(err,[]);
 console.log('PASS',width,height,'stone comparison center plus shared charge-row measurements',JSON.stringify(luck.free));
 }finally{await c.close();}
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{for(const [w,h] of [[390,844],[320,568],[1280,900]])await qa(b,w,h);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
