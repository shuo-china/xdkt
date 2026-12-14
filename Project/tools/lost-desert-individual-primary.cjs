const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='lost-desert-individual-installed-20261114',out=path.join(root,'reports',rev),read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const map=read('assets/resources/data/maps/lost-desert.json'),reg=read(`art-source/maps/${rev}/registration.json`),storage=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const c=await b.newContext({viewport:{width:390,height:844}}),p=await c.newPage(),errors=[],warnings=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 await c.addInitScript(()=>localStorage.setItem('desert-normal-sentinel','keep-existing-storage'));
 const ready=id=>p.waitForFunction(id=>window.__demoReady&&window.__project?.game?.map.id===id,id,{timeout:180000});
 const pause=v=>p.evaluate(v=>{const g=__project.game;g.pauseController.set('desert-normal-qa',v);g.updateWorld(10);},v);
 await p.goto('http://127.0.0.1:9400/?map=lostDesert');await ready('lostDesert');await pause(true);const saved=await storage(p);
 assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);assert.equal(await p.evaluate(()=>__project.game.actorDisplayScale()),768/3250);
 const screenshots=[];
 for(const name of ['pyramid-front','west-camp-upper','sphinx-front','oasis-northwest','obelisk-court']){
  const z=reg.landmarks.find(z=>z.name===name);await p.evaluate(z=>{const g=__project.game;if(!g.battle.canOccupy(z.world.x,z.world.y,g.battle.hero.radius))throw Error('unsafe landmark');Object.assign(g.battle.hero,z.world);g.updateWorld(10);},z);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  const nameOut=`normal-390-${name}.png`;await p.screenshot({path:path.join(out,nameOut)});screenshots.push(nameOut);
 }
 assert.equal(await storage(p),saved);await p.reload();await ready('lostDesert');await pause(true);assert.equal(await storage(p),saved);
 const otherMaps=[];await pause(false);
 for(const [id,title]of [['womaForestTemple','沃玛寺庙'],['womaTemple','祖玛寺庙'],['lostDesert','迷失沙漠']]){
  await p.locator('#project-map-selection button').click();const link=p.locator(`#project-map-dialog a[data-map-id="${id}"]`);await link.scrollIntoViewIfNeeded();assert.match(await link.innerText(),new RegExp(title));await link.click();await ready(id);
  const actual=await p.evaluate(()=>({id:__project.game.map.id,revision:__project.game.map.revision,width:__project.game.map.width,height:__project.game.map.height}));
  const source=read('assets/resources/data/maps/'+({womaForestTemple:'woma-forest-temple',womaTemple:'woma-temple',lostDesert:'lost-desert'}[id])+'.json');assert.equal(actual.revision,source.revision);assert.equal(actual.width,source.width);otherMaps.push(actual);
 }
 await pause(true);assert.equal(await storage(p),saved);assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
 fs.writeFileSync(path.join(out,'primary-normal-validation.json'),JSON.stringify({passed:true,origin:'http://127.0.0.1:9400/',normalMode:true,viewport:[390,844],world:[map.width,map.height],actorScale:768/3250,otherMaps,allStoragePreserved:true,screenshots,errors,warnings},null,2)+'\n');console.log('PASS primary normal mode, source identities and storage');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
