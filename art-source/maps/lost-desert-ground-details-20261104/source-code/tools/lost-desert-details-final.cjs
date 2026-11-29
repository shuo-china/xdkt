const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),rev='lost-desert-ground-details-20261104',out=path.join(root,'reports',rev),reg=JSON.parse(fs.readFileSync(path.join(root,'art-source/maps',rev,'registration.json'),'utf8'));
(async()=>{
 const reports=[];
 for(const [label,base] of [['before','http://127.0.0.1:9467/'],['after','http://127.0.0.1:9400/']]){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
   const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   await page.goto(base+'?map=lostDesert&test=1&weapon=kaitian-423-width125-edge-20261029&outfit=tianmo-male-r3-20261029');
   await page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
   const actual=await page.evaluate(()=>{const g=__project.game;__project.pause.set('detail-review',true);return {revision:g.map.revision,props:g.map.scene.props.length,enemies:g.battle.enemyCount,units:g.battle.units.length,density:g.actorDisplayScale()}});
   assert.equal(actual.props,label==='before'?1872:reg.props);assert.equal(actual.enemies,0);assert.equal(actual.units,1);
   if(label==='after')assert.equal(actual.revision,rev);
   for(const index of [0,4,8]){
    const z=reg.landmarks.find(z=>z.name===`formerly-empty-${String(index+1).padStart(2,'0')}`);
    await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10)},z.world);await page.waitForTimeout(100);
    await page.locator('canvas').screenshot({path:path.join(out,`${label}-empty-${String(index+1).padStart(2,'0')}.png`)});
   }
   assert.deepEqual(errors,[]);reports.push({label,base,...actual,errors});
  }finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'main-review.json'),JSON.stringify({passed:true,reports,matchedCoordinates:true,matchedWeaponOutfit:true},null,2));console.log('PASS native scenery before/after at matched camera positions and main 9400');
})().catch(e=>{console.error(e);process.exitCode=1});
