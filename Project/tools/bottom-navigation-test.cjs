const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const report=path.resolve(__dirname,'../reports/bottom-navigation-redesign-20261102');
async function navPoint(page,name){return page.evaluate(name=>{
 const g=window.__project.game,n=g.bottomNavigation.buttons.find(n=>n.name==='BottomNav-'+name);
 const c=g.canvas.getComponent('cc.Canvas').cameraComponent,h=c.orthoHeight*2,w=h*c.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return {x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const width of [1280,390,320]){
   const touch=width<720,context=await browser.newContext({viewport:{width,height:touch?844:900},hasTouch:touch,isMobile:touch}),p=await context.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await p.goto('http://127.0.0.1:9400/?test=1');await p.waitForFunction(()=>window.__demoReady);
   const geometry=await p.evaluate(()=>{
    const g=window.__project.game,n=g.bottomNavigation.root,c=g.canvas.getComponent('cc.Canvas').cameraComponent,r=document.querySelector('canvas').getBoundingClientRect(),h=c.orthoHeight*2;
    return {worldY:n.worldPosition.y,screenBottom:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h,
     canvasBottom:r.bottom,height:96*r.height/h,tapHeight:n.getComponent('cc.UITransform').height*r.height/h,
     navWidth:n.getComponent('cc.UITransform').width,children:g.hud.children.filter(n=>n.active).map(n=>n.name),
     icons:n.children.filter(n=>n.name.startsWith('BottomNavArt-')).map(n=>n.children.find(c=>c.name.startsWith('BottomNavIcon-'))).map(n=>{const ui=n.getComponent('cc.UITransform'),f=n.getComponent('cc.Sprite').spriteFrame;return (ui.width/ui.height)/(f.rect.width/f.rect.height);})};
   });
   assert.ok(Math.abs(geometry.screenBottom-geometry.canvasBottom)<.01,JSON.stringify(geometry));
   assert.deepEqual(geometry.children,['BottomNavigation','TopHUD']);assert.equal(geometry.navWidth,720);
   assert.ok(geometry.height<(touch?60:70));assert.ok(geometry.tapHeight>=44);assert.equal(geometry.icons.length,5);assert.ok(geometry.icons.every(r=>Math.abs(r-1)<1e-10));
   const press=async id=>{const pt=await navPoint(p,id);if(touch)await p.touchscreen.tap(pt.x,pt.y);else await p.mouse.click(pt.x,pt.y);};
   for(const id of ['reserved-right']){await press(id);assert.equal(await p.getByRole('button',{name:'调试',exact:true}).getAttribute('aria-expanded'),'false');assert.equal(await p.evaluate(()=>window.__project.game.pointer),false);}
   await p.screenshot({path:path.join(report,`${channel}-${width}-battle.png`)});
   for(const [id,title] of [['character','人物'],['skills','技能'],['equipment','装备'],['shop','商店']]){
    await press(id);await p.waitForFunction(id=>window.__project.ui.phase==='ready'&&window.__project.ui.state.page===id,id);
    assert.ok(await p.evaluate(()=>window.__project.game.paused&&[...window.__project.game.actors.values()].every(a=>a.skeleton.paused)));
    const time=await p.evaluate(()=>window.__project.game.battle.time);await p.waitForTimeout(120);assert.equal(await p.evaluate(()=>window.__project.game.battle.time),time);
    assert.equal(await p.locator('#project-debug select:visible').count(),0);
    if(id==='skills')assert.equal(await p.evaluate(()=>window.__project.ui.toggles.length),5);
    if(id==='equipment')assert.equal(await p.evaluate(()=>window.__project.ui.equipment.items.length),require('../assets/resources/data/backpack-catalog.json').items.length);
    if(id==='shop')assert.equal(await p.evaluate(()=>window.__project.ui.shopPage.getChildByName('ShopUnavailable').getComponent('cc.Label').string),'商店尚未开放');
    if(width===390)await p.screenshot({path:path.join(report,`${channel}-${width}-${id}.png`)});
    await press(id);assert.equal(await p.evaluate(()=>window.__project.game.paused),false);
   }
   // A drag starting on a menu must never become world movement or a menu click.
   const pt=await navPoint(p,'skills');await p.mouse.move(pt.x,pt.y);await p.mouse.down();await p.mouse.move(pt.x,pt.y-150,{steps:8});await p.mouse.up();
   assert.equal(await p.evaluate(()=>window.__project.game.pointer),false);assert.equal(await p.getByRole('button',{name:'调试',exact:true}).getAttribute('aria-expanded'),'false');
   const anchored=await p.evaluate(()=>{const g=window.__project.game,n=g.bottomNavigation.root;g.paused=true;const before={nav:n.worldPosition.y,world:g.world.position.x};g.battle.hero.x+=2;g.updateWorld(.2);const after={nav:n.worldPosition.y,world:g.world.position.x};return {before,after};});
   assert.equal(anchored.before.nav,anchored.after.nav);assert.notEqual(anchored.before.world,anchored.after.world);
   assert.deepEqual(errors,[]);results.push({channel,width,touch,geometry,anchored,errors});await context.close();
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'navigation-browser-validation.json'),JSON.stringify(results,null,2));console.log('PASS: both browsers; 1280/390/320; real mouse/touch; compact size, screen anchoring, five targets, three panels, pause, cancellation, icon aspect ratios');
})().catch(e=>{console.error(e);process.exitCode=1;});
