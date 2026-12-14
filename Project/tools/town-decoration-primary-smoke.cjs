const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const rev='town-greenery-decoration-20261115',out=path.resolve(__dirname,'../reports',rev);let browser;
(async()=>{browser=await chromium.launch({channel:'chrome',headless:true});const c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage(),errors=[],warnings=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR '+e.message)});p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('CONSOLE '+m.text())}if(m.type()==='warning')warnings.push(m.text())});
 console.log('Opening ordinary primary town');await p.goto('http://127.0.0.1:9400/?map=mengzhong&rev='+rev,{timeout:45000});console.log('Primary document loaded');
 await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:90000});console.log('Primary initialized');
 const before=await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
 const state=await p.evaluate(()=>{const g=__project.game;return{revision:g.map.revision,props:g.map.scene.props.length,npcs:g.npcDialogue.targets.length,canStand:g.battle.canOccupy(g.battle.hero.x,g.battle.hero.y,g.battle.hero.radius)}});assert.equal(state.revision,rev);assert.equal(state.props,242);assert.equal(state.npcs,7);assert(state.canStand);
 const nav=JSON.parse(fs.readFileSync(path.join(out,'navigation.json'),'utf8'));
 for(const name of ['decor-002-approach','decor-011-approach','decor-014-approach','south-pond-east']){const q=nav.routes.find(r=>r.name===name).approach;await p.evaluate(q=>{const g=__project.game;Object.assign(g.battle.hero,q);g.battle.setInput(0,0);g.updateWorld(10)},q);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));await p.screenshot({path:path.join(out,'normal-390-'+name+'.png')})}
 assert.equal(await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))),before);assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
 fs.writeFileSync(path.join(out,'primary-smoke.json'),JSON.stringify({status:'pass',ordinaryMode:true,state,normalSceneVisits:4,storageUnchanged:true,errors,warnings},null,2));console.log('PASS primary ordinary 390, 4 views and all storage');await c.close();await browser.close();
})().catch(async e=>{console.error(e);await browser?.close();process.exitCode=1});
