const {chromium}=require('../../node_modules/playwright');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const dir=__dirname;
const fence=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
const near=(a,b)=>assert(Math.abs(a-b)<.01,`${a} != ${b}`);
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height]of [[390,844],[390,1000],[320,568],[2560,1271]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[],warnings=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))warnings.push(m.text())});
 await page.goto('http://127.0.0.1:9400/?map=mengzhong&rev=world-map-footer-rim-match-20261115');await page.waitForFunction(()=>window.__demoReady===true);await fence(page);
 const storage=await page.evaluate(()=>JSON.stringify(localStorage));
 const home=await page.evaluate(()=>{const g=__project.game;
 window.rimBounds=n=>{const canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,ui=n.getComponent('cc.UITransform'),v=n.position.clone(),a=ui.anchorPoint;v.set(-ui.width*a.x,-ui.height*a.y,0);const lo=cam.worldToScreen(ui.convertToWorldSpaceAR(v));v.set(ui.width*(1-a.x),ui.height*(1-a.y),0);const hi=cam.worldToScreen(ui.convertToWorldSpaceAR(v));return {x:r.x+lo.x/canvas.width*r.width,y:r.y+(1-hi.y/canvas.height)*r.height,w:(hi.x-lo.x)/canvas.width*r.width,h:(hi.y-lo.y)/canvas.height*r.height};};
 const nodes=[];const walk=n=>{nodes.push(n);n.children.forEach(walk)};walk(g.canvas);
 const rim=nodes.find(n=>n.name==='BottomNavigationTopRim'),s=rim.getComponent('cc.Sprite'),f=s.spriteFrame;
 return {bounds:rimBounds(rim),rect:{x:f.rect.x,y:f.rect.y,w:f.rect.width,h:f.rect.height},packable:f.packable,texture:f.texture._uuid,bubble:rimBounds(g.worldMap.bubble)};});
 await page.screenshot({path:path.join(dir,`home-${width}x${height}.png`)});
 fs.writeFileSync(path.join(dir,`home-geometry-${width}x${height}.json`),JSON.stringify(home,null,2));
 await page.evaluate(()=>__project.game.worldMap.open());await fence(page);
 assert(await page.evaluate(()=>__project.game.worldMap.isOpen),'world map opens overview');
 const map=await page.evaluate(()=>{const m=__project.game.worldMap,rim=m.bottomClouds.getChildByName('WorldMapFooterRim'),f=rim.getComponent('cc.Sprite').spriteFrame,t=m.mapClouds.getComponent('cc.Sprite').spriteFrame;
 return {bounds:rimBounds(rim),rect:{x:f.rect.x,y:f.rect.y,w:f.rect.width,h:f.rect.height},packable:f.packable,texture:f.texture._uuid,tailRect:{x:t.rect.x,y:t.rect.y,w:t.rect.width,h:t.rect.height},tail:rimBounds(m.mapClouds),viewport:rimBounds(m.viewport),footer:rimBounds(m.bottomClouds),back:rimBounds(m.back)};});
 assert.deepEqual(map.rect,home.rect);assert.equal(map.texture,home.texture);assert.equal(map.packable,false);
 near(map.bounds.h/map.bounds.w,home.bounds.h/home.bounds.w);near(map.bounds.y,map.footer.y);
 assert.deepEqual(map.tailRect,{x:0,y:1660,w:841,h:87});near(map.tail.h/map.tail.w,87/841);
 if(width===390&&height===1000){near(map.tail.y+map.tail.h,map.footer.y);assert(map.viewport.y>0,'tall card stays centered')}
 await page.screenshot({path:path.join(dir,`map-${width}x${height}.png`)});
 await page.mouse.click(map.back.x+map.back.w/2,map.back.y+map.back.h/2);await fence(page);assert(!await page.evaluate(()=>__project.game.worldMap.isOpen));
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),storage);
 assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,home,map,errors,warnings});await page.close();console.log(`PASS home/map rim ${width}x${height}`);
}}finally{await browser.close()}
fs.writeFileSync(path.join(dir,'rim-comparison.json'),JSON.stringify({status:'pass',results},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
