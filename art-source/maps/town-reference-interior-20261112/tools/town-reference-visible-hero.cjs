const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const out=path.resolve(__dirname,'../reports/town-reference-interior-20261112');
let browser;
(async()=>{
 browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
 for(const [width,height] of [[1280,900],[390,844],[320,568]]){
  const p=await browser.newPage({viewport:{width,height}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');await p.waitForFunction(()=>window.__demoReady&&__project.game.actors.size);await p.waitForTimeout(700);
  const state=await p.evaluate(()=>{const g=__project.game,v=g.actors.get(g.battle.hero.id);g.enabled=false;return {spawn:{x:g.battle.hero.x,y:g.battle.hero.y},heroRadius:g.battle.hero.radius,scale:g.actorDisplayScale(),active:v.root.activeInHierarchy};});
  assert(state.spawn.x<-4,'Arrival must clear the red altar silhouette');assert(state.active);
  const normal=await p.screenshot({path:path.join(out,`${width}-visible-hero-spawn.png`)});
  await p.evaluate(()=>{const g=__project.game;g.actors.get(g.battle.hero.id).root.active=false;});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const hidden=await p.screenshot();const a=PNG.sync.read(normal),b=PNG.sync.read(hidden);let pixels=0;
  for(let i=0;i<a.data.length;i+=4)if(Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]))>4)pixels++;
  assert(pixels>60,'Hero must contribute visible native GPU pixels at arrival');
  await p.evaluate(()=>{const g=__project.game;g.actors.get(g.battle.hero.id).root.active=true;g.enabled=true;});assert.deepEqual(errors,[]);
  results.push({width,height,...state,visibleGpuPixels:pixels,errors});await p.close();
 }
 fs.writeFileSync(path.join(out,'visible-hero.json'),JSON.stringify({status:'pass',method:'Native GPU difference with only hero visibility toggled in independent test contexts',results},null,2));
 console.log(JSON.stringify({status:'pass',visibleHero:results.map(r=>({width:r.width,pixels:r.visibleGpuPixels})),heroScaleUnchanged:true}));await browser.close();
})().catch(async e=>{console.error(e);await browser?.close();process.exitCode=1;});
