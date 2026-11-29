/** Regression for fixed navbar geometry and full-width character popup, using CUA's CDP only. */
export async function characterPanelLayoutBrowserTest({cdp,viewport,tab,fs,report,sizes}){
 const check=(v,m)=>{if(!v)throw Error(m);};
 const run=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},{timeoutMs:20000});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const frame=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
 const ready=()=>run('new Promise((r,j)=>{const end=Date.now()+15000;const f=()=>window.__demoReady?r(true):Date.now()>end?j(Error("game timeout")):setTimeout(f,80);f();})');
 const point=name=>run(`(()=>{const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return; if(n.name===${JSON.stringify(name)})return n;for(const c of n.children){const v=find(c);if(v)return v;}}const n=find(g.hud);if(!n)throw Error('Missing '+${JSON.stringify(name)});const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};})()`);
 const click=async name=>{const p=await point(name);for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1});await frame();};
 const nav=()=>run(`(()=>{const n=window.__project.game.bottomNavigation;function box(n){const t=n.getComponent('cc.UITransform');return{x:n.worldPosition.x,y:n.worldPosition.y,width:t.width,height:t.height};}return{root:box(n.root),background:box(n.root.getChildByName('BottomNavigationBackground')),buttons:n.buttons.map(box),otherArt:n.root.children.filter(n=>n.name.startsWith('BottomNavArt-')&&n.name!=='BottomNavArt-character').map(n=>({name:n.name,active:n.active,...box(n)}))};})()`);
 const shot=async name=>{const d=await run('({w:innerWidth,h:innerHeight,dpr:Math.round(devicePixelRatio*1000000)/1000000})'),image=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:d.w*d.dpr,height:d.h*d.dpr,scale:1/d.dpr}});await fs.writeFile(report+'/'+name+'.png',Buffer.from(image.data,'base64'));};
 let results=[];try{results=JSON.parse(await fs.readFile(report+'/browser-validation.json','utf8'));}catch{}
 for(const [width,height] of sizes){
  await viewport.set({width:width*2,height:height*2});await tab.reload();await ready();await frame();
  check(await run('innerWidth')===width&&await run('innerHeight')===height,'Viewport mismatch');
  const before=await nav();await shot(`iab-${width}x${height}-closed`);
  await click('BottomNav-character');await run('new Promise((r,j)=>{const end=Date.now()+10000;const f=()=>window.__project.ui.phase==="ready"?r(true):Date.now()>end?j(Error("popup timeout")):setTimeout(f,30);f();})');await frame();
  const opened=await nav();check(JSON.stringify(before)===JSON.stringify(opened),'Opening character moved or replaced the shared navbar');
  const character=await run(`(()=>{const g=window.__project.game,u=g.popups,c=u.character;function ownBox(n){const t=n.getComponent("cc.UITransform"),a=t.anchorPoint,w=n.worldScale,p=n.worldPosition;return{x:p.x-t.width*a.x*w.x,y:p.y-t.height*a.y*w.y,width:t.width*w.x,height:t.height*w.y};}return{revision:c.layoutRevision,width:u.main.root.getComponent('cc.UITransform').width,rootWidth:c.root.getComponent('cc.UITransform').width*c.root.scale.x,frameWidth:c.borders[0].getComponent('cc.UITransform').width*c.root.scale.x,viewport:ownBox(c.viewport),last:c.rows.at(-1).value.node.getComponent('cc.UITransform').getBoundingBoxToWorld(),maxScroll:c.scroll.getMaxScrollOffset().y,offset:c.scroll.getScrollOffset().y,scale:[c.root.scale.x,c.root.scale.y],paused:g.paused,paperSample:(()=>{const b=ownBox(c.viewport),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(b.x+b.width/2-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-b.y)*r.height/h-4};})()};})()`);
  check(character.revision==='character-panel-layout-fixed-20261104','Stale build');
  check(Math.abs(character.width-704)<1e-6&&Math.abs(character.rootWidth-704)<1e-6&&Math.abs(character.frameWidth-704)<1e-6,'Character is narrower than the shared popup width');
  check(character.paused&&Math.abs(character.scale[0]-character.scale[1])<1e-9,'Content distorted or battle unpaused');
  await shot(`iab-${width}x${height}-character`);
  let scrolled=null;
  if(character.maxScroll>1){
   const p=await point('CharacterViewport');await cdp.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:p.x,y:p.y,deltaX:0,deltaY:300});
   await run('new Promise(r=>setTimeout(()=>r(true),250))');await frame();
   scrolled=await run('(()=>{const c=window.__project.ui.character;function ownBox(n){const t=n.getComponent("cc.UITransform"),a=t.anchorPoint,w=n.worldScale,p=n.worldPosition;return{x:p.x-t.width*a.x*w.x,y:p.y-t.height*a.y*w.y,width:t.width*w.x,height:t.height*w.y};}return{offset:c.scroll.getScrollOffset().y,last:c.rows.at(-1).value.node.getComponent("cc.UITransform").getBoundingBoxToWorld(),viewport:ownBox(c.viewport)};})()');
   check(scrolled.offset>0,'Short-screen character content cannot scroll');
   check(scrolled.last.y>=scrolled.viewport.y-.1&&scrolled.last.y+scrolled.last.height<=scrolled.viewport.y+scrolled.viewport.height+.1,'Last stats remain clipped after scrolling');
   check(JSON.stringify(await nav())===JSON.stringify(before),'Scrolling moved navbar');await shot(`iab-${width}x${height}-character-scrolled`);
  }
  await click('BottomNav-equipment');check(await run('window.__project.ui.state.page')==='equipment','Equipment route');
  const equipmentWidth=await run('window.__project.ui.main.root.getComponent("cc.UITransform").width');check(equipmentWidth===character.width,'Character and equipment widths differ');
  await click('BottomNav-character');check(JSON.stringify(await nav())===JSON.stringify(before),'Reopening character moved navbar');
  await tab.pressKey(null,'Escape');await frame();check(await run('window.__project.ui.state.page')===null&&!await run('window.__project.game.paused'),'Close did not resume');
  const closed=await nav();check(JSON.stringify(before)===JSON.stringify(closed),'Closing character moved navbar');
  results=results.filter(r=>r.width!==width||r.height!==height);results.push({width,height,checkedAt:new Date().toISOString(),before,opened,closed,character,equipmentWidth,scrolled,touch:false});
  await fs.writeFile(report+'/browser-validation.json',JSON.stringify(results,null,2));
 }
 return results.map(r=>({width:r.width,height:r.height,width704:r.character.width===704,navbarFixed:true,scroll:r.scrolled?.offset||0}));
}
