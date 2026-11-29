const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/woma-forest-natural-integration-20261114/scene-preview-final-pass');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await browser.newPage({viewport:{width:1350,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('file:///'+path.join(out,'preview.html').replaceAll('\\','/'),{timeout:180000});
 await p.waitForFunction(()=>window.__scene?.ready||window.__scene?.error,null,{timeout:180000});
 const state=await p.evaluate(()=>({error:__scene.error,routes:__scene.traverseAll(),ysort:__scene.probeYSort(),snapshot:__scene.snapshot()}));
 assert.equal(state.error,null);assert.ok(state.routes.ok&&state.routes.results.every(r=>r.ok));assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'scene-snapshot-chrome.json'),JSON.stringify({...state,errors,runner:'installed Chrome; independent context'},null,2)+'\n');
 await p.evaluate(()=>{__scene.reset();__scene.setDebug(false);});await p.screenshot({path:path.join(out,'preview-screen.png')});
 console.log(JSON.stringify({passed:true,routes:state.routes.results.length,errors}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
