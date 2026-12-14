const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/centipede-cave-installed-20261104');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.goto('http://127.0.0.1:9400/?map=centipedeCave&test=1');await page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
 const info=await page.evaluate(()=>{const g=__project.game;__project.pause.set('cave-main-qa',true);return {map:g.map.id,props:g.map.scene.props.length,monsters:g.battle.units.slice(1).map(u=>u.kind),density:g.actorDisplayScale()}});assert.equal(info.map,'centipedeCave');assert.equal(info.props,1740);
 for(const kind of ['evilCentipede','giantWorm','steelFangSpider','flowerKissSpider']){
  await page.evaluate(kind=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind);Object.assign(g.battle.hero,{x:u.x-2.2,y:u.y-2});g.updateWorld(10)},kind);await page.waitForTimeout(150);await page.screenshot({path:path.join(out,`final-390-${kind}.png`)});
 }
 await page.evaluate(()=>__project.pause.set('cave-main-qa',false));await page.locator('#project-map-selection button').click();assert.equal(await page.locator('#project-map-dialog a').count(),2);await page.screenshot({path:path.join(out,'final-390-map-chooser.png')});
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'main-smoke.json'),JSON.stringify({passed:true,...info,errors},null,2));console.log('PASS main 9400 cave map, four native monster models and two-map chooser');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
