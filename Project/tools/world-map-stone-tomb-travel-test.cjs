const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
for(const [width,height] of [[390,844],[320,568]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto((process.env.PROJECT_TEST_ORIGIN||'http://127.0.0.1:9401')+'/?test=1&map=mengzhong');await page.waitForFunction(()=>window.__demoReady===true,null,{timeout:90000});
 const inspect=()=>page.evaluate(()=>{const g=__project.game,d=g.worldMap.destination,all=[];const walk=n=>{all.push(n);n.children.forEach(walk)};walk(d.root);const button=all.find(n=>n.name==='WorldMapTravelConfirm'),b=button.getComponent('cc.UITransform').getBoundingBoxToWorld(),c=document.querySelector('canvas'),r=c.getBoundingClientRect(),p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:b.x+b.width/2,y:b.y+b.height/2,z:0});return {x:r.x+p.x/c.width*r.width,y:r.y+(1-p.y/c.height)*r.height,labels:all.filter(n=>n.activeInHierarchy&&n.getComponent('cc.Label')).map(n=>n.getComponent('cc.Label').string.replace(/\s/g,'')),current:d.current,gold:g.economy.wallet.gold};});
 const before=await page.evaluate(()=>JSON.stringify(localStorage));
 await page.evaluate(()=>{const m=__project.game.worldMap;m.open();m.select('mengzhong')});
 assert.equal(await page.evaluate(()=>__project.game.worldMap.destination.root.activeInHierarchy),false);
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
 assert.equal(await page.evaluate(()=>__project.game.map.id),'mengzhong');
 await page.evaluate(()=>__project.game.worldMap.select('stone-tomb'));await page.waitForTimeout(500);let tomb=await inspect();assert(tomb.labels.includes('石墓'));assert(tomb.labels.includes('确认'));assert(tomb.labels.includes('85/'+tomb.gold));assert.equal(tomb.current,false);
 await page.mouse.click(tomb.x,tomb.y);await page.waitForURL(u=>u.searchParams.get('map')==='lostDesert',{timeout:60000});await page.waitForFunction(()=>window.__demoReady===true&&__project.game.map.id==='lostDesert',null,{timeout:90000});assert.equal(await page.evaluate(()=>__project.game.economy.wallet.gold),tomb.gold-85);assert.deepEqual(errors,[]);console.log('PASS',width,height,'current disabled; stone tomb travels to lostDesert for 85 gold');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
