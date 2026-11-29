const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/lost-desert-individual-installed-20261114/scene-preview-final');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{const p=await b.newPage({viewport:{width:1280,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('file:///'+path.join(out,'preview.html').replaceAll('\\','/'));await p.waitForFunction(()=>window.__scene?.ready,null,{timeout:120000});
const routes=await p.evaluate(()=>__scene.traverseAll());const snapshot=await p.evaluate(()=>__scene.snapshot());
assert.ok(routes.ok);assert.ok(routes.results.every(r=>r.ok));assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'scene-snapshot-chrome.json'),JSON.stringify({...snapshot,routeCheck:routes,errors},null,2));
await p.screenshot({path:path.join(out,'preview-chrome.png'),fullPage:true});console.log('PASS installed Chrome scene preview: '+routes.results.length+' routes');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
