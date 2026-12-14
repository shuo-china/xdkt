const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),rev='scorching-canyon-empty-installed-20261104',out=path.join(root,'reports',rev);
const expected=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/maps/scorching-canyon.json'),'utf8'));
(async()=>{
 const results=[];
 for(const [channel,viewport] of [['chrome',{width:390,height:844}],['msedge',{width:390,height:844}],['chrome',{width:320,height:568}]]){
  const browser=await chromium.launch({channel,headless:true});
  try{
   const page=await browser.newPage({viewport}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
   await page.goto('http://127.0.0.1:9400/?map=scorchingCanyon&test=1&rev='+rev);await ready();
   const actual=await page.evaluate(()=>{const g=__project.game;return {map:g.map,mode:g.mapDefinition.mode,enemies:g.battle.enemyCount,units:g.battle.units.length,result:g.battle.result,hp:g.battle.hero.hp,props:g.map.scene.props.length,density:g.actorDisplayScale()}});
   assert.deepEqual(actual.map,expected);delete actual.map;
   assert.equal(actual.mode,'safe');assert.equal(actual.enemies,0);assert.equal(actual.units,1);assert.equal(actual.result,'playing');assert.equal(actual.props,4209);
   await page.screenshot({path:path.join(out,channel+'-main-'+viewport.width+'-game.png')});
   await page.locator('#project-map-selection button').click();
   const entries=await page.locator('#project-map-dialog a').evaluateAll(links=>links.map(a=>({id:a.dataset.mapId,text:a.textContent})));
   for(const id of ['noviceCamp','centipedeCave','lostDesert','scorchingCanyon'])assert.ok(entries.some(x=>x.id===id));
   assert.ok(entries.find(x=>x.id==='scorchingCanyon').text.includes('火龙峡谷'));
   const canyon=page.locator('#project-map-dialog a[data-map-id="scorchingCanyon"]');
   await canyon.scrollIntoViewIfNeeded();
   const box=await canyon.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=viewport.height);
   await page.screenshot({path:path.join(out,channel+'-main-'+viewport.width+'-map-chooser.png')});
   await canyon.click();assert.equal(await page.locator('#project-map-dialog').isVisible(),false);
   await page.reload();await ready();assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);
   assert.deepEqual(errors,[]);results.push({channel,viewport,...actual,menuMaps:entries.map(x=>x.id),lastCardReachable:true,reloadEmpty:true,errors});
   console.log('PASS main 9400',channel,viewport.width);
  }finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'main-validation.json'),JSON.stringify({passed:true,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
