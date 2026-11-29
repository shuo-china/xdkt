const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='zuma-natural-design-installed-20261115',out=path.join(root,'reports',rev);
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await ctx.newPage(),errors=[],warnings=[];
 p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 await ctx.addInitScript(()=>localStorage.setItem('zuma-normal-isolated-sentinel','preserved'));
 const ready=async()=>{await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:180000});await p.evaluate(()=>{const g=__project.game;g.pauseController.set('zuma-normal-smoke',true);g.updateWorld(10);});};
 await p.goto(`http://127.0.0.1:9400/?map=womaTemple&weapon=bahuang-283-width125-coaxial-20261028&outfit=war-god-male-r2-20261028&rev=${rev}`);await ready();
 const state=await p.evaluate(()=>{const g=__project.game;return {revision:g.map.revision,id:g.map.id,name:g.map.name,world:[g.map.width,g.map.height],enemies:g.battle.enemyCount,testing:g.testing};});
 assert.equal(state.revision,rev);assert.deepEqual(state.world,[256,256]);assert.equal(state.testing,false);
 const saved=await p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
 await p.screenshot({path:path.join(out,'primary-390-normal.png')});await p.reload();await ready();assert.equal(await p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])))),saved);
 assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
 const result={passed:true,base:'http://127.0.0.1:9400/',isolatedContext:true,userBrowserAndRealSaveUntouched:true,normalMode:true,state,reloadAllStoragePreserved:true,errors,warnings};
 fs.writeFileSync(path.join(out,'primary-smoke.json'),JSON.stringify(result,null,2)+'\n');console.log('PASS primary normal-mode isolated smoke',JSON.stringify(state));await ctx.close();
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
