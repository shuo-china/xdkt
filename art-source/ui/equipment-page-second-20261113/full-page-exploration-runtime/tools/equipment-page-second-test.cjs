const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/equipment-page-second-20261113');
fs.mkdirSync(out,{recursive:true});
const before=process.argv.includes('--before');
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function box(p,name){return p.evaluate(name=>{
 const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);
 const t=n.getComponent('cc.UITransform'),s=n.worldScale,cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
 const h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return {x:r.x+(n.worldPosition.x-t.anchorX*t.width*s.x-g.canvas.worldPosition.x+w/2)*r.width/w,
 y:r.y+(g.canvas.worldPosition.y+h/2-(n.worldPosition.y+(1-t.anchorY)*t.height*s.y))*r.height/h,
 width:t.width*s.x*r.width/w,height:t.height*s.y*r.height/h};
},name);}
async function click(p,name){const b=await box(p,name);await p.mouse.click(b.x+b.width/2,b.y+b.height/2);await frames(p);}
async function storage(p){return p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
 try{for(const [width,height] of before?[[390,844]]:[[1207,1800],[850,1100],[390,844],[320,568]]){
  const context=await browser.newContext({viewport:{width,height}}),p=await context.newPage(),errors=[],warnings=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
  await p.goto('http://127.0.0.1:9400/?test=1');await p.waitForFunction(()=>window.__demoReady);await frames(p);
  await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');await frames(p);
  const saved=await storage(p);
  await p.screenshot({path:path.join(out,`${before?'before-':''}${width}-equipment.png`)});
  const row={width,height,states:[],errors,warnings};
  if(!before){
   const main=await box(p,'MainPopup'),nav=await box(p,'BottomNavigationBackground');
   assert(main.y>=-1&&main.y+main.height<=nav.y+2,'Popup contained above independent navigation');
   for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
    await click(p,'Category-'+kind);
    assert.equal(await p.evaluate(()=>__project.ui.category),kind);
    const state=await p.evaluate(()=>({category:__project.ui.category,visible:__project.ui.grid.cells.filter(c=>c.root.active).map(c=>({id:c.item.id,kind:c.item.kind})),owned:__project.store.ownedItems.map(i=>i.id),worn:__project.ui.snapshot().worn}));
    assert(state.visible.every(v=>v.kind===kind&&state.owned.includes(v.id)));assert.equal(state.worn.length,8);
    await p.screenshot({path:path.join(out,`${width}-${kind}.png`)});row.states.push(state);
    const target=state.visible[0];if(target){await click(p,'InventoryItem-'+target.id);assert.equal(await p.evaluate(()=>__project.ui.state.detail?.itemId),target.id);await p.keyboard.press('Escape');await frames(p);assert.equal(await p.evaluate(()=>__project.ui.state.depth),1);}
   }
   assert.deepEqual(await storage(p),saved,'Browsing must preserve storage');
   await click(p,'BottomNav-equipment');assert.equal(await p.evaluate(()=>__project.ui.state.page),null);
   for(const page of ['character','skills','backpack','shop']){await click(p,'BottomNav-'+page);await p.waitForFunction(()=>__project.ui.phase==='ready');assert.equal(await p.evaluate(()=>__project.ui.state.page),page);await click(p,'BottomNav-'+page);}
   await p.reload();await p.waitForFunction(()=>window.__demoReady);await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');assert.deepEqual(await storage(p),saved,'Reload preserves stored state');
   await p.screenshot({path:path.join(out,`${width}-reloaded.png`)});
  }
  assert.deepEqual(errors,[]);results.push(row);await context.close();
 }
 // The existing trial mode supplies a read-only full catalog for dense-grid and scrolling QA.
 if(!before){for(const width of [390,320]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:568}}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:9400/?test=1&map=attributeTrial');await p.waitForFunction(()=>window.__demoReady);
  await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');await frames(p);
  await p.screenshot({path:path.join(out,`${width}-catalog.png`)});
  await click(p,'Category-weapon');const b=await box(p,'EquipmentGrid');
  await p.mouse.move(b.x+b.width/2,b.y+b.height*.75);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height*.18,{steps:10});await p.mouse.up();await frames(p);
  assert.equal(await p.evaluate(()=>__project.ui.state.detail),null,'Dragging must not open a detail');
  assert((await p.evaluate(()=>__project.ui.grid.getOffset()))>5,'Native inventory scroll');
  await p.screenshot({path:path.join(out,`${width}-catalog-scrolled.png`)});
  for(const kind of ['outfit','bracelet','ring','necklace']){await click(p,'Category-'+kind);await p.screenshot({path:path.join(out,`${width}-catalog-${kind}.png`)});}
  assert.deepEqual(errors,[]);results.push({width,mode:'full-catalog-trial',errors});await context.close();
 }}
 fs.writeFileSync(path.join(out,before?'before-results.json':'results.json'),JSON.stringify(results,null,2));
 console.log('PASS equipment page',before?'before captures':'four sizes, five categories, detail/back, no browser storage writes, independent navigation, reload and dense catalog scroll');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
