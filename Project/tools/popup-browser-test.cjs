const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const assertLiveModal=require('./assert-live-modal.cjs');
const report=process.env.PROJECT_TEST_REPORT||path.resolve(__dirname,'../reports/backpack-common-popups-20261101');fs.mkdirSync(report,{recursive:true});
const inventory=require('../assets/resources/data/backpack-catalog.json').items;
async function point(p,name){return p.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const r=find(c);if(r)return r;}}
 const n=find(g.hud);if(!n)throw Error('Missing active UI '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
async function frame(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function assertClosed(p){assert.equal(await p.evaluate(()=>!!__project.ui.state.page||__project.pause.inputBlocked||__project.game.paused),false);}
async function run(channel){
 const browser=await chromium.launch({channel,headless:true}),rows=[];
 try{for(const [width,height] of [[1280,900],[390,844],[320,844],[320,568]]){
  const touch=width<720,context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.goto((process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/')+'?test=1');await p.waitForFunction(()=>window.__demoReady);
  const click=async name=>{const a=await point(p,name);if(touch)await p.touchscreen.tap(a.x,a.y);else await p.mouse.click(a.x,a.y);await frame(p);};
  const ready=()=>p.waitForFunction(()=>window.__project.ui.phase==='ready'&&!!window.__project.ui.state.page);
  await click('BottomNav-equipment');await ready();
  assert.equal(await p.evaluate(()=>window.__project.ui.state.page),'equipment');
  await assertLiveModal(p);
  const geometry=await p.evaluate(()=>{const u=window.__project.ui;return{slots:u.worn.map(s=>({slot:s.slot||'reserved',size:s.cell.root.getComponent('cc.UITransform').width})),gridSize:u.grid.cells[0].size,gridHeight:u.grid.root.getComponent('cc.UITransform').height,scale:u.preview.body.scale.x,pool:u.grid.cells.length,previewIndependent:u.preview.skeleton!==window.__project.game.actors.get(0).skeleton};});
  assert.equal(geometry.slots.length,8);assert.equal(geometry.slots.filter(v=>v.slot==='reserved').length,0);assert.equal(geometry.slots.filter(v=>v.slot==='bloodstone').length,1);assert.equal(geometry.slots.filter(v=>v.slot==='necklace').length,1);assert.ok(geometry.slots.every(v=>v.size===124));assert.equal(geometry.gridSize,112);assert.equal(geometry.previewIndependent,true);
  await click('Worn-bloodstone');assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),2);await click('FixedEquipmentBack');assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),1);
  await click('Worn-ringLeft');assert.equal(await p.evaluate(()=>window.__project.ui.category),'ring');await click('Category-weapon');
  await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-equipment.png`)});
  let tested=0;
  for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
   await click('Category-'+kind);
   const list=inventory.filter(i=>i.kind===kind),chosen=width===1280?list:[...new Set([list[0],list.at(-1)])];
   for(const item of chosen){
    const index=list.indexOf(item);
    await p.evaluate(index=>window.__project.ui.grid.setOffset(Math.floor(index/5)*126),index);await frame(p);
    const offset=await p.evaluate(()=>window.__project.ui.grid.getOffset()),before=await p.evaluate(()=>JSON.stringify(localStorage.getItem('project.equipment')));
    await click('InventoryItem-'+item.id);
    assert.equal(await p.evaluate(()=>window.__project.ui.state.detail?.itemId),item.id);
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage.getItem('project.equipment'))),before,'Previewing never equips');
    const slot=kind==='bracelet'?'braceletLeft':kind==='ring'?'ringLeft':kind;
    // Detail blocks even a real tap on another bottom entry.
    if(tested===0){await click('BottomNav-shop');assert.equal(await p.evaluate(()=>window.__project.ui.state.page),'equipment');if(!await p.evaluate(()=>!!window.__project.ui.state.detail))await click('InventoryItem-'+item.id);}
    await click('EquipAction-'+slot);
    assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),1);
    assert.equal(await p.evaluate(slot=>window.__project.store.get(slot)?.id,slot),item.id);
    assert.ok(Math.abs(await p.evaluate(()=>window.__project.ui.grid.getOffset())-offset)<.1);
    assert.equal(await p.evaluate(()=>{const s=window.__project;return s.game.battle.attackRange.join()===s.equipment.range().join()&&!s.game.paused&&s.pause.inputBlocked&&[...s.game.actors.values()].every(a=>!a.skeleton.paused)}),true);
    tested++;
   }
  }
  // Same ring may occupy both sides; actions explicitly select and remove each side.
  const ring=inventory.filter(i=>i.kind==='ring').at(-1);await click('Worn-ringLeft');await click('EquipAction-ringRight');
  assert.equal(await p.evaluate(()=>window.__project.store.equippedSlots(window.__project.store.get('ringRight').id).length),2);
  await click('Worn-ringRight');await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-detail.png`)});await click('EquipAction-ringRight');assert.equal(await p.evaluate(()=>window.__project.store.get('ringRight')||null),null);
  // Esc only removes the top layer; main navigation continues capturing input.
  await click('Worn-ringLeft');await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),1);await assertLiveModal(p);
  await click('Category-weapon');await p.evaluate(()=>window.__project.ui.grid.setOffset(0));await frame(p);
  const grid=await point(p,'EquipmentGrid');
  const start={x:grid.x,y:grid.y+35},end={x:grid.x,y:grid.y-75},saved=await p.evaluate(()=>localStorage.getItem('project.equipment'));
  if(touch){const cdp=await context.newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,radiusX:2,radiusY:2}]});for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x,y:start.y+(end.y-start.y)*i/8,radiusX:2,radiusY:2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  else{await p.mouse.move(start.x,start.y);await p.mouse.down();await p.mouse.move(end.x,end.y,{steps:10});await p.mouse.up();}
  await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),1);assert.equal(await p.evaluate(()=>localStorage.getItem('project.equipment')),saved);assert.equal(await p.evaluate(()=>__project.game.pointer),false);
  const scroll=await p.evaluate(()=>window.__project.ui.grid.getOffset());if(height===568||width===1280)assert.ok(scroll>0,'Short viewport must scroll');
  await click('Category-outfit');await click('Category-weapon');assert.ok(Math.abs(await p.evaluate(()=>window.__project.ui.grid.getOffset())-scroll)<.1);
  // Battle keeps ticking as each open page takes ownership of input.
  for(const page of ['skills','shop','equipment','skills']){await click('BottomNav-'+page);await ready();assert.equal(await p.evaluate(()=>window.__project.ui.state.page),page);await assertLiveModal(p);}
  await click('SkillToggle-gongsha');assert.equal(await p.evaluate(()=>window.__project.settings.enabled.gongsha),false);
  for(const [key,value,expected] of [['cooldownMs','9',9000],['multiplier','2.8',28000],['cooldownMs','0',9000]]){
   await click('SkillInput-liehuo-'+key);const input=p.locator('input.cocosEditBox:visible');await input.fill(value);await input.press('Enter');await frame(p);
   assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem('project.combat')).skills.liehuo[key],key),expected);
  }
  await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-skills.png`)});
  await p.keyboard.press('Escape');await assertClosed(p);
  // Debug uses the same values, and transfers input capture when a different window opens.
  await p.getByRole('button',{name:'调试',exact:true}).click();assert.equal(await p.getByLabel('攻杀',{exact:true}).isChecked(),false);assert.equal(await p.getByLabel('左戒指',{exact:true}).inputValue(),ring.id);
  await p.evaluate(()=>window.__project.openPanel('equipment'));await ready();assert.equal(await p.locator('#project-debug button').first().getAttribute('aria-expanded'),'false');await assertLiveModal(p);
  await p.evaluate(()=>window.__project.openDebug());assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),0);await assertLiveModal(p);await p.keyboard.press('Escape');await assertClosed(p);
  for(let i=0;i<4;i++){await click('BottomNav-equipment');await ready();await click('BottomNav-equipment');await assertClosed(p);}
  await p.reload();await p.waitForFunction(()=>window.__demoReady);assert.equal(await p.evaluate(()=>window.__project.store.get('ringLeft')?.id),ring.id);assert.equal(await p.evaluate(()=>window.__project.settings.enabled.gongsha),false);
  // Every first navigation after reload must work with the network disconnected.
  await context.setOffline(true);
  await click('BottomNav-equipment');assert.equal(await p.evaluate(()=>window.__project.ui.phase),'ready');
  await click('BottomNav-skills');await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),0);await assertClosed(p);
  await click('BottomNav-shop');await ready();await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-shop.png`)});
  // Tap an outside part of the main shade; top HUD remains higher priority.
  const outside=await p.evaluate(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+r.width*.1,y:r.y+r.width*110/720}});if(touch)await p.touchscreen.tap(outside.x,outside.y);else await p.mouse.click(outside.x,outside.y);await frame(p);assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),0);
  assert.deepEqual(errors,[]);rows.push({channel,width,height,touch,tested,geometry,scroll,errors});await context.close();
 }}finally{await browser.close();}
 return rows;
}
(async()=>{const all=[];for(const c of ['chrome','msedge']){const rows=await run(c);all.push(...rows);fs.writeFileSync(path.join(report,c+'-popup-validation.json'),JSON.stringify(rows,null,2));console.log('PASS',c,rows.map(r=>`${r.width}x${r.height}:${r.tested}`).join(' '));}fs.writeFileSync(path.join(report,'popup-validation.json'),JSON.stringify(all,null,2));})().catch(e=>{console.error(e);process.exitCode=1});
