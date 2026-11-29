const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path'),fs=require('fs');
const report=path.resolve(__dirname,'../reports/demon-dragon-bladesman-installed-20261105');
(async()=>{const results=[];for(const channel of ['chrome','msedge']){const b=await chromium.launch({channel,headless:true});try{
 for(const width of [1280,390]){const p=await b.newPage({viewport:{width,height:950}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:9400/demon-dragon-bladesman-preview.html');await p.waitForFunction(()=>window.ACTIONS_READY,{},{timeout:60000});
 assert(await p.locator('#demonDragonBladesman').isVisible());assert.equal(await p.locator('article canvas').count(),7);assert.equal(await p.locator('.missing').count(),0);
 await p.locator('#allPlay').click();await p.locator('#flip').click();await p.locator('#restart').click();await p.locator('#allPlay').click();
 const samples=await p.evaluate(()=>{const chosen={idle:0,walk:15,run:6,attack:24,skill0:40,stun:30,die:45};for(const [id,f]of Object.entries(chosen))window.renderAction('demonDragonBladesman/'+id,f);return window.actionViews.map(v=>({name:v.name,frame:v.frame,duration:v.duration,playing:v.playing}));});assert(samples.every(v=>!v.playing));
 await p.screenshot({path:path.join(report,`${channel}-${width}-installed-actions.png`),fullPage:true});
 const card=p.locator('article[data-clip="attack"]');await card.getByRole('button',{name:'放大',exact:true}).click();await p.locator('#zoomStep').click();assert(await p.locator('#zoom').isVisible());
 await p.screenshot({path:path.join(report,`${channel}-${width}-attack-closeup.png`)});await p.locator('#zoomClose').click();
 assert.deepEqual(errors,[]);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));results.push({channel,width,actions:7,samples,controls:['pause','mirror','restart','seek','enlarge','step'],errors});await p.close();}
 }finally{await b.close();}}
 fs.writeFileSync(path.join(report,'preview-validation.json'),JSON.stringify({passed:true,results},null,2));console.log('PASS seven-action player, desktop/390 Chrome/Edge controls and enlargement');
})().catch(e=>{console.error(e);process.exitCode=1});
