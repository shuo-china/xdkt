const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const assertLiveModal=require('./assert-live-modal.cjs');
const out=path.resolve(__dirname,'../reports/bottom-navigation-redesign-20261102');
async function point(p,name){return p.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();if(!n)throw Error(name);
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
async function frame(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
(async()=>{const results=[];for(const channel of ['chrome','msedge']){
 const b=await chromium.launch({channel,headless:true});try{for(const [width,height] of [[1280,900],[390,844],[320,844],[320,568]]){
  const touch=width<720,ctx=await b.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto((process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/')+'?test=1');await p.waitForFunction(()=>window.__demoReady);
  const click=async name=>{const v=await point(p,name);if(touch)await p.touchscreen.tap(v.x,v.y);else await p.mouse.click(v.x,v.y);await frame(p);};
  const rect=await p.locator('canvas').boundingBox();await p.screenshot({path:path.join(out,`${channel}-${width}x${height}-bar.png`),clip:{x:rect.x,y:height-96*rect.width/720,width:rect.width,height:96*rect.width/720}});
  const labels=await p.evaluate(()=>window.__project.game.bottomNavigation.root.children.filter(n=>n.name.startsWith('BottomNavArt-')).flatMap(n=>n.children).map(n=>n.getComponent('cc.Label')?.string).filter(Boolean));assert.deepEqual(labels,['人物','技能','装备','商店']);
  const before=await p.evaluate(()=>({slots:JSON.stringify(localStorage.getItem('project.equipment')),background:window.__project.ui.skin?.frames.courtyard?.texture.uuid}));
  await click('BottomNav-equipment');assert.equal(await p.evaluate(()=>window.__project.ui.phase),'ready');assert.equal(await p.evaluate(()=>window.__project.game.bottomNavigation.overrideArt.active),true);await click('BottomNav-equipment');assert.equal(await p.evaluate(()=>__project.game.paused||__project.pause.inputBlocked||!!__project.ui.state.page),false);await p.waitForTimeout(300);
  await click('BottomNav-equipment');await p.waitForFunction(()=>window.__project.ui.phase==='ready');await frame(p);
  const noText=()=>p.evaluate(()=>{const g=window.__project.game,result=[];function walk(n){if(!n.activeInHierarchy)return;const l=n.getComponent('cc.Label');if(l&&/已穿戴|已装备/.test(l.string))result.push(l.string);if(n.name==='Equipped'||n.name==='EquippedLabel')result.push(n.name);n.children.forEach(walk);}walk(g.hud);return result;});
  assert.deepEqual(await noText(),[]);await p.screenshot({path:path.join(out,`${channel}-${width}x${height}-equipment.png`)});
  for(const slot of ['weapon','outfit']){await click('Worn-'+slot);assert.equal(await p.evaluate(()=>!!window.__project.ui.state.detail),true,'Missing worn detail '+slot);assert.deepEqual(await noText(),[]);assert.equal(await p.evaluate(slot=>{const u=window.__project.ui;let n;function find(x){if(x.name==='EquipAction-'+slot)n=x;x.children.forEach(find);}find(u.detailRoot);return n.getChildByName('Text').getComponent('cc.Label').string},slot),'返回');await click('EquipAction-'+slot);assert.equal(await p.evaluate(()=>window.__project.ui.state.page),'equipment','Main must remain after '+slot);}
  for(const page of ['skills','shop','equipment']){await click('BottomNav-'+page);assert.equal(await p.evaluate(()=>window.__project.ui.state.page),page);await assertLiveModal(p);}
  await click('BottomNav-equipment');assert.equal(await p.evaluate(()=>__project.game.paused||__project.pause.inputBlocked||!!__project.ui.state.page),false);assert.equal(await p.evaluate(()=>JSON.stringify(localStorage.getItem('project.equipment'))),before.slots);
  // Drag out and back into a button: release must not become a click.
  const start=await point(p,'BottomNav-skills');await p.mouse.move(start.x,start.y);await p.mouse.down();await p.mouse.move(start.x,start.y-36,{steps:4});await p.mouse.move(start.x,start.y,{steps:4});await p.mouse.up();await frame(p);assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),0);assert.equal(await p.evaluate(()=>window.__project.game.pointer),false);
  const aspect=await p.evaluate(()=>{const n=window.__project.game.bottomNavigation;return [n.overrideArt,...n.root.children.filter(c=>c.name.startsWith('BottomNavArt-')).flatMap(c=>c.children.filter(n=>n.name.startsWith('BottomNavIcon-')))].map(n=>{const s=n.getComponent('cc.Sprite'),t=n.getComponent('cc.UITransform');return (t.width/t.height)/(s.spriteFrame.rect.width/s.spriteFrame.rect.height);});});assert.ok(aspect.every(x=>Math.abs(x-1)<1e-9));
  assert.deepEqual(errors,[]);results.push({channel,width,height,touch,labels,noEquippedText:true,firstOpenClose:true,dragCancellation:true,aspect,errors});await ctx.close();
 }}finally{await b.close();}
}fs.writeFileSync(path.join(out,'redesign-validation.json'),JSON.stringify(results,null,2));console.log('PASS: both browsers/four viewports, no equipped labels, redraw/close/drag, native labels, preserved aspect and equipment');})().catch(e=>{console.error(e);process.exitCode=1});


