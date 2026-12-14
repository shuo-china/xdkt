const {chromium}=require('E:/game/Project/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await b.newPage({viewport:{width:476,height:846},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.goto('http://127.0.0.1:19413/?test=1&map=bossHome&monster=sheep');
await page.waitForFunction(()=>window.__demoReady&&__project?.game?.battle?.map.id==='bossHome',null,{timeout:100000});
const initial=await page.evaluate(()=>{
 const g=__project.game,b=g.battle,map=b.map;
 return {units:b.units.slice(1).map(u=>u.kind),minimap:!!g.minimap,artLayers:g.world.children.map(x=>[x.name,x.children.length]), loaded:g.sharedMapScene?.live.size, hero:[b.hero.x,b.hero.y], extras:g.monsters.map(x=>x.id), rewards:b.units.slice(1).filter(x=>x.economyKey).length};
});
console.log(JSON.stringify(initial));
await page.screenshot({path:__dirname+'/boss-home-entry.png'});
assert.equal(initial.units.length,10);assert.equal(new Set(initial.units).size,6);assert.deepEqual(initial.extras,['mixed']);assert.equal(initial.rewards,0);
assert(initial.minimap&&initial.loaded>0);
await page.evaluate(()=>{const g=__project.game;g.minimap.setExpanded?.(true);});
await page.screenshot({path:__dirname+'/boss-home-minimap.png'});
// Relocate for a second render check, without using the simulated screenshot as proof of traversal.
await page.evaluate(()=>{const g=__project.game,b=g.battle;
 const x=16.0,y=11.5;
 if(!b.canOccupy(x,y,b.hero.radius))throw Error("Bad corridor check point");
 b.hero.x=x;b.hero.y=y;g.updateWorld(0.017);
});
await page.waitForTimeout(500);
await page.screenshot({path:__dirname+'/boss-home-corridor.png'});
await page.evaluate(()=>{const g=__project.game;g.minimap.setExpanded?.(false);});
const walked=await page.evaluate(()=>{
 const g=__project.game,b=g.battle;
 const a=b.hero;
 // Run the in-game collision and waypoint follower on the live browser build.
 b.units=b.units.slice(0,1);
 const dest=g.map.heroSpawn;b.navigateTo(dest);
 let n=0;while(b.navigationPath.length&&n++<1000){b.step();if(!b.canOccupy(a.x,a.y,a.radius))throw Error('walk left floor');}
 return {n,delta:Math.hypot(a.x-dest.x,a.y-dest.y)}
});
assert(walked.n>10&&walked.delta<.5);
await page.goto('http://127.0.0.1:19413/?map=bossHome');
await page.waitForFunction(()=>window.__demoReady&&__project?.game?.battle?.map.id==='mengzhong',null,{timeout:100000});
assert.deepEqual(errors,[]);
fs.writeFileSync(__dirname+'/qa-browser.json',JSON.stringify({initial,walked,publicEntryIgnored:true,pageErrors:errors},null,2));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
