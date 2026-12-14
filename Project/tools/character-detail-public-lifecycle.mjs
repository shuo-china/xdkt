/** Actual UI retry, live resize, Escape and cancelled-load regression. */
export async function characterPublicLifecycle({cdp,viewport,tab,fs,report}){
 const check=(v,m)=>{if(!v)throw Error(m);};
 const run=async expression=>{let r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},{timeoutMs:30000});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 const frame=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
 const wait=c=>run('new Promise((r,j)=>{let end=Date.now()+20000;function f(){if('+c+')r(true);else if(Date.now()>end)j(Error("Wait timeout"));else setTimeout(f,30)}f()})');
 const click=async name=>{let p=await run(`(()=>{let g=__project.game;function find(n){if(!n.activeInHierarchy)return;if(n.name===${JSON.stringify(name)})return n;for(let c of n.children){let v=find(c);if(v)return v;}}let n=find(g.hud);if(!n)throw Error('Missing '+${JSON.stringify(name)});let cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h}})()`);for(let type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1});await frame();};
 await viewport.set({width:780,height:1688});await tab.reload();await wait('window.__demoReady&&window.__project');
 const before=await run('({...localStorage})');
 await run('__project.game.popups.testLoadFailure=true');await click('BottomNav-character');await wait('__project.game.popups.phase==="error"');
 const failure=await run('({phase:__project.game.popups.phase,paused:__project.game.paused,visible:__project.game.popups.failure.active})');check(failure.paused&&failure.visible,'Failed load released pause or hid retry');
 await run('__project.game.popups.testLoadFailure=false');await click('PopupRetry');await wait('__project.game.popups.phase==="ready"');await frame();
 check(await run('__project.game.popups.character.root.activeInHierarchy'),'Successful retry did not show the new character sheet');
 const stats=await run('__project.game.popups.character.snapshot()');
 await viewport.set({width:640,height:920});await frame();await frame();
 await wait('__project.game.popups.character.fullWidthRows>0');await frame();
 check(await run('innerWidth')===320&&await run('innerHeight')===460,'Live CSS resize mismatch');
 const resized=await run('(()=>{let g=__project.game,c=g.popups.character;return{stats:c.snapshot(),scroll:c.scroll.getMaxScrollOffset().y,paused:g.paused}})()');
 check(JSON.stringify(resized.stats)===JSON.stringify(stats)&&resized.paused,'Live resize changed character data/pause');
 check(resized.scroll>=0&&await run('__project.game.popups.character.panelHeight<=__project.game.popups.character.desiredPanelHeight+.1'),'Live short resize violated content height cap');
 await fs.writeFile(report+'/live-resize-320x460.png',await tab.screenshot({fullPage:false}));
 await tab.pressKey(null,'Escape');await frame();check(await run('__project.ui.snapshot().page')===null&&!await run('__project.game.paused'),'Escape did not close/resume');
 // Use a cold page to exercise an asynchronous load that resolves after it has been closed.
 await tab.reload();await wait('window.__demoReady&&window.__project');await run('__project.game.popups.testLoadDelay=350');
 await click('BottomNav-character');await click('BottomNav-character');
 await run('new Promise(r=>setTimeout(()=>r(true),650))');await frame();
 const cancelled=await run('({page:__project.ui.snapshot().page,paused:__project.game.paused,visible:__project.game.popups.root.active})');
 check(cancelled.page===null&&!cancelled.paused&&!cancelled.visible,'Late loading callback reopened a closed character sheet');
 const after=await run('({...localStorage})');check(JSON.stringify(Object.entries(before).sort())===JSON.stringify(Object.entries(after).sort()),'Lifecycle actions changed storage');
 await run('__project.game.popups.testLoadDelay=0');
 const proof={retry:true,failure,resized,cancelled,escape:true,storageUnchanged:true};
 await fs.writeFile(report+'/lifecycle-validation.json',JSON.stringify(proof,null,2));return proof;
}
