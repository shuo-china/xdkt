const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path'),fs=require('fs');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:9400/magic-dragon-lord-preview.html');await p.waitForFunction(()=>window.ACTIONS_READY);
 assert(await p.locator('#magicDragonLord').isVisible());assert.equal(await p.locator('article canvas').count(),6);
 await p.locator('#allPlay').click();await p.locator('#flip').click();await p.locator('#restart').click();await p.locator('#allPlay').click();
 await p.evaluate(()=>{for(const[id,f]of [['idle',0],['move',10],['attack',28],['special',55],['hurt',10],['die',84]])window.renderAction('magicDragonLord/'+id,f);});
 await p.screenshot({path:path.resolve(__dirname,'../reports/magic-dragon-fire-map-20261105/installed-actions.png'),fullPage:true});assert.deepEqual(errors,[]);
 fs.writeFileSync(path.resolve(__dirname,'../reports/magic-dragon-fire-map-20261105/preview-validation.json'),JSON.stringify({passed:true,visible:true,actions:6,controls:['pause','mirror','restart','seek'],errors},null,2));console.log('PASS compiled six-action player and controls');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
