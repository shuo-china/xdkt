const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/woma-forest-natural-integration-20261114'),read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const map=read('assets/resources/data/maps/woma-forest-temple.json'),zuma=read('assets/resources/data/maps/woma-temple.json'),reg=read('art-source/maps/woma-forest-natural-integration-20261114/registration.json');
const storage=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const c=await b.newContext({viewport:{width:390,height:844}}),p=await c.newPage(),errors=[],warnings=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 await c.addInitScript(()=>localStorage.setItem('woma-new-map-sentinel','keep-existing-storage'));
 const ready=()=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game,null,{timeout:180000});
 await p.goto('http://127.0.0.1:9400/?map=womaForestTemple');await ready();
 await p.evaluate(()=>{__project.game.pauseController.set('woma-normal-mode-qa',true);__project.game.updateWorld(10);});
 const saved=await storage(p);assert.equal(await p.evaluate(()=>__project.game.map.id),'womaForestTemple');assert.equal(await p.evaluate(()=>__project.game.battle.enemyCount),0);
 const screenshots=[];
 for(const name of ['northeast-court','southeast-court','west-water-west','northwest-clearing']){
  const z=reg.landmarks.find(z=>z.name===name);await p.evaluate(z=>{const g=__project.game;Object.assign(g.battle.hero,z.world);g.updateWorld(10);},z);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  const filename=`normal-390-${name}.png`;await p.screenshot({path:path.join(out,filename)});screenshots.push(filename);
 }
 assert.equal(await storage(p),saved);await p.reload();await ready();assert.equal(await storage(p),saved);
 await p.locator('#project-map-selection button').click();const a=p.locator('#project-map-dialog a[data-map-id="womaTemple"]');await a.scrollIntoViewIfNeeded();assert.match(await a.innerText(),/祖玛寺庙/);await a.click();await ready();
 assert.equal(await p.evaluate(()=>__project.game.map.width),zuma.width);assert.equal(await p.evaluate(()=>__project.game.map.revision),zuma.revision);
 await p.locator('#project-map-selection button').click();const w=p.locator('#project-map-dialog a[data-map-id="womaForestTemple"]');await w.scrollIntoViewIfNeeded();assert.match(await w.innerText(),/沃玛寺庙/);await w.click();await ready();
 assert.equal(await p.evaluate(()=>__project.game.map.revision),map.revision);assert.equal(await storage(p),saved);assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
 fs.writeFileSync(path.join(out,'primary-normal-validation.json'),JSON.stringify({passed:true,origin:'http://127.0.0.1:9400/',normalMode:true,viewport:[390,844],newWoma:[144,144],existingZuma:[zuma.width,zuma.height,zuma.revision],bothMapEntries:true,allStoragePreserved:true,screenshots,errors,warnings},null,2)+'\n');
 console.log('PASS primary normal mode, Woma and Zuma separate, reload and storage');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
