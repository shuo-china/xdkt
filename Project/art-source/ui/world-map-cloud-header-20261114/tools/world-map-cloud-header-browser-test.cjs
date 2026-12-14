const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),rev='world-map-cloud-header-20261114';
const report=path.join(root,'reports',rev),base=process.env.WORLD_MAP_QA_URL||'http://127.0.0.1:9580';
fs.mkdirSync(report,{recursive:true});
const order=['newborn-forest','mengzhong','centipede-cave','stone-tomb','woma','zuma','demon-dragon','fire-dragon'];
async function state(page){return page.evaluate(()=>{const g=window.__project.game,m=g.worldMap;return {open:m.isOpen,selected:m.selected,detail:m.detail.activeInHierarchy,heading:m.heading.string,paused:g.paused,zoom:m.zoom,window:[innerWidth,innerHeight]};});}
async function point(page,kind,id){return page.evaluate(({kind,id})=>{
 const m=window.__project.game.worldMap;let n,p={x:0,y:0,z:0};
 if(kind==='marker')n=m.markers.find(r=>r.region.id===id).node;
 else if(kind==='blank'){n=m.content;p={x:(10-m.catalog.width/2)*m.mapScale,y:(m.catalog.height/2-10)*m.mapScale,z:0};}
 else if(kind==='landmark'){n=m.content;const r=m.catalog.regions.find(r=>r.id===id);p={x:(r.landmark[0]-.5)*m.catalog.width*m.mapScale,y:(.5-r.landmark[1])*m.catalog.height*m.mapScale,z:0};}
 else n=m[kind];
 const q=n.getComponent('cc.UITransform').convertToWorldSpaceAR(p),el=document.querySelector('canvas'),box=el.getBoundingClientRect();
 const projected=window.__project.game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(q);
 return {x:box.x+projected.x/el.width*box.width,y:box.y+(1-projected.y/el.height)*box.height};
},{kind,id});}
async function tap(page,kind,id){const p=await point(page,kind,id);assert(p.x>=0&&p.y>=0,'visible tap '+kind);await page.mouse.click(p.x,p.y);await page.waitForTimeout(60);}
async function expectIdle(page){const s=await state(page);assert.equal(s.open,true);assert.equal(s.selected,'');assert.equal(s.detail,false);assert.equal(s.paused,true);}
async function storage(page){return page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
 try{
  for(const [width,height,name] of [[390,844,'390'],[320,568,'320-short'],[320,844,'320-tall'],[1280,900,'desktop'],[543,595,'user-ratio']]){
   console.log('Checking '+width+'x'+height);
   const context=await browser.newContext({viewport:{width,height}}),page=await context.newPage(),errors=[],warnings=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
   page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   await page.goto(base+'/?test=1&map=mengzhong&rev='+rev);await page.waitForFunction(()=>window.__demoReady===true);
   await page.waitForTimeout(400);const before=await storage(page);
   const initial=await page.evaluate(()=>{const g=window.__project.game;return {paused:g.paused,time:g.battle.time,canvas:document.querySelector('canvas').getBoundingClientRect().toJSON()};});
   await page.evaluate(()=>window.__project.game.worldMap.open());await page.waitForTimeout(300);await expectIdle(page);
   const visual=await page.evaluate(()=>{
    const g=window.__project.game,m=g.worldMap,all=[];function walk(n){all.push(n);n.children.forEach(walk)}walk(m.root);
    const el=document.querySelector('canvas'),r=el.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
    function bounds(n){const ui=n.getComponent('cc.UITransform'),p=ui.getBoundingBoxToWorld(),lo=cam.worldToScreen({x:p.x,y:p.y,z:0}),hi=cam.worldToScreen({x:p.x+p.width,y:p.y+p.height,z:0});return {x:r.x+lo.x/el.width*r.width,y:r.y+(1-hi.y/el.height)*r.height,w:(hi.x-lo.x)/el.width*r.width,h:(hi.y-lo.y)/el.height*r.height};}
    return {hintNodes:all.filter(n=>n.name==='WorldMapHint').length,unwantedText:all.filter(n=>n.getComponent('cc.Label')?.string.includes('点击地区')).map(n=>n.name),title:bounds(m.title.node),ornament:bounds(m.headerImage),back:bounds(m.back),clouds:m.bottomClouds.activeInHierarchy};
   });
   assert.equal(visual.hintNodes,0);assert.deepEqual(visual.unwantedText,[]);assert(visual.clouds);
   assert(visual.back.w>=44&&visual.back.h>=44,'independent back tap area');
   for(const box of [visual.title,visual.ornament,visual.back])assert(box.x>=-.01&&box.y>=-.01&&box.x+box.w<=width+.01&&box.y+box.h<=height+.01,'header remains visible');
   assert(visual.back.x+visual.back.w<=visual.title.x,'title and back target do not overlap');
   await page.screenshot({path:path.join(report,name+'-idle.png')});
   const time=await page.evaluate(()=>window.__project.game.battle.time);await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.__project.game.battle.time),time);
   const selections=[];
   for(const id of order){
    await tap(page,'marker',id);const s=await state(page);assert.equal(s.selected,id);assert(s.detail);selections.push(id);
   }
   await page.screenshot({path:path.join(report,name+'-selected.png')});
   await tap(page,'blank');await expectIdle(page);
   for(const id of order){await tap(page,'landmark',id);assert.equal((await state(page)).selected,id);}
   const v=await point(page,'viewport');await page.mouse.move(v.x,v.y);await page.mouse.down();await page.mouse.move(v.x+24,v.y+24,{steps:6});await page.mouse.up();assert.equal((await state(page)).selected,'fire-dragon','drag does not select');
   await page.mouse.move(v.x,v.y);await page.mouse.wheel(0,-100);await page.waitForTimeout(80);assert((await state(page)).zoom>1);assert.equal((await state(page)).selected,'fire-dragon');
   await page.setViewportSize({width:width+20,height:height+30});await page.waitForTimeout(200);assert.equal((await state(page)).selected,'fire-dragon');assert((await state(page)).detail);
   await page.setViewportSize({width,height});await page.waitForTimeout(200);
   await page.keyboard.press('Escape');assert.equal((await state(page)).open,false);
   await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>window.__project.game.paused),initial.paused);
   await page.evaluate(()=>window.__project.game.worldMap.open());await page.waitForTimeout(150);await expectIdle(page);
   await tap(page,'marker','stone-tomb');assert((await state(page)).detail);
   await tap(page,'back');assert.equal((await state(page)).open,false);
   await page.waitForTimeout(300);assert.deepEqual(await storage(page),before,'all storage preserved');
   await page.reload();await page.waitForFunction(()=>window.__demoReady===true);await page.waitForTimeout(200);
   assert.deepEqual(await storage(page),before,'all storage preserved on reload');
   await page.evaluate(()=>window.__project.game.worldMap.open());await page.waitForTimeout(150);await expectIdle(page);
   await page.keyboard.press('Escape');await page.waitForTimeout(300);
   // Both existing world-map entry points must open the same unselected view.
   const entries=[];
   for(const kind of ['bubble','hit']){
    const p=await point(page,kind);
    if(p.x>=0&&p.x<width&&p.y>=0&&p.y<height){await page.mouse.click(p.x,p.y);await page.waitForTimeout(220);await expectIdle(page);entries.push(kind);await page.keyboard.press('Escape');await page.waitForTimeout(300);}
   }
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   results.push({width,height,hintRemoved:true,cloudHeaderVerified:true,emptyOnOpen:true,selectedPanel:true,emptyTapHidesPanel:true,reopenAndReloadEmpty:true,
    names:selections,landmarks:8,dragCancel:true,zoomAndResize:true,pauseAndStoragePreserved:true,entries,errors,warnings});
   await context.close();
  }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(report,'browser.json'),JSON.stringify({status:'pass',base,results},null,2));
 console.log('PASS five viewport sizes, 40 name clicks and 40 landmark clicks, empty/open/reopen/clear selection, cloud display, gesture/resize, pause and all storage; no errors or warnings');
})().catch(e=>{console.error(e);process.exitCode=1;});
