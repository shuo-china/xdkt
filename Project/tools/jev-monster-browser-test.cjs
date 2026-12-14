const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
const results=[];for(const base of ['http://127.0.0.1:9400/','http://192.168.1.2:9400/']){
const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));const response=await page.goto(base+'?map=squareForest&test=1');assert.equal(response.status(),200);await page.waitForFunction(()=>window.__demoReady);
const result=await page.evaluate(()=>{const g=window.__project.game;g.paused=true;const b=g.battle;return {map:g.map.id,monsters:b.units.filter(u=>u.kind!=='hero').map(u=>({kind:u.kind,hp:u.maxHp,range:u.attackRange,interval:u.skill.delayTime+u.skill.reloadTime})),hero:{hp:b.hero.maxHp,attack:b.attackRange},source:b.updateCast.toString().includes('10000')};});
const deer=result.monsters.find(u=>u.kind==='deer');assert(deer);assert.equal(deer.hp,25);assert.deepEqual(deer.range,[2,4]);assert.equal(deer.interval,3000);assert(result.source);assert.deepEqual(errors,[]);
await page.screenshot({path:'reports/jev-monster-audit-20261116/'+(base.includes('192')?'lan':'local')+'-runtime.png'});results.push({base,...result,errors});await page.close();}
fs.writeFileSync('reports/jev-monster-audit-20261116/browser-runtime.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});

