const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../reports/lost-desert-empty-installed-20261104');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await page.goto('http://127.0.0.1:9400/?map=lostDesert&monster=redSnake&test=1&rev=lost-desert-empty-installed-20261104');
  await page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
  await page.waitForTimeout(800);
  const state=await page.evaluate(()=>{const g=__project.game;return {id:g.map.id,mode:g.mapDefinition.mode,enemies:g.battle.enemyCount,units:g.battle.units.length,result:g.battle.result,hp:g.battle.hero.hp,props:g.map.scene.props.length,density:g.actorDisplayScale(),spawns:Object.entries(g.map).filter(([k])=>k.endsWith('Spawns')).flatMap(([,v])=>v)}});
  assert.equal(state.id,'lostDesert');assert.equal(state.mode,'safe');assert.equal(state.enemies,0);assert.equal(state.units,1);assert.equal(state.result,'playing');assert.equal(state.props,1872);assert.deepEqual(state.spawns,[]);
  await page.screenshot({path:path.join(out,'main-390-game.png')});
  await page.locator('#project-map-selection button').click();assert.equal(await page.locator('#project-map-dialog a').count(),3);
  await page.screenshot({path:path.join(out,'main-390-map-chooser.png')});await page.getByRole('button',{name:'返回',exact:true}).click();
  await page.reload();await page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'main-smoke.json'),JSON.stringify({passed:true,...state,reloadEmpty:true,menuMaps:3,errors},null,2));console.log('PASS main 9400 empty desert and three-map chooser');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
