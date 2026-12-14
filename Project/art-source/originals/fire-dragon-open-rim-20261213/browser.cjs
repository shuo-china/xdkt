const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const phase=process.argv[2] || 'after', before=phase==='before';
const views={
 entry:[-127.75,6.25],west:[-147.25,24.75],camp:[-123.25,-11.25],thicket:[-127.75,-6.75],
 north:[-73.25,80.25],bend:[-86.25,34.75],inside:[-65.25,-51.75],south:[-28.75,-85.75],
 spur:[30.75,23.25],east:[149.25,28.25],throat:[67.75,14.75],bank:[33.75,-39.25],
 cross:[50.25,-10.75],outpost:[-30.25,-76.25]};
const base='http://127.0.0.1:9400/';
async function run(browser,width,height){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<=430,hasTouch:width<=430,deviceScaleFactor:width<=430?2:1});
 const page=await context.newPage(),errors=[],warnings=[],samples=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
 await page.goto(base+'?map=scorchingCanyon&test=1');
 await page.waitForFunction(()=>window.__demoReady&&__project.game.minimap?.root.activeInHierarchy&&__project.game.economyReady&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:60000});
 await page.addStyleTag({content:'#project-debug,#project-map-selection{display:none!important}'});
 const data=await page.evaluate(()=>{
   const g=__project.game;
   g.enabled=false; g.restart(g.map.heroSpawn,11411);
   const byKind={};
   for(const u of g.battle.units)byKind[u.kind]=(byKind[u.kind]||0)+1;
   const info={revision:g.map.revision,id:g.map.id,byKind,radius:g.battle.hero.radius,props:g.map.scene.props.length,chunks:g.map.scene.floorChunks.length};
   return info;
 });
 console.log(width,data);assert.equal(data.id,'scorchingCanyon');
 if(!before)assert.equal(data.revision,path.basename(__dirname));
 for(const [name,[x,y]] of Object.entries({...views,...(before?{}:require(path.join(out,'extra-views.json')))})){
   const sample=await page.evaluate(async({x,y})=>{
     const g=__project.game,sc=g.sharedMapScene,b=g.battle,h=b.hero;
     if(!b.canOccupy(x,y,h.radius))throw Error('Invalid view '+[x,y]);
     const c=g.cameraTarget({x,y}),P=1280/26;
     const prepared=await sc.prepareView(c.x*P,c.y*P); prepared.show();
     b.relocateHero({x,y});g.updateWorld(0,true);
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
     const active=Array.from(sc.live.values()).filter(v=>v.node.activeInHierarchy);
     return {x:h.x,y:h.y,camera:{...g.cameraPos},layers:active.length,plate:active.filter(v=>v.node.name.includes('/shelf')).length,ready:!sc.waitingForView&&!sc.pending&&sc.wanted===sc.committed,visible:[sc.halfWidth/P*2,sc.halfHeight/P*2]};
   },{x,y});
   samples.push({name,...sample});assert.ok(sample.ready,JSON.stringify(sample));
   if(width===390||['east','inside','west','north','south','passage','thicket','spur'].includes(name))await page.screenshot({path:path.join(out,phase+'-'+width+'-'+name+'.png')});
 }
 fs.writeFileSync(path.join(out,'views-'+phase+'-'+width+'.json'),JSON.stringify({data,samples,errors,warnings},null,2));
 console.log('views',width,samples.length,errors,warnings.slice(0,2));assert.deepEqual(errors,[]);
 await context.close();
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{for(const [w,h] of before?[[390,844]]:[[390,844],[320,568],[1280,900]])await run(browser,w,h)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
