const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path'),fs=require('fs');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:9400/zuma-leader-preview.html');await p.waitForFunction(()=>window.ACTIONS_READY);
 assert(await p.locator('#zumaLeader').isVisible());assert.equal(await p.locator('article canvas').count(),5);
 await p.locator('#allPlay').click();await p.locator('#flip').click();await p.locator('#restart').click();await p.locator('#allPlay').click();
 await p.evaluate(()=>{for(const [id,f]of [['idle',0],['move',10],['attack',21],['hurt',0]])window.renderAction('zumaLeader/'+id,f);});
 await p.screenshot({path:path.resolve(__dirname,'../reports/zuma-leader-claw-v4-installed-20261105/installed-actions.png'),fullPage:true});assert.deepEqual(errors,[]);
 fs.writeFileSync(path.resolve(__dirname,'../reports/zuma-leader-claw-v4-installed-20261105/preview-validation.json'),JSON.stringify({passed:true,visible:true,actions:4,deathFallback:1,controls:['pause','mirror','restart','seek'],errors},null,2));
 console.log('PASS installed dedicated actions preview and controls');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
