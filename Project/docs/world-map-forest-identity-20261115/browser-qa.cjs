const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const revision=require('../../assets/resources/data/mengzhong-world-map.json').revision;
const dir=__dirname;
const originals=require('./expected-previews.json');
const base=process.env.WORLD_MAP_QA_URL||'http://127.0.0.1:9619/';
const near=(a,b,message)=>assert(Math.abs(a-b)<1,message+`: ${a} / ${b}`);
const fence=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
async function inspect(page){
 return page.evaluate(()=>{
  const g=__project.game,m=g.worldMap,d=m.destination,canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
  window.mapBounds=n=>{const ui=n.getComponent('cc.UITransform'),v=n.position.clone(),a=ui.anchorPoint;v.set(-ui.width*a.x,-ui.height*a.y,0);const lo=cam.worldToScreen(ui.convertToWorldSpaceAR(v));v.set(ui.width*(1-a.x),ui.height*(1-a.y),0);const hi=cam.worldToScreen(ui.convertToWorldSpaceAR(v));return {x:r.x+lo.x/canvas.width*r.width,y:r.y+(1-hi.y/canvas.height)*r.height,w:(hi.x-lo.x)/canvas.width*r.width,h:(hi.y-lo.y)/canvas.height*r.height};};
  const nodes=[];const walk=n=>{nodes.push(n);n.children.forEach(walk)};walk(d.root);
  return {forest:mapBounds(m.forestCorrection),forestFrame:m.frames['forest-correction'].rect,selected:m.selected,titleFont:d.name.fontSize,title:mapBounds(d.name.node),preview:mapBounds(d.preview),previewRect:d.currentPreview?.rect,previewImage:d.currentPreview?.texture.image.uuid,previewAlive:d.currentPreview?.isValid,cachedPreviewsAlive:Object.entries(m.frames).filter(([key])=>key.startsWith('destination-')).every(([,f])=>f.isValid),resourcesHeading:mapBounds(d.resourcesHeading.children.find(n=>n.name==='TravelResourcesHeading')),footer:mapBounds(m.bottomClouds),viewport:mapBounds(m.viewport),body:mapBounds(m.mapImage),tail:mapBounds(m.mapClouds),back:mapBounds(m.back),header:mapBounds(m.header),panel:mapBounds(d.panel),close:mapBounds(d.template.close),button:mapBounds(nodes.find(n=>n.name==='WorldMapTravelConfirm')),message:mapBounds(d.message.node),ids:m.markers.map(x=>x.region.id),labels:nodes.filter(n=>n.getComponent('cc.Label')).map(n=>n.getComponent('cc.Label').string),wallet:{...g.economy.wallet}};
 });
}
function checkMap(s,width,height){
 near(s.forest.x,s.body.x+s.body.w*25/841,'forest shares native map position');
 near(s.forest.y,s.body.y+s.body.h*365/1660,'forest shares native map position');
 near(s.forest.w,s.body.w*390/841,'forest shares native map scale');
 near(s.forest.h,s.body.h*258/1660,'forest keeps native source ratio');
 assert.deepEqual([s.forestFrame.x,s.forestFrame.y,s.forestFrame.width,s.forestFrame.height],[25,365,390,258]);

 near(s.footer.w,s.viewport.w,'footer and map share one width');near(s.footer.x,s.viewport.x,'footer follows map column');
 near(s.footer.y,s.viewport.y+s.viewport.h,'footer touches map bottom');
 near(s.body.y+s.body.h,s.tail.y,'body and cloud tail join');
 near(s.tail.h,s.tail.w*87/841,'clouds retain source aspect ratio without the baked footer border');
 assert(s.footer.x>=0&&s.footer.x+s.footer.w<=width+1&&s.footer.y+s.footer.h<=height+1);
 assert(s.back.w>=44&&s.back.h>=44);assert(s.back.x>=s.footer.x&&s.back.x+s.back.w<=s.footer.x+s.footer.w);
}
function checkDialog(s,width,height){
 const original=originals[s.selected];assert(original,'every clickable region has its own image');
 assert.equal(s.previewImage,original.uuid,'selected native PNG identity');
 assert.deepEqual([s.previewRect.x,s.previewRect.y,s.previewRect.width,s.previewRect.height],[0,0,...original.size],'full original image, no map cropping');
 assert(Math.abs(s.preview.w/s.preview.h-original.size[0]/original.size[1])<1e-6,'native image aspect');
 assert.equal(s.titleFont,78);assert(s.previewAlive&&s.cachedPreviewsAlive,'switching preserves cached images');
 assert(s.preview.y+s.preview.h<s.title.y&&s.title.y+s.title.h<s.resourcesHeading.y,'no preview/title/resource overlap');

 assert(s.panel.w<=360.01&&s.panel.w<=width*.76+.01,'compact modal width');
 for(const b of [s.panel,s.close,s.button,s.message])assert(b.x>=0&&b.y>=0&&b.x+b.w<=width+1&&b.y+b.h<=height+1,'dialog and controls fit screen');
 near(s.close.y-s.panel.y-s.panel.h,14,'close follows panel');assert(s.close.w>=44&&s.close.h>=44);
 assert(s.labels.includes('—/'+s.wallet.gold)&&s.labels.includes('—/'+s.wallet.yuanbao),'live wallet balances');
}
(async()=>{
 fs.mkdirSync(dir,{recursive:true});let browser;const results=[];
 try{
  for(const [width,height,dpr]of [[390,844,1],[320,568,1],[320,844,1],[430,932,1],[1280,900,1],[844,390,1],[2560,1271,1],[3840,1907,1],[390,844,2]]){
   browser=await chromium.launch({channel:'chrome',headless:true});
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr}),page=await context.newPage(),errors=[],warnings=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))warnings.push(m.text());});
   await page.goto(base+'?test=1&map=mengzhong&rev='+revision);await page.waitForFunction(()=>window.__demoReady===true,null,{timeout:60000});
   const storage=await page.evaluate(()=>JSON.stringify(localStorage));await page.evaluate(()=>__project.game.worldMap.open());await fence(page);
   let state=await inspect(page);checkMap(state,width,height);assert(state.header.y>=0,'initial header stays visible');
   await page.screenshot({path:path.join(dir,`map-${width}x${height}-dpr${dpr}.png`)});
   for(const id of state.ids){
    const point=await page.evaluate(id=>{const m=__project.game.worldMap,n=m.markers.find(x=>x.region.id===id).node;m.offset.y=-n.position.y;m.applyTransform();return n.name;},id);await fence(page);
    const b=await page.evaluate(name=>mapBounds(__project.game.worldMap.markers.find(x=>x.node.name===name).node),point);
    await page.mouse.click(b.x+b.w/2,b.y+b.h/2);await fence(page);
    assert.equal(await page.evaluate(()=>__project.game.worldMap.selected),id,'live region tap');
    assert(await page.evaluate(()=>__project.game.worldMap.destination.root.active));
    const dialog=await inspect(page);checkDialog(dialog,width,height);
    if(width===390&&dpr===1){await page.screenshot({path:path.join(dir,`region-${id}-390.png`)});if(id==='newborn-forest'){const a=dialog.panel,c=dialog.close;await page.screenshot({path:path.join(dir,'forest-preview-390.png'),clip:{x:Math.floor(a.x)-5,y:Math.floor(a.y)-5,width:Math.ceil(a.w)+10,height:Math.ceil(c.y+c.h-a.y)+10}})}}
    if(id==='centipede-cave'){
     await page.screenshot({path:path.join(dir,`modal-${width}x${height}-dpr${dpr}.png`)});
     await page.mouse.click(dialog.button.x+dialog.button.w/2,dialog.button.y+dialog.button.h/2);await fence(page);
     assert(await page.evaluate(()=>__project.game.worldMap.destination.root.active));
     assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),storage,'confirm spends nothing');
     await page.mouse.click(dialog.close.x+dialog.close.w/2,dialog.close.y+dialog.close.h/2);
    }else await page.keyboard.press('Escape');
    assert(!await page.evaluate(()=>__project.game.worldMap.destination.root.active));assert.equal(await page.evaluate(()=>__project.game.worldMap.selected),'');
   }
   state=await inspect(page);
   // Dragging must pan without opening a destination; wheel zoom must preserve cloud proportions.
   const start={x:state.viewport.x+state.viewport.w/2,y:state.viewport.y+state.viewport.h/2};
   await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(start.x,start.y-65,{steps:8});await page.mouse.up();
   assert(!await page.evaluate(()=>__project.game.worldMap.destination.root.active));
   await page.mouse.wheel(0,-180);await fence(page);const zoomed=await inspect(page);near(zoomed.tail.h,zoomed.tail.w*87/841,'zoom keeps native clouds');
   await page.mouse.click(state.back.x+state.back.w/2,state.back.y+state.back.h/2);await fence(page);
   assert(!await page.evaluate(()=>__project.game.worldMap.isOpen),'real footer return');
   await page.evaluate(()=>__project.game.worldMap.open());await fence(page);assert(!await page.evaluate(()=>__project.game.worldMap.destination.root.active),'reopen starts idle');
   await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),storage,'full storage unchanged');
   await page.reload();await page.waitForFunction(()=>window.__demoReady===true);assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),storage,'storage survives reload');
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,dpr,...state,errors,warnings});await context.close();await browser.close();browser=null;fs.writeFileSync(path.join(dir,'browser-checkpoint.json'),JSON.stringify({results},null,2));console.log(`PASS ${width}x${height} DPR${dpr}: eight live regions, controls and storage`);
  }
  // Resize a live dialog, then restore the game canvas after closing both layers.
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:2560,height:1271}}),p=await context.newPage();
  await p.goto(base+'?test=1&map=mengzhong');await p.waitForFunction(()=>window.__demoReady===true);const stored=await p.evaluate(()=>JSON.stringify(localStorage));
  await p.evaluate(()=>{__project.game.worldMap.open();__project.game.worldMap.select('centipede-cave')});
  for(const [width,height]of [[320,568],[390,844],[1280,900],[2560,1271]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(200);await fence(p);const state=await inspect(p);checkMap(state,width,height);checkDialog(state,width,height);
   assert(await p.evaluate(()=>__project.game.worldMap.destination.root.active));
  }
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');await fence(p);
  assert(!await p.evaluate(()=>__project.game.worldMap.isOpen));assert.equal(await p.evaluate(()=>document.querySelector('#GameDiv').hasAttribute('data-world-map-open')),false);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),stored);await context.close();
 }finally{await browser?.close()}
 fs.writeFileSync(path.join(dir,'browser-result.json'),JSON.stringify({status:'pass',base,results,resize:'pass'},null,2));
 console.log('PASS eight distinct original PNG identities, complete images and native aspect; nine viewport/DPR cases, 72 real region taps, native cloud ratio, aligned footer/return, compact live dialogs, confirm/close/Escape/drag/zoom/resize/reload and unchanged storage');
})().catch(e=>{console.error(e);process.exit(1)});
